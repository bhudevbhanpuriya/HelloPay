import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import * as db from "./db.ts";
import * as dialog from "./dialog.ts";

const incomingPath = "/api/phone/incoming";
const answerPath = "/api/phone/answer";
const turnPath = "/api/phone/turn";
const callSidPattern = /^CA[\da-f]{32}$/i;
const e164 = (number: string) => /^\+[1-9]\d{6,14}$/.test(number);
const sessionMs = 10 * 60_000;
const cooldownMs = 45_000;
const maxTurns = 24;

interface PhoneConfig {
  account: string;
  token: string;
  number: string;
  origin: string;
  workers: Map<string, string>;
}

interface Callback {
  incomingSid: string;
  workerId: string;
  destination: string;
  created: number;
  outgoingSid?: string;
  next: number;
  emptyTurns: number;
  replies: Map<number, Promise<string>>;
}

function config(): PhoneConfig | null {
  const account = process.env.TWILIO_ACCOUNT_SID?.trim() ?? "";
  const token = process.env.TWILIO_AUTH_TOKEN?.trim() ?? "";
  const number = process.env.TWILIO_PHONE_NUMBER?.trim() ?? "";
  const rawOrigin = process.env.HELLOPAY_PHONE_PUBLIC_URL?.trim() ?? "";
  if (!/^AC[\da-f]{32}$/i.test(account) || !token || !e164(number) || number.startsWith("+91") || !rawOrigin) return null;
  let url: URL;
  try { url = new URL(rawOrigin); }
  catch { return null; }
  if (url.protocol !== "https:" || url.href !== url.origin + "/") return null;
  const workers = new Map<string, string>();
  for (const item of (process.env.HELLOPAY_PHONE_WORKERS ?? "").split(",")) {
    const [workerId, phone] = item.trim().split(":");
    if (workerId && phone && e164(phone) && phone !== number && db.worker(workerId)) workers.set(phone, workerId);
  }
  return workers.size ? { account, token, number, origin: url.origin, workers } : null;
}

export function isPhonePath(pathname: string) {
  return pathname === incomingPath || pathname === answerPath || pathname === turnPath;
}

export function publicCallbackNumber() {
  return config()?.number ?? null;
}

function signedRequest(cfg: PhoneConfig, target: string, params: URLSearchParams, signature: string) {
  let input = cfg.origin + target;
  for (const key of [...new Set(params.keys())].sort()) {
    for (const value of [...new Set(params.getAll(key))].sort()) input += key + value;
  }
  const expected = createHmac("sha1", cfg.token).update(input).digest("base64");
  const actual = Buffer.from(signature);
  return actual.length === expected.length && timingSafeEqual(actual, Buffer.from(expected));
}

const xml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const response = (body: string) => '<?xml version="1.0" encoding="UTF-8"?><Response>' + body + '</Response>';
const say = (text: string) => `<Say voice="Google.hi-IN-Neural2-A" language="hi-IN">${xml(text)}</Say>`;
const goodbye = (text: string) => response(say(text) + "<Hangup/>");
const reject = response('<Reject reason="busy"/>');

function listen(cfg: PhoneConfig, session: string, step: number, text: string, keypad = false) {
  if (step > maxTurns) return goodbye(text + "। बाकी हिसाब के लिए फिर मिस्ड कॉल कीजिए।");
  const action = `${cfg.origin}${turnPath}?session=${session}&step=${step}`;
  const prompt = keypad ? text + " सही है तो एक दबाइए, गलत है तो दो।" : text;
  return response(
    `<Gather input="dtmf speech" numDigits="1" language="hi-IN" speechModel="experimental_utterances" speechTimeout="2" timeout="6" method="POST" actionOnEmptyResult="true" action="${xml(action)}">${say(prompt)}</Gather>`,
  );
}

