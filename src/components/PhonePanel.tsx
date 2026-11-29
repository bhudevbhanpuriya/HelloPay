import { useEffect, useRef, useState } from "react";
import type { VoiceResponse, Worker } from "../../shared/types.ts";
import { api } from "../api.ts";
import {
  BrowserListener, Endpointer, LiveListener, Recorder, blobToBase64, hasHindiVoice, logVoice, mic, onSpeakingChange,
  preload, speak, stopSpeaking, unlockAudio, type Part,
} from "../voice.ts";
import { Bars, Icon } from "./Icon.tsx";

export type Mode = "sarvam" | "browser" | "type";

interface Msg {
  id: number;
  who: "app" | "worker";
  show: string;
  speak?: string;
  parts?: string[];
  note?: string;
  at: string;
  pending?: boolean; // app line waiting for its voice to start
  voice?: "blocked" | "failed";
}

interface Props {
  worker: Worker;
  mode: Mode;
  serverVoice: boolean;
  live: boolean; // stream to Sarvam realtime while he speaks
  onResponse: (r: VoiceResponse) => void;
  onFallback: (reason: string) => void;
  onShikayat: (thekedarId: string) => void;
  onCallChange: (active: boolean) => void;
}

type Phase = "idle" | "listening" | "thinking";
type How = "pending" | "tap" | "hold" | "auto";
interface Turn { how: How; pressAt: number; startAt: number; ignoreUp: boolean; ep: Endpointer | null }

const MAX_SECONDS = 25;
const TAP_MS = 450; // a shorter press is a tap: keep listening, send when he goes quiet
const MIN_SEND_MS = 600; // anything he deliberately recorded for this long is sent
// How long a pause ends his turn, by what we just asked: short for "haan", long for a phone number
const SILENCE: Record<string, number> = {
  idle: 1300, confirm: 900, ask_field: 1100, complaint_confirm: 900, complaint_pick: 1100, complaint_phone: 2000,
  complaint_phone_confirm: 900, complaint_address: 1600, add_name: 1100, add_site: 1100, add_phone: 2000, add_confirm: 900,
};
// Live mode: how long Sarvam's own speech detector waits after he stops before giving the final words
const LIVE_SILENCE: Record<string, number> = {
  idle: 1000, confirm: 600, ask_field: 800, complaint_confirm: 600, complaint_pick: 800, complaint_phone: 1500,
  complaint_phone_confirm: 600, complaint_address: 1200, add_name: 800, add_site: 800, add_phone: 1500, add_confirm: 600,
};
const HINT = "Kuch sunai nahi diya. Mic dabaiye aur boliye.";
const QUIET_MIC = "Mic ki awaaz bahut dheemi aa rahi hai. Mic ke paas boliye, ya computer ki settings mein mic ka volume badhaiye.";
let nextId = 1;

