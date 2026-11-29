// Browser-side voice for HelloPay.
// - one AudioContext for the page: plays replies and meters the mic
// - mic: opened once and shared, so switching worker never reopens it
// - Endpointer: decides when the worker has started and stopped talking
// - BrowserListener: free Hindi speech recognition (Chrome, Edge)
// - Recorder: raw audio for Sarvam
// - speak(): plays a reply sentence by sentence with no gaps (Web Audio),
//   falls back to the browser's Hindi voice, and reports what happened.

/* eslint-disable @typescript-eslint/no-explicit-any */
const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
export const browserSttSupported = !!SR;
export const recorderSupported = typeof window.MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

// A small event log for debugging in the browser console: window.__voiceLog
const vlog: { t: number; ev: string; info?: string }[] = ((window as any).__voiceLog ??= []);
export function logVoice(ev: string, info?: string) {
  vlog.push({ t: Math.round(performance.now()), ev, info });
  if (vlog.length > 200) vlog.shift();
}

// ---------------------------------------------------------------- the page's audio

let ctxRef: AudioContext | null = null;
let primed = false;

export function audioCtx(): AudioContext | null {
  if (!ctxRef) {
    try { ctxRef = new AudioContext(); } catch { return null; }
  }
  return ctxRef;
}

/** Call inside every tap or click: lets replies play later without the browser blocking them. */
export function unlockAudio() {
  const c = audioCtx();
  if (!c) return;
  if (c.state !== "running") void c.resume().catch(() => {});
  if (!primed) {
    primed = true;
    try { // a silent sample inside the tap (needed on iPhone)
      const s = c.createBufferSource();
      s.buffer = c.createBuffer(1, 1, c.sampleRate);
      s.connect(c.destination);
      s.start();
    } catch { primed = false; }
  }
}

// ---------------------------------------------------------------- mic (one per page)

class SharedMic {
  stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private buf: Float32Array<ArrayBuffer> | null = null;
  private opening: Promise<void> | null = null;
  private closeTimer: number | null = null;
  private zeroSince = 0;

  private live() {
    return !!this.stream && this.stream.getAudioTracks().some((t) => t.readyState === "live");
  }

  /** Open the mic if it isn't open. Cheap to call again. */
  async ensure() {
    if (this.closeTimer) { clearTimeout(this.closeTimer); this.closeTimer = null; }
    if (this.live()) return;
    this.opening ??= this.open().finally(() => { this.opening = null; });
    return this.opening;
  }

  private async open() {
    this.shutdown();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    this.stream = stream;
    stream.getAudioTracks().forEach((t) => t.addEventListener("ended", () => { if (this.stream === stream) this.shutdown(); }));
    logVoice("mic:open");
    const c = audioCtx();
    if (!c) return;
    try {
      if (c.state !== "running") await c.resume().catch(() => {});
      this.source = c.createMediaStreamSource(stream);
      // Keep only the speech band, so fan hum and hiss count less
      const hp = c.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 120;
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 4000;
      this.analyser = c.createAnalyser();
      this.analyser.fftSize = 1024;
      this.source.connect(hp);
      hp.connect(lp);
      lp.connect(this.analyser);
      this.buf = new Float32Array(this.analyser.fftSize);
    } catch {
      this.analyser = null; // no meter: we fall back to recording length
    }
  }

  get ready() { return this.live(); }
  get metered() { return !!this.analyser; }

  /** Feed the mic into another audio node (the live listener). */
  connect(node: AudioNode) { this.source?.connect(node); }
  disconnect(node: AudioNode) { try { this.source?.disconnect(node); } catch { /* not connected */ } }

  /** Loudness right now (RMS, 0..1), or null if there is no meter. */
  level(): number | null {
    if (!this.analyser || !this.buf) return null;
    this.analyser.getFloatTimeDomainData(this.buf);
    let s = 0;
    for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(s / this.buf.length);
    // A working mic is never perfectly silent. Exact zero for a while means the
    // audio engine is paused: wake it up.
    if (rms === 0) {
      if (!this.zeroSince) this.zeroSince = performance.now();
      else if (performance.now() - this.zeroSince > 1000) { this.zeroSince = performance.now(); void ctxRef?.resume().catch(() => {}); }
    } else this.zeroSince = 0;
    return rms;
  }

