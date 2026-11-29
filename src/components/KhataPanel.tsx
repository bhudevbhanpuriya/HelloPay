import { useEffect, useRef, useState } from "react";
import type { Entry, EntryAmounts, Khata, PaidType, ThekedarTotals } from "../../shared/types.ts";
import { indianPhone, PAID_TYPES, PAYMENT_MAX, validAmounts, WAGE_MAX, WAGE_MIN, weekPeriod, weeklyTotals } from "../../shared/ledger.ts";
import { api } from "../api.ts";
import { Icon } from "./Icon.tsx";

const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const dayMon = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const weekday = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short" });

const entryFilters = [
  { value: "all", label: "Sab" },
  { value: "work", label: "Kaam" },
  { value: "payment", label: "Jama" },
  { value: "pending", label: "Kachcha" },
] as const;
type EntryFilter = typeof entryFilters[number]["value"];
const shortNumber = /^\d{1,2}$/;

function matchesFilter(entry: Entry, filter: EntryFilter) {
  if (filter === "all") return true;
  if (filter === "pending") return entry.status === "kachcha";
  return entry.status === "pakka" && (entry.kind ?? "work") === filter;
}

let audioEl: HTMLAudioElement | null = null;
function playRecording(url: string) {
  audioEl?.pause();
  audioEl = new Audio(url);
  void audioEl.play().catch(() => {});
}

function Row({ e, fresh, onEdit }: { e: Entry; fresh: boolean; onEdit?: () => void }) {
  const payment = e.kind === "payment";
  return (
    <tr className={`${e.status} ${fresh ? "fresh" : ""}`}>
      <td className="c-date">
        <b>{dayMon(e.date)}</b><small>{weekday(e.date)}</small>
        {e.site && <small className="mobile-site">{e.site}</small>}
      </td>
      <td className="c-site">{e.site || "-"}</td>
      <td className="num">{payment ? "—" : rs(e.wage)}</td>
      <td className="num">{rs(e.paid)}{payment ? <small>Jama · {e.paidType}</small> : e.paid > 0 && e.paidType !== "cash" && <small>{e.paidType}</small>}</td>
      <td className="c-stamp"><span className={`stamp ${e.status}`}>{e.status}</span></td>
      <td className="c-play">
        <div className="entry-actions">
          {e.audioUrl && <button className="play" title="Uski awaaz suniye" aria-label="Uski awaaz suniye" onClick={() => playRecording(e.audioUrl!)}><Icon name="play" size={12} /></button>}
          {onEdit && <button className="play" title="Entry badliye" aria-label={`${dayMon(e.date)} ki entry badliye`} onClick={onEdit}><Icon name="edit" size={15} /></button>}
        </div>
      </td>
    </tr>
  );
}

