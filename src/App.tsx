import { useCallback, useEffect, useRef, useState } from "react";
import type { AppConfig, Khata, VoiceResponse, Worker } from "../shared/types.ts";
import { api } from "./api.ts";
import { browserSttSupported, recorderSupported } from "./voice.ts";
import PhonePanel, { type Mode } from "./components/PhonePanel.tsx";
import KhataPanel from "./components/KhataPanel.tsx";
import Shikayat from "./components/Shikayat.tsx";

const route = () => location.hash.match(/^#\/shikayat\/([\w-]+)$/)?.[1] ?? null;
// This bundle's file name, compared with the server's to catch a tab left open across a rebuild
const MY_BUILD = new URL(import.meta.url).pathname.match(/assets\/index-[\w-]+\.js/)?.[0] ?? null;

export default function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [workerId, setWorkerId] = useState("ramesh");
  const [khata, setKhata] = useState<Khata | null>(null);
  const [mode, setMode] = useState<Mode>("browser");
  const [shikayat, setShikayat] = useState<string | null>(route());
  const [error, setError] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0); // bumps on reset so the call restarts
  const [stale, setStale] = useState(false);
  const inCall = useRef(false);

  useEffect(() => {
    Promise.all([api.config(), api.workers()])
      .then(([c, ws]) => {
        setConfig(c);
        setWorkers(ws);
        setMode(c.sarvam && recorderSupported ? "sarvam" : browserSttSupported ? "browser" : "type");
      })
      .catch((e) => setError(`Server se baat nahi ho payi: ${e.message}`));
    const onHash = () => setShikayat(route());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // If the app was rebuilt while this tab was open, reload once (or offer to, during a call)
  useEffect(() => {
    if (!MY_BUILD) return;
    const check = () => {
      api.config().then((c) => {
        if (c.build && c.build !== MY_BUILD) {
          let tried = false;
          try { tried = sessionStorage.getItem("hp-reloaded-for") === c.build; sessionStorage.setItem("hp-reloaded-for", c.build); } catch { tried = true; }
          if (inCall.current || tried) setStale(true);
          else location.reload();
        }
      }).catch(() => {});
    };
    const onVis = () => { if (!document.hidden) check(); };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", onVis);
    const t = setInterval(check, 60000);
    return () => { window.removeEventListener("focus", check); document.removeEventListener("visibilitychange", onVis); clearInterval(t); };
  }, []);

  const refresh = useCallback(() => api.khata(workerId).then(setKhata).catch((e) => setError(e.message)), [workerId]);
  useEffect(() => { void refresh(); }, [refresh]);

  const onResponse = useCallback((r: VoiceResponse) => setKhata(r.khata), []);
  const openShikayat = useCallback((id: string) => { location.hash = `#/shikayat/${id}`; }, []);
  const closeShikayat = useCallback(() => { history.replaceState(null, "", location.pathname + location.search); setShikayat(null); }, []);
  const onFallback = useCallback(() => setMode(browserSttSupported ? "browser" : "type"), []);
  const onCallChange = useCallback((on: boolean) => { inCall.current = on; }, []);

  const reset = async () => {
    if (!confirm("Demo ka data shuru jaisa kar dein? (Reset the demo data?)")) return;
    await api.reset();
    closeShikayat();
    await refresh();
    setEpoch((e) => e + 1);
  };

  const worker = workers.find((w) => w.id === workerId);
  const modeOk = (m: Mode) => (m === "sarvam" ? !!config?.sarvam && recorderSupported : m === "browser" ? browserSttSupported : true);

  return (
    <div className="app">
      <header className="masthead">
        <div className="masthead-in">
          <div className="mark">
            <span className="wordmark">Hello<em>Pay</em></span>
            <span className="tagline"><span lang="hi">बोल के हिसाब</span> · daily wage workers ka khata</span>
          </div>
          <nav className="workers" aria-label="Kiska khata">
            {workers.map((w) => (
              <button key={w.id} className={w.id === workerId ? "on" : ""} aria-current={w.id === workerId} onClick={() => setWorkerId(w.id)}>
                {w.name}<small>{w.workType}</small>
              </button>
            ))}
          </nav>
          <div className="mast-tools">
            <label className="voicepick">
              <span>Awaaz</span>
              <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
                <option value="sarvam" disabled={!modeOk("sarvam")}>Sarvam AI{config && !config.sarvam ? " (key nahi)" : ""}</option>
                <option value="browser" disabled={!modeOk("browser")}>Browser (free){!browserSttSupported ? " (nahi chalega)" : ""}</option>
                <option value="type">Sirf likh kar</option>
              </select>
            </label>
            <button className="mast-link" onClick={reset}>Demo shuru se</button>
          </div>
        </div>
      </header>

      <main className="sheet-area">
        {config && !config.sarvam && (
          <p className="note">
            Sarvam key nahi lagi hai, isliye browser ki apni Hindi awaaz (Chrome ya Edge) aur hamara rules parser chal raha hai. Sab kaam karta hai.
            Behtar awaaz ke liye <code>.env</code> mein <code>SARVAM_API_KEY</code> daaliye.
          </p>
        )}
        {stale && (
          <p className="note">App ka naya version aaya hai. <button className="linkbtn" onClick={() => location.reload()}>Reload karein</button></p>
        )}
        {error && <p className="note err">{error}</p>}

        <div className="layout">
          {worker ? (
            <PhonePanel
              key={`${worker.id}-${epoch}`}
              worker={worker}
              mode={mode}
              sarvamVoice={!!config?.sarvam}
              live={!!config?.streaming && mode === "sarvam"}
              onResponse={onResponse}
              onFallback={onFallback}
              onShikayat={openShikayat}
              onCallChange={onCallChange}
            />
          ) : <section className="callbox" />}
          {khata ? <KhataPanel khata={khata} onShikayat={openShikayat} onKhata={setKhata} /> : <section className="khata">Khata khul raha hai...</section>}
        </div>
      </main>

      <footer className="foot">
        <span>Prototype. Asli mein: missed call jo wapas call kare, ya WhatsApp voice note. {config?.sarvam ? "Awaaz: Sarvam AI." : "Awaaz: browser (free)."}</span>
        <span>India Labourline <b>1800 833 9020</b></span>
      </footer>

      {shikayat && khata && <Shikayat khata={khata} thekedarId={shikayat} onClose={closeShikayat} />}
    </div>
  );
}
