import { useState } from "react";
import type { Entry, Khata, ThekedarTotals } from "../../shared/types.ts";

const rs = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const fmtDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const PAID_LABEL: Record<string, string> = { cash: "cash", UPI: "UPI", kharchi: "kharchi", advance: "advance" };

function EntryRow({ e }: { e: Entry }) {
  return (
    <li className="entry">
      <span className="entry-date">{fmtDate(e.date)}</span>
      <span className="entry-site">{e.site || "-"}</span>
      <span className="entry-money">
        {rs(e.wage)} <span className="muted">dihadi</span> · {rs(e.paid)} <span className="muted">mile{e.paid ? ` (${PAID_LABEL[e.paidType]})` : ""}</span>
      </span>
      <span className={`tag ${e.status}`}>{e.status}</span>
      {e.audioUrl ? (
        <button className="play" title="Recording suniye" onClick={() => void new Audio(e.audioUrl!).play()}>▶</button>
      ) : <span className="play-empty" />}
    </li>
  );
}

function smsText(k: Khata, t: ThekedarTotals) {
  return `HelloPay: ${k.worker.name} ne aapke yahan ${t.din} din kaam kiya (${t.thekedar.site} site). Banta ${rs(t.banta)}, mila ${rs(t.mila)}, baaki ${rs(t.baaki)}. Galat ho to ${k.worker.name} ko ${k.worker.phone} pe call karein.`;
}

function Card({ k, t, onShikayat }: { k: Khata; t: ThekedarTotals; onShikayat: () => void }) {
  const [sms, setSms] = useState(false);
  const entries = k.entries.filter((e) => e.thekedarId === t.thekedar.id).slice().reverse();
  return (
    <article className="card">
      <header className="card-head">
        <div>
          <h3>{t.thekedar.name} ji <span className="hi" lang="hi">{t.thekedar.nameHi} जी</span></h3>
          <div className="muted small">{t.thekedar.site ? `${t.thekedar.site} site` : "Site nahi bataya"}{t.thekedar.phone ? ` · ${t.thekedar.phone}` : " · phone nahi hai"}</div>
        </div>
        <div className="baaki">
          <div className="baaki-label">baaki</div>
          <div className={`baaki-num ${t.baaki > 0 ? "owed" : ""}`}>{rs(t.baaki)}</div>
        </div>
      </header>
      <div className="stats">
        <div><b>{t.din}</b><span>din</span></div>
        <div><b>{rs(t.banta)}</b><span>banta</span></div>
        <div><b>{rs(t.mila)}</b><span>mila</span></div>
      </div>
      <ul className="entries">{entries.map((e) => <EntryRow key={e.id} e={e} />)}</ul>
      <div className="card-actions">
        {t.baaki > 0 && <button className="link-btn" onClick={onShikayat}>Shikayat parcha</button>}
        <button className="link-btn" onClick={() => setSms((s) => !s)}>{sms ? "SMS chhupao" : "Thekedar ko SMS (preview)"}</button>
      </div>
      {sms && (
        <div className="sms">
          <div className="muted small">Hafte ka SMS, sirf tab jab worker chalu kare. Prototype mein bheja nahi jaata.</div>
          <p>{smsText(k, t)}</p>
        </div>
      )}
    </article>
  );
}

export default function KhataPanel({ khata, onShikayat }: { khata: Khata; onShikayat: (thekedarId: string) => void }) {
  const total = khata.totals.reduce((s, t) => s + Math.max(0, t.baaki), 0);
  const cards = khata.totals.filter((t) => t.din > 0 || khata.entries.some((e) => e.thekedarId === t.thekedar.id));
  const loose = khata.entries.filter((e) => !e.thekedarId || (e.status === "kachcha" && !khata.totals.some((t) => t.thekedar.id === e.thekedarId)));
  const kachcha = khata.entries.filter((e) => e.status === "kachcha").length;

  return (
    <section className="khata" aria-label="Khata">
      <header className="khata-head">
        <div>
          <h2>{khata.worker.name} ka khata <span className="hi" lang="hi">{khata.worker.nameHi} का खाता</span></h2>
          <div className="muted small">{khata.worker.workType} · {khata.worker.village} · aapka apna record, kanooni saboot nahi</div>
        </div>
        <div className="total">
          <div className="baaki-label">kul baaki</div>
          <div className="total-num">{rs(total)}</div>
          {kachcha > 0 && <div className="muted small">{kachcha} kachcha entry</div>}
        </div>
      </header>
      <div className="cards">
        {cards.map((t) => <Card key={t.thekedar.id} k={khata} t={t} onShikayat={() => onShikayat(t.thekedar.id)} />)}
        {cards.length === 0 && <p className="muted">Abhi koi entry nahi. Call karke aaj ka kaam boliye.</p>}
      </div>
      {loose.length > 0 && (
        <div className="card loose">
          <h3>Kachcha recordings</h3>
          <div className="muted small">Awaaz saaf nahi thi. Recording rakh li hai, hisaab mein nahi judi.</div>
          <ul className="entries">{loose.map((e) => <EntryRow key={e.id} e={e} />)}</ul>
        </div>
      )}
    </section>
  );
}
