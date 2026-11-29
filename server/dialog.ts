// The conversation: readback before saving, haan/nahi, single-field corrections,
// balance, and the complaint flow. Every reply has a Devanagari line for the voice
// and a Roman line with digits for the screen.

import type { Entry, Reply, Thekedar } from "../shared/types.ts";
import { WAGE_MIN, WAGE_MAX } from "../shared/ledger.ts";
import * as db from "./db.ts";
import type { CallState, Draft, NewThekedar } from "./db.ts";
import { HINDI_1_99, amountHi, normWord, phoneHi, phoneShow, romanize, rupees } from "./hindi.ts";
import { parse, type Parsed } from "./parse.ts";
import { ledgerTurn } from "./ledger-dialog.ts";

export const LABOURLINE = "1800 833 9020";
const LABOURLINE_HI = "एक आठ शून्य शून्य, आठ तीन तीन, नौ शून्य दो शून्य";

export interface TurnResult {
  reply: Reply;
  keypad: boolean;
  openShikayat: string | null;
  state: string;
  suggestions: string[];
  hangup: boolean; // he said thanks/bye: end the call after this reply
}

/** Optional Roman -> Devanagari for names said or typed in English, so the Hindi voice says them right. */
export type ToHindi = (s: string) => Promise<string | null>;
const isDev = (s: string) => /[\u0900-\u097F]/.test(s);

/** Optional LLM fallback, used only when the rules can't tell what was said. */
export type LlmFallback = (text: string, thekedars: Thekedar[]) => Promise<Partial<Parsed> | null>;

const r = (speak: string, show: string): Reply => ({ speak, show });
const join = (...rs: Reply[]): Reply => r(rs.map((x) => x.speak).join(" "), rs.map((x) => x.show).join(" "));

const DAYS_HI = ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"];
const DAYS_EN = ["Ravivaar", "Somvaar", "Mangalvaar", "Budhvaar", "Guruvaar", "Shukravaar", "Shanivaar"];

function dayWords(iso: string): Reply {
  const off = Math.round((Date.parse(iso) - Date.parse(db.isoDay(0))) / 86400_000);
  if (off === 0) return r("आज", "Aaj");
  if (off === -1) return r("कल", "Kal");
  if (off === -2) return r("परसों", "Parson");
  const wd = new Date(iso + "T00:00:00Z").getUTCDay();
  return r(DAYS_HI[wd], DAYS_EN[wd]);
}

const PAID_TYPE_WORD: Record<string, Reply> = {
  cash: r("", ""), UPI: r(" यूपीआई से", " UPI se"), kharchi: r(" खर्ची में", " kharchi mein"), advance: r(" एडवांस में", " advance mein"),
};

function thName(d: Draft, workerId: string): Reply {
  if (d.newThekedar) return r(`नए ठेकेदार ${d.newThekedar.nameHi} जी`, `Naye thekedar ${d.newThekedar.name} ji`);
  const t = db.thekedarsOf(workerId).find((x) => x.id === d.thekedarId);
  return t ? r(`${t.nameHi} जी`, `${t.name} ji`) : r("", "");
}

function siteWords(d: Draft, workerId: string): Reply {
  if (!d.site) return r("", "");
  const t = db.thekedarsOf(workerId).find((x) => x.site === d.site);
  return r(`, ${t ? t.siteHi : d.siteHi || d.site} साइट`, `, ${d.site} site`);
}

function readback(d: Draft, workerId: string): Reply {
  const name = thName(d, workerId);
  const site = siteWords(d, workerId);
  const pt = PAID_TYPE_WORD[d.paidType];
  if (d.dates.length === 1) {
    const day = dayWords(d.dates[0]);
    return r(
      `${day.speak}, ${name.speak}${site.speak}। दिहाड़ी ${amountHi(d.wage!)}, मिले ${d.paid ? amountHi(d.paid) : "कुछ नहीं"}${pt.speak}। सही है?`,
      `${day.show}, ${name.show}${site.show}. Dihadi ${rupees(d.wage!)}, mile ${d.paid ? rupees(d.paid) : "kuch nahi"}${pt.show}. Sahi hai?`,
    );
  }
  const a = dayWords(d.dates[0]), b = dayWords(d.dates[d.dates.length - 1]);
  const n = d.dates.length;
  return r(
    `${a.speak} से ${b.speak}, ${HINDI_1_99[n]} दिन, ${name.speak}${site.speak}। रोज़ दिहाड़ी ${amountHi(d.wage!)}, कुल मिले ${d.paid ? amountHi(d.paid) : "कुछ नहीं"}${pt.speak}। सही है?`,
    `${a.show} se ${b.show}, ${n} din, ${name.show}${site.show}. Roz dihadi ${rupees(d.wage!)}, kul mile ${d.paid ? rupees(d.paid) : "kuch nahi"}${pt.show}. Sahi hai?`,
  );
}

