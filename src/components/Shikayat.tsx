import { useEffect, useState } from "react";
import type { Khata } from "../../shared/types.ts";
import { Icon } from "./Icon.tsx";

const LABOURLINE = "1800 833 9020";
const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const day = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** The complaint sheet, shown over the app so closing it keeps the call going. */
export default function Shikayat({ khata, thekedarId, onClose }: { khata: Khata; thekedarId: string; onClose: () => void }) {
  const tot = khata.totals.find((t) => t.thekedar.id === thekedarId);
  const [coworkers, setCoworkers] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.classList.add("sheet-open");
    return () => { window.removeEventListener("keydown", onKey); document.body.classList.remove("sheet-open"); };
  }, [onClose]);

  if (!tot) {
    return (
      <div className="sheet-backdrop" onClick={onClose}>
        <div className="sheet" onClick={(e) => e.stopPropagation()}>
          <p>Yeh thekedar is khate mein nahi mila.</p>
          <button className="btn" onClick={onClose}>Wapas</button>
        </div>
      </div>
    );
  }
  const t = tot.thekedar;
  const w = khata.worker;
  const entries = khata.entries.filter((e) => e.thekedarId === thekedarId && e.status === "pakka");

  const summary =
    `Shikayat parcha (HelloPay)\n` +
    `Worker: ${w.name}, ${w.phone}, ${w.village}\n` +
    `Thekedar: ${t.name} ji, ${t.phone || "phone nahi"}\n` +
    `Site: ${t.site}${t.siteAddress ? `, ${t.siteAddress}` : ""}\n` +
    `${tot.din} din kaam, banta ${rs(tot.banta)}, mila ${rs(tot.mila)}, baaki ${rs(tot.baaki)}\n` +
    entries.map((e) => `${e.date}: ${e.kind === "payment" ? "jama" : `dihadi ${rs(e.wage)}, mile`} ${rs(e.paid)} ${e.paid ? e.paidType : ""}`).join("\n") +
    `\nIndia Labourline: ${LABOURLINE}`;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Shikayat parcha" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-bar no-print">
          <button className="btn ghost" onClick={onClose}><Icon name="x" size={18} /> Band karein</button>
          <div className="sheet-actions">
            <button className="btn" onClick={() => window.print()}><Icon name="printer" size={18} /> Print / PDF</button>
            <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent(summary)}`} target="_blank" rel="noreferrer"><Icon name="chat" size={18} /> WhatsApp pe bhejein</a>
            <a className="btn call" href="tel:18008339020"><Icon name="phone" size={18} /> Labourline ko call karein</a>
          </div>
        </div>

        <article className="parcha">
          <header className="parcha-head">
            <div>
              <h1 lang="hi">मज़दूरी बकाया की शिकायत</h1>
              <h2>Complaint of unpaid wages</h2>
            </div>
            <div className="parcha-brand">Hello<em>Pay</em></div>
          </header>
          <p className="parcha-sub">Banaya: {fmt(new Date().toISOString())}. Ismein worker ki pakki entries aur darj kiye gaye badlav hain.</p>

          <section className="parcha-grid">
            <div className="pbox">
              <h3><span lang="hi">मज़दूर</span> Worker</h3>
              <p><b>{w.name}</b> ({w.nameHi})<br />Phone: {w.phone}<br />Gaon / Village: {w.village}<br />Kaam / Work: {w.workType}</p>
            </div>
            <div className="pbox">
              <h3><span lang="hi">ठेकेदार</span> Contractor</h3>
              <p><b>{t.name} ji</b> ({t.nameHi} जी)<br />Phone: {t.phone || "nahi pata / not known"}<br />Site: {t.site}<br />Pata / Address: {t.siteAddress || "nahi pata / not known"}</p>
            </div>
            <div className="pbox">
              <h3><span lang="hi">साथी मज़दूर</span> Co-workers</h3>
              <input className="no-print" value={coworkers} onChange={(e) => setCoworkers(e.target.value)} placeholder="Gawahon ke naam likhiye" />
              <p className="print-only">{coworkers || "________________________"}</p>
            </div>
          </section>

          <section className="parcha-totals">
            <div><span>Din / Days</span><b>{tot.din}</b></div>
            <div><span>Banta / Earned</span><b>{rs(tot.banta)}</b></div>
            <div><span>Mila / Paid</span><b>{rs(tot.mila)}</b></div>
            <div className="owed"><span>Baaki / Owed</span><b>{rs(tot.baaki)}</b></div>
          </section>

          <div className="table-wrap">
            <table className="parcha-table">
              <thead>
                <tr><th>Tareekh / Date</th><th>Site</th><th>Dihadi</th><th>Mile</th><th>Kaise</th><th>Worker ne kya bola / What he said</th></tr>
              </thead>
              <tbody>
                {entries.map((d) => (
                  <tr key={d.id}>
                    <td>{day(d.date)}</td><td>{d.site}</td><td>{d.kind === "payment" ? "Jama" : rs(d.wage)}</td><td>{rs(d.paid)}</td><td>{d.paid ? d.paidType : "-"}</td>
                    <td className="said">
                      <span lang="hi">{d.transcript}</span> <span className="when">({fmt(d.createdAt)})</span>
                      {d.revisions?.map((rev, i) => (
                        <div className="when" key={i}>
                          Badlav ({fmt(rev.at)}) {d.kind !== "payment" && `${rs(rev.before.wage)} → ${rs(rev.after.wage)} dihadi, `}
                          {rs(rev.before.paid)} ({rev.before.paidType}) → {rs(rev.after.paid)} ({rev.after.paidType}) mila.
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <footer className="parcha-foot">
            <p><b>India Labourline: {LABOURLINE}</b> (muft / toll free). Mazdoori ke jhagdon mein madad karti hai.</p>
            <p className="fine">Yeh worker ka apna record hai, kanooni saboot nahi. This is the worker's own record, not legal proof.</p>
          </footer>
        </article>
      </div>
    </div>
  );
}