  /** Close after a while unless a new call needs it (switching worker keeps the same mic). */
  release(afterMs = 20000) {
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.closeTimer = window.setTimeout(() => this.shutdown(), afterMs);
  }

  shutdown() {
    if (this.closeTimer) { clearTimeout(this.closeTimer); this.closeTimer = null; }
    try { this.source?.disconnect(); } catch { /* already */ }
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.stream) logVoice("mic:close");
    this.stream = null;
    this.source = null;
    this.analyser = null;
  }
}
export const mic = new SharedMic();
(window as any).__hpMic = mic; // for debugging in the console: __hpMic.level()

// ---------------------------------------------------------------- endpointing

export const NO_SPEECH_MS = 7000;
const MIN_SPEECH_MS = 250;

/**
 * Fed the mic level every ~50 ms. Speech = clearly above the room's own noise.
 * The turn ends after `silenceMs` of quiet following real speech (a bit longer if
 * he said only a word or two). Once he has spoken, the bar never sits higher than
 * a third of his own loudness, so a long sentence is never cut in the middle.
 */
export class Endpointer {
  private env = 0;
  private win: number[] = [];
  private peak = 0;
  private last: number;
  private lastVoice: number;
  private startedAt: number;
  speechMs = 0;
  maxLevel = 0;
  spoke = false;

  constructor(private silenceMs: number, private noise: number, now: number) {
    this.startedAt = now;
    this.lastVoice = now;
    this.last = now;
  }

  restart(now: number) {
    this.startedAt = now;
    this.lastVoice = now;
  }

  push(level: number, now: number) {
    const dt = Math.min(200, Math.max(0, now - this.last));
    this.last = now;
    this.maxLevel = Math.max(this.maxLevel, level);
    this.env = level > this.env ? level : this.env * 0.8 + level * 0.2;
    this.win.push(this.env);
    if (this.win.length > 30) this.win.shift();
    const winMin = Math.min(...this.win);
    const floor = this.win.length >= 30 ? winMin : Math.min(this.noise, winMin);
    // Relative to the room's own noise, with a low floor so a quiet mic still counts
    let threshold = Math.max(0.0012, floor * 3.5);
    if (this.spoke) threshold = Math.min(threshold, Math.max(0.0012, this.peak * 0.3));
    if (level > threshold) {
      this.speechMs += dt;
      this.peak = Math.max(this.peak, level);
    }
    if (this.env > threshold) this.lastVoice = now;
    if (this.speechMs >= MIN_SPEECH_MS) this.spoke = true;
    const wait = this.speechMs < 800 ? this.silenceMs * 1.35 : this.silenceMs;
    return {
      level: Math.min(1, this.env / Math.max(0.008, threshold * 4)),
      done: this.spoke && now - this.lastVoice >= wait,
      noSpeech: !this.spoke && now - this.startedAt >= NO_SPEECH_MS,
    };
  }
}

// ---------------------------------------------------------------- browser speech recognition

let activeRec: BrowserListener | null = null;

/** Chrome/Edge speech recognition in hi-IN. One at a time per page. */
export class BrowserListener {
  private rec: any = null;
  private finalText = "";
  private interim = "";
  private done: ((t: string) => void) | null = null;
  error: string | null = null;

  /** onEnded fires if the browser stops by itself while we are still listening. */
  start(onUpdate: (text: string) => void, onEnded?: () => void) {
    if (activeRec && activeRec !== this) activeRec.abort();
    activeRec = this;
    this.finalText = "";
    this.interim = "";
    this.error = null;
    const rec = new SR();
    rec.lang = "hi-IN";
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e: any) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) this.finalText += t + " ";
        else interim += t;
      }
      this.interim = interim;
      onUpdate((this.finalText + interim).trim());
    };
    rec.onerror = (e: any) => {
      if (e.error !== "no-speech" && e.error !== "aborted") this.error = e.error;
      logVoice("recognition:error", e.error);
    };
    rec.onend = () => {
      if (activeRec === this) activeRec = null;
      if (this.done) {
        this.done(this.result());
        this.done = null;
      } else onEnded?.();
    };
    this.rec = rec;
    rec.start();
  }

  private result() {
    return this.finalText.trim() || this.interim.trim();
  }

  stop(): Promise<string> {
    return new Promise((resolve) => {
      if (!this.rec) return resolve("");
      const timer = setTimeout(() => { this.done = null; resolve(this.result()); }, 2500);
      this.done = (t) => { clearTimeout(timer); resolve(t); };
      try { this.rec.stop(); } catch { clearTimeout(timer); resolve(this.result()); }
    });
  }

  abort() {
    this.done = null;
    try { this.rec?.abort(); } catch { /* already stopped */ }
    if (activeRec === this) activeRec = null;
  }
}

