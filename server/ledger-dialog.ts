import { weekPeriod, weeklyTotals, validAmounts, PAYMENT_MAX } from "../shared/ledger.ts";
import type { Entry, EntryAmounts, PaidType, Reply } from "../shared/types.ts";
import * as db from "./db.ts";
import type { CallState } from "./db.ts";
import { amountHi, rupees } from "./hindi.ts";
import { hasPaymentWords, hasWageWords, ledgerAmounts, previousWeek, type Parsed } from "./parse.ts";

const r = (speak: string, show: string): Reply => ({ speak, show });
const cancelled = r("ठीक है, कोई बदलाव नहीं किया।", "Theek hai, koi badlav nahi kiya.");
const dateQuestion = r("एक दिन बताइए, जैसे आज या कल।", "Ek din bataiye, jaise aaj ya kal.");
const amountQuestion = r("कितने पैसे मिले?", "Kitne paise mile?");
const contractorQuestion = r("किस ठेकेदार से पैसे मिले?", "Kis thekedar se paise mile?");
const confirmAgain = r("सही है तो हाँ, गलत है तो नहीं बोलिए।", "Sahi hai to Haan, galat hai to Nahi boliye.");
const method: Record<PaidType, Reply> = {
  cash: r("नकद", "cash"), UPI: r("यूपीआई", "UPI"), kharchi: r("खर्ची", "kharchi"), advance: r("एडवांस", "advance"),
};

function dateLabel(date: string): Reply {
  const timestamp = new Date(date + "T00:00:00Z");
  const options = { day: "numeric", month: "long", timeZone: "UTC" } as const;
  return r(timestamp.toLocaleDateString("hi-IN", options), timestamp.toLocaleDateString("en-IN", options));
}

function contractor(c: CallState, p: Parsed) {
  const matches = p.site ? db.thekedarsOf(c.workerId).filter((t) => t.site === p.site) : [];
  return p.thekedarId ?? (matches.length === 1 ? matches[0].id : null);
}

function confirmed(p: Parsed) {
  return p.yes && !p.thekedarId && !p.site && !p.dates && !p.invalidDate && !p.paidType
    && (ledgerAmounts(p).length === 0 || (p.tokens.length === 1 && p.tokens[0] === "1"));
}

function paymentTurn(c: CallState, p: Parsed, text: string, audioUrl: string | null): Reply {
  if (c.state === "payment_confirm" && confirmed(p)) {
    const d = c.payment!;
    const t = db.thekedar(d.thekedarId!)!;
    db.addPayment({
      id: d.id, kind: "payment", workerId: c.workerId, thekedarId: t.id, date: d.date!, site: t.site,
      workType: db.worker(c.workerId)!.workType, wage: 0, paid: d.paid!, paidType: d.paidType, status: "pakka",
      transcript: d.transcript, audioUrl: d.audioUrl, createdAt: new Date().toISOString(),
    });
    const balance = db.totals(c.workerId).find((total) => total.thekedar.id === t.id)!.baaki;
    c.state = "idle";
    delete c.payment;
    return r(
      `पैसे दर्ज हो गए। ${t.nameHi} जी से ${balance < 0 ? `${amountHi(-balance)} एडवांस है` : `${amountHi(balance)} बाकी है`}।`,
      `Paise darj ho gaye. ${t.name} ji se ${balance < 0 ? `${rupees(-balance)} advance hai` : `${rupees(balance)} baaki hai`}.`,
    );
  }
  if (c.payment && p.intent === "no") {
    c.state = "idle";
    delete c.payment;
    return cancelled;
  }

  const d = c.payment ??= {
    id: db.uid("p"), thekedarId: null, date: db.isoDay(), paid: null, paidType: "cash", transcript: "", audioUrl: null,
  };
  const was = c.state;
  const numbers = ledgerAmounts(p);
  const amount = p.replaced?.to ?? (numbers.length === 1 ? numbers[0] : null);
  if (p.thekedarId || p.site) d.thekedarId = contractor(c, p);
  if (p.invalidDate || (p.dates && p.dates.length > 1)) d.date = null;
  else if (p.dates?.length === 1) d.date = p.dates[0];
  if (p.paidType) d.paidType = p.paidType;
  if (numbers.length > 0) d.paid = amount !== null && Number.isInteger(amount) && amount > 0 && amount <= PAYMENT_MAX ? amount : null;
  if (text) d.transcript = [d.transcript, text].filter(Boolean).join(" / ").slice(0, 2_000);
  if (audioUrl) d.audioUrl ??= audioUrl;
  c.state = "payment_field";
  if (!d.date) return dateQuestion;
  if (!d.thekedarId) return contractorQuestion;
  if (d.paid === null) return amountQuestion;
  c.state = "payment_confirm";
  if (was === c.state && !p.dates && !p.thekedarId && !p.paidType && numbers.length === 0) return confirmAgain;
  const t = db.thekedar(d.thekedarId)!;
  const date = dateLabel(d.date);
  const how = method[d.paidType];
  return r(
    `${date.speak}, ${t.nameHi} जी से ${amountHi(d.paid)} रुपये ${how.speak} मिले। इसे भुगतान के तौर पर दर्ज करूँ?`,
    `${date.show}, ${t.name} ji se ${rupees(d.paid)} ${how.show} mile. Payment darj karoon?`,
  );
}

