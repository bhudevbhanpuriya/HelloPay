// Browser-side voice: the free path (Web Speech + speechSynthesis) and the
// recorder used when Sarvam is on. Each piece fails soft.

/* eslint-disable @typescript-eslint/no-explicit-any */
const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
export const browserSttSupported = !!SR;
export const recorderSupported = typeof window.MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

/** Chrome/Edge speech recognition in hi-IN. Hold to talk: start() on press, stop() on release. */
export class BrowserListener {
  private rec: any = null;
  private finalText = "";
  private done: ((t: string) => void) | null = null;
  error: string | null = null;

  start(onUpdate: (text: string) => void) {
    this.finalText = "";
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
      onUpdate((this.finalText + interim).trim());
    };
    rec.onerror = (e: any) => { if (e.error !== "no-speech" && e.error !== "aborted") this.error = e.error; };
    rec.onend = () => { this.done?.(this.finalText.trim()); this.done = null; };
    this.rec = rec;
    rec.start();
  }

  /** Resolves with the final transcript once the recogniser has finished. */
  stop(): Promise<string> {
    return new Promise((resolve) => {
      if (!this.rec) return resolve("");
      const timer = setTimeout(() => { this.done = null; resolve(this.finalText.trim()); }, 2500);
      this.done = (t) => { clearTimeout(timer); resolve(t); };
      try { this.rec.stop(); } catch { resolve(this.finalText.trim()); }
    });
  }
}

/** Records the mic as WebM/Opus (Chrome, Firefox) or MP4 (Safari). Sent to Sarvam as-is. */
export class Recorder {
  private mr: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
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
      mr.onstop = () => {
        this.stream?.getTracks().forEach((t) => t.stop());
        const mime = mr.mimeType || "audio/webm";
        resolve({ blob: new Blob(this.chunks, { type: mime }), mime });
      };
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

// ---- Speaking replies ----

let player: HTMLAudioElement | null = null;
let hindiVoice: SpeechSynthesisVoice | null | undefined;

function findHindiVoice(): Promise<SpeechSynthesisVoice | null> {
  if (hindiVoice !== undefined) return Promise.resolve(hindiVoice);
  if (!("speechSynthesis" in window)) return Promise.resolve(null);
  const pick = () => speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").toLowerCase().startsWith("hi")) ?? null;
  const now = pick();
  if (now) return Promise.resolve((hindiVoice = now));
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve((hindiVoice = pick())), 1200);
    speechSynthesis.addEventListener("voiceschanged", () => { const v = pick(); if (v) { clearTimeout(t); resolve((hindiVoice = v)); } }, { once: true });
  });
}

export async function hasHindiVoice() {
  return !!(await findHindiVoice());
}

/** Plays Sarvam audio if we got it, else speaks the Devanagari text with the browser's Hindi voice. */
export async function speak(text: string, audioDataUrl: string | null): Promise<void> {
  stopSpeaking();
  if (audioDataUrl) {
    player = new Audio(audioDataUrl);
    try {
      await player.play();
      return new Promise((res) => { player!.onended = () => res(); player!.onpause = () => res(); });
    } catch { /* fall through to browser voice */ }
  }
  if (!("speechSynthesis" in window)) return;
  const voice = await findHindiVoice();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "hi-IN";
  if (voice) u.voice = voice;
  u.rate = 0.95;
  return new Promise((res) => { u.onend = () => res(); u.onerror = () => res(); speechSynthesis.speak(u); });
}

/** Barge-in: pressing the talk button stops whatever is playing. */
export function stopSpeaking() {
  if (player) { player.pause(); player = null; }
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}