// ---------------------------------------------------------------- live listening (Sarvam realtime)

// Turns the mic into 16 kHz 16-bit mono, 100 ms at a time, which is what Sarvam's realtime STT takes.
const PCM_WORKLET = `
class Pcm16k extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / 16000; this.phase = 0; this.acc = 0; this.cnt = 0; this.buf = new Int16Array(1600); this.n = 0; }
  process(inputs) {
    const x = inputs[0] && inputs[0][0];
    if (!x) return true;
    for (let i = 0; i < x.length; i++) {
      this.acc += x[i]; this.cnt++; this.phase += 1;
      if (this.phase >= this.step) {
        this.phase -= this.step;
        const v = this.acc / this.cnt; this.acc = 0; this.cnt = 0;
        this.buf[this.n++] = v <= -1 ? -32768 : v >= 1 ? 32767 : Math.round(v * 32767);
        if (this.n === this.buf.length) { this.port.postMessage(this.buf.buffer.slice(0)); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor("hp-pcm16k", Pcm16k);
`;
let workletLoaded: Promise<void> | null = null;
function loadWorklet(c: AudioContext) {
  workletLoaded ??= c.audioWorklet.addModule(URL.createObjectURL(new Blob([PCM_WORKLET], { type: "text/javascript" })));
  return workletLoaded;
}

interface LiveEvents { partial: (text: string) => void; final: (text: string) => void; fail: (why: string) => void }

/**
 * Streams the mic to our server (/api/listen), which relays it to Sarvam's realtime
 * speech-to-text. Words come back while he is still talking, and Sarvam's own
 * speech detector sends the final words under a second after he stops.
 */
export class LiveListener {
  private ws: WebSocket | null = null;
  private node: AudioWorkletNode | null = null;
  private sink: GainNode | null = null;
  private queue: ArrayBuffer[] = [];
  partial = "";
  final: string | null = null;
  heard = false; // Sarvam detected speech
  failed: string | null = null;
  private lastPartialAt = 0;
  private stopped = false;

  constructor(private on: LiveEvents) {}

