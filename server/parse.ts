// Rules-based understanding. Works with no API key, on Devanagari (speech-to-text)
// and Roman (typed) input alike, because everything is matched after translit + normWord.

import type { PaidType, Thekedar } from "../shared/types.ts";
import { findNumbers, findPhone, normWord, translit, type NumberHit } from "./hindi.ts";
import { isoDay } from "./db.ts";

export type Intent = "log" | "balance" | "complaint" | "yes" | "no" | "unknown" | "empty";

export interface Parsed {
  intent: Intent;
  tokens: string[];
  thekedarId: string | null;
  newThekedar: { name: string; nameHi: string } | null;
  site: string | null;
  dates: string[] | null; // null = not mentioned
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
      if (t && !/^(rs|rupay|rupaye|rupe|rupye|rupaya|rupees?)$/.test(t)) out.push({ t, raw });
    }
  }
  return out;
}

const set = (...w: string[]) => new Set(w.map(normWord));
const YES = set("haan", "han", "ha", "haa", "hanji", "haanji", "sahi", "theek", "thik", "bilkul", "yes", "ok", "okay", "hmm", "1", "pakka", "correct");
const NO = set("nahi", "nahin", "nhi", "nai", "na", "galat", "no", "2", "wrong", "mat");
const WAGE_KW = set("dihadi", "dihari", "diharhi", "dehadi", "majduri", "majdoori", "majuri", "rate", "roj", "roz", "rojana", "wage", "hajri", "hajiri", "kamai");
const PAID_KW = set("mile", "mila", "mili", "diye", "diya", "di", "payment", "paid", "advance", "kharchi", "kharcha", "upi", "nakad", "cash", "udhar", "liye", "liya", "aaye", "aye");
const NOT_MONEY_AFTER = set("din", "tarikh", "baje", "ghante", "ghanta", "log", "aadmi", "admi", "saal", "number", "mahine", "hafte", "bje");
const STOP = set(
  "aaj", "kal", "parson", "ki", "ke", "ka", "ko", "se", "pe", "par", "mein", "me", "wali", "vali", "wale", "vale", "site", "sait",
  "kaam", "kam", "kiya", "kara", "mera", "meri", "mere", "main", "maine", "hum", "humne", "thekedar", "thekedaar", "ji", "sahab", "seth",
  "dihadi", "paise", "paisa", "mile", "mila", "thi", "tha", "the", "hai", "hain", "roz", "aur", "yahan", "yaha", "paas", "pas", "naya",
  "nahi", "haan", "ek", "do", "teen",
);
const THEKEDAR_WORD = /^th?[ei]+k[ei]?da?r$/;
const COMPLAINT_WORDS = set("shikayat", "sikayat", "complaint", "komplen", "parcha", "parchi", "labourline", "leberlain", "helpline");
const BALANCE_WORDS = set("baki", "baaki", "bakaya", "bacha", "bache", "lena", "lene", "hisab", "hisaab", "balance");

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
  return null;
}

export function parse(text: string, thekedars: Thekedar[]): Parsed {
  const toks = tokenize(text);
  const t = toks.map((x) => x.t);
  const has = (s: Set<string>) => t.some((x) => s.has(x));

  const p: Parsed = {
    intent: "unknown", tokens: t, thekedarId: null, newThekedar: null, site: null, dates: parseDates(t),
    wage: null, paid: null, paidType: paidTypeOf(t), amounts: [], replaced: null, phone: findPhone(t),
    yes: has(YES) && !has(NO), no: has(NO),
  };
  if (t.length === 0) { p.intent = "empty"; return p; }

  // Thekedar and site. The last mention wins, so "Sharma nahi, Verma" picks Verma.
  for (let i = 0; i < t.length; i++) {
    const tok = t[i];
    const th = thekedars.find((x) => x.aliases.includes(tok) || x.aliases.includes(tok.replace(/ji$/, "")));
    if (th) p.thekedarId = th.id;
    const st = thekedars.find((x) => x.siteAliases.includes(tok));
    if (st) p.site = st.site;
  }
  if (!p.thekedarId) {
    // A name we don't know: "Gupta thekedar", "Gupta ke yahan", "Gupta ji ki site"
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
        ((afterJi === "ke" || afterJi === "ki") && /^(yahan|yaha|yha|pas|site|sait|paas)$/.test(afterJi2));
      if (looksLikeName) {
        const raw = toks[i].raw;
        const roman = cand.charAt(0).toUpperCase() + cand.slice(1);
        p.newThekedar = { name: roman, nameHi: /[ऀ-ॿ]/.test(raw) ? raw.replace(/जी$/, "") : roman };
        break;
      }
    }
  }
  if (!p.site) {
    // "X wali site" / "X site" where X is not a known site
    for (let i = 1; i < t.length; i++) {
      if (/^(site|sait)$/.test(t[i])) {
        const prev = /^(vali|wali|vale|wale|vala|wala)$/.test(t[i - 1]) ? t[i - 2] : t[i - 1];
        if (prev && !STOP.has(prev) && !/^\d/.test(prev) && prev.length >= 3 && !thekedars.some((x) => x.aliases.includes(prev))) {
          p.site = prev.charAt(0).toUpperCase() + prev.slice(1);
        }
      }
    }
  }

  // Money amounts
  const nums = findNumbers(t).filter((h) => h.value >= 20 && h.value < 100000 && !NOT_MONEY_AFTER.has(t[h.end] ?? ""));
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

  if (complaint) p.intent = "complaint";
  else if (balance) p.intent = "balance";
  else if (logLike || (p.thekedarId && p.dates)) p.intent = "log";
  else if (p.yes) p.intent = "yes";
  else if (p.no) p.intent = "no";
  else if (p.thekedarId) p.intent = "log";
  return p;
}
