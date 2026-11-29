// Checks the Sarvam key end to end without a microphone:
// speaks the demo line with Sarvam's voice, sends that audio back to Sarvam
// speech-to-text, runs our parser on the transcript, then tries the LLM fallback.
// npm run check:sarvam

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

try {
  for (const line of fs.readFileSync(path.resolve(".env"), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch { /* no .env */ }
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hellopay-sarvam-"));

const sarvam = await import("./sarvam.ts");
const db = await import("./db.ts");
const { parse } = await import("./parse.ts");

if (!sarvam.hasSarvam()) {
  console.log("No SARVAM_API_KEY in .env. Add it and run this again.");
  process.exit(1);
}
db.load();
const ths = db.thekedarsOf("ramesh");
const timed = async <T>(label: string, fn: () => Promise<T>): Promise<T | null> => {
  const t0 = Date.now();
  try {
    const out = await fn();
    console.log(`  ok    ${label} (${Date.now() - t0} ms)`);
    return out;
  } catch (e) {
    console.log(`  FAIL  ${label} (${Date.now() - t0} ms): ${(e as Error).message}`);
    return null;
  }
};

const line = "आज शर्मा ठेकेदार की घरौंडा वाली साइट पे काम किया, साढ़े छह सौ दिहाड़ी थी, तीन सौ मिले।";
console.log(`\nSpeaking: ${line}`);
const voice = await timed("text-to-speech", () => sarvam.tts(line));
let failed = !voice;
if (voice) {
  const ext = voice.mime === "audio/mpeg" ? "mp3" : "wav";
  const file = path.join(process.env.DATA_DIR!, `check.${ext}`);
  fs.writeFileSync(file, Buffer.from(voice.audio, "base64"));
  console.log(`        voice: ${voice.mime}, saved to ${file}`);
  const keyterms = ["Sharma", "शर्मा", "Gharaunda", "घरौंडा", "Verma", "वर्मा", "Indri", "इंद्री", "दिहाड़ी", "ठेकेदार"];
  const text = await timed("speech-to-text on that audio", () => sarvam.stt(Buffer.from(voice.audio, "base64"), voice.mime, keyterms));
  if (text !== null) {
    console.log(`        heard: ${text}`);
    const p = parse(text, ths);
    const good = p.intent === "log" && p.thekedarId === "ramesh_sharma" && p.wage === 650 && p.paid === 300;
    console.log(`  ${good ? "ok  " : "FAIL"}  parser on Sarvam's transcript: intent=${p.intent}, thekedar=${p.thekedarId}, wage=${p.wage}, paid=${p.paid} (want 650 and 300)`);
    failed ||= !good;
  } else failed = true;
}

const tricky = "Sharma ji wali site pe aaj bhi gaya tha, rate wahi chhe sau, haath mein kuch nahi aaya";
console.log(`\nLLM fallback on: ${tricky}`);
const llm = await timed("LLM extraction", () => sarvam.llmExtract(tricky, ths));
if (llm) console.log(`        got: ${JSON.stringify(llm)}`);
else failed = true;

fs.rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
console.log(failed ? "\nSome Sarvam checks failed. The app still works, it falls back to the browser.\n" : "\nSarvam works end to end.\n");
process.exit(failed ? 1 : 0);
