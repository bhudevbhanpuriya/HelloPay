// HTTP server: the API plus the built React app, on one port, with no dependencies.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AppConfig, VoiceResponse } from "../shared/types.ts";
import * as db from "./db.ts";
import * as dialog from "./dialog.ts";
import * as sarvam from "./sarvam.ts";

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
const here = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = process.env.CLIENT_DIR || path.join(here, "client");

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json", ".webm": "audio/webm", ".m4a": "audio/mp4",
  ".ogg": "audio/ogg", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".woff2": "font/woff2",
};

function send(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readJson<T>(req: http.IncomingMessage, limit = 15 * 1024 * 1024): Promise<T> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > limit) throw new Error("Request too large");
    chunks.push(c as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as T;
}

function keyterms(workerId: string): string[] {
  const ths = db.thekedarsOf(workerId);
  const terms = new Set<string>();
  for (const t of ths) [t.name, t.nameHi, t.site, t.siteHi].forEach((x) => x && terms.add(x));
  ["ठेकेदार", "दिहाड़ी", "खर्ची", "एडवांस", "साइट", "बाकी", "thekedar", "dihadi", "kharchi", "advance", "site"].forEach((x) => terms.add(x));
  return [...terms].filter((x) => x.length <= 64).slice(0, 50);
}

/** Text to speech if Sarvam is on. null means "let the browser speak it". */
async function speak(text: string): Promise<{ audio: string | null; notice: string | null }> {
  if (!sarvam.hasSarvam()) return { audio: null, notice: null };
  try {
    const t = await sarvam.tts(text);
    return { audio: `data:${t.mime};base64,${t.audio}`, notice: null };
  } catch (e) {
    console.warn("[tts]", (e as Error).message);
    return { audio: null, notice: "Sarvam voice unavailable, using the browser's voice." };
  }
}

interface VoiceBody { workerId: string; text?: string; audio?: string; mime?: string; source?: "browser" | "typed" }

async function handleVoice(body: VoiceBody): Promise<VoiceResponse> {
  const w = db.worker(body.workerId);
  if (!w) throw Object.assign(new Error("Unknown worker"), { status: 404 });
  let transcript = (body.text ?? "").trim();
  let sttSource: VoiceResponse["sttSource"] = body.source ?? (transcript ? "typed" : "none");
  let audioUrl: string | null = null;
  let notice: string | null = null;

  if (body.audio) {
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
        transcript = buf.length > 1000 ? await sarvam.stt(buf, mime, keyterms(w.id)) : "";
        sttSource = "sarvam";
      } catch (e) {
        console.warn("[stt]", (e as Error).message);
        const status = e instanceof sarvam.SarvamError ? e.status : 0;
        notice = status === 402 ? "Sarvam credits are used up. Switched to browser speech."
          : status === 403 || status === 401 ? "Sarvam key was rejected. Switched to browser speech."
          : "Sarvam speech-to-text failed. Switched to browser speech.";
        const reply = { speak: "माफ़ कीजिए, फिर से बोलिए।", show: "Maaf kijiye, phir se boliye." };
        return { transcript: "", sttSource: "none", reply, audio: null, khata: db.khata(w.id), keypad: false, openShikayat: null, state: db.callState(w.id).state, notice };
      }
    }
  }

  const llm = sarvam.hasSarvam() ? sarvam.llmExtract : undefined;
  const result = await dialog.turn(w.id, transcript, audioUrl, llm);
  const voice = await speak(result.reply.speak);
  return {
    transcript, sttSource, reply: result.reply, audio: voice.audio, khata: db.khata(w.id),
    keypad: result.keypad, openShikayat: result.openShikayat, state: result.state, notice: notice ?? voice.notice,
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const p = url.pathname;
  try {
    if (p === "/api/health") return send(res, 200, { ok: true });
    if (p === "/api/config" && req.method === "GET") return send(res, 200, { sarvam: sarvam.hasSarvam() } satisfies AppConfig);
    if (p === "/api/workers" && req.method === "GET") return send(res, 200, db.workers());

    let m = p.match(/^\/api\/khata\/([\w-]+)$/);
    if (m && req.method === "GET") {
      if (!db.worker(m[1])) return send(res, 404, { error: "Unknown worker" });
      return send(res, 200, db.khata(m[1]));
    }

    if (p === "/api/greet" && req.method === "POST") {
      const { workerId } = await readJson<{ workerId: string }>(req);
      if (!db.worker(workerId)) return send(res, 404, { error: "Unknown worker" });
      const reply = dialog.greet(workerId);
      const voice = await speak(reply.speak);
      return send(res, 200, { reply, audio: voice.audio, notice: voice.notice });
    }

    if (p === "/api/voice" && req.method === "POST") {
      const body = await readJson<VoiceBody>(req);
      return send(res, 200, await handleVoice(body));
    }

    if (p === "/api/reset" && req.method === "POST") {
      db.reset();
      return send(res, 200, { ok: true });
    }

    m = p.match(/^\/api\/audio\/([\w.-]+)$/);
    if (m && req.method === "GET") {
      const file = path.join(db.AUDIO_DIR, m[1]);
      if (!fs.existsSync(file)) return send(res, 404, { error: "Not found" });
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

server.listen(PORT, "0.0.0.0", () => {
  console.log(`HelloPay running on http://localhost:${PORT}`);
  console.log(sarvam.hasSarvam() ? "Sarvam key found: Sarvam speech-to-text, voice and LLM fallback are on." : "No SARVAM_API_KEY: using browser speech and the rules parser. Everything still works.");
});