function revisionAmounts(p: Parsed): Partial<EntryAmounts> {
  const numbers = ledgerAmounts(p);
  const one = p.replaced?.to ?? (numbers.length === 1 ? numbers[0] : null);
  const changes: Partial<EntryAmounts> = {};
  const wage = hasWageWords(p);
  const paid = hasPaymentWords(p);
  if (wage) {
    const value = !paid && p.replaced ? p.replaced.to : p.wage ?? one;
    if (value !== null) changes.wage = value;
  }
  if (paid) {
    const value = !wage && p.replaced ? p.replaced.to : p.paid ?? (wage ? null : one);
    if (value !== null && value >= 0) changes.paid = value;
  }
  if (p.paidType) changes.paidType = p.paidType;
  if (!wage && !paid && numbers.length === 1 && numbers[0] >= 20) changes.wage = numbers[0];
  return changes;
}

function entryLabel(entry: Entry): Reply {
  const date = dateLabel(entry.date);
  const t = db.thekedar(entry.thekedarId!);
  const isPayment = entry.kind === "payment";
  return r(
    `${date.speak}, ${t?.nameHi ?? "ठेकेदार"} जी, ${isPayment ? "मिले" : "दिहाड़ी"} ${amountHi(isPayment ? entry.paid : entry.wage)}`,
    `${date.show}, ${t?.name ?? "thekedar"} ji, ${isPayment ? "mile" : "dihadi"} ${rupees(isPayment ? entry.paid : entry.wage)}`,
  );
}

