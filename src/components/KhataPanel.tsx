import { useEffect, useRef, useState } from "react";
import type { Entry, Khata, ThekedarTotals } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Icon } from "./Icon.tsx";

const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const dayMon = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const weekday = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short" });

let audioEl: HTMLAudioElement | null = null;
function playRecording(url: string) {
  audioEl?.pause();
  audioEl = new Audio(url);
  void audioEl.play().catch(() => {});
}

function Row({ e, fresh }: { e: Entry; fresh: boolean }) {
  return (
    <tr className={`${e.status} ${fresh ? "fresh" : ""}`}>
      <td className="c-date"><b>{dayMon(e.date)}</b><small>{weekday(e.date)}</small></td>
      <td className="c-site">{e.site || "-"}</td>
      <td className="num">{rs(e.wage)}</td>
      <td className="num">{rs(e.paid)}{e.paid > 0 && e.paidType !== "cash" && <small>{e.paidType}</small>}</td>
      <td className="c-stamp"><span className={`stamp ${e.status}`}>{e.status}</span></td>
      <td className="c-play">
        {e.audioUrl && <button className="play" title="Uski awaaz suniye" onClick={() => playRecording(e.audioUrl!)}><Icon name="play" size={11} /></button>}
      </td>
    </tr>
  );
}

function smsText(k: Khata, t: ThekedarTotals) {
  return `HelloPay: ${k.worker.name} ne aapke yahan ${t.din} din kaam kiya${t.thekedar.site ? ` (${t.thekedar.site} site)` : ""}. Banta ${rs(t.banta)}, mila ${rs(t.mila)}, baaki ${rs(t.baaki)}. Galat ho to ${k.worker.name} ko ${k.worker.phone} pe call karein.`;
}

