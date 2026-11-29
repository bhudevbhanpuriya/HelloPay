// Live listening: the browser streams 16 kHz PCM over a WebSocket to /api/listen,
// and we relay it to Sarvam's realtime speech-to-text (the key never reaches the
// browser). Sarvam sends words back while he is still talking, and its own speech
// detector says when he has finished, usually under a second after he stops.
//
// Browser -> us:  binary frames of 16-bit PCM
// Us -> browser:  {"type":"ready" | "speech_start" | "speech_end" | "partial" | "final" | "error", text?}

import type http from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import * as sarvam from "./sarvam.ts";

const RT_URL = "wss://api.sarvam.ai/speech-to-text-realtime/ws";

export function streamingOn() {
  return sarvam.hasSarvam() && process.env.STREAMING !== "off";
}

export function attachListen(server: http.Server, keytermsFor: (workerId: string) => string[]) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== "/api/listen" || !streamingOn()) { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (client) => relay(client, url, keytermsFor));
  });
}

function relay(client: WebSocket, url: URL, keytermsFor: (workerId: string) => string[]) {
  const worker = (url.searchParams.get("worker") ?? "").replace(/[^\w-]/g, "").slice(0, 40);
  const silence = Math.min(3000, Math.max(300, Number(url.searchParams.get("silence")) || 1000));
  const qs = new URLSearchParams({
    language_code: "hi-IN", model: "saaras:v4", stream_type: "fast", mode: "codemix", endpointing: "vad",
    encoding: "linear16", sample_rate: "16000", silence_duration_ms: String(silence), min_speech_duration_ms: "250",
    keyterms: JSON.stringify(keytermsFor(worker)),
  });
  const t0 = Date.now();
  const up = new WebSocket(`${RT_URL}?${qs}`, { headers: { "api-subscription-key": sarvam.sarvamKey() } });
  const waiting: Buffer[] = [];
  let open = false;
  let speechEndAt = 0;
  let finals = 0;

  const toClient = (m: object) => { if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(m)); };
  const audio = (b: Buffer) => up.send(JSON.stringify({ event: "audio_input", audio: b.toString("base64") }));
  const closeBoth = () => {
    if (up.readyState === WebSocket.OPEN) { try { up.send(JSON.stringify({ event: "end" })); } catch { /* closing */ } setTimeout(() => up.terminate(), 1500); }
    else if (up.readyState === WebSocket.CONNECTING) up.terminate();
    if (client.readyState === WebSocket.OPEN) client.close();
  };

  up.on("open", () => {
    open = true;
    for (const b of waiting.splice(0)) audio(b);
  });
  up.on("message", (raw) => {
    let m: { event?: string; type?: string; text?: string; message?: string; code?: string; is_fatal?: boolean; audio_duration_s?: number };
    try { m = JSON.parse(raw.toString()); } catch { return; }
    switch (m.event ?? m.type) {
      case "session.begin": toClient({ type: "ready", ms: Date.now() - t0 }); break;
      case "vad.speech_start": toClient({ type: "speech_start" }); break;
      case "vad.speech_end": speechEndAt = Date.now(); toClient({ type: "speech_end" }); break;
      case "transcript.partial": toClient({ type: "partial", text: m.text ?? "" }); break;
      case "transcript.final":
        finals++;
        if (speechEndAt) console.log(`[listen] ${worker}: final ${Date.now() - speechEndAt} ms after Sarvam heard him stop: ${JSON.stringify((m.text ?? "").slice(0, 60))}`);
        toClient({ type: "final", text: m.text ?? "" });
        break;
      case "error":
        console.warn(`[listen] Sarvam error ${m.code}: ${m.message}`);
        if (m.is_fatal) { toClient({ type: "error", message: m.message ?? "Sarvam error" }); closeBoth(); }
        break;
      case "session.end": console.log(`[listen] ${worker}: session over, ${finals} turn(s), ${m.audio_duration_s ?? "?"} s billed`); break;
    }
  });
  up.on("unexpected-response", (_req, res) => { console.warn(`[listen] Sarvam refused: HTTP ${res.statusCode}`); toClient({ type: "error", message: `Sarvam HTTP ${res.statusCode}` }); closeBoth(); });
  up.on("error", (e) => { console.warn(`[listen] ${e.message}`); toClient({ type: "error", message: e.message }); closeBoth(); });
  up.on("close", (code) => { if (code !== 1000 && code !== 1005) toClient({ type: "error", message: `Sarvam closed (${code})` }); if (client.readyState === WebSocket.OPEN) client.close(); });

  client.on("message", (data, isBinary) => {
    if (!isBinary) return; // text frames are only keepalives
    const b = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
    if (open) audio(b);
    else if (waiting.length < 300) waiting.push(b); // up to 30 s while Sarvam connects
  });
  client.on("close", closeBoth);
  client.on("error", closeBoth);
}