const clock = () => new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
const fmtClock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export default function PhonePanel({ worker, mode, serverVoice, live: liveMode, onResponse, onFallback, onShikayat, onCallChange }: Props) {
  const [active, setActive] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [phase, setPhaseState] = useState<Phase>("idle");
  const [how, setHow] = useState<How>("pending");
  const [speaking, setSpeakingState] = useState(false);
  const [live, setLive] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [keypad, setKeypad] = useState(false);
  const [chips, setChips] = useState<string[]>([]);
  const [typed, setTyped] = useState("");
  const [warn, setWarn] = useState<string | null>(null);
  const [callSecs, setCallSecs] = useState(0);
  const [autoListen, setAutoListen] = useState(true);
  const [manualStart, setManualStart] = useState(false);

  const listener = useRef<BrowserListener | null>(null);
  const liveRef = useRef<LiveListener | null>(null);
  const liveOn = useRef(liveMode);
  liveOn.current = liveMode;
  const doneAt = useRef(0); // when our own detector thought he stopped, while Sarvam's final is on the way
  const recorder = useRef<Recorder | null>(null);
  const meter = useRef<number | null>(null);
  const ring = useRef<number[]>([]); // background loudness while nobody talks
  const turn = useRef<Turn>({ how: "pending", pressAt: 0, startAt: 0, ignoreUp: false, ep: null });
  const phaseRef = useRef<Phase>("idle");
  const activeRef = useRef(false);
  const callGeneration = useRef(0);
  const speakingRef = useRef(false);
  const startingRef = useRef(false);
  const releasedEarly = useRef(false);
  const pressAt = useRef(0);
  const dialogState = useRef("idle");
  const autoMisses = useRef(0);
  const emptyStreak = useRef(0);
  const quietWarned = useRef(false);
  const lastSecond = useRef(-1);
  const modeRef = useRef(mode);
  const serverVoiceRef = useRef(serverVoice);
  const autoRef = useRef(autoListen);
  modeRef.current = mode;
  serverVoiceRef.current = serverVoice;
  autoRef.current = autoListen && !manualStart;
  const scroller = useRef<HTMLDivElement>(null);
  const callTitle = useRef<HTMLSpanElement>(null);
  const textInput = useRef<HTMLInputElement>(null);
  const micRow = useRef<HTMLDivElement>(null); // the mic meter is drawn straight into the DOM, no re-render
  const tickRef = useRef<() => void>(() => {});

  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };
  const phaseNow = (): Phase => phaseRef.current;
  const partsFor = (m: Msg): Part[] =>
    (m.parts?.length ? m.parts : [m.speak ?? ""]).map((text) => ({ text, url: serverVoiceRef.current ? `/api/tts?text=${encodeURIComponent(text)}` : null }));

  useEffect(() => onSpeakingChange((on) => { speakingRef.current = on; setSpeakingState(on); }), []);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setCallSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [active]);
  useEffect(() => () => { // leaving (worker switched): stop, but keep the mic open for the next call
    callGeneration.current++;
    stopSpeaking();
    listener.current?.abort();
    liveRef.current?.stop();
    void recorder.current?.stop();
    if (meter.current) clearInterval(meter.current);
    if (activeRef.current) mic.release();
    activeRef.current = false;
  }, []);
  // Another browser tab: don't keep listening to the room
  useEffect(() => {
    const onHide = () => { if (document.hidden && phaseRef.current === "listening" && turn.current.how === "auto") cancel(null); };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);
  useEffect(() => {
    const log = scroller.current;
    const latest = log?.lastElementChild;
    if (!log || !latest) return;
    const start = log.scrollTop + latest.getBoundingClientRect().top - log.getBoundingClientRect().top;
    const top = latest.clientHeight > log.clientHeight ? start : log.scrollHeight;
    log.scrollTo({ top, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [msgs, live, phase]);

  // ------------------------------------------------------------ speaking

  const reveal = (id: number) => setMsgs((m) => m.map((x) => (x.id === id && x.pending ? { ...x, pending: false } : x)));
  const markVoice = (id: number, voice: Msg["voice"]) => setMsgs((m) => m.map((x) => (x.id === id ? { ...x, voice, pending: false } : x)));

  async function say(msg: Msg, thenListen: boolean) {
    if (!msg.speak) return "played" as const;
    const timer = setTimeout(() => reveal(msg.id), 1400); // never hide the text for long
    const res = await speak(partsFor(msg), () => reveal(msg.id));
    clearTimeout(timer);
    reveal(msg.id);
    if (res === "blocked") { markVoice(msg.id, "blocked"); return res; }
    if (res === "failed") markVoice(msg.id, "failed");
    if (res === "stopped") return res;
    if (thenListen) maybeAutoListen();
    return res;
  }

  function replay(msg: Msg) {
    unlockAudio();
    if (phaseNow() === "listening") cancel(null);
    markVoice(msg.id, undefined);
    const isLatest = msgs[msgs.length - 1]?.id === msg.id;
    void say(msg, isLatest);
  }

  // ------------------------------------------------------------ mic + listening

  function tick() {
    const l = mic.level();
    const now = performance.now();
    const listening = phaseRef.current === "listening";
    let shown = l === null ? 0 : Math.min(1, l * 14);
    if (!listening) {
      if (l !== null && !speakingRef.current) {
        ring.current.push(l);
        if (ring.current.length > 40) ring.current.shift();
      }
    } else {
      const t = turn.current;
      const secs = Math.floor((now - t.startAt) / 1000);
      if (secs !== lastSecond.current) { lastSecond.current = secs; setSeconds(secs); }
      if (now - t.startAt >= MAX_SECONDS * 1000) { void finish(true); return; }
      if (l !== null && t.ep) {
        const r = t.ep.push(l, now);
        shown = r.level;
        if (t.how === "tap" || t.how === "auto") {
          const lv = liveRef.current;
          const sarvamHeard = !!lv && !lv.failed && lv.heard;
          if (r.done) {
            if (!sarvamHeard) void finish(false); // not live, or Sarvam heard nothing: our detector decides
            else if (!doneAt.current) doneAt.current = now; // Sarvam heard him: its final words are on the way
            else if (now - doneAt.current > 2500 && lv!.quietFor > 1500) void finish(true); // ...but never wait for ever
          } else if (r.noSpeech && !sarvamHeard) {
            // Some sound but never loud enough: tell him the mic is too quiet (once per call)
            const tooQuiet = t.ep.maxLevel > 0.0004 && t.ep.maxLevel < 0.006 && !quietWarned.current;
            if (tooQuiet) quietWarned.current = true;
            if (t.how === "auto") { autoMisses.current++; cancel(tooQuiet ? QUIET_MIC : null); }
            else cancel(tooQuiet ? QUIET_MIC : HINT);
          }
        }
      }
    }
    micRow.current?.style.setProperty("--lvl", shown.toFixed(3));
  }
  tickRef.current = tick;

  async function openMic(): Promise<boolean> {
    try {
      await mic.ensure();
      if (!meter.current) meter.current = window.setInterval(() => tickRef.current(), 50);
      return true;
    } catch (e) {
      setWarn(`Mic nahi khula (${(e as Error).name}). Address bar mein mic allow kijiye, ya neeche likh kar bhejiye.`);
      return false;
    }
  }

  function noiseHint() {
    const s = [...ring.current].sort((a, b) => a - b);
    return s.length ? s[Math.floor(s.length * 0.2)] : 0.002;
  }

  function maybeAutoListen() {
    if (!activeRef.current || !autoRef.current || modeRef.current === "type") return;
    if (phaseNow() !== "idle" || document.hidden) return;
    if (autoMisses.current >= 1 || emptyStreak.current >= 2) return; // after a silent turn, wait for a tap
    void startListening("auto");
  }

  async function startListening(h: How) {
    if (phaseNow() !== "idle" || startingRef.current || modeRef.current === "type") return;
    startingRef.current = true;
    try {
      stopSpeaking(); // barge-in
      setWarn(null);
      setLive("");
      const ok = await openMic();
      if (!ok && modeRef.current === "sarvam") return;
      if (phaseNow() !== "idle" || !activeRef.current) return;
      const now = performance.now();
      const ep = mic.metered ? new Endpointer(SILENCE[dialogState.current] ?? 1300, noiseHint(), now) : null;
      let first: How = h;
      if (h === "pending" && releasedEarly.current) first = "tap"; // let go while the mic was opening
      turn.current = { how: first, pressAt: h === "pending" ? pressAt.current : now, startAt: now, ignoreUp: false, ep };
      if (modeRef.current === "sarvam") {
        recorder.current = new Recorder(mic.stream!); // always recorded: kept with the entry, and the fallback
        recorder.current.start();
        if (liveOn.current) {
          const lv: LiveListener = new LiveListener({
            partial: (text) => { if (phaseRef.current === "listening" && liveRef.current === lv) setLive(text); },
            final: () => { if (phaseRef.current === "listening" && liveRef.current === lv) void finish(false); },
            fail: (why) => logVoice("live:fallback", why),
          });
          liveRef.current = lv;
          doneAt.current = 0;
          lv.start(worker.id, LIVE_SILENCE[dialogState.current] ?? 1000).catch((e) => {
            logVoice("live:failed", (e as Error).message);
            if (liveRef.current === lv) { lv.stop(); liveRef.current = null; }
          });
        }
      } else {
        listener.current = new BrowserListener();
        listener.current.start(setLive, () => { if (phaseRef.current === "listening") void finish(false); });
      }
      lastSecond.current = -1;
      setSeconds(0);
      setHow(first);
      setPhase("listening");
      logVoice("listen:start", first);
    } catch (e) {
      // Listening on its own is a convenience: if the browser refuses, wait quietly for a tap
      if (h === "auto") autoMisses.current++;
      else setWarn(`Sunna shuru nahi hua (${(e as Error).message}). Neeche likh kar bhejiye.`);
    } finally {
      startingRef.current = false;
    }
  }

  /** Stop listening without sending anything. */
  function cancel(message: string | null) {
    if (phaseNow() !== "listening") return;
    setPhase("idle");
    setLive("");
    void recorder.current?.stop();
    recorder.current = null;
    liveRef.current?.stop();
    liveRef.current = null;
    listener.current?.abort();
    listener.current = null;
    if (message) setWarn(message);
    logVoice("listen:cancel", message ? "hint" : "quiet");
  }

  /**
   * Stop listening and send. `explicit` = he pressed to send (let go of a hold, or
   * tapped again): then anything recorded for more than a moment is sent, whatever
   * the loudness meter thought.
   */
  async function finish(explicit: boolean) {
    if (phaseNow() !== "listening") return;
    const t = turn.current;
    const dur = performance.now() - t.startAt;
    const lv = liveRef.current;
    liveRef.current = null;
    const heard = (lv?.heard ?? false) || (t.ep ? t.ep.spoke : dur >= MIN_SEND_MS);
    const sendIt = heard || (explicit && dur >= MIN_SEND_MS);
    if (t.ep && dur > 1500 && t.ep.maxLevel < 0.006 && !quietWarned.current) { quietWarned.current = true; setWarn(QUIET_MIC); }
    setPhase("thinking");
    logVoice("listen:end", `${heard ? "speech" : "no-speech"}${explicit ? " pressed" : ""}`);
    try {
      if (recorder.current) {
        // Live: Sarvam already has his words (its final, or the live words once they settle)
        const wordsP = lv && !lv.failed ? lv.words(explicit ? 900 : 1200) : Promise.resolve("");
        const [{ blob, mime }, words] = await Promise.all([recorder.current.stop(), wordsP]);
        recorder.current = null;
        lv?.stop();
        if (words) {
          const r = await api.voiceLive(worker.id, words, blob.size > 0 ? await blobToBase64(blob) : "", mime);
          handle(r, words, "Sarvam live");
          return;
        }
        // Not live, or Sarvam heard nothing: send the recording the usual way
        if (!sendIt || blob.size < 1200) return quiet(t.how);
        const r = await api.voiceAudio(worker.id, await blobToBase64(blob), mime);
        handle(r, r.transcript);
      } else if (listener.current) {
        const l = listener.current;
        listener.current = null;
        const text = await l.stop();
        if (l.error === "network" || l.error === "not-allowed" || l.error === "service-not-allowed") {
          if (t.how === "auto") { autoMisses.current++; return; } // say why only when he pressed
          setWarn(l.error === "network"
            ? "Is browser mein Hindi speech nahi chal rahi (Brave mein aisa hota hai). Chrome ya Edge kholiye, ya neeche likhiye."
            : "Mic ki permission nahi mili. Address bar mein mic allow kijiye, ya neeche likhiye.");
          return;
        }
        if (!text && !sendIt) return quiet(t.how);
        handle(await api.voiceText(worker.id, text, "browser"), text);
      }
    } catch (e) {
      setWarn(`Server se jawab nahi aaya (${(e as Error).message}). Phir se koshish kijiye.`);
    } finally {
      if (phaseNow() === "thinking") setPhase("idle");
      setLive("");
    }
  }

  function quiet(h: How) {
    if (h === "auto") autoMisses.current++;
    else setWarn(HINT);
  }

  // ------------------------------------------------------------ turns

  function handle(r: VoiceResponse, heard: string, via?: string) {
    const generation = callGeneration.current;
    const at = clock();
    const wm: Msg = {
      id: nextId++, who: "worker", show: heard || "(kuch sunai nahi diya)", at,
      note: via ?? (r.sttSource === "sarvam" ? "Sarvam" : r.sttSource === "browser" ? "Browser" : r.sttSource === "typed" ? "likha" : undefined),
    };
    const am: Msg = { id: nextId++, who: "app", show: r.reply.show, speak: r.reply.speak, parts: r.speech, at, pending: true };
    preload(partsFor(am)); // fetch the voice while React draws
    setMsgs((m) => [...m, wm, am]);
    dialogState.current = r.state;
    setKeypad(r.keypad);
    setChips(r.suggestions ?? []);
    emptyStreak.current = heard.trim() ? 0 : emptyStreak.current + 1;
    onResponse(r);
    if (r.notice) {
      setWarn(r.notice);
      if (/switched to browser/i.test(r.notice)) onFallback(r.notice);
    }
    const spoken = say(am, !r.openShikayat && !r.hangup);
    const afterVoice = Promise.race([spoken, new Promise((res) => setTimeout(res, 9000))]);
    if (r.openShikayat) { const id = r.openShikayat; void afterVoice.then(() => { if (callGeneration.current === generation) onShikayat(id); }); }
    if (r.hangup) void afterVoice.then(() => { if (callGeneration.current === generation) endCall(); });
  }

  async function sendText(text: string, source: "browser" | "typed") {
    const generation = callGeneration.current;
    unlockAudio();
    autoMisses.current = 0;
    if (phaseNow() === "listening") cancel(null);
    if (phaseNow() === "thinking") return;
    stopSpeaking();
    setWarn(null);
    setPhase("thinking");
    try {
      const result = await api.voiceText(worker.id, text, source);
      if (callGeneration.current === generation) handle(result, text);
    } catch (e) {
      if (callGeneration.current === generation) setWarn(`Server se jawab nahi aaya (${(e as Error).message}).`);
    } finally {
      if (callGeneration.current === generation && phaseNow() === "thinking") setPhase("idle");
    }
  }

  async function startCall(shortcut?: string) {
    if (activeRef.current) return;
    const generation = ++callGeneration.current;
    const manual = shortcut !== undefined;
    unlockAudio();
    setManualStart(manual);
    autoRef.current = autoListen && !manual;
    setActive(true);
    activeRef.current = true;
    onCallChange(true);
    setMsgs([]);
    setTyped("");
    setWarn(null);
    setCallSecs(0);
    autoMisses.current = 0;
    emptyStreak.current = 0;
    quietWarned.current = false;
    dialogState.current = "idle";
    setPhase("thinking");
    if (!manual && modeRef.current !== "type") await openMic();
    if (callGeneration.current !== generation) return;
    if (!shortcut && !serverVoiceRef.current) {
      const hindiVoice = await hasHindiVoice();
      if (callGeneration.current !== generation) return;
      if (!hindiVoice) setWarn("Is browser mein Hindi awaaz nahi hai, isliye jawab screen pe padhiye.");
    }
    try {
      const g = await api.greet(worker.id);
      if (callGeneration.current !== generation) return;
      setChips(g.suggestions ?? []);
      setKeypad(false);
      setPhase("idle");
      if (shortcut) {
        callTitle.current?.focus({ preventScroll: true });
        await sendText(shortcut, "typed");
        return;
      }
      const am: Msg = { id: nextId++, who: "app", show: g.reply.show, speak: g.reply.speak, parts: g.speech, at: clock(), pending: true };
      preload(partsFor(am));
      setMsgs([am]);
      if (manual) textInput.current?.focus();
      void say(am, !manual);
    } catch (e) {
      if (callGeneration.current === generation) {
        setWarn(`Server se baat nahi hui (${(e as Error).message}).`);
        setPhase("idle");
      }
    }
  }

  function endCall() {
    callGeneration.current++;
    stopSpeaking();
    cancel(null);
    if (meter.current) { clearInterval(meter.current); meter.current = null; }
    mic.release();
    activeRef.current = false;
    setActive(false);
    setPhase("idle");
    setMsgs([]);
    setKeypad(false);
    setChips([]);
    setWarn(null);
    onCallChange(false);
  }

  // Tap: listens and sends when he goes quiet (tap again to send now).
  // Hold: sends when he lets go. While HelloPay talks, a tap interrupts it.
  function press() {
    unlockAudio();
    autoMisses.current = 0;
    if (!activeRef.current || modeRef.current === "type") return;
    const t = turn.current;
    if (phaseNow() === "listening") {
      if (t.how === "hold" || t.how === "pending") return;
      t.ignoreUp = true;
      const listenedFor = performance.now() - t.startAt;
      // Listening by itself and he hasn't spoken yet: he is about to. Give him a fresh wait.
      if (t.how === "auto" && t.ep && !t.ep.spoke && listenedFor < 1500) {
        t.how = "tap";
        setHow("tap");
        t.ep.restart(performance.now());
        return;
      }
      void finish(true); // a second tap means "send it now"
      return;
    }
    if (phaseNow() === "thinking" || startingRef.current) return;
    pressAt.current = performance.now();
    releasedEarly.current = false;
    void startListening("pending");
  }

  function release() {
    const t = turn.current;
    if (t.ignoreUp) { t.ignoreUp = false; return; }
    if (phaseNow() !== "listening") { if (startingRef.current) releasedEarly.current = true; return; }
    if (t.how !== "pending") return;
    if (performance.now() - t.pressAt < TAP_MS) { t.how = "tap"; setHow("tap"); return; }
    t.how = "hold";
    void finish(true);
  }

  // Space bar works like the mic button
  useEffect(() => {
    if (!active) return;
    const typing = (e: KeyboardEvent) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "");
    const down = (e: KeyboardEvent) => { if (e.code === "Space" && !e.repeat && !typing(e)) { e.preventDefault(); press(); } };
    const up = (e: KeyboardEvent) => { if (e.code === "Space" && !typing(e)) { e.preventDefault(); release(); } };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  });

  const submitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    const t = typed.trim();
    if (!t || phase === "thinking") return;
    setTyped("");
    void sendText(t, "typed");
  };

  // ------------------------------------------------------------ view

  const listening = phase === "listening";
  const state = listening ? "listening" : phase === "thinking" ? "thinking" : speaking ? "speaking" : "idle";
  const label =
    state === "listening"
      ? how === "pending" || how === "hold"
        ? { main: "Boliye, chhodte hi bhej dunga", sub: `${MAX_SECONDS - seconds} second baaki` }
        : { main: "Sun raha hoon, boliye", sub: "Chup hote hi bhej dunga. Abhi bhejna ho to mic phir dabaiye." }
      : state === "thinking"
        ? { main: "Samajh raha hoon...", sub: "Ek second" }
        : state === "speaking"
          ? { main: "HelloPay bol raha hai", sub: "Beech mein bolna ho to mic dabaiye" }
          : { main: "Mic dabaiye aur boliye", sub: "Ek baar dabaiye, ya dabaa ke rakhiye. Space bar bhi chalega." };
  const waitingForVoice = msgs.some((m) => m.pending);

  return (
    <section className={`callbox${active ? " active" : ""}`} aria-label="HelloPay call">
      {active && (
        <header className="callbar live">
          <span className="callbar-dot" aria-hidden />
          <span className="callbar-title" ref={callTitle} tabIndex={-1}>Call chal rahi hai · {worker.name}</span>
          <span className="callbar-time">{fmtClock(callSecs)}</span>
          {speaking && <span className="callbar-speaking"><Bars level={0.9} /> bol raha hai</span>}
        </header>
      )}

      <div className="calllog" ref={scroller}>
        {!active && (
          <div className="intro">
            <h2 className="intro-hi" lang="hi">आज का हिसाब बोलिए</h2>
            <p className="intro-text">Kahan kaam kiya, kitni dihadi thi aur kitne paise mile, bataiye.</p>
            <div className="intro-actions">
              <button className="btn-call" onClick={() => void startCall()}><Icon name="phone" size={18} /> Call karein</button>
              <button className="act" onClick={() => void startCall("")}><Icon name="keyboard" size={18} /> Likh kar</button>
            </div>
          </div>
        )}
        {active && msgs.map((m) => (
          <article key={m.id} className={`line ${m.who}`}>
            <div className="line-who">
              <b>{m.who === "app" ? "HelloPay" : worker.name}</b>
              <time>{m.at}</time>
              {m.note && <span className="via">{m.note}</span>}
            </div>
            {m.pending ? (
              <div className="line-wait" aria-label="HelloPay bolne wala hai"><span className="dots"><i /><i /><i /></span></div>
            ) : (
              <>
                <p className="line-text">{m.show}</p>
                {m.speak && <p className="line-hi" lang="hi">{m.speak}</p>}
                {m.who === "app" && m.speak && (
                  <button className={`hear ${m.voice ? "attn" : ""}`} onClick={() => replay(m)}>
                    <Icon name={m.voice === "failed" ? "mute" : "play"} size={12} />
                    {m.voice === "blocked" ? "Awaaz ruki hai, yahan dabaiye" : m.voice === "failed" ? "Awaaz nahi chali, phir suniye" : "Phir suniye"}
                  </button>
                )}
              </>
            )}
          </article>
        ))}
        {active && phase === "thinking" && !waitingForVoice && (
          <article className="line app"><div className="line-wait"><span className="dots"><i /><i /><i /></span></div></article>
        )}
        {active && live && <article className="line worker live"><p className="line-text">{live}</p></article>}
      </div>

      {!active && (
        <div className="call-shortcuts">
          <button onClick={() => void startCall("Jama likho")}>
            <Icon name="wallet" size={19} /><span>Jama darj karein</span><Icon name="chevronRight" size={16} />
          </button>
          <button onClick={() => void startCall("Is hafte ka hisaab batao")}>
            <Icon name="volume" size={19} /><span>Hafte ka hisaab suniye</span><Icon name="chevronRight" size={16} />
          </button>
        </div>
      )}

      {active && (
        <footer className="callctl">
          {warn && (
            <p className="notice" role="status">
              <Icon name="alert" size={16} /> <span>{warn}</span>
              <button onClick={() => setWarn(null)} aria-label="Band karein"><Icon name="x" size={14} /></button>
            </p>
          )}
          {keypad ? (
            <div className="keys">
              <button className="key" onClick={() => void sendText("1", "typed")} disabled={phase === "thinking"}><b>1</b><span>haan</span></button>
              <button className="key" onClick={() => void sendText("2", "typed")} disabled={phase === "thinking"}><b>2</b><span>nahi</span></button>
            </div>
          ) : chips.length > 0 && (
            <div className="saythis">
              <span className="saythis-label">Ya inmein se chuniye</span>
              <div className="saythis-list">
                {chips.map((c) => (
                  <button key={c} className="saythis-btn" onClick={() => void sendText(c, "typed")} disabled={phase === "thinking"}>{c}</button>
                ))}
              </div>
            </div>
          )}

          {mode !== "type" && (
            <div className={`microw ${state}`} ref={micRow}>
              <button
                className={`micbtn ${state}`}
                disabled={phase === "thinking"}
                onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); press(); }}
                onPointerUp={release}
                onPointerCancel={release}
                onContextMenu={(e) => e.preventDefault()}
                aria-label={label.main}
              >
                {state === "thinking" ? <span className="spinner" /> : state === "speaking" ? <Icon name="stop" size={26} /> : <Icon name="mic" size={30} />}
              </button>
              <div className="micinfo">
                <b>{label.main}</b>
                <span>{label.sub}</span>
                <span className="micmeter" title="Mic kitna sun raha hai"><i /></span>
              </div>
            </div>
          )}

          <div className="typerow">
            <form className="typeform" onSubmit={submitTyped}>
              <input ref={textInput} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Likhiye…" aria-label="Bolne ki jagah likhiye" />
              <button type="submit" disabled={phase === "thinking" || !typed.trim()}>Bhejo</button>
            </form>
            <button className="endcall" onClick={endCall}><Icon name="phoneOff" size={18} /> Call band</button>
          </div>
          {mode !== "type" && (
            <label className="autolisten">
              <input type="checkbox" checked={autoListen && !manualStart} onChange={(e) => { setManualStart(false); setAutoListen(e.target.checked); }} />
              Jawab ke baad apne aap sunna
            </label>
          )}
        </footer>
      )}
    </section>
  );
}