function EditThekedar({ t, onDone, onCancel }: { t: ThekedarTotals["thekedar"]; onDone: (k: Khata) => void; onCancel: () => void }) {
  const [name, setName] = useState(t.name);
  const [site, setSite] = useState(t.site);
  const [phone, setPhone] = useState(t.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try { onDone((await api.updateThekedar(t.id, { name, site, phone })).khata); }
    catch (e2) { setErr((e2 as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <form className="addform editform" onSubmit={save}>
      <label><span>Naam</span><input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={40} /></label>
      <label><span>Site</span><input value={site} onChange={(e) => setSite(e.target.value)} placeholder="jaise Lashkar" maxLength={40} autoFocus /></label>
      <label><span>Phone</span><input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98270 12345" inputMode="numeric" maxLength={14} /></label>
      {err && <p className="addform-err">{err}</p>}
      <div className="addform-btns">
        <button type="submit" className="act dark" disabled={busy || name.trim().length < 2}>{busy ? "Badal rahe hain..." : "Badal dijiye"}</button>
        <button type="button" className="linkbtn" onClick={onCancel}>Rehne dijiye</button>
      </div>
      <p className="addform-tip">Call mein bhi bol sakte hain: "{t.name} ji ki site Lashkar hai".</p>
    </form>
  );
}

function Page({ k, t, flash, fresh, onShikayat, onKhata }: { k: Khata; t: ThekedarTotals; flash: boolean; fresh: Set<string>; onShikayat: () => void; onKhata: (k: Khata) => void }) {
  const [sms, setSms] = useState(false);
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const entries = k.entries.filter((e) => e.thekedarId === t.thekedar.id);
  const shown = all ? entries : entries.slice(-6);
  const state = t.baaki > 0 ? "owed" : t.baaki < 0 ? "advance" : "clear";
  return (
    <article className={`page ${flash ? "flash" : ""}`}>
      <header className="page-head">
        <div className="page-who">
          <h3>{t.thekedar.name} ji <span lang="hi">{t.thekedar.nameHi} जी</span></h3>
          <p>
            {t.thekedar.site ? `${t.thekedar.site} site` : "site nahi bataya"} ·{" "}
            {t.thekedar.phone ? t.thekedar.phone.replace(/(\d{5})(\d{5})/, "$1 $2") : "phone nahi pata"}
            {!editing && <> · <button className="linkbtn small" onClick={() => setEditing(true)}>badliye</button></>}
          </p>
        </div>
        <div className={`page-baaki ${state}`}>
          <span>{state === "owed" ? "baaki" : state === "advance" ? "advance liya" : "hisaab barabar"}</span>
          <b>{rs(Math.abs(t.baaki))}</b>
        </div>
      </header>
      {editing && <EditThekedar t={t.thekedar} onCancel={() => setEditing(false)} onDone={(nk) => { setEditing(false); onKhata(nk); }} />}

      {entries.length > 0 ? (
        <div className="ledger-wrap">
          <table className="ledger">
            <thead>
              <tr><th>Tareekh</th><th className="c-site">Site</th><th className="num">Dihadi</th><th className="num">Mila</th><th /><th /></tr>
            </thead>
            <tbody>
              {shown.map((e) => <Row key={e.id} e={e} fresh={fresh.has(e.id)} />)}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2}>Jod, {t.din} din pakka</td>
                <td className="num"><span className="dbl">{rs(t.banta)}</span></td>
                <td className="num"><span className="dbl">{rs(t.mila)}</span></td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <p className="page-empty">Abhi koi din nahi likha. Call karke boliye: "Aaj {t.thekedar.name} ki site pe kaam kiya, 600 dihadi, 300 mile".</p>
      )}
      {entries.length > 6 && (
        <button className="linkbtn" onClick={() => setAll((a) => !a)}>{all ? "Sirf haal ke din" : `Pichhle ${entries.length - 6} din bhi dikhaiye`}</button>
      )}

      <footer className="page-actions">
        {t.baaki > 0 && <button className="act red" onClick={onShikayat}><Icon name="file" size={15} /> Shikayat parcha banaiye</button>}
        <button className="act" onClick={() => setSms((s) => !s)} aria-expanded={sms}><Icon name="message" size={15} /> Thekedar ko hafte ka SMS</button>
      </footer>
      {sms && (
        <div className="sms">
          <p className="sms-note">Yeh SMS tabhi jaata hai jab {k.worker.name} chahe. Prototype mein bheja nahi jaata.</p>
          <p className="sms-text">{smsText(k, t)}</p>
        </div>
      )}
    </article>
  );
}

function AddThekedar({ workerId, onDone, onCancel }: { workerId: string; onDone: (k: Khata, id: string) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [site, setSite] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => { first.current?.focus(); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api.addThekedar(workerId, name, site, phone);
      onDone(r.khata, r.thekedar.id);
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="addform" onSubmit={submit}>
      <p className="addform-title">Naya thekedar jodiye</p>
      <label>
        <span>Naam</span>
        <input ref={first} value={name} onChange={(e) => setName(e.target.value)} placeholder="jaise Gupta" required minLength={2} maxLength={40} />
      </label>
      <label>
        <span>Site</span>
        <input value={site} onChange={(e) => setSite(e.target.value)} placeholder="jaise Lashkar" maxLength={40} />
      </label>
      <label>
        <span>Phone <small>(agar pata ho)</small></span>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98270 12345" inputMode="numeric" maxLength={14} />
      </label>
      {err && <p className="addform-err">{err}</p>}
      <div className="addform-btns">
        <button type="submit" className="act dark" disabled={busy || name.trim().length < 2}>{busy ? "Jod rahe hain..." : "Jodiye"}</button>
        <button type="button" className="linkbtn" onClick={onCancel}>Rehne dijiye</button>
      </div>
      <p className="addform-tip">Call mein bhi bol sakte hain: "Naya thekedar jodna hai".</p>
    </form>
  );
}

export default function KhataPanel({ khata, onShikayat, onKhata }: { khata: Khata; onShikayat: (thekedarId: string) => void; onKhata: (k: Khata) => void }) {
  const [adding, setAdding] = useState(false);
  const owed = khata.totals.reduce((s, t) => s + Math.max(0, t.baaki), 0);
  const earned = khata.totals.reduce((s, t) => s + t.banta, 0);
  const paid = khata.totals.reduce((s, t) => s + t.mila, 0);
  const days = khata.totals.reduce((s, t) => s + t.din, 0);
  const owingCount = khata.totals.filter((t) => t.baaki > 0).length;
  const pages = khata.totals.filter((t) => t.din > 0 || khata.entries.some((e) => e.thekedarId === t.thekedar.id) || t.thekedar.id.startsWith("t_"));
  const idle = khata.totals.filter((t) => !pages.includes(t));
  const loose = khata.entries.filter((e) => !e.thekedarId);
  const kachcha = khata.entries.filter((e) => e.status === "kachcha").length;

  // Show what just changed: the page flashes, new rows get a highlighter mark
  const prevSig = useRef<Map<string, string>>(new Map());
  const seen = useRef<Set<string> | null>(null);
  const [flashing, setFlashing] = useState<Set<string>>(new Set());
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    const changed = new Set<string>();
    for (const t of khata.totals) {
      const sig = `${t.din}|${t.banta}|${t.mila}`;
      const before = prevSig.current.get(t.thekedar.id);
      if ((before !== undefined && before !== sig) || (before === undefined && prevSig.current.size > 0)) changed.add(t.thekedar.id);
      prevSig.current.set(t.thekedar.id, sig);
    }
    const ids = new Set(khata.entries.map((e) => e.id));
    const added = seen.current ? new Set([...ids].filter((id) => !seen.current!.has(id))) : new Set<string>();
    seen.current = ids;
    if (changed.size || added.size) {
      setFlashing(changed);
      setFresh(added);
      const tm = setTimeout(() => setFlashing(new Set()), 1600);
      return () => clearTimeout(tm);
    }
  }, [khata]);
  useEffect(() => { prevSig.current = new Map(); seen.current = null; setAdding(false); }, [khata.worker.id]);

  return (
    <section className="khata" aria-label="Khata">
      <header className="khata-top">
        <div>
          <h2 className="khata-title">{khata.worker.name} ka khata <span lang="hi">{khata.worker.nameHi} का खाता</span></h2>
          <p className="khata-meta">{khata.worker.workType} · {khata.worker.village}</p>
        </div>
        <p className="khata-note">Yeh {khata.worker.name} ka apna record hai, kanooni saboot nahi.</p>
      </header>

      <div className="statement">
        <div className="statement-sum">
          <span>Kul baaki</span>
          <b>{rs(owed)}</b>
        </div>
        <p className="statement-line">
          {owingCount > 0 ? `${owingCount} thekedar pe` : "Kisi pe kuch baaki nahi"} · {days} din ka kaam · {rs(earned)} banta · {rs(paid)} mila
          {kachcha > 0 && <> · <span className="warn-ink">{kachcha} kachcha entry</span></>}
        </p>
      </div>

      <div className="khata-bar">
        {!adding && <button className="act" onClick={() => setAdding(true)}><b>+</b> Naya thekedar</button>}
        {idle.length > 0 && !adding && (
          <span className="idle-list">Aur thekedar: {idle.map((t) => `${t.thekedar.name} ji${t.thekedar.site ? ` (${t.thekedar.site})` : ""}`).join(", ")}</span>
        )}
      </div>
      {adding && (
        <AddThekedar
          workerId={khata.worker.id}
          onCancel={() => setAdding(false)}
          onDone={(k) => { setAdding(false); onKhata(k); }}
        />
      )}

      {pages.map((t) => (
        <Page key={t.thekedar.id} k={khata} t={t} flash={flashing.has(t.thekedar.id)} fresh={fresh} onShikayat={() => onShikayat(t.thekedar.id)} onKhata={onKhata} />
      ))}
      {pages.length === 0 && !adding && <p className="page-empty">Abhi koi entry nahi. Call karke aaj ka kaam boliye.</p>}

      {loose.length > 0 && (
        <article className="page loose">
          <header className="page-head"><div className="page-who"><h3>Kachchi recordings</h3><p>Awaaz saaf nahi thi. Recording rakh li hai, hisaab mein nahi judi.</p></div></header>
          <div className="ledger-wrap">
            <table className="ledger"><tbody>{loose.map((e) => <Row key={e.id} e={e} fresh={false} />)}</tbody></table>
          </div>
        </article>
      )}
    </section>
  );
}
