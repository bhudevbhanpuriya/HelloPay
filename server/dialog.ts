// The conversation: readback before saving, haan/nahi, single-field corrections,
// balance, and the complaint flow. Every reply has a Devanagari line for the voice
// and a Roman line with digits for the screen.

import type { Entry, Reply, Thekedar } from "../shared/types.ts";
import * as db from "./db.ts";
import type { CallState, Draft } from "./db.ts";
import { HINDI_1_99, amountHi, normWord, phoneHi, phoneShow, rupees } from "./hindi.ts";
import { parse, type Parsed } from "./parse.ts";

export const LABOURLINE = "1800 833 9020";
const LABOURLINE_HI = "एक आठ शून्य शून्य, आठ तीन तीन, नौ शून्य दो शून्य";
const WAGE_MIN = 150;
const WAGE_MAX = 2000;

export interface TurnResult {
  reply: Reply;
  keypad: boolean;
  openShikayat: string | null;
  state: string;
}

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
  return r(`, ${t ? t.siteHi : d.site} साइट`, `, ${d.site} site`);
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
    site: p.site ?? th?.site ?? null, wage: p.wage, paid: p.paid, paidType: p.paidType ?? "cash", transcript: text, audioUrl,
  };
}

/** Apply a correction like "teen sau nahi, chaar sau", "mile chaar sau", "Verma ji", "kal". */
function applyCorrection(d: Draft, p: Parsed): boolean {
  let changed = false;
  if (p.thekedarId && p.thekedarId !== d.thekedarId) { d.thekedarId = p.thekedarId; d.newThekedar = null; changed = true; }
  if (p.newThekedar && !p.thekedarId) { d.newThekedar = p.newThekedar; d.thekedarId = null; changed = true; }
  if (p.site && p.site !== d.site) { d.site = p.site; changed = true; }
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
    th = {
      id: db.uid("t"), workerId: c.workerId, name: d.newThekedar.name, nameHi: d.newThekedar.nameHi,
      aliases: [normWord(d.newThekedar.name)], phone: null, site: d.site ?? "", siteHi: d.site ?? "",
      siteAliases: d.site ? [normWord(d.site)] : [], siteAddress: null,
    };
    db.addThekedar(th);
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

export function greet(workerId: string): Reply {
  const w = db.worker(workerId)!;
  db.setCall(db.freshCall(workerId));
  return r(`${w.nameHi} जी, आज का हिसाब बोलिए।`, `${w.name} ji, aaj ka hisaab boliye.`);
}

export async function turn(workerId: string, text: string, audioUrl: string | null, llm?: LlmFallback): Promise<TurnResult> {
  const c = db.callState(workerId);
  const ths = db.thekedarsOf(workerId);
  let p = parse(text, ths);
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
    return { reply, keypad: c.state === "confirm" && c.retries >= 2, openShikayat: null, state: c.state };
  }
  c.unclear = 0;

  // Leaving a half-done entry to do something else: keep it as kachcha
  const abandon = () => { if (c.draft && c.draft.wage !== null && (c.draft.thekedarId || c.draft.newThekedar)) commit(c, "kachcha"); c.draft = null; };

  switch (c.state) {
    case "confirm": {
      const d = c.draft!;
      const isNewLog = p.intent === "log" && p.amounts.length >= 2 && !p.replaced && !p.no && !!(p.thekedarId || p.newThekedar) && (p.thekedarId !== d.thekedarId || (p.dates && p.dates.join() !== d.dates.join()));
      if (p.intent === "balance" || p.intent === "complaint" || isNewLog) {
        abandon();
        c.state = "idle";
        return turn(workerId, text, audioUrl, llm);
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
      if (p.intent === "balance" || p.intent === "complaint") { abandon(); c.state = "idle"; return turn(workerId, text, audioUrl, llm); }
      const f = c.field;
      if (f === "thekedar") {
        if (p.thekedarId) { d.thekedarId = p.thekedarId; d.site ??= db.thekedar(p.thekedarId)!.site; }
        else if (p.newThekedar) d.newThekedar = p.newThekedar;
        else if (p.tokens.length <= 3) {
          // Just a name, e.g. "Gupta" or "Gupta ji"
          const raw = text.trim().replace(/\s*(जी|ji)\s*$/i, "").split(/\s+/)[0] ?? "";
          const roman = p.tokens[0] ? p.tokens[0].charAt(0).toUpperCase() + p.tokens[0].slice(1) : "";
          if (roman.length >= 3 && !/^\d/.test(roman)) d.newThekedar = { name: roman, nameHi: /[ऀ-ॿ]/.test(raw) ? raw : roman };
        }
        if (p.amounts.length) { if (d.wage === null && p.wage !== null) d.wage = p.wage; if (d.paid === null && p.paid !== null) d.paid = p.paid; }
      } else if (f === "wage" || f === "paid") {
        const v = p.amounts[0]?.value ?? (f === "paid" && (p.paid === 0 || p.no) ? 0 : null);
        if (f === "paid" && p.paid === -1) d.paid = -1;
        else if (v !== null) d[f] = v;
        if (p.paidType) d.paidType = p.paidType;
        if (f === "wage" && p.paid !== null && p.amounts.length >= 2) d.paid = p.paid;
      }
      const q = validate(c);
      if (q) { reply = q; break; }
      c.state = "confirm";
      reply = readback(d, workerId);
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
      if (p.intent === "balance") reply = balanceReply(workerId, p.thekedarId);
      else if (p.intent === "complaint") reply = startComplaint(c, p);
      else if (p.intent === "log") reply = startLog(c, p, text, audioUrl);
      else reply = MENU;
    }
  }

  db.setCall(c);
  return { reply, keypad: (c.state === "confirm" || c.state === "ask_field") && c.retries >= 2, openShikayat: open, state: c.state };
}