const ASK: Record<"wage" | "paid" | "thekedar", Reply> = {
  wage: r("दिहाड़ी कितनी थी?", "Dihadi kitni thi?"),
  paid: r("पैसे कितने मिले?", "Paise kitne mile?"),
  thekedar: r("किस ठेकेदार के यहाँ काम किया?", "Kis thekedar ke yahan kaam kiya?"),
};
const KEYPAD = r("सही है तो एक दबाइए, गलत है तो दो।", "Sahi hai to 1 dabaiye, galat hai to 2.");
const MENU = r("आज का काम बताइए, या पूछिए कितना बाकी है।", "Aaj ka kaam bataiye, ya poochhiye kitna baaki hai.");
const THANKS = r("धन्यवाद! कल शाम फिर हिसाब बोलिएगा।", "Dhanyavaad! Kal shaam phir hisaab boliyega.");
const OK = r("ठीक है।", "Theek hai.");
const ADD_NAME = r("नए ठेकेदार का नाम बोलिए।", "Naye thekedar ka naam boliye.");
const ADD_NAME_AGAIN = r("नाम समझ नहीं आया। सिर्फ़ नाम बोलिए, जैसे गुप्ता जी।", "Naam samajh nahi aaya. Sirf naam boliye, jaise 'Gupta ji'.");

function baakiLine(t: Thekedar, workerId: string): Reply {
  const tot = db.totals(workerId).find((x) => x.thekedar.id === t.id)!;
  if (tot.baaki > 0) return r(`${t.nameHi} जी पे अब कुल ${amountHi(tot.baaki)} बाकी।`, `${t.name} ji pe ab kul ${rupees(tot.baaki)} baaki.`);
  if (tot.baaki < 0) return r(`${t.nameHi} जी से ${amountHi(-tot.baaki)} एडवांस लिया हुआ है।`, `${t.name} ji se ${rupees(-tot.baaki)} advance liya hua hai.`);
  return r(`${t.nameHi} जी का हिसाब बराबर है।`, `${t.name} ji ka hisaab barabar hai.`);
}

/** Check the draft. Returns the question to ask, or null when it is ready to read back. */
function validate(c: CallState): Reply | null {
  const d = c.draft!;
  if (!d.thekedarId && !d.newThekedar) { c.field = "thekedar"; return ASK.thekedar; }
  if (d.wage === null) { c.field = "wage"; return ASK.wage; }
  if (d.wage < WAGE_MIN || d.wage > WAGE_MAX) {
    const heard = d.wage;
    d.wage = null;
    c.field = "wage";
    return r(`दिहाड़ी ${amountHi(heard)} सुनाई दी, ये ठीक नहीं लगता। दिहाड़ी फिर से बोलिए।`, `Dihadi ${rupees(heard)} suni, ye theek nahi lagta. Dihadi phir se boliye.`);
  }
  if (d.paid === -1) d.paid = d.wage * d.dates.length;
  if (d.paid === null) { c.field = "paid"; return d.dates.length > 1 ? r("इन दिनों में कुल कितने पैसे मिले?", "In dino mein kul kitne paise mile?") : ASK.paid; }
  // More than the wage can only be kharchi or advance
  if (d.paid > d.wage * d.dates.length && (d.paidType === "cash" || d.paidType === "UPI")) d.paidType = "advance";
  c.field = null;
  return null;
}

function draftFrom(p: Parsed, text: string, audioUrl: string | null, workerId: string): Draft {
  const ths = db.thekedarsOf(workerId);
  let thekedarId = p.thekedarId;
  // Only the site was said: if one thekedar has that site, it is him
  if (!thekedarId && !p.newThekedar && p.site) {
    const bySite = ths.filter((t) => t.site === p.site);
    if (bySite.length === 1) thekedarId = bySite[0].id;
  }
  const th = ths.find((t) => t.id === thekedarId);
  return {
    thekedarId, newThekedar: thekedarId ? null : p.newThekedar, dates: p.dates ?? [db.isoDay(0)],
    site: p.site ?? th?.site ?? null, siteHi: p.siteHi ?? th?.siteHi ?? null, wage: p.wage, paid: p.paid, paidType: p.paidType ?? "cash", transcript: text, audioUrl,
  };
}

/** Apply a correction like "teen sau nahi, chaar sau", "mile chaar sau", "Verma ji", "kal". */
function applyCorrection(d: Draft, p: Parsed): boolean {
  let changed = false;
  if (p.thekedarId && p.thekedarId !== d.thekedarId) { d.thekedarId = p.thekedarId; d.newThekedar = null; changed = true; }
  if (p.newThekedar && !p.thekedarId) { d.newThekedar = p.newThekedar; d.thekedarId = null; changed = true; }
  if (p.site && p.site !== d.site) { d.site = p.site; d.siteHi = p.siteHi; changed = true; }
  if (p.dates) { d.dates = p.dates; changed = true; }
  if (p.paidType && p.paidType !== d.paidType) { d.paidType = p.paidType; changed = true; }
  if (p.replaced) {
    if (d.paid === p.replaced.from) d.paid = p.replaced.to;
    else d.wage = p.replaced.to;
    return true;
  }
  const kwWage = p.tokens.some((x) => /^(dihadi|dihari|majduri|rate|roj)$/.test(x));
  const kwPaid = p.tokens.some((x) => /^(mile|mila|mili|diye|diya|payment|kharchi|advance)$/.test(x));
  if (p.amounts.length === 1) {
    const v = p.amounts[0].value;
    if (kwWage && !kwPaid) d.wage = v;
    else if (kwPaid && !kwWage) d.paid = v;
    else if (d.wage !== null && d.paid !== null) {
      // No keyword: change whichever amount is closer to what was said
      if (Math.abs(v - d.wage) <= Math.abs(v - d.paid)) d.wage = v; else d.paid = v;
    } else if (d.wage === null) d.wage = v; else d.paid = v;
    return true;
  }
  if (p.amounts.length >= 2) {
    if (p.wage !== null) d.wage = p.wage;
    if (p.paid !== null) d.paid = p.paid;
    return true;
  }
  if (p.paid === 0) { d.paid = 0; changed = true; }
  return changed;
}