function revisionTurn(c: CallState, p: Parsed, text: string): Reply {
  const d = c.revision ??= { date: null, thekedarId: null, changes: {}, transcript: "" };
  const entries = db.entriesOf(c.workerId).filter((entry) => entry.status === "pakka");
  const selection = d.candidates && p.tokens.length === 1 ? ledgerAmounts(p)[0] : undefined;
  const pick = selection ? d.candidates?.[selection - 1] : undefined;
  if (c.state === "revision_confirm" && confirmed(p)) {
    const entry = entries.find((e) => e.id === d.entryId);
    c.state = "idle";
    delete c.revision;
    if (entry && db.reviseEntry(c.workerId, entry.id, d.version!, {
      wage: d.changes.wage ?? entry.wage, paid: d.changes.paid ?? entry.paid, paidType: d.changes.paidType ?? entry.paidType,
    }, d.transcript) === "saved") {
      return r("बदलाव दर्ज हो गया। ख़ाते में पुराना हिसाब भी देख सकते हैं।", "Badlav darj ho gaya. Khate mein purana hisaab bhi dekh sakte hain.");
    }
    return r("यह एंट्री बदल चुकी है। फिर से तारीख बताइए।", "Yeh entry badal chuki hai. Phir se tareekh bataiye.");
  }
  if (!pick && p.intent === "no") {
    c.state = "idle";
    delete c.revision;
    return cancelled;
  }
  c.state = "revision_find";
  if (p.invalidDate || (p.dates && p.dates.length > 1)) {
    d.date = null;
    delete d.entryId;
    delete d.version;
    delete d.candidates;
    return dateQuestion;
  }
  if (text) d.transcript = [d.transcript, text].filter(Boolean).join(" / ").slice(0, 2_000);
  Object.assign(d.changes, revisionAmounts(p));
  const explicitKind = p.tokens.some((t) => /^(jama|bhugtan)$/.test(t)) ? "payment" : hasWageWords(p) ? "work" : undefined;
  if (!d.entryId && explicitKind) d.kind = explicitKind;
  const nextContractor = contractor(c, p);
  if ((p.dates?.[0] && p.dates[0] !== d.date) || (nextContractor && nextContractor !== d.thekedarId)) {
    delete d.entryId;
    delete d.version;
    delete d.candidates;
  }
  if (p.dates?.[0]) d.date = p.dates[0];
  if (nextContractor) d.thekedarId = nextContractor;
  if (!d.date) return r("किस दिन की एंट्री बदलनी है?", "Kis din ki entry badalni hai?");
  const matches = entries.filter((entry) => entry.date === d.date
    && (!d.thekedarId || entry.thekedarId === d.thekedarId)
    && ((pick || d.entryId) ? entry.id === (pick ?? d.entryId) : !d.kind || (entry.kind ?? "work") === d.kind));
  if (matches.length === 0) {
    delete d.entryId;
    delete d.version;
    delete d.candidates;
    return r("उस दिन की पक्की एंट्री नहीं मिली। दूसरी तारीख या ठेकेदार बताइए।", "Us din ki pakki entry nahi mili. Doosri tareekh ya thekedar bataiye.");
  }
  if (matches.length > 1) {
    if (matches.length > 5) {
      return r("कई एंट्री मिलीं। ठेकेदार का नाम बताइए या खाते में एंट्री चुनिए।", "Kai entry mili. Thekedar ka naam bataiye ya khate mein entry chuniye.");
    }
    d.candidates = matches.map((entry) => entry.id);
    const labels = matches.map(entryLabel);
    return r(
      `${labels.map((label, i) => `${amountHi(i + 1)}: ${label.speak}`).join("। ")}। कौन सी एंट्री? नंबर बोलिए या दबाइए।`,
      `${labels.map((label, i) => `${i + 1}: ${label.show}`).join(". ")}. Kaun si entry? Number boliye ya dabaiye.`,
    );
  }
  const entry = matches[0];
  delete d.candidates;
  if (d.entryId !== entry.id) d.version = entry.revisions?.length ?? 0;
  d.entryId = entry.id;
  const label = entryLabel(entry);
  const after = { wage: d.changes.wage ?? entry.wage, paid: d.changes.paid ?? entry.paid, paidType: d.changes.paidType ?? entry.paidType };
  if (!validAmounts(after, entry.kind === "payment")) {
    return r("यह रकम सही नहीं लगती। दिहाड़ी या मिले पैसे फिर से बोलिए।", "Yeh rakam sahi nahi lagti. Dihadi ya mile paise phir se boliye.");
  }
  if (after.wage === entry.wage && after.paid === entry.paid && after.paidType === entry.paidType) {
    return r(`${label.speak}। कौन सी रकम बदलनी है?`, `${label.show}. Kaun si rakam badalni hai?`);
  }
  c.state = "revision_confirm";
  const wage = entry.kind === "payment" ? r("", "") : r(`दिहाड़ी ${amountHi(after.wage)}, `, `dihadi ${rupees(after.wage)}, `);
  return r(
    `${label.speak}। नया हिसाब: ${wage.speak}मिले ${amountHi(after.paid)} ${method[after.paidType].speak}। बदलाव दर्ज करूँ?`,
    `${label.show}. Naya hisaab: ${wage.show}mile ${rupees(after.paid)} ${method[after.paidType].show}. Badlav darj karoon?`,
  );
}

function weekReply(c: CallState, p: Parsed): Reply {
  const previous = previousWeek(p);
  const totals = weeklyTotals(db.entriesOf(c.workerId), weekPeriod(previous), p.thekedarId ?? undefined);
  const owing = db.totals(c.workerId).filter((t) => !p.thekedarId || t.thekedar.id === p.thekedarId);
  const balance = owing.reduce((sum, t) => sum + Math.max(0, t.baaki), 0);
  const t = p.thekedarId ? db.thekedar(p.thekedarId) : null;
  return r(
    `${previous ? "पिछले हफ़्ते" : "इस हफ़्ते"}${t ? ` ${t.nameHi} जी के यहाँ` : ""}, ${amountHi(totals.days)} दिन काम, ${amountHi(totals.earned)} बना, ${amountHi(totals.paid)} मिला। आज तक कुल ${amountHi(balance)} बाकी है।`,
    `${previous ? "Pichhle hafte" : "Is hafte"}${t ? ` ${t.name} ji ke yahan` : ""}, ${totals.days} din kaam, ${rupees(totals.earned)} bana, ${rupees(totals.paid)} mila. Aaj tak kul ${rupees(balance)} baaki hai.`,
  );
}

export function ledgerTurn(c: CallState, p: Parsed, text: string, audioUrl: string | null): Reply | null {
  if (p.intent === "week") return weekReply(c, p);
  if (c.state === "payment_field" || c.state === "payment_confirm" || (c.state === "idle" && p.intent === "payment")) return paymentTurn(c, p, text, audioUrl);
  if (c.state === "revision_find" || c.state === "revision_confirm" || (c.state === "idle" && p.intent === "revision")) return revisionTurn(c, p, text);
  return null;
}
