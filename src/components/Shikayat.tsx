import { useState } from "react";
import type { Khata } from "../../shared/types.ts";

const LABOURLINE = "1800 833 9020";
const rs = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const day = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

export default function Shikayat({ khata, thekedarId, onBack }: { khata: Khata; thekedarId: string; onBack: () => void }) {
  const tot = khata.totals.find((t) => t.thekedar.id === thekedarId);
  const [coworkers, setCoworkers] = useState("");
  if (!tot) return <div className="shikayat"><button className="link-btn" onClick={onBack}>← Wapas</button><p>Thekedar nahi mila.</p></div>;
  const t = tot.thekedar;
  const w = khata.worker;
  const days = khata.entries.filter((e) => e.thekedarId === thekedarId && e.status === "pakka");

  const summary =
    `Shikayat parcha (HelloPay)\n` +
    `Worker: ${w.name}, ${w.phone}, ${w.village}\n` +
    `Thekedar: ${t.name} ji, ${t.phone || "phone nahi"}\n` +
    `Site: ${t.site}${t.siteAddress ? `, ${t.siteAddress}` : ""}\n` +
    `${tot.din} din kaam, banta ${rs(tot.banta)}, mila ${rs(tot.mila)}, baaki ${rs(tot.baaki)}\n` +
    days.map((d) => `${d.date}: dihadi ${rs(d.wage)}, mile ${rs(d.paid)} ${d.paid ? d.paidType : ""}`).join("\n") +
    `\nIndia Labourline: ${LABOURLINE}`;

  return (
    <div className="shikayat">
      <div className="no-print shikayat-bar">
        <button className="link-btn" onClick={onBack}>← Khata pe wapas</button>
        <div className="shikayat-actions">
          <button onClick={() => window.print()}>Print / PDF</button>
          <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent(summary)}`} target="_blank" rel="noreferrer">WhatsApp pe bhejein</a>
          <a className="btn call" href="tel:18008339020">Labourline ko call karein</a>
        </div>
      </div>

      <article className="parcha">
        <header>
          <h1 lang="hi">मज़दूरी बकाया की शिकायत</h1>
          <h2>Complaint of unpaid wages</h2>
          <p className="muted small">Banaya: {fmt(new Date().toISOString())} · HelloPay. Yeh worker ka apna record hai, har din bol kar aur "haan" kehkar pakka kiya gaya.</p>
        </header>

        <section className="parcha-grid">
          <div>
            <h3 lang="hi">मज़दूर <span>Worker</span></h3>
            <p><b>{w.name}</b> ({w.nameHi})<br />Phone: {w.phone}<br />Gaon / Village: {w.village}<br />Kaam / Work: {w.workType}</p>
          </div>
          <div>
            <h3 lang="hi">ठेकेदार <span>Contractor</span></h3>
            <p><b>{t.name} ji</b> ({t.nameHi} जी)<br />Phone: {t.phone || "nahi pata / not known"}<br />Site: {t.site}<br />Pata / Address: {t.siteAddress || "nahi pata / not known"}</p>
          </div>
          <div className="coworkers">
            <h3 lang="hi">साथी मज़दूर <span>Co-workers (witnesses)</span></h3>
            <input className="no-print" value={coworkers} onChange={(e) => setCoworkers(e.target.value)} placeholder="Naam likhiye / names" />
            <p className="print-only">{coworkers || "________________________"}</p>
          </div>
        </section>

        <section className="parcha-totals">
          <div><span>Din / Days</span><b>{tot.din}</b></div>
          <div><span>Banta / Earned</span><b>{rs(tot.banta)}</b></div>
          <div><span>Mila / Paid</span><b>{rs(tot.mila)}</b></div>
          <div className="owed"><span>Baaki / Owed</span><b>{rs(tot.baaki)}</b></div>
        </section>

        <table className="parcha-table">
          <thead>
            <tr><th>Tareekh / Date</th><th>Site</th><th>Dihadi / Wage</th><th>Mile / Paid</th><th>Kaise / Mode</th><th>Worker ne kya bola (time) / What the worker said</th></tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.id}>
                <td>{day(d.date)}</td><td>{d.site}</td><td>{rs(d.wage)}</td><td>{rs(d.paid)}</td><td>{d.paid ? d.paidType : "-"}</td>
                <td className="said">{d.transcript} <span className="muted">({fmt(d.createdAt)})</span></td>
              </tr>
            ))}
          </tbody>
        </table>

        <footer className="parcha-foot">
          <p><b>India Labourline: {LABOURLINE}</b> (muft / toll free). Mazdoori ke jhagdon mein madad karti hai.</p>
          <p className="muted small">Note: yeh worker ka apna record hai, kanooni saboot nahi. This is the worker's own record, not legal proof.</p>
        </footer>
      </article>
    </div>
  );
}
