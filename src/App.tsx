import { useCallback, useEffect, useRef, useState } from "react";
import type { AppConfig, Khata, VoiceResponse, Worker } from "../shared/types.ts";
import { api } from "./api.ts";
import { browserSttSupported, recorderSupported } from "./voice.ts";
import PhonePanel, { type Mode } from "./components/PhonePanel.tsx";
import KhataPanel from "./components/KhataPanel.tsx";
import Shikayat from "./components/Shikayat.tsx";
import { Icon } from "./components/Icon.tsx";
import WeekOverview from "./components/WeekOverview.tsx";

const route = () => location.hash.match(/^#\/shikayat\/([\w-]+)$/)?.[1] ?? null;
// This bundle's file name, compared with the server's to catch a tab left open across a rebuild
const MY_BUILD = new URL(import.meta.url).pathname.match(/assets\/index-[\w-]+\.js/)?.[0] ?? null;

export default function App() {
  const [darkTheme, setDarkTheme] = useState(() => document.documentElement.dataset.theme === "dark");
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [workerId, setWorkerId] = useState("ramesh");
  const [khata, setKhata] = useState<Khata | null>(null);
  const [mode, setMode] = useState<Mode>("browser");
  const [shikayat, setShikayat] = useState<string | null>(route());
  const [error, setError] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0); // bumps on reset so the call restarts
  const [stale, setStale] = useState(false);
  const [callActive, setCallActive] = useState(false);
  const inCall = useRef(false);
  const currentWorker = useRef(workerId);
  currentWorker.current = workerId;

  useEffect(() => {
    const theme = darkTheme ? "dark" : "light";
    const root = document.documentElement;
    root.dataset.theme = theme;
    const canvas = getComputedStyle(root).getPropertyValue("--canvas").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", canvas);
    try { localStorage.setItem("hp-theme", theme); } catch { /* storage can be unavailable */ }
  }, [darkTheme]);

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

  const refresh = useCallback(() => api.khata(workerId).then((result) => {
    if (currentWorker.current === workerId) setKhata(result);
  }).catch((e) => { if (currentWorker.current === workerId) setError(e.message); }), [workerId]);
  useEffect(() => { void refresh(); }, [refresh]);

  const onKhata = useCallback((result: Khata) => { if (result.worker.id === currentWorker.current) setKhata(result); }, []);
  const onResponse = useCallback((r: VoiceResponse) => onKhata(r.khata), [onKhata]);
  const openShikayat = useCallback((id: string) => { location.hash = `#/shikayat/${id}`; }, []);
  const closeShikayat = useCallback(() => { history.replaceState(null, "", location.pathname + location.search); setShikayat(null); }, []);
  const onFallback = useCallback(() => setMode(browserSttSupported ? "browser" : "type"), []);
  const onCallChange = useCallback((on: boolean) => { inCall.current = on; setCallActive(on); }, []);

  const reset = async () => {
    if (!confirm("Demo ka data shuru jaisa kar dein? (Reset the demo data?)")) return;
    await api.reset();
    closeShikayat();
    await refresh();
    onCallChange(false);
    setEpoch((e) => e + 1);
  };

  const worker = workers.find((w) => w.id === workerId);
  const selectedKhata = khata?.worker.id === workerId ? khata : null;
  const modeOk = (m: Mode) => (m === "sarvam" ? !!config?.sarvam && recorderSupported : m === "browser" ? browserSttSupported : true);

  return (
    <div className="app-shell">
      <header className="masthead">
        <div className="masthead-in">
          <div className="mark">
            <span className="wordmark">Hello<em>Pay</em></span>
            <span className="tagline" lang="hi">बोल के हिसाब</span>
          </div>
          <nav className="workers" aria-label="Kiska khata">
            {workers.map((w) => (
              <button key={w.id} className={w.id === workerId ? "on" : ""} aria-current={w.id === workerId} onClick={() => {
                if (w.id !== workerId) { onCallChange(false); setWorkerId(w.id); }
              }}>
                {w.name}<small>{w.workType}</small>
              </button>
            ))}
          </nav>
          <div className="mast-tools">
            <label className="voicepick">
              <span>Awaaz</span>
              <select aria-label="Awaaz" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
                <option value="sarvam" disabled={!modeOk("sarvam")}>Sarvam</option>
                <option value="browser" disabled={!modeOk("browser")}>Browser</option>
                <option value="type">Sirf likh kar</option>
              </select>
            </label>
            <button className="mast-link" onClick={reset}>Demo shuru se</button>
            <button
              type="button"
              className="theme-toggle"
              aria-label="Dark theme"
              aria-pressed={darkTheme}
              title={darkTheme ? "Switch to light theme" : "Switch to dark theme"}
              onClick={() => setDarkTheme((dark) => !dark)}
            >
              <Icon name={darkTheme ? "sun" : "moon"} size={18} />
              <span aria-hidden="true">{darkTheme ? "Light" : "Dark"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="sheet-area">
        {config?.publicDemo && <p className="note">Public demo with a shared sample ledger. Use fictional names and phone numbers.</p>}
        {stale && (
          <p className="note">App ka naya version aaya hai. <button className="linkbtn" onClick={() => location.reload()}>Reload karein</button></p>
        )}
        {error && <p className="note err">{error}</p>}

        <div className={`layout${callActive ? " in-call" : ""}`}>
          {worker ? (
            <PhonePanel
              key={`call-${worker.id}-${epoch}`}
              worker={worker}
              mode={mode}
              serverVoice={!!(config?.serverVoice ?? config?.sarvam)}
              live={!!config?.streaming && mode === "sarvam"}
              onResponse={onResponse}
              onFallback={onFallback}
              onShikayat={openShikayat}
              onCallChange={onCallChange}
            />
          ) : <section className="callbox" />}
          {selectedKhata ? <KhataPanel key={`khata-${workerId}-${epoch}`} khata={selectedKhata} onShikayat={openShikayat} onKhata={onKhata} /> : <section className="khata">Khata khul raha hai...</section>}
          {selectedKhata && <WeekOverview key={`week-${workerId}-${epoch}`} entries={selectedKhata.entries} />}
        </div>
      </main>

      <footer className="foot">
        <span>HelloPay demo</span>
        {config?.callbackNumber && <span>Registered phone se missed call <a className="linkbtn" href={`tel:${config.callbackNumber}`}>{config.callbackNumber}</a></span>}
        <span>India Labourline <b>1800 833 9020</b></span>
      </footer>

      {shikayat && selectedKhata && <Shikayat khata={selectedKhata} thekedarId={shikayat} onClose={closeShikayat} />}
    </div>
  );
}
