import { useCallback, useEffect, useState } from "react";
import type { AppConfig, Khata, VoiceResponse, Worker } from "../shared/types.ts";
import { api } from "./api.ts";
import { browserSttSupported, hasHindiVoice, recorderSupported } from "./voice.ts";
import PhonePanel, { type Mode } from "./components/PhonePanel.tsx";
import KhataPanel from "./components/KhataPanel.tsx";
import Shikayat from "./components/Shikayat.tsx";

const route = () => {
  const m = location.hash.match(/^#\/shikayat\/([\w-]+)$/);
  return m ? m[1] : null;
};

export default function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [workerId, setWorkerId] = useState("ramesh");
  const [khata, setKhata] = useState<Khata | null>(null);
  const [mode, setMode] = useState<Mode>("browser");
  const [shikayat, setShikayat] = useState<string | null>(route());
  const [hindiVoice, setHindiVoice] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0); // bumps on reset so the call restarts

  useEffect(() => {
    Promise.all([api.config(), api.workers()])
      .then(([c, ws]) => {
        setConfig(c);
        setWorkers(ws);
        setMode(c.sarvam && recorderSupported ? "sarvam" : browserSttSupported ? "browser" : "type");
      })
      .catch((e) => setError(`Server se baat nahi ho payi: ${e.message}`));
    void hasHindiVoice().then(setHindiVoice);
    const onHash = () => setShikayat(route());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const refresh = useCallback(() => api.khata(workerId).then(setKhata).catch((e) => setError(e.message)), [workerId]);
  useEffect(() => { void refresh(); }, [refresh]);

  const onResponse = useCallback((r: VoiceResponse) => {
    setKhata(r.khata);
    if (r.openShikayat) setTimeout(() => { location.hash = `#/shikayat/${r.openShikayat}`; }, 2500);
  }, []);

  const onFallback = useCallback(() => setMode(browserSttSupported ? "browser" : "type"), []);

  const reset = async () => {
    if (!confirm("Demo data wapas shuru se? (Reset demo data?)")) return;
    await api.reset();
    location.hash = "";
    await refresh();
    setEpoch((e) => e + 1);
  };

  const worker = workers.find((w) => w.id === workerId);

  if (shikayat && khata) {
    return <Shikayat khata={khata} thekedarId={shikayat} onBack={() => { location.hash = ""; }} />;
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden>₹</span>
          <div>
            <div className="brand-name">HelloPay</div>
            <div className="brand-sub">Bol ke hisaab · a wage diary filled by voice</div>
          </div>
        </div>
        <div className="controls">
          <label>
            <span>Worker</span>
            <select value={workerId} onChange={(e) => setWorkerId(e.target.value)}>
              {workers.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.workType})</option>)}
            </select>
          </label>
          <label>
            <span>Awaaz</span>
            <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
              <option value="sarvam" disabled={!config?.sarvam || !recorderSupported}>Sarvam{config && !config.sarvam ? " (key not set)" : ""}</option>
              <option value="browser" disabled={!browserSttSupported}>Browser (free){!browserSttSupported ? " (not supported)" : ""}</option>
              <option value="type">Sirf likh kar</option>
            </select>
          </label>
          <button className="ghost" onClick={reset}>Reset demo</button>
        </div>
      </header>

      {config && !config.sarvam && (
        <div className="banner">
          Sarvam key not set, so the app uses the browser's own Hindi speech (Chrome or Edge) and our rules-based parser. Everything works. Add <code>SARVAM_API_KEY</code> to <code>.env</code> for better accuracy.
        </div>
      )}
      {!hindiVoice && mode !== "sarvam" && (
        <div className="banner soft">Is browser mein Hindi awaaz nahi mili, isliye jawab screen pe padhiye. (No Hindi voice found in this browser. Replies are shown on screen.)</div>
      )}
      {error && <div className="banner err">{error}</div>}

      <main className="layout">
        {worker && <PhonePanel key={`${worker.id}-${epoch}`} worker={worker} mode={mode} onResponse={onResponse} onFallback={onFallback} />}
        {khata ? <KhataPanel khata={khata} onShikayat={(id) => { location.hash = `#/shikayat/${id}`; }} /> : <section className="khata muted">Khata khul raha hai...</section>}
      </main>

      <footer className="foot">
        Prototype. Real use: a missed call that rings back, or a WhatsApp voice note. Pressing the talk button while a reply plays stops it. India Labourline 1800 833 9020.
      </footer>
    </div>
  );
}