function commit(c: CallState, status: "pakka" | "kachcha"): Thekedar | null {
  const d = c.draft!;
  const w = db.worker(c.workerId)!;
  let th = d.thekedarId ? db.thekedar(d.thekedarId) : null;
  if (!th && d.newThekedar && status === "pakka") {
    th = db.findThekedarByName(c.workerId, d.newThekedar.name)
      ?? db.createThekedar(c.workerId, { name: d.newThekedar.name, nameHi: d.newThekedar.nameHi, site: d.site ?? "", siteHi: d.siteHi ?? d.site ?? "" });
  }
  const n = d.dates.length;
  const entries: Entry[] = d.dates.map((date, i) => ({
    id: db.uid("e"), workerId: c.workerId, thekedarId: th?.id ?? null, date, site: d.site ?? th?.site ?? "",
    workType: w.workType, wage: d.wage ?? 0, paid: i === n - 1 ? (d.paid ?? 0) : 0, paidType: d.paidType,
    status, transcript: d.transcript, audioUrl: i === 0 ? d.audioUrl : null, createdAt: new Date().toISOString(),
  }));
  db.addEntries(entries);
  c.draft = null; c.field = null; c.retries = 0;
  return th;
}

function balanceReply(workerId: string, only: string | null): Reply {
  const tots = db.totals(workerId).filter((x) => (only ? x.thekedar.id === only : x.baaki > 0)).sort((a, b) => b.baaki - a.baaki);
  if (only && tots[0]) return baakiLine(tots[0].thekedar, workerId);
  if (tots.length === 0) return r("अभी किसी ठेकेदार पे कुछ बाकी नहीं है।", "Abhi kisi thekedar pe kuch baaki nahi hai.");
  const top = tots.slice(0, 3);
  const speak = top.map((x) => `${x.thekedar.nameHi} जी पे ${amountHi(x.baaki)}`).join(", ") + " बाकी।";
  const show = top.map((x) => `${x.thekedar.name} ji pe ${rupees(x.baaki)}`).join(", ") + " baaki.";
  const more = tots.length > 3 ? r(" बाकी स्क्रीन पर देखिए।", " Baaki screen par dekhiye.") : r("", "");
  return r(speak + more.speak, show + more.show);
}

function complaintSummary(c: CallState, thekedarId: string): Reply {
  const tot = db.totals(c.workerId).find((x) => x.thekedar.id === thekedarId)!;
  const t = tot.thekedar;
  if (tot.baaki <= 0) {
    c.state = "idle";
    return r(`${t.nameHi} जी पे अभी कुछ बाकी नहीं है।`, `${t.name} ji pe abhi kuch baaki nahi hai.`);
  }
  c.state = "complaint_confirm";
  c.thekedarId = thekedarId;
  return r(
    `${t.nameHi} जी के यहाँ ${HINDI_1_99[tot.din] ?? tot.din} दिन, ${amountHi(tot.banta)} बनता, ${amountHi(tot.mila)} मिला, ${amountHi(tot.baaki)} बाकी। पर्चा बना दूँ?`,
    `${t.name} ji ke yahan ${tot.din} din, ${rupees(tot.banta)} banta, ${rupees(tot.mila)} mila, ${rupees(tot.baaki)} baaki. Parcha bana doon?`,
  );
}

/** After "haan" to the complaint: collect what's missing, then open the Shikayat page. */
function complaintNext(c: CallState): { reply: Reply; open: string | null } {
  const t = db.thekedar(c.thekedarId!)!;
  if (t.phone === null) {
    c.state = "complaint_phone";
    return { reply: r(`${t.nameHi} जी का फ़ोन नंबर बोलिए।`, `${t.name} ji ka phone number boliye.`), open: null };
  }
  if (t.siteAddress === null) {
    c.state = "complaint_address";
    return { reply: r("साइट का पता बोलिए।", "Site ka pata boliye."), open: null };
  }
  c.state = "idle";
  const id = c.thekedarId;
  c.thekedarId = null;
  return {
    reply: r(`पर्चा तैयार है। इंडिया लेबरलाइन का नंबर है ${LABOURLINE_HI}।`, `Parcha taiyaar hai. India Labourline: ${LABOURLINE}.`),
    open: id,
  };
}