function ShareWeek({ k, t, onEdit }: { k: Khata; t: ThekedarTotals; onEdit: () => void }) {
  const [previous, setPrevious] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const preview = useRef<HTMLParagraphElement>(null);
  const period = weekPeriod(previous);
  const totals = weeklyTotals(k.entries, period, t.thekedar.id);
  const to = indianPhone(t.thekedar.phone);
  const dates = `${dayMon(period.start)} – ${dayMon(period.end)}`;
  const message = `HelloPay · ${k.worker.name} ka hisaab (${dates})\n${t.thekedar.name} ji${t.thekedar.site ? `, ${t.thekedar.site} site` : ""}: ${totals.days} din kaam, ${rs(totals.earned)} banta, ${rs(totals.paid)} mila. Aaj tak ${rs(Math.abs(t.baaki))} ${t.baaki < 0 ? "advance" : "baaki"}.`;
  const encoded = encodeURIComponent(message);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopyStatus("Hisaab copy ho gaya.");
    } catch {
      if (preview.current) window.getSelection()?.selectAllChildren(preview.current);
      setCopyStatus("Hisaab select ho gaya. Ab copy karein.");
    }
  }

  return (
    <div className="sms">
      <label className="week-picker">Hafte ka hisaab
        <select value={previous ? "previous" : "current"} onChange={(e) => { setPrevious(e.target.value === "previous"); setCopyStatus(""); }}>
          <option value="current">Is hafte</option>
          <option value="previous">Pichhle hafte</option>
        </select>
      </label>
      <p ref={preview} className="sms-text">{message}</p>
      {!to && <p className="sms-note">Bhejne ke liye <button className="linkbtn small" onClick={onEdit}>thekedar ka phone jodiye</button>.</p>}
      <div className="page-actions">
        {to && <>
          <a className="act" href={`https://wa.me/${to.slice(1)}?text=${encoded}`} target="_blank" rel="noreferrer"><Icon name="chat" size={15} /> WhatsApp</a>
          <a className="act" href={`sms:${to}?body=${encoded}`}><Icon name="message" size={15} /> SMS</a>
        </>}
        <button className="act" type="button" onClick={() => void copy()}>Copy</button>
      </div>
      <p className="sms-note" role="status">{copyStatus}</p>
    </div>
  );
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
      <label><span>Site</span><input value={site} onChange={(e) => setSite(e.target.value)} placeholder="jaise Assandh" maxLength={40} autoFocus /></label>
      <label><span>Phone</span><input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98120 12345" inputMode="numeric" maxLength={14} /></label>
      {err && <p className="addform-err">{err}</p>}
      <div className="addform-btns">
        <button type="submit" className="act dark" disabled={busy || name.trim().length < 2}>{busy ? "Badal rahe hain..." : "Badal dijiye"}</button>
        <button type="button" className="linkbtn" onClick={onCancel}>Rehne dijiye</button>
      </div>
      <p className="addform-tip">Call mein bhi bol sakte hain: "{t.name} ji ki site Assandh hai".</p>
    </form>
  );
}

function amountText(amounts: EntryAmounts, payment: boolean) {
  return `${payment ? "" : `${rs(amounts.wage)} dihadi, `}${rs(amounts.paid)} mila (${amounts.paidType})`;
}