export function createPhoneHandler(
  send: typeof fetch = fetch,
  schedule: (task: () => void) => void = (task) => { setTimeout(task, 2_500); },
) {
  const callbacks = new Map<string, Callback>();

  async function startCallback(cfg: PhoneConfig, session: string, call: Callback) {
    const result = await send(`https://api.twilio.com/2010-04-01/Accounts/${cfg.account}/Calls.json`, {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(`${cfg.account}:${cfg.token}`).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        To: call.destination, From: cfg.number, Url: `${cfg.origin}${answerPath}?session=${session}`,
        Method: "POST", Timeout: "25", TimeLimit: "300",
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!result.ok) throw new Error(`Twilio call request failed (HTTP ${result.status})`);
    const body = await result.json() as { sid?: string };
    if (!body.sid || !callSidPattern.test(body.sid)) throw new Error("Twilio did not return a callback ID");
    call.outgoingSid ??= body.sid;
  }

  return async (target: string, params: URLSearchParams, signature: string) => {
    const cfg = config();
    if (!cfg) return { status: 503, body: "Phone callbacks are not configured." };
    if (!signedRequest(cfg, target, params, signature) || params.get("AccountSid") !== cfg.account) {
      return { status: 403, body: "Invalid webhook signature." };
    }
    const url = new URL(target, cfg.origin);
    const sid = params.get("CallSid") ?? "";
    if (!callSidPattern.test(sid)) return { status: 400, body: "Missing call ID." };
    const now = Date.now();
    for (const [id, call] of callbacks) if (call.created + sessionMs < now) callbacks.delete(id);

    if (url.pathname === incomingPath) {
      const from = params.get("From") ?? "";
      const workerId = cfg.workers.get(from);
      if (!workerId || params.get("To") !== cfg.number) return { status: 200, body: reject };
      const duplicate = [...callbacks.values()].some((c) => c.incomingSid === sid || (c.destination === from && c.created + cooldownMs > now));
      if (duplicate) return { status: 200, body: reject };
      const session = randomUUID();
      const call: Callback = { incomingSid: sid, workerId, destination: from, created: now, next: 1, emptyTurns: 0, replies: new Map() };
      callbacks.set(session, call);
      return {
        status: 200, body: reject,
        afterResponse: () => schedule(() => {
          void startCallback(cfg, session, call).catch((error) => console.warn("[phone]", (error as Error).message));
        }),
      };
    }

    const session = url.searchParams.get("session") ?? "";
    const call = callbacks.get(session);
    if (!call || cfg.workers.get(call.destination) !== call.workerId || params.get("From") !== cfg.number || params.get("To") !== call.destination || (call.outgoingSid && call.outgoingSid !== sid)) {
      return { status: 200, body: goodbye("हैलोपे का यह कॉल उपलब्ध नहीं है। फिर मिस्ड कॉल कीजिए।") };
    }
    call.outgoingSid ??= sid;
    const answer = url.pathname === answerPath;
    const step = answer ? 0 : Number(url.searchParams.get("step"));
    if (!answer && (!Number.isInteger(step) || step < 1 || !call.replies.has(0))) {
      return { status: 200, body: goodbye("कॉल पूरा नहीं हो पाया। फिर मिस्ड कॉल कीजिए।") };
    }
    const existing = call.replies.get(step);
    if (existing) return { status: 200, body: await existing };
    if (step !== 0 && step !== call.next) return { status: 200, body: goodbye("कॉल पूरा नहीं हो पाया। फिर मिस्ड कॉल कीजिए।") };

    const reply = (async () => {
      if (step === 0) {
        const greeting = dialog.greet(call.workerId, session);
        return listen(cfg, session, 1, greeting.speak + " आज का काम, मिले पैसे, या हफ़्ते का हिसाब बोलिए।");
      }
      const digits = params.get("Digits") ?? "";
      const text = /^[1-5]$/.test(digits) ? digits : (params.get("SpeechResult") ?? "").slice(0, 1_000).trim();
      call.emptyTurns = text ? 0 : call.emptyTurns + 1;
      if (call.emptyTurns >= 3) return goodbye("आवाज़ नहीं आई। फिर मिस्ड कॉल कीजिएगा।");
      const turn = await dialog.turn(call.workerId, text, null, undefined, undefined, session);
      call.next = step + 1;
      if (turn.hangup) return goodbye(turn.reply.speak);
      const confirmation = /(^confirm$|_confirm$)/.test(turn.state);
      return listen(cfg, session, call.next, turn.reply.speak, confirmation && !(turn.state === "confirm" && turn.keypad));
    })().catch((error) => {
      console.error("[phone] turn failed", (error as Error).message);
      return goodbye("कॉल पूरा नहीं हो पाया। फिर मिस्ड कॉल कीजिए।");
    });
    call.replies.set(step, reply);
    return { status: 200, body: await reply };
  };
}