function startComplaint(c: CallState, p: Parsed): Reply {
  if (p.thekedarId) return complaintSummary(c, p.thekedarId);
  const owing = db.totals(c.workerId).filter((x) => x.baaki > 0);
  if (owing.length === 1) return complaintSummary(c, owing[0].thekedar.id);
  if (owing.length === 0) return r("अभी किसी ठेकेदार पे कुछ बाकी नहीं है।", "Abhi kisi thekedar pe kuch baaki nahi hai.");
  c.state = "complaint_pick";
  return r("किस ठेकेदार की शिकायत करनी है?", "Kis thekedar ki shikayat karni hai?");
}

/** Start a fresh log from what was said. */
function startLog(c: CallState, p: Parsed, text: string, audioUrl: string | null): Reply {
  c.draft = draftFrom(p, text, audioUrl, c.workerId);
  c.retries = 0;
  const q = validate(c);
  if (q) { c.state = "ask_field"; return q; }
  c.state = "confirm";
  return readback(c.draft, c.workerId);
}

export function greet(workerId: string, session?: string): Reply {
  const w = db.worker(workerId)!;
  db.setCall(db.freshCall(workerId, session));
  return r(`${w.nameHi} जी, आज का हिसाब बोलिए।`, `${w.name} ji, aaj ka hisaab boliye.`);
}