  async start(workerId: string, silenceMs: number) {
    const c = audioCtx();
    if (!c || !mic.ready) throw new Error("mic not ready");
    await loadWorklet(c);
    if (this.stopped) return;
    this.node = new AudioWorkletNode(c, "hp-pcm16k");
    this.sink = c.createGain();
    this.sink.gain.value = 0; // keeps the node running, makes no sound
    mic.connect(this.node);
    this.node.connect(this.sink);
    this.sink.connect(c.destination);
    this.node.port.onmessage = (e) => {
      const b = e.data as ArrayBuffer;
      if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(b);
      else if (this.queue.length < 300) this.queue.push(b); // nothing he says is lost while we connect
    };
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/listen?worker=${encodeURIComponent(workerId)}&silence=${silenceMs}`);
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    ws.onopen = () => { for (const b of this.queue.splice(0)) ws.send(b); logVoice("live:open"); };
    ws.onmessage = (e) => {
      let m: { type?: string; text?: string; message?: string };
      try { m = JSON.parse(String(e.data)); } catch { return; }
      if (m.type === "speech_start") { this.heard = true; logVoice("live:speech"); }
      else if (m.type === "partial" && m.text) { this.heard = true; this.partial = m.text; this.lastPartialAt = performance.now(); this.on.partial(m.text); }
      else if (m.type === "final") {
        const t = (m.text ?? "").trim();
        if (t && this.final === null) { this.final = t; logVoice("live:final"); this.on.final(t); }
      } else if (m.type === "error") this.fail(m.message ?? "error");
    };
    ws.onerror = () => this.fail("connection");
    ws.onclose = () => { if (!this.stopped && this.final === null) this.fail("closed"); };
  }

  /** How long since the last new words arrived (he may still be talking if this is short). */
  get quietFor() { return this.lastPartialAt ? performance.now() - this.lastPartialAt : Infinity; }

  private fail(why: string) {
    if (this.failed || this.stopped) return;
    this.failed = why;
    logVoice("live:failed", why);
    this.on.fail(why);
  }

  /** The best words so far: Sarvam's final if it came, else the newest live words once they settle. */
  async words(maxWaitMs = 900): Promise<string> {
    const t0 = performance.now();
    while (performance.now() - t0 < maxWaitMs && !this.failed) {
      if (this.final) return this.final;
      if (this.partial && performance.now() - this.lastPartialAt > 450) return this.partial;
      await new Promise((r) => setTimeout(r, 60));
    }
    return this.final ?? this.partial;
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    if (this.node) {
      mic.disconnect(this.node);
      this.node.port.onmessage = null;
      try { this.node.disconnect(); this.sink?.disconnect(); } catch { /* gone */ }
    }
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) this.ws.close();
    this.ws = null;
    this.node = null;
  }
}

// ---------------------------------------------------------------- recorder (Sarvam)

export class Recorder {
  private mr: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  constructor(private stream: MediaStream) {}

  start() {
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
    this.mr = new MediaRecorder(this.stream, type ? { mimeType: type } : undefined);
    this.chunks = [];
    this.mr.ondataavailable = (e) => { if (e.data.size > 0) this.chunks.push(e.data); };
    this.mr.start(250);
  }

  /** Waits for the last chunk after stop(), so the blob is never just a header. */
  stop(): Promise<{ blob: Blob; mime: string }> {
    return new Promise((resolve) => {
      const mr = this.mr;
      if (!mr || mr.state === "inactive") return resolve({ blob: new Blob(), mime: "audio/webm" });
      mr.onstop = () => resolve({ blob: new Blob(this.chunks, { type: mr.mimeType || "audio/webm" }), mime: mr.mimeType || "audio/webm" });
      mr.stop();
    });
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(",")[1] ?? "");
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

// ---------------------------------------------------------------- speaking

export type SpeakResult = "played" | "stopped" | "blocked" | "failed";
export interface Part { text: string; url: string | null }

let generation = 0; // bumps on every speak/stop, so a stopped reply never starts late
let sources: AudioBufferSourceNode[] = [];
let settleCurrent: (() => void) | null = null;
let hindiVoice: SpeechSynthesisVoice | null | undefined;
const speakingListeners = new Set<(on: boolean) => void>();
const setSpeaking = (on: boolean) => speakingListeners.forEach((f) => f(on));

/** Subscribe to "HelloPay is talking" on/off. Returns an unsubscribe function. */
export function onSpeakingChange(f: (on: boolean) => void) {
  speakingListeners.add(f);
  return () => { speakingListeners.delete(f); };
}

const decoded = new Map<string, Promise<AudioBuffer>>();

function load(url: string): Promise<AudioBuffer> {
  let job = decoded.get(url);
  if (!job) {
    job = fetch(url)
      .then((r) => { if (!r.ok) throw new Error(`voice ${r.status}`); return r.arrayBuffer(); })
      .then((b) => audioCtx()!.decodeAudioData(b));
    decoded.set(url, job);
    job.catch(() => decoded.delete(url));
    if (decoded.size > 150) decoded.delete(decoded.keys().next().value!);
  }
  return job;
}

/** Start fetching a reply's sentences the moment the reply arrives. */
export function preload(parts: Part[]) {
  if (!audioCtx()) return;
  for (const p of parts) if (p.url) load(p.url).catch(() => {});
}

function findHindiVoice(): Promise<SpeechSynthesisVoice | null> {
  if (hindiVoice !== undefined) return Promise.resolve(hindiVoice);
  if (!("speechSynthesis" in window)) return Promise.resolve(null);
  const pick = () => speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").toLowerCase().startsWith("hi")) ?? null;
  const now = pick();
  if (now) return Promise.resolve((hindiVoice = now));
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve((hindiVoice = pick())), 1500);
    speechSynthesis.addEventListener("voiceschanged", () => { const v = pick(); if (v) { clearTimeout(t); resolve((hindiVoice = v)); } }, { once: true });
  });
}

export async function hasHindiVoice() {
  return !!(await findHindiVoice());
}

function speakBrowser(text: string, mine: number, onStart: () => void): Promise<SpeakResult> {
  return new Promise((resolve) => {
    if (!text.trim() || !("speechSynthesis" in window)) return resolve("failed");
    void findHindiVoice().then((voice) => {
      if (mine !== generation) return resolve("stopped");
      if (!voice) { logVoice("browser-voice:none"); return resolve("failed"); } // an English voice can't read Devanagari
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = 0.95;
      let started = false;
      let settled = false;
      const finish = (r: SpeakResult) => {
        if (settled) return;
        settled = true;
        if (settleCurrent === stop) settleCurrent = null;
        setSpeaking(false);
        logVoice(`browser-voice:${r}`);
        resolve(r);
      };
      const stop = () => finish("stopped");
      settleCurrent = stop;
      u.onstart = () => { started = true; setSpeaking(true); onStart(); };
      u.onend = () => finish(mine === generation ? "played" : "stopped");
      u.onerror = (e) => finish(e.error === "interrupted" || e.error === "canceled" ? "stopped" : e.error === "not-allowed" ? "blocked" : "failed");
      // Chrome drops speak() called right after cancel(), so wait a moment
      setTimeout(() => { if (mine === generation) speechSynthesis.speak(u); else finish("stopped"); }, 80);
      setTimeout(() => { if (!started && mine === generation) { speechSynthesis.cancel(); finish("failed"); } }, 5000);
    });
  });
}

/**
 * Speaks a reply. With URLs (Sarvam's voice, one per sentence) the sentences are
 * fetched together and played back to back with a short breath between them. If a
 * sentence can't be fetched, the browser's Hindi voice reads the rest. onStart fires
 * when sound actually begins, so the text can appear with the voice.
 */
export async function speak(parts: Part[], onStart?: () => void): Promise<SpeakResult> {
  stopSpeaking();
  const mine = ++generation;
  let started = false;
  const begin = () => {
    if (started || mine !== generation) return;
    started = true;
    setSpeaking(true);
    logVoice("voice:start");
    onStart?.();
  };
  const c = audioCtx();
  let i = 0;
  if (c && parts.length && parts.every((p) => p.url)) {
    if (c.state !== "running") await c.resume().catch(() => {});
    if (mine !== generation) return "stopped";
    if (c.state !== "running") { logVoice("voice:blocked"); return "blocked"; }
    const t0 = performance.now();
    const jobs = parts.map((p) => load(p.url!));
    let at = 0;
    let last: AudioBufferSourceNode | null = null;
    for (; i < parts.length; i++) {
      let buf: AudioBuffer;
      try { buf = await jobs[i]; } catch { logVoice("voice:sentence-failed", String(i)); break; }
      if (mine !== generation) return "stopped";
      const now = c.currentTime;
      if (i === 0) logVoice("voice:ready", `${Math.round(performance.now() - t0)}ms`);
      else if (now > at + 0.03) logVoice("voice:gap", `${Math.round((now - at) * 1000)}ms`);
      const when = Math.max(now + 0.02, at);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(c.destination);
      src.start(when);
      sources.push(src);
      last = src;
      if (i === 0) setTimeout(begin, Math.max(0, (when - now) * 1000));
      at = when + buf.duration + 0.14; // a short breath between sentences
    }
    if (last) {
      const lastSrc = last;
      const res = await new Promise<SpeakResult>((resolve) => {
        settleCurrent = () => resolve("stopped");
        lastSrc.onended = () => resolve(mine === generation ? "played" : "stopped");
      });
      if (mine !== generation || res === "stopped") return "stopped";
      settleCurrent = null;
      sources = [];
      if (i === parts.length) {
        setSpeaking(false);
        logVoice("voice:played");
        return "played";
      }
    }
  }
  // No Sarvam voice (or a sentence failed): the browser reads what is left
  const rest = parts.slice(i).map((p) => p.text).join(" ");
  const r = await speakBrowser(rest, mine, begin);
  return r === "failed" && started ? "played" : r;
}

/** Barge-in: stops whatever is playing, including a reply that hasn't started yet. */
export function stopSpeaking() {
  generation++;
  if (sources.length || settleCurrent) logVoice("voice:stopped");
  for (const s of sources) {
    try { s.stop(); } catch { /* not started */ }
  }
  sources = [];
  const settle = settleCurrent;
  settleCurrent = null;
  settle?.();
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  setSpeaking(false);
}
