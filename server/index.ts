// HTTP server: the API plus the built React app, on one port, with no dependencies.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AppConfig, EntryAmounts, VoiceResponse } from "../shared/types.ts";
import * as db from "./db.ts";
import * as dialog from "./dialog.ts";
import * as sarvam from "./sarvam.ts";
import * as tts from "./tts.ts";
import { attachListen, streamingOn } from "./listen.ts";
import { createPhoneHandler, isPhonePath, publicCallbackNumber } from "./phone.ts";

// Load .env if there is one (for `npm run dev`). The app runs fine without it.
// Values are read lazily, so loading after the imports is fine.
try {
  for (const line of fs.readFileSync(path.resolve(".env"), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch { /* no .env */ }

db.load();

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DEMO = process.env.HELLOPAY_PUBLIC_DEMO === "1";
const DEMO_TTS = PUBLIC_DEMO && process.env.HELLOPAY_DEMO_TTS === "1";
const here = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = process.env.CLIENT_DIR || path.join(here, "client");
// The client bundle's file name. Tabs running an older bundle reload themselves.
let BUILD: string | null = null;
try { BUILD = fs.readFileSync(path.join(CLIENT_DIR, "index.html"), "utf8").match(/assets\/index-[\w-]+\.js/)?.[0] ?? null; } catch { /* dev mode */ }

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json", ".webm": "audio/webm", ".m4a": "audio/mp4",
  ".ogg": "audio/ogg", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".woff2": "font/woff2",
};

function send(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readBody(req: http.IncomingMessage, limit: number): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > limit) throw Object.assign(new Error("Request too large"), { status: 413 });
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function readJson<T>(req: http.IncomingMessage, limit = 15 * 1024 * 1024): Promise<T> {
  const body = await readBody(req, limit);
  try {
    return JSON.parse(body || "{}") as T;
  } catch {
    throw Object.assign(new Error("Bad JSON"), { status: 400 });
  }
}

function keyterms(workerId: string): string[] {
  const ths = db.thekedarsOf(workerId);
  const terms = new Set<string>();
  for (const t of ths) [t.name, t.nameHi, t.site, t.siteHi].forEach((x) => x && terms.add(x));
  ["ठेकेदार", "दिहाड़ी", "खर्ची", "एडवांस", "साइट", "बाकी", "thekedar", "dihadi", "kharchi", "advance", "site"].forEach((x) => terms.add(x));
  return [...terms].filter((x) => x.length <= 64).slice(0, 50);
}

/** GET /api/tts?text=<one sentence> returns the complete audio for one sentence. */
async function handleTts(res: http.ServerResponse, text: string) {
  if (!text || (!DEMO_TTS && !sarvam.hasSarvam())) return send(res, 404, { error: "Server voice unavailable" });
  try {
    const v = DEMO_TTS ? await tts.demoVoice(text) : await tts.voice(text, "now");
    res.writeHead(200, { "Content-Type": v.mime, "Content-Length": v.buf.length, "Cache-Control": "public, max-age=604800, immutable" });
    res.end(v.buf);
  } catch (e) {
    if (!DEMO_TTS) console.warn("[tts]", (e as Error).message);
    send(res, 502, { error: "Server voice unavailable" });
  }
}

// "Gupta" -> "गुप्ता", remembered so each name is looked up once
const spellings = new Map<string, Promise<string | null>>();
function hindiSpelling(roman: string): Promise<string | null> {
  const k = roman.trim().toLowerCase();
  if (!spellings.has(k)) spellings.set(k, sarvam.toDevanagari(roman).catch(() => null));
  return spellings.get(k)!;
}

/** Split a reply into sentences and start voicing them right away. */
function voiced(speak: string): string[] {
  const parts = tts.sentences(speak);
  tts.start(parts, "now");
  return parts;
}

interface VoiceBody { workerId: string; text?: string; audio?: string; mime?: string; source?: "browser" | "typed" | "live"; session?: string }
const sessionOf = (s: unknown) => (typeof s === "string" && /^[\w-]{6,64}$/.test(s) ? s : undefined);

async function handleVoice(body: VoiceBody): Promise<VoiceResponse> {
  const w = db.worker(body.workerId);
  if (!w) throw Object.assign(new Error("Unknown worker"), { status: 404 });
  let transcript = (body.text ?? "").trim();
  let sttSource: VoiceResponse["sttSource"] = body.source === "live" ? "sarvam" : body.source ?? (transcript ? "typed" : "none");
  let audioUrl: string | null = null;
  let notice: string | null = null;
  let sttMs = 0;

  if (body.audio && body.source === "live" && sarvam.hasSarvam()) {
    const buf = Buffer.from(body.audio, "base64");
    const mime = body.mime || "audio/webm";
    if (w.consentAudio && buf.length > 0) {
      const file = `${db.uid("a")}.${mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm"}`;
      fs.writeFileSync(path.join(db.AUDIO_DIR, file), buf);
      audioUrl = `/api/audio/${file}`;
    }
    sttSource = "sarvam";
  } else if (body.audio) {
    if (!sarvam.hasSarvam()) {
      notice = "Sarvam key not set. Use browser speech or type.";
    } else {
      const buf = Buffer.from(body.audio, "base64");
      const mime = body.mime || "audio/webm";
      if (w.consentAudio && buf.length > 0) {
        const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
        const file = `${db.uid("a")}.${ext}`;
        fs.writeFileSync(path.join(db.AUDIO_DIR, file), buf);
        audioUrl = `/api/audio/${file}`;
      }
      try {
        const t0 = Date.now();
        transcript = buf.length > 1000 ? await sarvam.stt(buf, mime, keyterms(w.id)) : "";
        sttMs = Date.now() - t0;
        sttSource = "sarvam";
      } catch (e) {
        console.warn("[stt]", (e as Error).message);
        const status = e instanceof sarvam.SarvamError ? e.status : 0;
        // Only a bad key or no credits switches the app to browser speech. A slow or failed call just asks again.
        notice = status === 402 ? "Sarvam credits are used up. Switched to browser speech."
          : status === 403 || status === 401 ? "Sarvam key was rejected. Switched to browser speech."
          : "Sarvam se jawab nahi aaya. Ek baar phir boliye.";
        const reply = { speak: "माफ़ कीजिए, फिर से बोलिए।", show: "Maaf kijiye, phir se boliye." };
        const call = db.callState(w.id, sessionOf(body.session));
        return { transcript: "", sttSource: "none", reply, audio: null, khata: db.khata(w.id), keypad: false, openShikayat: null, state: call.state, notice, suggestions: dialog.suggestionsFor(call), speech: voiced(reply.speak), hangup: false };
      }
    }
  }

  const llm = sarvam.hasSarvam() ? sarvam.llmExtract : undefined;
  const session = sessionOf(body.session);
  const result = await dialog.turn(w.id, transcript, audioUrl, llm, sarvam.hasSarvam() ? hindiSpelling : undefined, session);
  if (!PUBLIC_DEMO) console.log(`[turn] ${w.id} via ${sttSource}${sttMs ? ` (${sttMs} ms)` : ""}: ${JSON.stringify(transcript)} -> ${result.state}: ${result.reply.show}`);
  // He will probably say "haan" next: get that reply's voice ready while he listens
  const next = dialog.replyIfYes(w.id, session);
  if (next) tts.start(tts.sentences(next), "later");
  // The voice is fetched sentence by sentence from /api/tts; voicing has already started.
  return {
    transcript, sttSource, reply: result.reply, audio: null, khata: db.khata(w.id),
    keypad: result.keypad, openShikayat: result.openShikayat, state: result.state, notice, suggestions: result.suggestions,
    speech: voiced(result.reply.speak), hangup: result.hangup,
  };
}

function serveStatic(req: http.IncomingMessage, res: http.ServerResponse, urlPath: string) {
  const safe = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, "");
  let file = path.join(CLIENT_DIR, safe);
  if (!file.startsWith(CLIENT_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(CLIENT_DIR, "index.html");
  if (!fs.existsSync(file)) {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("HelloPay API is running. The web app is not built here: run `npm run build`, or `npm run dev` and open http://localhost:5173");
    return;
  }
  const ext = path.extname(file);
  res.writeHead(200, {
    "Content-Type": MIME[ext] ?? "application/octet-stream",
    "Cache-Control": file.includes(`${path.sep}assets${path.sep}`) ? "public, max-age=31536000, immutable" : "no-cache",
  });
  fs.createReadStream(file).pipe(res);
}

const phone = createPhoneHandler();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const p = url.pathname;
  try {
    if (req.method === "POST" && isPhonePath(p)) {
      if (!req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded")) {
        return send(res, 415, { error: "Expected URL-encoded form data" });
      }
      const form = new URLSearchParams(await readBody(req, 32_768));
      const signature = req.headers["x-twilio-signature"];
      const result = await phone(req.url!, form, typeof signature === "string" ? signature : "");
      if (result.afterResponse) res.once("finish", result.afterResponse);
      res.writeHead(result.status, { "Content-Type": result.status === 200 ? "text/xml; charset=utf-8" : "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(result.body);
    }
    if (p === "/api/health") return send(res, 200, { ok: true });
    if (p === "/api/config" && req.method === "GET") return send(res, 200, { sarvam: sarvam.hasSarvam(), serverVoice: DEMO_TTS || sarvam.hasSarvam(), streaming: streamingOn(), build: BUILD, callbackNumber: publicCallbackNumber(), publicDemo: PUBLIC_DEMO } satisfies AppConfig);
    if (p === "/api/workers" && req.method === "GET") return send(res, 200, db.workers());

    let m = p.match(/^\/api\/khata\/([\w-]+)$/);
    if (m && req.method === "GET") {
      if (!db.worker(m[1])) return send(res, 404, { error: "Unknown worker" });
      return send(res, 200, db.khata(m[1]));
    }

    if (p === "/api/greet" && req.method === "POST") {
      const { workerId, session: raw } = await readJson<{ workerId: string; session?: string }>(req);
      if (!db.worker(workerId)) return send(res, 404, { error: "Unknown worker" });
      const session = sessionOf(raw);
      const reply = dialog.greet(workerId, session);
      const speech = voiced(reply.speak);
      // Get this worker's fixed lines ready in the background, so later replies start at once
      tts.start(dialog.standardLines(workerId).flatMap(tts.sentences), "later");
      return send(res, 200, { reply, audio: null, notice: null, suggestions: dialog.suggestionsFor(db.callState(workerId, session)), speech });
    }

    if (p === "/api/thekedars" && req.method === "POST") {
      const b = await readJson<{ workerId: string; name: string; site?: string; phone?: string }>(req);
      if (!db.worker(b.workerId)) return send(res, 404, { error: "Unknown worker" });
      const name = (b.name ?? "").trim().replace(/\s+/g, " ");
      const site = (b.site ?? "").trim().replace(/\s+/g, " ");
      const phone = (b.phone ?? "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
      if (name.length < 2 || name.length > 40) return send(res, 400, { error: "Naam likhiye (2 se 40 akshar)." });
      if (site.length > 40) return send(res, 400, { error: "Site ka naam chhota likhiye." });
      if (phone && phone.length !== 10) return send(res, 400, { error: "Phone number 10 ank ka hona chahiye." });
      const dup = db.findThekedarByName(b.workerId, name);
      if (dup) return send(res, 409, { error: `${dup.name} ji pehle se khate mein hain.` });
      // Typed in English: get the Devanagari spelling so the Hindi voice says it right
      const [nameHi, siteHi] = await Promise.all([hindiSpelling(name), site ? hindiSpelling(site) : Promise.resolve(null)]);
      const t = db.createThekedar(b.workerId, { name, nameHi: nameHi ?? name, site, siteHi: siteHi ?? site, phone: phone || null });
      console.log(`[thekedar] added for ${b.workerId}: ${t.name} (${t.nameHi}) ${t.site}`);
      tts.start([`आज, ${t.nameHi} जी, ${t.siteHi} साइट।`, `${t.nameHi} जी का फ़ोन नंबर बोलिए।`], "later");
      return send(res, 200, { thekedar: t, khata: db.khata(b.workerId) });
    }

    if (p === "/api/voice" && req.method === "POST") {
      const body = await readJson<VoiceBody>(req);
      return send(res, 200, await handleVoice(body));
    }

    m = p.match(/^\/api\/entries\/([\w-]+)$/);
    if (m && req.method === "PATCH") {
      const body = await readJson<(EntryAmounts & { workerId: string; version: number }) | null>(req, 8192);
      if (!body || typeof body.workerId !== "string" || !Number.isInteger(body.version) || body.version < 0) {
        return send(res, 400, { error: "Entry ki details dobara dekhiye." });
      }
      const { workerId, version, wage, paid, paidType } = body;
      const result = db.reviseEntry(workerId, m[1], version, { wage, paid, paidType }, null);
      if (result === "missing") return send(res, 404, { error: "Pakki entry nahi mili." });
      if (result === "conflict") return send(res, 409, { error: "Entry badal chuki hai. Khata dobara kholiye." });
      if (result === "invalid") return send(res, 400, { error: "Dihadi aur mile paise dobara dekhiye." });
      return send(res, 200, db.khata(workerId));
    }

    m = p.match(/^\/api\/thekedars\/([\w-]+)$/);
    if (m && req.method === "PATCH") {
      const t = db.thekedar(m[1]);
      if (!t) return send(res, 404, { error: "Thekedar nahi mila." });
      const b = await readJson<{ name?: string; site?: string; phone?: string }>(req);
      const name = (b.name ?? t.name).trim().replace(/\s+/g, " ").replace(/\s*(ji|जी)$/i, "");
      const site = (b.site ?? t.site).trim().replace(/\s+/g, " ");
      const phone = (b.phone ?? t.phone ?? "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
      if (name.length < 2 || name.length > 40) return send(res, 400, { error: "Naam likhiye (2 se 40 akshar)." });
      if (site.length > 40) return send(res, 400, { error: "Site ka naam chhota likhiye." });
      if (phone && phone.length !== 10) return send(res, 400, { error: "Phone number 10 ank ka hona chahiye." });
      const dup = db.findThekedarByName(t.workerId, name);
      if (dup && dup.id !== t.id) return send(res, 409, { error: `${dup.name} ji pehle se khate mein hain.` });
      const isDev = (x: string) => /[\u0900-\u097F]/.test(x);
      const [nameHi, siteHi] = await Promise.all([
        name === t.name ? Promise.resolve(t.nameHi) : isDev(name) ? Promise.resolve(name) : hindiSpelling(name),
        site === t.site ? Promise.resolve(t.siteHi) : !site ? Promise.resolve("") : isDev(site) ? Promise.resolve(site) : hindiSpelling(site),
      ]);
      const { normWord } = await import("./hindi.ts");
      db.updateThekedar(t.id, {
        name, nameHi: nameHi ?? name, site, siteHi: siteHi ?? site, phone: phone || null,
        aliases: [...new Set([...t.aliases, normWord(name), normWord(name.split(/\s+/)[0])])].filter((x) => x.length >= 2),
        // a corrected site replaces the old one, so a wrong old name can't match any more
        siteAliases: site === t.site ? t.siteAliases : site ? [normWord(site)] : [],
      });
      console.log(`[thekedar] changed for ${t.workerId}: ${name} (${nameHi ?? name}) site ${site}`);
      const u = db.thekedar(t.id)!;
      tts.start([`आज, ${u.nameHi} जी, ${u.siteHi} साइट।`, `${u.nameHi} जी का फ़ोन नंबर बोलिए।`], "later");
      return send(res, 200, { thekedar: u, khata: db.khata(t.workerId) });
    }

    if (p === "/api/tts" && req.method === "GET") return await handleTts(res, (url.searchParams.get("text") ?? "").slice(0, 600));

    if (p === "/api/reset" && req.method === "POST") {
      db.reset();
      return send(res, 200, { ok: true });
    }

    m = p.match(/^\/api\/audio\/([\w.-]+)$/);
    if (m && req.method === "GET") {
      const file = path.join(db.AUDIO_DIR, m[1]);
      if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return send(res, 404, { error: "Not found" });
      res.writeHead(200, { "Content-Type": MIME[path.extname(file)] ?? "application/octet-stream" });
      return fs.createReadStream(file).pipe(res);
    }

    if (p.startsWith("/api/")) return send(res, 404, { error: "Not found" });
    return serveStatic(req, res, p);
  } catch (e) {
    const err = e as Error & { status?: number };
    console.error("[error]", err.message);
    return send(res, err.status ?? 500, { error: err.message });
  }
});

// With a key, voice every worker's fixed lines in the background, so even the first call starts at once
if (sarvam.hasSarvam()) for (const w of db.workers()) tts.start(dialog.standardLines(w.id).flatMap(tts.sentences), "later");

attachListen(server, keyterms);

server.listen(PORT, "0.0.0.0", () => {
  console.log(`HelloPay running on http://localhost:${PORT}`);
  console.log(sarvam.hasSarvam() ? "Sarvam key found: Sarvam speech-to-text, voice and LLM fallback are on." : "No SARVAM_API_KEY: using browser speech and the rules parser. Everything still works.");
});
