import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceResponse, Worker } from "../../shared/types.ts";
import { api } from "../api.ts";
import { BrowserListener, Recorder, blobToBase64, speak, stopSpeaking } from "../voice.ts";

export type Mode = "sarvam" | "browser" | "type";

interface Msg { who: "app" | "worker"; show: string; speak?: string; note?: string }

interface Props {
  worker: Worker;
  mode: Mode;
  onResponse: (r: VoiceResponse) => void;
  onFallback: (reason: string) => void;
}

const MAX_SECONDS = 25;

export default function PhonePanel({ worker, mode, onResponse, onFallback }: Props) {
  const [active, setActive] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [keypad, setKeypad] = useState(false);
  const [typed, setTyped] = useState("");
  const [warn, setWarn] = useState<string | null>(null);

  const listener = useRef<BrowserListener | null>(null);
  const recorder = useRef<Recorder | null>(null);
  const timer = useRef<number | null>(null);
  const listeningRef = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => { // new worker = new call
    stopSpeaking();
    setActive(false); setMsgs([]); setKeypad(false); setLive(""); setWarn(null);
  }, [worker.id]);

  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" }); }, [msgs, live]);

  const handle = useCallback(async (r: VoiceResponse, heard: string) => {
    setMsgs((m) => [
      ...m,
      { who: "worker", show: heard || "(kuch sunai nahi diya)", note: r.sttSource === "sarvam" ? "Sarvam" : r.sttSource === "browser" ? "Browser" : r.sttSource === "typed" ? "Likha" : undefined },
      { who: "app", show: r.reply.show, speak: r.reply.speak },
    ]);
    setKeypad(r.keypad);
    onResponse(r);
    if (r.notice) {
      setWarn(r.notice);
      if (/switched to browser/i.test(r.notice)) onFallback(r.notice);
    }
    await speak(r.reply.speak, r.audio);
  }, [onResponse, onFallback]);

  const sendText = useCallback(async (text: string, source: "browser" | "typed") => {
    setBusy(true);
    try { await handle(await api.voiceText(worker.id, text, source), text); }
    catch (e) { setWarn((e as Error).message); }
    finally { setBusy(false); }
  }, [handle, worker.id]);

  const startCall = async () => {
    setActive(true); setBusy(true);
    try {
      const g = await api.greet(worker.id);
      setMsgs([{ who: "app", show: g.reply.show, speak: g.reply.speak }]);
      if (g.notice) setWarn(g.notice);
      await speak(g.reply.speak, g.audio);
    } catch (e) { setWarn((e as Error).message); }
    finally { setBusy(false); }
  };

  const endCall = () => { stopSpeaking(); setActive(false); setMsgs([]); setKeypad(false); };

  const begin = async () => {
    if (listeningRef.current || busy || mode === "type") return;
    stopSpeaking(); // barge-in
    setWarn(null); setLive("");
    listeningRef.current = true;
    setListening(true);
    setSeconds(0);
    const t0 = Date.now();
    timer.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS) void finish();
    }, 200);
    try {
      if (mode === "sarvam") { recorder.current = new Recorder(); await recorder.current.start(); }
      else { listener.current = new BrowserListener(); listener.current.start(setLive); }
    } catch (e) {
      stopTimer(); listeningRef.current = false; setListening(false);
      setWarn(`Mic nahi khula: ${(e as Error).message}. Neeche likh kar bhejiye.`);
    }
  };

  const stopTimer = () => { if (timer.current) { clearInterval(timer.current); timer.current = null; } };

  const finish = async () => {
    if (!listeningRef.current) return;
    listeningRef.current = false;
    stopTimer();
    setListening(false);
    setBusy(true);
    try {
      if (mode === "sarvam" && recorder.current) {
        const { blob, mime } = await recorder.current.stop();
        recorder.current = null;
        setLive("Sun raha hoon...");
        const r = await api.voiceAudio(worker.id, await blobToBase64(blob), mime);
        setLive("");
        await handle(r, r.transcript);
      } else if (listener.current) {
        const text = await listener.current.stop();
        const err = listener.current.error;
        listener.current = null;
        setLive("");
        if (err === "network" || err === "not-allowed" || err === "service-not-allowed") {
          setWarn(err === "network"
            ? "Is browser mein Hindi speech kaam nahi kar rahi (Brave mein aisa hota hai). Chrome ya Edge kholiye, ya neeche likhiye."
            : "Mic ki permission nahi mili. Address bar mein mic allow kijiye, ya neeche likhiye.");
          return;
        }
        await sendText(text, "browser");
      }
    } catch (e) {
      setWarn((e as Error).message);
    } finally {
      setBusy(false); setLive("");
    }
  };

  // Hold Space to talk (desktop demo)
  useEffect(() => {
    if (!active) return;
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement)?.tagName === "INPUT";
    const down = (e: KeyboardEvent) => { if (e.code === "Space" && !e.repeat && !typing(e)) { e.preventDefault(); void begin(); } };
    const up = (e: KeyboardEvent) => { if (e.code === "Space" && !typing(e)) { e.preventDefault(); void finish(); } };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  });

  const submitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    const t = typed.trim();
    if (!t || busy) return;
    setTyped("");
    stopSpeaking();
    void sendText(t, "typed");
  };

  const pct = Math.min(100, (seconds / MAX_SECONDS) * 100);

  return (
    <section className="phone" aria-label="Phone call">
      <div className="phone-top">
        <div className="phone-caller">
          <span className="caller-dot" data-on={active} />
          <div>
            <div className="caller-name">HelloPay</div>
            <div className="caller-sub">{active ? `Call chal rahi hai · ${worker.name}` : `${worker.name} · ${worker.phone.replace(/(\d{5})(\d{5})/, "$1 $2")}`}</div>
          </div>
        </div>
      </div>

      <div className="phone-screen" ref={scroller}>
        {!active && (
          <div className="phone-idle">
            <p className="idle-hi">शाम को एक कॉल, दिन भर का हिसाब।</p>
            <p className="idle-en">Real use is a missed call or a WhatsApp voice note. Here the call runs in the browser.</p>
            <button className="call-btn" onClick={startCall}>
              <span aria-hidden>📞</span> Call karein
            </button>
          </div>
        )}
        {active && msgs.map((m, i) => (
          <div key={i} className={`bubble ${m.who}`}>
            <div>{m.show}</div>
            {m.speak && <div className="bubble-hi" lang="hi">{m.speak}</div>}
            {m.note && <div className="bubble-note">{m.note}</div>}
          </div>
        ))}
        {active && live && <div className="bubble worker live">{live}</div>}
      </div>

      {active && (
        <div className="phone-controls">
          {warn && <div className="warn" role="status">{warn}</div>}
          {keypad && (
            <div className="keypad">
              <button onClick={() => { stopSpeaking(); void sendText("1", "typed"); }} disabled={busy}><b>1</b> Haan</button>
              <button onClick={() => { stopSpeaking(); void sendText("2", "typed"); }} disabled={busy}><b>2</b> Nahi</button>
            </div>
          )}
          {mode !== "type" ? (
            <button
              className={`talk-btn ${listening ? "on" : ""}`}
              disabled={busy && !listening}
              onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); void begin(); }}
              onPointerUp={() => void finish()}
              onPointerCancel={() => void finish()}
              onContextMenu={(e) => e.preventDefault()}
              style={{ "--pct": `${pct}%` } as React.CSSProperties}
            >
              <span className="talk-main">{listening ? "Bol rahe hain..." : busy ? "Ek second..." : "Dabaa ke boliye"}</span>
              <span className="talk-sub">{listening ? `${MAX_SECONDS - seconds} sec baaki · chhodne par bhej denge` : "Button dabaa kar rakhiye (ya Space)"}</span>
            </button>
          ) : (
            <div className="warn">Is browser mein awaaz pehchaanna nahi chalta. Chrome ya Edge mein kholiye, ya neeche likhiye.</div>
          )}
          <form className="type-row" onSubmit={submitTyped}>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder='Ya likhiye: "aaj sharma ki site pe 600 dihadi, 300 mile"'
              aria-label="Type instead of speaking"
            />
            <button type="submit" disabled={busy || !typed.trim()}>Bhejo</button>
          </form>
          <button className="end-btn" onClick={endCall}>Call band karein</button>
        </div>
      )}
    </section>
  );
}
