// Sarvam AI calls. Used only when SARVAM_API_KEY is set; every caller has a
// fallback (browser speech, rules parser) so a failure here never stops the app.

import type { Thekedar } from "../shared/types.ts";
import { normWord } from "./hindi.ts";
import type { Parsed } from "./parse.ts";

const BASE = "https://api.sarvam.ai";
export const sarvamKey = () => (process.env.SARVAM_API_KEY ?? "").trim();
export const hasSarvam = () => sarvamKey().length > 0;
const headers = () => ({ "api-subscription-key": sarvamKey() });

export class SarvamError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/**
 * fetch with one retry when the network itself fails (DNS hiccup, dropped
 * connection on venue Wi-Fi). HTTP errors from Sarvam are not retried here.
 */
async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (e) {
    if (init.signal?.aborted) throw e;
    console.warn(`[sarvam] network: ${(e as Error & { cause?: { code?: string } }).cause?.code ?? (e as Error).message}, retrying once`);
    await new Promise((r) => setTimeout(r, 400));
    return fetch(url, init);
  }
}

async function check(res: Response) {
  if (res.ok) return;
  const body = await res.text().catch(() => "");
  throw new SarvamError(res.status, `Sarvam ${res.status}: ${body.slice(0, 300)}`);
}

/** Speech-to-text with saaras:v4. The browser's WebM/Opus or MP4 goes up as-is. */
export async function stt(audio: Buffer, mime: string, keyterms: string[]): Promise<string> {
  const fd = new FormData();
  const ext = mime.includes("mp4") || mime.includes("m4a") ? "m4a" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : mime.includes("mpeg") || mime.includes("mp3") ? "mp3" : "webm";
  fd.append("file", new Blob([new Uint8Array(audio)], { type: mime.split(";")[0] || "audio/webm" }), `turn.${ext}`);
  fd.append("model", "saaras:v4");
  fd.append("language_code", "hi-IN");
  fd.append("mode", "codemix");
  if (keyterms.length) fd.append("keyterms", JSON.stringify(keyterms.slice(0, 50)));
  const res = await send(`${BASE}/speech-to-text`, { method: "POST", headers: headers(), body: fd, signal: AbortSignal.timeout(20_000) });
  await check(res);
  const json = (await res.json()) as { transcript?: string };
  return (json.transcript ?? "").trim();
}

/** Text-to-speech. Tries bulbul:v4-flash, then bulbul:v3. Text must be Devanagari. */
export async function tts(text: string): Promise<{ audio: string; mime: string }> {
  const attempts = [
    { model: "bulbul:v4-flash", speaker: "aparna_hi_customer", output_audio_codec: "mp3", mime: "audio/mpeg" },
    { model: "bulbul:v3", speaker: "priya", output_audio_codec: undefined, mime: "audio/wav" },
  ];
  let last: unknown;
  for (const a of attempts) {
    try {
      const res = await send(`${BASE}/text-to-speech`, {
        method: "POST",
        headers: { ...headers(), "Content-Type": "application/json" },
        body: JSON.stringify({
          text, language_code: "hi-IN", model: a.model, speaker: a.speaker, pace: 0.95,
          enable_preprocessing: true, ...(a.output_audio_codec ? { output_audio_codec: a.output_audio_codec } : {}),
        }),
        signal: AbortSignal.timeout(15_000),
      });
      await check(res);
      const json = (await res.json()) as { audios?: string[] };
      if (json.audios?.[0]) return { audio: json.audios[0], mime: a.mime };
    } catch (e) {
      last = e;
      if (e instanceof SarvamError && (e.status === 401 || e.status === 402 || e.status === 403)) break; // key or credit problem, don't retry
    }
  }
  throw last ?? new Error("Sarvam TTS returned no audio");
}

/** Roman to Devanagari for names typed in English ("Gupta" -> "गुप्ता"), so the Hindi voice says them right. */
export async function toDevanagari(text: string): Promise<string | null> {
  if (!hasSarvam() || !text.trim() || /[\u0900-\u097F]/.test(text)) return null;
  const res = await send(`${BASE}/transliterate`, {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({ input: text, source_language_code: "en-IN", target_language_code: "hi-IN" }),
    signal: AbortSignal.timeout(8000),
  });
  await check(res);
  const json = (await res.json()) as { transliterated_text?: string };
  const out = (json.transliterated_text ?? "").trim();
  return /[\u0900-\u097F]/.test(out) ? out : null;
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["intent", "thekedar", "day", "wage", "paid", "paid_type"],
  properties: {
    intent: { type: "string", enum: ["log", "balance", "complaint", "yes", "no", "unknown"] },
    thekedar: { type: ["string", "null"] },
    day: { type: "string", enum: ["aaj", "kal", "parson", "unknown"] },
    wage: { type: ["number", "null"] },
    paid: { type: ["number", "null"] },
    paid_type: { type: "string", enum: ["cash", "UPI", "kharchi", "advance"] },
  },
};

/** LLM fallback for sentences the rules parser could not place. Code re-checks every value. */
export async function llmExtract(text: string, thekedars: Thekedar[]): Promise<Partial<Parsed> | null> {
  const names = thekedars.map((t) => `${t.name} (${t.nameHi}), site ${t.site}`).join("; ");
  const system =
    "You read one short Hindi/Hinglish sentence from a daily wage construction worker and return JSON only. " +
    "intent: log (he is telling today's or a past day's work and money), balance (asking how much is owed), complaint (thekedar is not paying), yes, no, or unknown. " +
    "wage is the daily wage (dihadi) in rupees, paid is what he actually got. Convert Hindi number words: sau=100, hazaar=1000, dedh=1.5, dhai=2.5, saade adds half, sawa adds a quarter, paune subtracts a quarter (saade teen sau=350). " +
    "Use null when not said. Do not guess. Known thekedars: " + names;
  const res = await send(`${BASE}/v1/chat/completions`, {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "sarvam-105b-conversations",
      temperature: 0, max_tokens: 300, n: 1,
      response_format: { type: "json_schema", json_schema: { name: "hellopay_turn", schema: SCHEMA } },
      messages: [{ role: "system", content: system }, { role: "user", content: text }],
    }),
    signal: AbortSignal.timeout(15_000),
  });
  await check(res);
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const raw = json.choices?.[0]?.message?.content ?? "";
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return null;
  const o = JSON.parse(m[0]) as { intent?: string; thekedar?: string | null; day?: string; wage?: number | null; paid?: number | null; paid_type?: string };
  const th = o.thekedar ? thekedars.find((t) => t.aliases.includes(normWord(o.thekedar!)) || t.nameHi === o.thekedar) : undefined;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 100000 ? Math.round(v) : null);
  const out: Partial<Parsed> = { intent: (o.intent as Parsed["intent"]) ?? "unknown" };
  if (th) out.thekedarId = th.id;
  if (num(o.wage) !== null) out.wage = num(o.wage);
  if (num(o.paid) !== null) out.paid = num(o.paid);
  if (o.paid_type && o.paid_type !== "cash") out.paidType = o.paid_type as Parsed["paidType"];
  return out;
}