export async function turn(workerId: string, text: string, audioUrl: string | null, llm?: LlmFallback, toHi?: ToHindi, session?: string): Promise<TurnResult> {
  const c = db.callState(workerId, session);
  const ths = db.thekedarsOf(workerId);
  let p = parse(text, ths);
  // Names and sites in Roman letters get a Devanagari spelling for the voice
  const hindi = async <T extends { name: string; nameHi: string }>(n: T | null): Promise<T | null> => {
    if (n && toHi && !isDev(n.nameHi)) n.nameHi = (await toHi(n.name).catch(() => null)) ?? n.nameHi;
    return n;
  };
  await hindi(p.newThekedar);
  if (p.site && toHi && p.siteHi && !isDev(p.siteHi) && !ths.some((t) => t.site === p.site)) p.siteHi = (await toHi(p.site).catch(() => null)) ?? p.siteHi;
  let open: string | null = null;
  let reply: Reply;

  // Rules couldn't place it at all: let the LLM have a go, if a key is set
  if (llm && p.intent === "unknown" && c.state === "idle") {
    const extra = await llm(text, ths).catch(() => null);
    if (extra) p = { ...p, ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== null && v !== undefined)) } as Parsed;
  }

  if (p.intent === "empty") {
    c.unclear++;
    if (audioUrl) {
      // Keep the recording so nothing is lost
      db.addEntries([{
        id: db.uid("e"), workerId, thekedarId: null, date: db.isoDay(0), site: "", workType: db.worker(workerId)!.workType,
        wage: 0, paid: 0, paidType: "cash", status: "kachcha", transcript: "(awaaz saaf nahi)", audioUrl, createdAt: new Date().toISOString(),
      }]);
    }
    reply = c.unclear >= 2
      ? r("शांत जगह से बोलिए, या नीचे लिख कर भेजिए।", "Shaant jagah se boliye, ya neeche likh kar bhejiye.")
      : r("आवाज़ साफ़ नहीं आई, एक बार फिर बोलिए।", "Awaaz saaf nahi aayi, ek baar phir boliye.");
    db.setCall(c);
    return { reply, keypad: c.state === "confirm" && c.retries >= 2, openShikayat: null, state: c.state, suggestions: suggestionsFor(c), hangup: false };
  }
  c.unclear = 0;

  if (p.intent === "thanks" && (c.payment || c.revision)) {
    db.setCall(db.freshCall(workerId, session));
    return { reply: THANKS, keypad: false, openShikayat: null, state: "idle", suggestions: [], hangup: true };
  }

  const ledgerReply = ledgerTurn(c, p, text, audioUrl);
  if (ledgerReply) {
    db.setCall(c);
    return { reply: ledgerReply, keypad: c.state === "payment_confirm" || c.state === "revision_confirm", openShikayat: null, state: c.state, suggestions: suggestionsFor(c), hangup: false };
  }
  if (p.invalidDate && p.intent === "log") {
    return { reply: r("यह तारीख सही नहीं है। फिर से बोलिए।", "Yeh tareekh sahi nahi hai. Phir se boliye."), keypad: false, openShikayat: null, state: c.state, suggestions: suggestionsFor(c), hangup: false };
  }

  // Leaving a half-done entry to do something else: keep it as kachcha
  const abandon = () => { if (c.draft && c.draft.wage !== null && (c.draft.thekedarId || c.draft.newThekedar)) commit(c, "kachcha"); c.draft = null; };

  switch (c.state) {
    case "confirm": {
      const d = c.draft!;
      const isNewLog = p.intent === "log" && p.amounts.length >= 2 && !p.replaced && !p.no && !!(p.thekedarId || p.newThekedar) && (p.thekedarId !== d.thekedarId || (p.dates && p.dates.join() !== d.dates.join()));
      if (p.intent === "balance" || p.intent === "complaint" || isNewLog) {
        abandon();
        c.state = "idle";
        return turn(workerId, text, audioUrl, llm, toHi, session);
      }
      if (p.yes && !p.no && p.amounts.length === 0 && !p.thekedarId) {
        const th = commit(c, "pakka");
        c.state = "idle";
        reply = th ? join(r("पक्का हो गया।", "Pakka ho gaya."), baakiLine(th, workerId)) : r("पक्का हो गया।", "Pakka ho gaya.");
        break;
      }
      const changed = applyCorrection(d, p);
      if (changed) {
        c.retries++;
        const q = validate(c);
        if (q) { c.state = "ask_field"; reply = q; break; }
        reply = readback(d, workerId);
        if (c.retries >= 2) reply = join(reply, KEYPAD);
        break;
      }
      if (p.no) {
        c.retries++;
        reply = c.retries >= 2
          ? join(r("क्या गलत है? बोलिए, जैसे मिले चार सौ।", "Kya galat hai? Boliye, jaise 'mile chaar sau'."), KEYPAD)
          : r("क्या गलत है? बोलिए, जैसे मिले चार सौ।", "Kya galat hai? Boliye, jaise 'mile chaar sau'.");
        break;
      }
      reply = join(r("सही है तो हाँ बोलिए, गलत है तो नहीं।", "Sahi hai to 'haan' boliye, galat hai to 'nahi'."), c.retries >= 2 ? KEYPAD : r("", ""));
      break;
    }

    case "ask_field": {
      const d = c.draft!;
      if (p.intent === "balance" || p.intent === "complaint") { abandon(); c.state = "idle"; return turn(workerId, text, audioUrl, llm, toHi, session); }
      const f = c.field;
      const kwWage = p.tokens.some((x) => /^(dihadi|dihari|majduri|rate|roj)$/.test(x));
      const kwPaid = p.tokens.some((x) => /^(mile|mila|mili|diye|diya|payment|kharchi|advance)$/.test(x));
      // Keep everything new he said, not only the field we asked for
      if (p.thekedarId) { d.thekedarId = p.thekedarId; d.newThekedar = null; d.site = p.site ?? db.thekedar(p.thekedarId)!.site; }
      else if (p.newThekedar) { d.newThekedar = p.newThekedar; d.thekedarId = null; }
      else if (f === "thekedar" && p.site) {
        const bySite = db.thekedarsOf(workerId).filter((t) => t.site === p.site);
        if (bySite.length === 1) d.thekedarId = bySite[0].id;
      } else if (f === "thekedar") {
        const n = await hindi(shortName(text, p)); // just a name, e.g. "Gupta" or "Gupta ji"
        if (n) d.newThekedar = n;
      }
      if (p.site) { d.site = p.site; d.siteHi = p.siteHi; }
      if (p.dates) d.dates = p.dates;
      if (p.paidType) d.paidType = p.paidType;
      const one = p.amounts.length === 1 ? p.amounts[0].value : null;
      if (p.amounts.length >= 2) {
        if (p.wage !== null) d.wage = p.wage;
        if (p.paid !== null && p.paid !== -1) d.paid = p.paid;
      } else if (one !== null) {
        if (kwWage && !kwPaid) d.wage = one;
        else if (kwPaid && !kwWage) d.paid = one;
        else if (f === "paid") d.paid = one;
        else if (f === "wage") d.wage = one;
        else if (d.wage === null) d.wage = one;
        else if (d.paid === null) d.paid = one;
      } else if (f === "paid" && (p.paid === 0 || p.no)) d.paid = 0;
      if (p.paid === -1) d.paid = -1; // "poore mile"
      const q = validate(c);
      if (q) { reply = q; break; }
      c.state = "confirm";
      reply = readback(d, workerId);
      break;
    }

    case "add_name": {
      const n = c.newTh!;
      if (p.no && !p.newThekedar) { c.state = "idle"; c.newTh = null; reply = join(OK, MENU); break; }
      const name = await hindi(shortName(text, p));
      if (!name) { reply = ADD_NAME_AGAIN; break; }
      n.name = name.name; n.nameHi = name.nameHi;
      takeAddDetails(n, p, text, false);
      reply = addNext(c);
      break;
    }

    case "add_site": {
      const n = c.newTh!;
      takeAddDetails(n, p, text, true);
      if (n.site && toHi && !isDev(n.siteHi ?? "")) n.siteHi = (await toHi(n.site).catch(() => null)) ?? n.siteHi;
      reply = addNext(c);
      break;
    }

    case "add_phone": {
      const n = c.newTh!;
      if (p.phone) { n.phone = p.phone; n.phoneAsked = true; }
      else if (p.no || p.tokens.includes("pata")) n.phoneAsked = true;
      else { reply = r("दस अंक का नंबर नहीं मिला। फिर से बोलिए, या नहीं बोलिए।", "10 ank ka number nahi mila. Phir se boliye, ya 'nahi' boliye."); break; }
      reply = addNext(c);
      break;
    }

    case "add_confirm": {
      const n = c.newTh!;
      if (p.yes && !p.no) {
        const t = db.createThekedar(workerId, { name: n.name, nameHi: n.nameHi, site: n.site ?? "", siteHi: n.siteHi ?? n.site ?? "", phone: n.phone });
        c.newTh = null;
        c.state = "idle";
        reply = r(`${t.nameHi} जी खाते में जुड़ गए। अब उनके यहाँ का काम बोलिए।`, `${t.name} ji khate mein jud gaye. Ab unke yahan ka kaam boliye.`);
        break;
      }
      // "nahi, naam Yadav hai" / "site Assandh" / a new number: change it and read back again
      const name = p.newThekedar ?? (p.no ? null : await hindi(shortName(text, p)));
      const before = JSON.stringify(n);
      if (name && !p.site && !p.phone) { n.name = name.name; n.nameHi = name.nameHi; }
      if (p.site) { n.site = p.site; n.siteHi = p.siteHi ?? p.site; }
      if (p.phone) n.phone = p.phone;
      if (JSON.stringify(n) !== before) { reply = addReadback(n); break; }
      c.state = "idle"; c.newTh = null;
      reply = join(r("ठीक है, नहीं जोड़ा।", "Theek hai, nahi joda."), MENU);
      break;
    }

    case "complaint_pick": {
      if (p.thekedarId) { reply = complaintSummary(c, p.thekedarId); break; }
      c.state = "idle";
      reply = MENU;
      break;
    }

    case "complaint_confirm": {
      if (p.yes) { const n = complaintNext(c); reply = n.reply; open = n.open; break; }
      c.state = "idle"; c.thekedarId = null;
      reply = p.no ? join(r("ठीक है।", "Theek hai."), MENU) : MENU;
      break;
    }

    case "complaint_phone": {
      if (p.phone) {
        c.phone = p.phone;
        c.state = "complaint_phone_confirm";
        reply = r(`नंबर ${phoneHi(p.phone)}। सही है?`, `Number ${phoneShow(p.phone)}. Sahi hai?`);
      } else if (p.no) {
        // No number: go ahead without it
        db.updateThekedar(c.thekedarId!, { phone: "" });
        const n = complaintNext(c); reply = n.reply; open = n.open;
      } else {
        reply = r("दस अंक का नंबर नहीं मिला। फिर से बोलिए, या नहीं बोलिए।", "10 ank ka number nahi mila. Phir se boliye, ya 'nahi' boliye.");
      }
      break;
    }

    case "complaint_phone_confirm": {
      if (p.phone && p.phone !== c.phone) {
        c.phone = p.phone;
        reply = r(`नंबर ${phoneHi(p.phone)}। सही है?`, `Number ${phoneShow(p.phone)}. Sahi hai?`);
        break;
      }
      if (p.yes) {
        db.updateThekedar(c.thekedarId!, { phone: c.phone });
        c.phone = null;
        const n = complaintNext(c); reply = n.reply; open = n.open;
        break;
      }
      c.state = "complaint_phone";
      reply = r("नंबर फिर से बोलिए।", "Number phir se boliye.");
      break;
    }

    case "complaint_address": {
      db.updateThekedar(c.thekedarId!, { siteAddress: text.trim() });
      const n = complaintNext(c); reply = n.reply; open = n.open;
      break;
    }

    default: {
      if (p.intent === "thanks") { db.setCall(c); return { reply: THANKS, keypad: false, openShikayat: null, state: c.state, suggestions: [], hangup: true }; }
      if (p.intent === "balance") reply = balanceReply(workerId, p.thekedarId);
      else if (p.intent === "complaint") reply = startComplaint(c, p);
      else if (p.intent === "add_thekedar") reply = startAdd(c, p, text);
      else if (p.intent === "update_thekedar") reply = updateThekedarInfo(p);
      else if (p.intent === "log") reply = startLog(c, p, text, audioUrl);
      else reply = MENU;
    }
  }

  db.setCall(c);
  return { reply, keypad: (c.state === "confirm" || c.state === "ask_field") && c.retries >= 2, openShikayat: open, state: c.state, suggestions: suggestionsFor(c), hangup: false };
}

