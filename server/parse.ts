// Rules-based understanding. Works with no API key, on Devanagari (speech-to-text)
// and Roman (typed) input alike, because everything is matched after translit + normWord.

import type { PaidType, Thekedar } from "../shared/types.ts";
import { PAYMENT_MAX } from "../shared/ledger.ts";
import { findNumbers, findPhone, normWord, romanize, translit, type NumberHit } from "./hindi.ts";
import { isoDay } from "./db.ts";

export type Intent = "log" | "payment" | "revision" | "week" | "balance" | "complaint" | "add_thekedar" | "update_thekedar" | "thanks" | "yes" | "no" | "unknown" | "empty";

export interface Parsed {
  intent: Intent;
  tokens: string[];
  thekedarId: string | null;
  newThekedar: { name: string; nameHi: string } | null;
  site: string | null;
  siteHi: string | null; // the site as spoken, when it came in Devanagari
  siteNew: boolean; // a site name we didn't know before
  dates: string[] | null; // null = not mentioned
  invalidDate: boolean;
  wage: number | null;
  paid: number | null;
  paidType: PaidType | null;
  amounts: NumberHit[]; // every money-like number, for corrections
  replaced: { from: number; to: number } | null; // "teen sau nahi, chaar sau"
  phone: string | null;
  yes: boolean;
  no: boolean;
}

interface Tok { t: string; raw: string }

