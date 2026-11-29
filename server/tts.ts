// Sarvam's voice for replies, one sentence at a time.
// A reply is split into sentences that are voiced in parallel as soon as the reply
// is known, and the browser plays them back to back. Fixed lines ("सही है?",
// "पक्का हो गया।") are voiced ahead of time and kept on disk, so most replies
// start at once. Live requests always go before the ones prepared in advance.

import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { DATA_DIR } from "./db.ts";
import * as sarvam from "./sarvam.ts";

export interface Voice { buf: Buffer; mime: string }

const DIR = path.join(DATA_DIR, "tts");
const memory = new Map<string, Promise<Voice>>();
const MAX_MEMORY = 600;
const runFile = promisify(execFile);
// Two lanes: replies the worker is waiting for, and lines prepared in the background.
const lanes = {
  now: { limit: 4, running: 0, waiting: [] as (() => void)[] },
  later: { limit: 2, running: 0, waiting: [] as (() => void)[] },
};
// Background lines not started yet, so a live request can pull one into the fast lane
const queuedLater = new Map<string, () => void>();

/** "आज, शर्मा जी, घरौंडा साइट। दिहाड़ी छह सौ, मिले तीन सौ। सही है?" -> three sentences. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/(?<=[।?!])\s+/)) {
    const s = part.trim();
    if (!s) continue;
    if (out.length && s.replace(/[।?!.,\s]/g, "").length < 3) out[out.length - 1] += " " + s; // glue tiny bits on
    else out.push(s);
  }
  return out;
}

async function slot<T>(text: string, priority: "now" | "later", fn: () => Promise<T>): Promise<T> {
  let lane = lanes[priority];
  if (lane.running >= lane.limit) {
    await new Promise<void>((go) => {
      lane.waiting.push(go);
      if (priority === "later") {
        // If someone needs this line right now, move it to the fast lane
        queuedLater.set(text, () => {
          const i = lanes.later.waiting.indexOf(go);
          if (i < 0) return;
          lanes.later.waiting.splice(i, 1);
          lane = lanes.now;
          if (lane.running < lane.limit) go();
          else lane.waiting.unshift(go);
        });
      }
    });
    queuedLater.delete(text);
  }
  lane.running++;
  try {
    return await fn();
  } finally {
    lane.running--;
    lane.waiting.shift()?.();
  }
}

const fileFor = (text: string) => path.join(DIR, crypto.createHash("sha1").update(text).digest("hex"));

/** The voice for one sentence: from memory, from disk, or from Sarvam (never twice at once). */
export function voice(text: string, priority: "now" | "later" = "now"): Promise<Voice> {
  const known = memory.get(text);
  if (known) {
    if (priority === "now") queuedLater.get(text)?.(); // waiting in the background lane: hurry it
    return known;
  }
  const job = (async (): Promise<Voice> => {
    const base = fileFor(text);
    for (const [ext, mime] of [["mp3", "audio/mpeg"], ["wav", "audio/wav"]] as const) {
      try { return { buf: await fs.promises.readFile(`${base}.${ext}`), mime }; } catch { /* not on disk */ }
    }
    const t0 = Date.now();
    const v = await slot(text, priority, () => sarvam.tts(text));
    const out = { buf: Buffer.from(v.audio, "base64"), mime: v.mime };
    console.log(`[tts] ${priority === "now" ? "voiced" : "prepared"} in ${Date.now() - t0} ms: ${text.slice(0, 48)}`);
    fs.promises.mkdir(DIR, { recursive: true })
      .then(() => fs.promises.writeFile(`${base}.${v.mime === "audio/mpeg" ? "mp3" : "wav"}`, out.buf))
      .catch(() => {});
    return out;
  })();
  memory.set(text, job);
  job.catch(() => memory.delete(text)); // a failure can be retried
  if (memory.size > MAX_MEMORY) memory.delete(memory.keys().next().value!);
  return job;
}

/** Start voicing these sentences now, without waiting. */
export function start(texts: string[], priority: "now" | "later" = "now") {
  if (!sarvam.hasSarvam()) return;
  for (const t of texts) voice(t, priority).catch((e) => console.warn("[tts]", (e as Error).message));
}

/** Synthesize demo replies locally without using an API key or writing files. */
export async function demoVoice(text: string): Promise<Voice> {
  if (lanes.now.waiting.length >= 16) throw new Error("Demo voice queue is full");
  return slot(text, "now", async () => {
    const { stdout } = await runFile("espeak-ng", ["-v", "hi", "--stdout", "--", text], {
      encoding: "buffer", timeout: 5000, maxBuffer: 4 * 1024 * 1024,
    });
    // eSpeak writes placeholder sizes when streaming to stdout. The browser gets a complete WAV.
    const waveHeaderSize = 44;
    if (stdout.length <= waveHeaderSize || stdout.toString("ascii", 36, 40) !== "data") {
      throw new Error("Demo voice returned invalid audio");
    }
    stdout.writeUInt32LE(stdout.length - 8, 4);
    stdout.writeUInt32LE(stdout.length - waveHeaderSize, 40);
    return { buf: stdout, mime: "audio/wav" };
  });
}