/** "Sharma ji ki site Dilli hai" / "Sharma ji ka number 98765 43210 hai" */
function updateThekedarInfo(p: Parsed): Reply {
  const t = db.thekedar(p.thekedarId!)!;
  const done: Reply[] = [];
  if (p.siteNew && p.site && p.site !== t.site) {
    db.updateThekedar(t.id, { site: p.site, siteHi: p.siteHi ?? p.site, siteAliases: [normWord(p.site)] });
    done.push(r(`${t.nameHi} जी की साइट अब ${p.siteHi ?? p.site}।`, `${t.name} ji ki site ab ${p.site}.`));
  }
  if (p.phone && p.phone !== t.phone) {
    db.updateThekedar(t.id, { phone: p.phone });
    done.push(r(`${t.nameHi} जी का नंबर ${phoneHi(p.phone)} लिख लिया।`, `${t.name} ji ka number ${phoneShow(p.phone)} likh liya.`));
  }
  if (!done.length) return r(`${t.nameHi} जी की यही जानकारी पहले से लिखी है।`, `${t.name} ji ki yahi jaankari pehle se likhi hai.`);
  return join(OK, ...done);
}

// ---------------------------------------------------------------- adding a thekedar by voice

const FILLER = /^(जी|ji|साहब|sahab|saheb|सेठ|seth|ठेकेदार|थेकेदार|thekedar|thekedaar|का|ka|की|ki|के|ke|नाम|naam|nam|है|hai|हैं|hain|था|थी|tha|thi|उनका|इनका|उनकी|इनकी|उसकी|इसकी|unka|inka|unki|inki|uski|iski|मेरे|मेरी|मेरा|तेरी|अपनी|mere|meri|mera|teri|apni|नए|नया|नई|naya|naye|nae|nayi|new|साइट|site|वाली|wali|वाले|wale|पे|पर|pe|par|में|mein|me|पास|paas|pas|वहाँ|वहां|vahan|wahan|यहाँ|यहां|yahan|जगह|jagah|तो|to|toh|बस|bas)$/i;