/** Tokens with the original word kept, so a new thekedar's name can be shown as spoken. */
export function tokenize(text: string): Tok[] {
  const out: Tok[] = [];
  const cleaned = text.replace(/(\d),(?=\d)/g, "$1").replace(/₹/g, " ");
  for (const raw of cleaned.split(/[\s,.!?।;:"'()\-–—]+/).filter(Boolean)) {
    const parts = translit(raw)
      .replace(/(\d)([a-zA-Z])/g, "$1 $2")
      .replace(/([a-zA-Z])(\d)/g, "$1 $2")
      .split(/[^a-zA-Z0-9]+/)
      .filter(Boolean);
    for (const p of parts) {
      const t = normWord(p);
      if (t && !/^(rs|rupay|rupaye|rupae|rupe|rupye|rupaya|rupaiya|rupaiye|rupiya|rupees?)$/.test(t)) out.push({ t, raw });
    }
  }
  return out;
}

const set = (...w: string[]) => new Set(w.map(normWord));
const YES = set("haan", "han", "ha", "haa", "hanji", "haanji", "sahi", "theek", "thik", "bilkul", "yes", "ok", "okay", "hmm", "1", "pakka", "correct",
  "acha", "achha", "accha", "bana", "banao", "banaiye", "banado", "jodo", "jod", "jodiye");
const NO = set("nahi", "nahin", "nhi", "na", "galat", "no", "2", "wrong", "mat", "rahne", "rehne");
const NEW_WORDS = set("naya", "naye", "nae", "nai", "nayi", "nai", "nya", "new");
const THANKS = set("dhanyavad", "dhanyavaad", "dhanyawad", "shukriya", "sukriya", "thanks", "thank", "thankyou", "bye", "alvida");
const WAGE_KW = set("dihadi", "dihari", "diharhi", "dehadi", "majduri", "majdoori", "majuri", "rate", "roj", "roz", "rojana", "wage", "hajri", "hajiri", "kamai");
const PAID_KW = set("mile", "mila", "mili", "diye", "die", "diya", "di", "payment", "paid", "advance", "kharchi", "kharcha", "upi", "nakad", "cash", "udhar", "liye", "liya", "aaye", "aye");
const NOT_MONEY_AFTER = set("din", "tarikh", "baje", "ghante", "ghanta", "log", "aadmi", "admi", "saal", "number", "mahine", "hafte", "bje");
const STOP = set(
  "aaj", "kal", "parson", "ki", "ke", "ka", "ko", "se", "pe", "par", "mein", "me", "wali", "vali", "wale", "vale", "site", "sait", "side", "said",
  "kaam", "kam", "kiya", "kara", "mera", "meri", "mere", "main", "maine", "hum", "humne", "thekedar", "thekedaar", "ji", "sahab", "seth",
  "dihadi", "paise", "paisa", "mile", "mila", "thi", "tha", "the", "hai", "hain", "roz", "aur", "yahan", "yaha", "paas", "pas", "naya",
  "nahi", "haan", "ek", "do", "teen",
  // "new", "this", "his", "name" and friends are never a name: "ye naye thekedar hain, inka naam Gupta hai"
  "naye", "nae", "nai", "nayi", "nya", "new", "ye", "yah", "yeh", "ve", "vo", "woh", "voh", "is", "us", "inka", "unka", "inke", "unke",
  "iska", "uska", "naam", "nam", "koi", "dusre", "doosre", "purane", "purana", "apne", "apna", "hamare", "hamara", "vahan", "vaha", "jagah",
  "sham", "subah", "raat", "dopahar", "bhi", "to", "toh", "phir", "fir", "abhi", "bas", "jodna", "jodo", "add", "karna", "karo", "hai", "tha",
  // "unki site", "meri site", "apni site", "kaunsi site": a site is feminine, so these come before it
  "men", "unki", "unaki", "inki", "inaki", "uski", "usaki", "iski", "isaki", "meri", "teri", "tumhari", "hamari", "apni", "apani", "kisi", "kis",
  "kaun", "kaunsi", "jis", "jo", "dusri", "doosri", "purani", "vahi", "wahi", "yahi", "uska", "iska", "uske", "iske", "ghar", "unhone", "maine",
);
const THEKEDAR_WORD = /^th?[ei]+k[ei]?da?r$/;
const AFTER_KE = /^(yahan|yaha|yha|vahan|vaha|wahan|waha|pas|paas|site|sait|side|said|sath|saath|liye|ghar)$/;
const COMPLAINT_WORDS = set("shikayat", "sikayat", "complaint", "komplen", "parcha", "parchi", "labourline", "leberlain", "helpline");
const BALANCE_WORDS = set("baki", "baaki", "bakaya", "bacha", "bache", "lena", "lene", "hisab", "hisaab", "balance");
const WEEK = set("hafta", "hafte", "haphta", "haphte", "saptah", "saptaah", "week", "weekly");
const PREVIOUS = set("pichla", "pichhla", "pichle", "pichhle", "pichale", "gaya", "gaye", "last", "previous");
const REVISION = set("badlo", "badliye", "badaliye", "badalna", "sudharna", "sudhariye", "sudharo", "correct", "edit", "correction");
const WORK = set("kaam", "hajri", "hajiri", "kamai", "worked", "shift");
const DEPOSIT = set("jama", "bhugtan", "payment", "settlement");

export const previousWeek = (p: Parsed) => p.tokens.some((token) => PREVIOUS.has(token));
export const hasWageWords = (p: Parsed) => p.tokens.some((t) => WAGE_KW.has(t));
export const hasPaymentWords = (p: Parsed) => p.tokens.some((t) => PAID_KW.has(t) || DEPOSIT.has(t) || /^(paise|paisa)$/.test(t));
export function ledgerAmounts(p: Parsed): number[] {
  return findNumbers(p.tokens).filter((h) => !NOT_MONEY_AFTER.has(p.tokens[h.end] ?? "")).map((h) => h.value);
}

const WEEKDAYS: [RegExp, number][] = [
  [/^(ravi|ita?|it|etva?)a?var$/, 0], [/^soma?var$/, 1], [/^(mangala?)(var)?$/, 2], [/^budha?(var)?$/, 3],
  [/^(guru|brihaspati|brihaspat|vira|vir)a?var$/, 4], [/^shukra?var$/, 5], [/^shania?var$/, 6],
];

const weekdayOf = (t: string) => WEEKDAYS.find(([re]) => re.test(t))?.[1] ?? null;

/** Most recent date (today or earlier) that falls on weekday w. */
function lastWeekday(w: number): number {
  const todayW = new Date(isoDay(0) + "T00:00:00Z").getUTCDay();
  return -((todayW - w + 7) % 7);
}

function parseDates(t: string[]): string[] | null {
  for (let i = 0; i < t.length; i++) {
    const a = weekdayOf(t[i]);
    if (a !== null) {
      // "somvar se budhvar" -> every day in between
      const j = t.indexOf("se", i);
      const b = j > i && j <= i + 2 ? weekdayOf(t[j + 1] ?? "") : null;
      if (b !== null) {
        const end = lastWeekday(b);
        const len = (b - a + 7) % 7;
        return Array.from({ length: len + 1 }, (_, k) => isoDay(end - len + k));
      }
      return [isoDay(lastWeekday(a))];
    }
    if (t[i] === "aj") return [isoDay(0)];
    if (t[i] === "kal") return [isoDay(-1)];
    if (/^para?son?$/.test(t[i])) return [isoDay(-2)];
  }
  return null;
}

function paidTypeOf(t: string[]): PaidType | null {
  if (t.some((x) => /^kharch/.test(x))) return "kharchi";
  if (t.some((x) => /^(adv|adav|edv|edav|aedv|aidv)an/.test(x) || x === "udhar")) return "advance";
  if (t.some((x) => /^(upi|yupiai|fonpe|phonepe|gpay|gugalpe|paytm|online|onlain)$/.test(x))) return "UPI";
  if (t.some((x) => /^(cash|nakad|nagad)$/.test(x))) return "cash";
  return null;
}

export function parse(text: string, thekedars: Thekedar[]): Parsed {
  const iso = text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  const isoTime = iso ? Date.parse(`${iso}T00:00:00Z`) : NaN;
  const validIso = iso && Number.isFinite(isoTime) && new Date(isoTime).toISOString().slice(0, 10) === iso && iso <= isoDay();
  const toks = tokenize(iso ? text.replace(iso, " ") : text);
  const t = toks.map((x) => x.t);
  const has = (s: Set<string>) => t.some((x) => s.has(x));

  // "जी" on its own is a polite yes, but "Sharma ji" is a name
  const justJi = t.length <= 2 && t.length > 0 && t.every((x) => x === "ji" || YES.has(x));
  const p: Parsed = {
    intent: "unknown", tokens: t, thekedarId: null, newThekedar: null, site: null, siteHi: null, siteNew: false,
    dates: validIso ? [iso] : parseDates(t), invalidDate: !!iso && !validIso,
    wage: null, paid: null, paidType: paidTypeOf(t), amounts: [], replaced: null, phone: findPhone(t),
    yes: (has(YES) || justJi) && !has(NO), no: has(NO),
  };
  if (t.length === 0) {
    p.intent = p.invalidDate ? "log" : iso ? "unknown" : "empty";
    return p;
  }

  // Thekedar and site. The last mention wins, so "Sharma nahi, Verma" picks Verma.
  for (let i = 0; i < t.length; i++) {
    const tok = t[i];
    if (STOP.has(tok)) continue; // "उनकी", "site", "ji"... never a name, even if old data says so
    const th = thekedars.find((x) => x.aliases.includes(tok) || x.aliases.includes(tok.replace(/ji$/, "")));
    if (th) p.thekedarId = th.id;
    const st = thekedars.find((x) => x.siteAliases.includes(tok));
    if (st) { p.site = st.site; p.siteHi = st.siteHi; }
  }
  const nameAt = (i: number) => {
    const cand = t[i];
    if (!cand || STOP.has(cand) || NEW_WORDS.has(cand) || /^\d/.test(cand) || cand.length < 3) return null;
    if (thekedars.some((x) => x.siteAliases.includes(cand)) || weekdayOf(cand) !== null || WAGE_KW.has(cand) || PAID_KW.has(cand) || THEKEDAR_WORD.test(cand)) return null;
    const raw = toks[i].raw.replace(/जी[।.]?$/, "").replace(/[।.]$/, "");
    const shown = romanize(raw) || cand.charAt(0).toUpperCase() + cand.slice(1);
    return { name: shown, nameHi: /[\u0900-\u097F]/.test(raw) ? raw : shown };
  };
  if (!p.thekedarId) {
    // "inka naam Gupta hai" / "naam hai Gupta ji" / "Gupta naam hai"
    const ni = t.findIndex((x) => x === "nam" || x === "naam");
    if (ni >= 0) {
      let start = t[ni + 1] === "hai" || t[ni + 1] === "he" ? ni + 2 : ni + 1;
      // "naam Yadav nahi, Jadhav hai": the name after the last "nahi" wins
      for (let j = t.length - 2; j > ni; j--) if (NO.has(t[j])) { start = j + 1; break; }
      p.newThekedar = nameAt(start) ?? nameAt(ni - 1);
    }
  }
  if (!p.thekedarId && !p.newThekedar) {
    // A name we don't know: "Gupta thekedar", "Gupta ke yahan", "Gupta ji ke vahan", "Gupta ji ki site"
    for (let i = 0; i < t.length; i++) {
      const cand = t[i];
      if (STOP.has(cand) || /^\d/.test(cand) || cand.length < 3 || thekedars.some((x) => x.siteAliases.includes(cand))) continue;
      if (weekdayOf(cand) !== null || WAGE_KW.has(cand) || PAID_KW.has(cand)) continue;
      const n1 = t[i + 1] ?? "", n2 = t[i + 2] ?? "";
      const afterJi = n1 === "ji" ? n2 : n1;
      const afterJi2 = n1 === "ji" ? (t[i + 3] ?? "") : n2;
      const looksLikeName =
        THEKEDAR_WORD.test(n1) ||
        (n1 === "ji" && THEKEDAR_WORD.test(n2)) ||
        ((afterJi === "ke" || afterJi === "ki") && AFTER_KE.test(afterJi2));
      const named = looksLikeName ? nameAt(i) : null;
      if (named) { p.newThekedar = named; break; }
    }
  }
  if (!p.site) {
    // A site we don't know yet. People say it before or after the word "site":
    // "Assandh wali site", "Assandh site", "site Dilli hai", "site ka naam Nilokheri", "unki site hai, Assandh"
    const okSite = (x: string | undefined) =>
      !!x && !STOP.has(x) && !NEW_WORDS.has(x) && !/^\d/.test(x) && x.length >= 3 && weekdayOf(x) === null && !THEKEDAR_WORD.test(x)
      && !WAGE_KW.has(x) && !PAID_KW.has(x) && !YES.has(x) && !NO.has(x) && !thekedars.some((th) => th.aliases.includes(x))
      && x !== normWord(p.newThekedar?.name ?? "");
    const setSite = (from: number, to: number) => {
      const raw = toks.slice(from, to + 1).map((k) => k.raw.replace(/[।.,]$/, "")).filter((v, k, arr) => arr.indexOf(v) === k).join(" ");
      p.site = romanize(raw);
      p.siteHi = /[\u0900-\u097F]/.test(raw) ? raw : p.site;
      p.siteNew = true;
    };
    const SKIP = /^(hai|he|ka|ki|ke|nam|naam|ye|yah|to|toh|bhi|is|ab|abhi|vala|wala|vali|wali)$/;
    const PLACE_END = /^(me|men|mein|pe|par|hai|he|tha|thi|ke|ki|ka|se)$/;
    for (let i = 0; i < t.length && !p.site; i++) {
      if (!/^(site|sait|side|said)$/.test(t[i])) continue; // Sarvam sometimes hears "साइट" as "side"
      const before = /^(vali|wali|vale|wale|vala|wala)$/.test(t[i - 1] ?? "") ? i - 2 : i - 1;
      if (okSite(t[before])) { setSite(before, before); break; }
      let j = i + 1;
      while (j < t.length && SKIP.test(t[j])) j++;
      if (okSite(t[j])) setSite(j, okSite(t[j + 1]) && !PLACE_END.test(t[j + 1]) ? j + 1 : j); // two-word places: "Model Town"
    }
    // "Assandh mein kaam kiya", "Nilokheri pe kaam"
    for (let i = 0; i + 2 < t.length && !p.site; i++) {
      if (/^(me|men|mein|pe|par)$/.test(t[i + 1]) && t[i + 2] === "kam" && okSite(t[i])) setSite(i, i); // "में" reads as "men"
    }
  }

  // Money amounts
  const nums = findNumbers(t).filter((h) => h.value >= 20 && h.value <= PAYMENT_MAX && !NOT_MONEY_AFTER.has(t[h.end] ?? ""));
  p.amounts = nums;
  const firstKw = t.findIndex((x) => WAGE_KW.has(x) || PAID_KW.has(x));
  const kwFirst = firstKw >= 0 && nums.length > 0 && firstKw < nums[0].start;
  const classify = (h: NumberHit): "wage" | "paid" | null => {
    const kind = (x: string | undefined) => (x === undefined ? null : WAGE_KW.has(x) ? "wage" : PAID_KW.has(x) ? "paid" : null);
    const after = kind(t[h.end]) ?? (t[h.end] && !/^\d/.test(t[h.end]) ? kind(t[h.end + 1]) : null);
    const before = kind(t[h.start - 1]) ?? kind(t[h.start - 2]);
    return kwFirst ? (before ?? after) : (after ?? before);
  };
  const loose: NumberHit[] = [];
  for (const h of nums) {
    const k = classify(h);
    if (k === "wage" && p.wage === null) p.wage = h.value;
    else if (k === "paid" && p.paid === null) p.paid = h.value;
    else loose.push(h);
  }
  for (const h of loose) {
    if (p.wage === null) p.wage = h.value;
    else if (p.paid === null) p.paid = h.value;
  }
  // "teen sau nahi, chaar sau": first number replaced by the second
  for (let i = 0; i + 1 < nums.length; i++) {
    const between = t.slice(nums[i].end, nums[i + 1].start);
    if (between.some((x) => NO.has(x))) p.replaced = { from: nums[i].value, to: nums[i + 1].value };
  }
  // "kuch nahi mila" / "paise nahi mile" -> 0 ; "pure mile" / "sab mil gaye" -> full wage
  if (p.paid === null && t.some((x) => PAID_KW.has(x) || x === "mil") && has(NO)) p.paid = 0;
  if (t.some((x) => /^(pure|pura|puri|sab|sare|poore)$/.test(x)) && t.some((x) => /^mil/.test(x))) p.paid = p.wage ?? -1; // -1: same as wage, filled later

  // Intent
  const say = t.join(" ");
  const complaint =
    has(COMPLAINT_WORDS) ||
    /\b(nahi|nahin|nhi) (de|dete|deta|de rahe|de raha|de rha|de rhe)\b/.test(say) ||
    /\bpaise? (rok|roke)/.test(say);
  const balance =
    (t.some((x) => /^kita?n/.test(x)) && has(BALANCE_WORDS)) ||
    (has(BALANCE_WORDS) && nums.length === 0 && !p.thekedarId && !complaint) ||
    /\bhisa?b (bata|sunao|batao|bataiye)/.test(say);
  const logLike = nums.length > 0 || p.wage !== null || t.some((x) => /^(kam|dihadi|dihari|mile|mila)$/.test(x)) || !!p.newThekedar;
  // "naya thekedar jodna hai", "ye naye thekedar hain", "new thekedar add karo"
  const addThekedar = t.some((x) => THEKEDAR_WORD.test(x)) && (has(NEW_WORDS) || t.some((x) => /^(jodna|jodo|jod|add|banana|likho|likhna)$/.test(x)));
  // "Sharma ji ki site Dilli hai", "Sharma ji ka number 98765 43210 hai": details, not work
  const workWords = t.some((x) => /^(kam|kiya|dihadi|dihari|mile|mila|diye|diya|majduri|rate|roj)$/.test(x));
  const updateThekedar = !!p.thekedarId && !workWords && (p.siteNew || !!p.phone);
  const weekly = has(WEEK) && (has(BALANCE_WORDS) || /\b(summary|recap|batao|bataiye|sunao)\b/.test(say));
  const revision = has(REVISION) && (hasWageWords(p) || hasPaymentWords(p) || !!p.dates || /\b(entry|hisa?b)\b/.test(say))
    || (!!p.dates && hasWageWords(p) && !has(WORK) && (/\b(aj|kal|para?son?) ki\b/.test(say)
      || (!p.site && !hasPaymentWords(p) && /\b(kal|para?son?)\b/.test(say) && t.includes("ki"))));
  const workContext = has(WORK) || /\b(ke (yaha?n?|vaha?n?|waha?n?)|ki site|site (pe|par))\b/.test(say);
  const payment = !workContext && !hasWageWords(p) && !p.phone && !p.no
    && (has(DEPOSIT) || (hasPaymentWords(p) && (p.thekedarId || p.dates || /\b(aj|kal|mujhe|ne|se)\b/.test(say))));

  if (has(THANKS) && nums.length === 0 && !p.thekedarId) p.intent = "thanks";
  else if (addThekedar && nums.length === 0) p.intent = "add_thekedar";
  else if (complaint) p.intent = "complaint";
  else if (weekly) p.intent = "week";
  else if (revision) p.intent = "revision";
  else if (payment) p.intent = "payment";
  else if (updateThekedar) p.intent = "update_thekedar";
  else if (balance) p.intent = "balance";
  else if (logLike || (p.thekedarId && p.dates)) p.intent = "log";
  else if (p.yes) p.intent = "yes";
  else if (p.no) p.intent = "no";
  else if (p.thekedarId || p.site) p.intent = "log"; // "Indri mein" alone still starts an entry
  return p;
}