function EditEntry({ entry, onSave, onCancel }: { entry: Entry; onSave: (k: Khata) => void; onCancel: () => void }) {
  const payment = entry.kind === "payment";
  const [wage, setWage] = useState(String(entry.wage));
  const [paid, setPaid] = useState(String(entry.paid));
  const [paidType, setPaidType] = useState<PaidType>(entry.paidType);
  const [review, setReview] = useState<EntryAmounts | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const version = useRef(entry.revisions?.length ?? 0).current;
  const revisions = entry.revisions ?? [];

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!review) {
      const amounts = { wage: payment ? 0 : Number(wage), paid: Number(paid), paidType };
      if (!validAmounts(amounts, payment)) { setError("Dihadi aur mile paise dobara dekhiye."); return; }
      setReview(amounts);
      return;
    }
    setBusy(true);
    try { onSave(await api.reviseEntry(entry.workerId, entry.id, version, review)); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <form className="addform editform entry-edit" onSubmit={submit}>
      <p className="addform-title">{dayMon(entry.date)} ki {payment ? "jama" : "entry"} badliye</p>
      {review ? (
        <p className="entry-review"><strong>Purana:</strong> {amountText(entry, payment)}<br /><strong>Naya:</strong> {amountText(review, payment)}</p>
      ) : (
        <>
          {!payment && <label>Dihadi<input type="number" inputMode="numeric" min={WAGE_MIN} max={WAGE_MAX} required autoFocus value={wage} onChange={(e) => setWage(e.target.value)} /></label>}
          <label>Mile<input type="number" inputMode="numeric" min={payment ? 1 : 0} max={PAYMENT_MAX} required autoFocus={payment} value={paid} onChange={(e) => setPaid(e.target.value)} /></label>
          <label>Kaise mile<select value={paidType} onChange={(e) => setPaidType(e.target.value as PaidType)}>{PAID_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
        </>
      )}
      {error && <p className="addform-err" role="alert">{error}</p>}
      <div className="addform-btns">
        <button type="submit" className="act dark" disabled={busy}>{busy ? "Darj ho raha hai…" : review ? "Pakka karein" : "Badlav dekhiye"}</button>
        {review && <button type="button" className="linkbtn" disabled={busy} onClick={() => { setReview(null); setError(""); }}>Wapas</button>}
        <button type="button" className="linkbtn" disabled={busy} onClick={onCancel}>Rehne dijiye</button>
      </div>
      {revisions.length > 0 && (
        <details className="entry-history">
          <summary>Purane badlav ({revisions.length})</summary>
          <ol>{[...revisions].reverse().map((revision, i) => (
            <li key={revisions.length - i}>
              <time dateTime={revision.at}>{new Date(revision.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</time>
              <div>{amountText(revision.before, payment)} → {amountText(revision.after, payment)}</div>
            </li>
          ))}</ol>
        </details>
      )}
    </form>
  );
}

function Page({ k, t, entries, filtered, flash, fresh, onShikayat, onKhata }: { k: Khata; t: ThekedarTotals; entries: Entry[]; filtered: boolean; flash: boolean; fresh: Set<string>; onShikayat: () => void; onKhata: (k: Khata) => void }) {
  const [sms, setSms] = useState(false);
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const [entryId, setEntryId] = useState<string | null>(null);
  const editingEntry = entries.find((e) => e.id === entryId);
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
          <span>{state === "owed" ? "kul baaki" : state === "advance" ? "advance liya" : "hisaab barabar"}</span>
          <b>{rs(Math.abs(t.baaki))}</b>
        </div>
      </header>
      {editing && <EditThekedar t={t.thekedar} onCancel={() => setEditing(false)} onDone={(nk) => { setEditing(false); onKhata(nk); }} />}
      {editingEntry && <EditEntry key={editingEntry.id} entry={editingEntry} onCancel={() => setEntryId(null)} onSave={(nk) => { setEntryId(null); onKhata(nk); }} />}

      {entries.length > 0 ? (
        <div className="ledger-wrap">
          <table className="ledger">
            <thead>
              <tr><th>Tareekh</th><th className="c-site">Site</th><th className="num">Dihadi</th><th className="num">Mila</th><th className="c-stamp">Haal</th><th className="c-play" aria-label="Entry actions" /></tr>
            </thead>
            <tbody>
              {shown.map((e) => <Row key={e.id} e={e} fresh={fresh.has(e.id)} onEdit={e.status === "pakka" ? () => { setEditing(false); setEntryId(e.id); } : undefined} />)}
            </tbody>
            {!filtered && <tfoot>
              <tr>
                <td className="c-date">Jod <small>{t.din} din pakka</small></td>
                <td className="c-site" />
                <td className="num">{rs(t.banta)}</td>
                <td className="num">{rs(t.mila)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>}
          </table>
        </div>
      ) : (
        <p className="page-empty">Abhi koi din nahi likha. Call karke boliye: "Aaj {t.thekedar.name} ki site pe kaam kiya, 600 dihadi, 300 mile".</p>
      )}
      {entries.length > 6 && (
        <button className="linkbtn" onClick={() => setAll((a) => !a)}>{all ? "Sirf haal ki entries" : `Aur ${entries.length - 6} entries dikhaiye`}</button>
      )}

      <footer className="page-actions">
        {t.baaki > 0 && <button className="act red" onClick={onShikayat}><Icon name="file" size={15} /> Shikayat parcha banaiye</button>}
        <button className="act" onClick={() => setSms((s) => !s)} aria-expanded={sms}><Icon name="message" size={15} /> Hafte ka hisaab bhejein</button>
      </footer>
      {sms && <ShareWeek k={k} t={t} onEdit={() => { setEntryId(null); setEditing(true); }} />}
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
        <input value={site} onChange={(e) => setSite(e.target.value)} placeholder="jaise Assandh" maxLength={40} />
      </label>
      <label>
        <span>Phone <small>(agar pata ho)</small></span>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98120 12345" inputMode="numeric" maxLength={14} />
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
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<EntryFilter>("all");
  const owed = khata.totals.reduce((s, t) => s + Math.max(0, t.baaki), 0);
  const earned = khata.totals.reduce((s, t) => s + t.banta, 0);
  const paid = khata.totals.reduce((s, t) => s + t.mila, 0);
  const days = khata.totals.reduce((s, t) => s + t.din, 0);
  const owingCount = khata.totals.filter((t) => t.baaki > 0).length;
  const terms = search.normalize("NFC").trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const filtered = terms.length > 0 || filter !== "all";
  const matchesSearch = (parts: string[], date?: string) => {
    const text = parts.join(" ").normalize("NFC").toLocaleLowerCase();
    return terms.every((term) => {
      if (term === date) return true;
      if (!shortNumber.test(term)) return text.includes(term);
      return text.split(/[^\p{L}\p{N}]+/u).some((word) => shortNumber.test(word) && Number(word) === Number(term));
    });
  };
  const entrySearch = (entry: Entry) => [entry.site, dayMon(entry.date), entry.date.slice(0, 4)];
  const active = new Set(khata.entries.map((entry) => entry.thekedarId));
  const idle = khata.totals.filter(({ thekedar }) => !active.has(thekedar.id) && !thekedar.id.startsWith("t_"));
  const pages = khata.totals.flatMap((totals) => {
    const { thekedar } = totals;
    const contractor = [thekedar.name, thekedar.nameHi];
    const entries = khata.entries.filter((entry) => entry.thekedarId === thekedar.id && matchesFilter(entry, filter)
      && matchesSearch([...contractor, ...entrySearch(entry), entry.site === thekedar.site ? thekedar.siteHi : ""], entry.date));
    const showEmptyContractor = filter === "all" && !active.has(thekedar.id)
      && (terms.length ? matchesSearch([...contractor, thekedar.site, thekedar.siteHi]) : thekedar.id.startsWith("t_"));
    return entries.length || showEmptyContractor ? [{ totals, entries }] : [];
  });
  const loose = khata.entries.filter((entry) => !entry.thekedarId && matchesFilter(entry, filter) && matchesSearch(entrySearch(entry), entry.date));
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
        <div className="statement-item statement-sum">
          <span>Kul baaki</span>
          <b>{rs(owed)}</b>
          <small>{owingCount > 0 ? `${owingCount} thekedar pe` : "Kisi pe kuch baaki nahi"}</small>
        </div>
        <div className="statement-item"><span>Banta</span><b>{rs(earned)}</b></div>
        <div className="statement-item"><span>Mila</span><b>{rs(paid)}</b></div>
        <div className="statement-item"><span>Din ka kaam</span><b>{days}</b></div>
      </div>

      <div className="khata-bar">
        <label className="khata-search">
          <Icon name="search" size={17} />
          <input type="search" value={search} aria-label="Naam, site ya tareekh khojiye" placeholder="Naam, site, din" onChange={(e) => setSearch(e.target.value)} />
        </label>
        {!adding && <button className="act" onClick={() => setAdding(true)}><b>+</b> Naya thekedar</button>}
        <div className="entry-filters" role="group" aria-label="Entry kis tarah ki hai">
          {entryFilters.map(({ value, label }) => (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {label}{value === "pending" && kachcha > 0 ? ` (${kachcha})` : ""}
            </button>
          ))}
        </div>
      </div>
      {!filtered && idle.length > 0 && !adding && (
        <div className="idle-list">
          <span>Aur thekedar</span>
          {idle.map(({ thekedar }) => <button key={thekedar.id} className="linkbtn" onClick={() => setSearch(thekedar.name)}>{thekedar.name} ji{thekedar.site ? ` (${thekedar.site})` : ""}</button>)}
        </div>
      )}
      {adding && (
        <AddThekedar
          workerId={khata.worker.id}
          onCancel={() => setAdding(false)}
          onDone={(k) => { setAdding(false); setSearch(""); setFilter("all"); onKhata(k); }}
        />
      )}

      {pages.map(({ totals: t, entries }) => (
        <Page key={t.thekedar.id} k={khata} t={t} entries={entries} filtered={filtered} flash={flashing.has(t.thekedar.id)} fresh={fresh} onShikayat={() => onShikayat(t.thekedar.id)} onKhata={onKhata} />
      ))}
      {pages.length === 0 && loose.length === 0 && !adding && (
        <div className="page ledger-empty" role="status">
          {filtered ? (
            <><p>Koi entry nahi mili.</p><button className="linkbtn" onClick={() => { setSearch(""); setFilter("all"); }}>Sab entries dikhaiye</button></>
          ) : <p>Abhi koi entry nahi. Call karke aaj ka kaam boliye.</p>}
        </div>
      )}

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