/** A name said on its own ("Gupta", "Gupta ji", "Ram Prasad ji"). */
function shortName(text: string, p: Parsed): { name: string; nameHi: string } | null {
  if (p.newThekedar) return p.newThekedar;
  if (p.tokens.length > 5 || p.amounts.length || p.yes || p.no || p.phone) return null;
  return shortWords(text);
}

function shortWords(text: string): { name: string; nameHi: string } | null {
  const keep = text.trim().replace(/[।.!?,]/g, " ").split(/\s+/).filter((w) => w && !FILLER.test(w)).slice(0, 2);
  if (!keep.length) return null;
  const roman = romanize(keep.join(" "));
  if (roman.replace(/\s/g, "").length < 3 || /\d/.test(roman)) return null;
  const raw = keep.join(" ");
  return { name: roman, nameHi: /[\u0900-\u097F]/.test(raw) ? raw : roman };
}

/** Site and phone, from whatever he said while adding a thekedar. */
function takeAddDetails(n: NewThekedar, p: Parsed, text: string, askingSite: boolean) {
  if (p.site) { n.site = p.site; n.siteHi = p.siteHi ?? p.site; n.siteAsked = true; }
  else if (askingSite) {
    if (p.no || p.tokens.includes("pata")) { n.site = ""; n.siteHi = ""; }
    else { const s = shortWords(text); if (s) { n.site = s.name; n.siteHi = s.nameHi; } }
    n.siteAsked = true;
  }
  if (p.phone) { n.phone = p.phone; n.phoneAsked = true; }
}

function startAdd(c: CallState, p: Parsed, text: string): Reply {
  const n: NewThekedar = { name: "", nameHi: "", site: null, siteHi: null, siteAsked: false, phone: null, phoneAsked: false };
  if (p.newThekedar) { n.name = p.newThekedar.name; n.nameHi = p.newThekedar.nameHi; }
  takeAddDetails(n, p, text, false);
  c.newTh = n;
  return addNext(c);
}

/** Ask for whatever is still missing, or read it all back. */
function addNext(c: CallState): Reply {
  const n = c.newTh!;
  if (!n.name) { c.state = "add_name"; return ADD_NAME; }
  const dup = db.findThekedarByName(c.workerId, n.name);
  if (dup) {
    c.state = "idle"; c.newTh = null;
    return r(`${dup.nameHi} जी पहले से आपके खाते में हैं। उनके यहाँ का काम बोलिए।`, `${dup.name} ji pehle se aapke khate mein hain. Unke yahan ka kaam boliye.`);
  }
  if (!n.siteAsked) { c.state = "add_site"; return r(`${n.nameHi} जी की साइट कहाँ है?`, `${n.name} ji ki site kahan hai?`); }
  if (!n.phoneAsked) { c.state = "add_phone"; return r(`${n.nameHi} जी का फ़ोन नंबर बोलिए, या नहीं बोलिए।`, `${n.name} ji ka phone number boliye, ya 'nahi' boliye.`); }
  c.state = "add_confirm";
  return addReadback(n);
}

function addReadback(n: NewThekedar): Reply {
  const site = n.site ? r(`, ${n.siteHi || n.site} साइट`, `, ${n.site} site`) : r("", "");
  const ph = n.phone ? r(`, नंबर ${phoneHi(n.phone)}`, `, number ${phoneShow(n.phone)}`) : r("", "");
  return r(`नए ठेकेदार ${n.nameHi} जी${site.speak}${ph.speak}। जोड़ दूँ?`, `Naye thekedar ${n.name} ji${site.show}${ph.show}. Jod doon?`);
}

/** What HelloPay will say if he says "haan" to the question just asked, so that voice can be ready in time. */
export function replyIfYes(workerId: string, session?: string): string | null {
  const c = db.callState(workerId, session);
  if (c.state === "confirm" && c.draft && c.draft.wage !== null) {
    const d = c.draft;
    const th = d.thekedarId ? db.thekedar(d.thekedarId) : null;
    const name = th ? th.nameHi : d.newThekedar?.nameHi;
    if (!name) return null;
    const before = th ? db.totals(workerId).find((x) => x.thekedar.id === th.id)?.baaki ?? 0 : 0;
    const wage = d.wage ?? 0;
    const paid = d.paid === -1 ? wage * d.dates.length : d.paid ?? 0;
    const after = before + wage * d.dates.length - paid;
    const tail = after > 0 ? `${name} जी पे अब कुल ${amountHi(after)} बाकी।` : after < 0 ? `${name} जी से ${amountHi(-after)} एडवांस लिया हुआ है।` : `${name} जी का हिसाब बराबर है।`;
    return `पक्का हो गया। ${tail}`;
  }
  if (c.state === "add_confirm" && c.newTh?.name) return `${c.newTh.nameHi} जी खाते में जुड़ गए। अब उनके यहाँ का काम बोलिए।`;
  return null;
}

/** Every fixed line HelloPay says, so the voice can be ready before it is needed. */
export function standardLines(workerId: string): string[] {
  const ths = db.thekedarsOf(workerId);
  const lines = [
    MENU, THANKS, OK, KEYPAD, ADD_NAME, ADD_NAME_AGAIN, ASK.wage, ASK.paid, ASK.thekedar,
    r("इन दिनों में कुल कितने पैसे मिले?", ""), r("आवाज़ साफ़ नहीं आई, एक बार फिर बोलिए।", ""), r("शांत जगह से बोलिए, या नीचे लिख कर भेजिए।", ""),
    r("माफ़ कीजिए, फिर से बोलिए।", ""), r("पक्का हो गया।", ""), r("सही है?", ""), r("पर्चा बना दूँ?", ""),
    r("क्या गलत है? बोलिए, जैसे मिले चार सौ।", ""), r("सही है तो हाँ बोलिए, गलत है तो नहीं।", ""),
    r("किस ठेकेदार की शिकायत करनी है?", ""), r("साइट का पता बोलिए।", ""), r("नंबर फिर से बोलिए।", ""),
    r("दस अंक का नंबर नहीं मिला। फिर से बोलिए, या नहीं बोलिए।", ""), r("अभी किसी ठेकेदार पे कुछ बाकी नहीं है।", ""),
    r(`पर्चा तैयार है। इंडिया लेबरलाइन का नंबर है ${LABOURLINE_HI}।`, ""), r("ठीक है, नहीं जोड़ा।", ""),
  ].map((x) => x.speak);
  for (const t of ths) {
    if (t.site) lines.push(`आज, ${t.nameHi} जी, ${t.siteHi} साइट।`, `कल, ${t.nameHi} जी, ${t.siteHi} साइट।`);
    lines.push(`${t.nameHi} जी का फ़ोन नंबर बोलिए।`);
  }
  const w = db.worker(workerId);
  if (w) lines.push(`${w.nameHi} जी, आज का हिसाब बोलिए।`);
  return lines;
}

/** Lines the worker can tap instead of speaking, fitting what we just asked. */
export function suggestionsFor(c: CallState): string[] {
  const ths = db.thekedarsOf(c.workerId);
  const first = ths.find((t) => t.site) ?? ths[0];
  const owing = db.totals(c.workerId).filter((x) => x.baaki > 0).sort((x, y) => y.baaki - x.baaki);
  const d = c.draft;
  switch (c.state) {
    case "payment_field":
      if (!c.payment?.date) return ["Aaj", "Kal", "Nahi"];
      if (!c.payment.thekedarId) return [...ths.slice(0, 4).map((t) => `${t.name} ji`), "Nahi"];
      return ["300 mile", "1,000 UPI se mile", "Nahi"];
    case "revision_find":
      if (c.revision?.candidates) return c.revision.candidates.map((_, i) => String(i + 1));
      if (!c.revision?.date) return ["Aaj", "Kal", "Parson", "Nahi"];
      return ["Dihadi 700", "Mile 400", "Nahi"];
    case "payment_confirm":
    case "revision_confirm":
      return ["Haan", "Nahi"];
    case "confirm": {
      const fix = d?.paid ? `${d.paid} nahi, ${d.paid + 100}` : d?.wage ? `Dihadi ${d.wage + 50}` : null;
      return ["Haan", "Nahi", ...(fix ? [fix] : [])];
    }
    case "ask_field":
      if (c.field === "wage") return ["600 dihadi", "Saade paanch sau"];
      if (c.field === "paid") return ["300 mile", "Kuch nahi mila", "Poore mile"];
      return ths.slice(0, 3).map((t) => `${t.name} ji`);
    case "complaint_confirm":
    case "complaint_phone_confirm":
      return ["Haan", "Nahi"];
    case "complaint_pick":
      return owing.map((x) => `${x.thekedar.name} ji`);
    case "complaint_phone":
      return ["98765 43210", "Nahi pata"];
    case "complaint_address":
      return ["Anaj mandi ke paas, Gharaunda"];
    case "add_name":
      return ["Gupta ji", "Yadav ji"];
    case "add_site":
      return ["Assandh", "Nahi pata"];
    case "add_phone":
      return ["98120 12345", "Nahi pata"];
    case "add_confirm":
      return ["Haan", "Nahi"];
    default:
      if (!first) return ["Naya thekedar jodna hai", "Mera kitna baaki hai?"];
      {
        // the newest thekedar first, so a just-added one is easy to log against
        const latest = [...ths].reverse().find((t) => t.site && t.id.startsWith("t_")) ?? first;
        return [
          `Aaj ${latest.name} ki ${latest.site} site, 600 dihadi, 300 mile`,
          "Jama likho",
          "Is hafte ka hisaab batao",
          "Mera kitna baaki hai?",
          "Kal ki dihadi badliye",
          `${(owing[0]?.thekedar ?? first).name} paise nahi de raha`,
          "Naya thekedar jodna hai",
          "Bas, dhanyavaad",
        ];
      }
  }
}
