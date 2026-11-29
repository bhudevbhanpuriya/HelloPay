// Hindi text helpers: Devanagari to Roman, spelling normalisation, number words
// in both directions. Everything the parser matches on goes through norm().

const CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n",
  च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m",
  य: "y", र: "r", ल: "l", व: "v", श: "sh", ष: "sh", स: "s", ह: "h",
  "\u0958": "k", "\u0959": "kh", "\u095A": "g", "\u095B": "z", "\u095C": "r", "\u095D": "rh", "\u095E": "f", "\u095F": "y",
};
const NUKTA_FORMS: Record<string, string> = { ज: "z", ड: "r", ढ: "rh", फ: "f", क: "k", ख: "kh", ग: "g" };
const VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ऋ: "ri",
  ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o",
};
const MATRAS: Record<string, string> = {
  "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri",
  "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
};
const VIRAMA = "्";
const NUKTA = "़";
const DEV_DIGITS = "०१२३४५६७८९";

const isDev = (c: string | undefined) => !!c && c >= "ऀ" && c <= "ॿ";

/** Rough Devanagari to Roman. Good enough for matching, not for display. */
export function translit(text: string): string {
  let out = "";
  const chars = [...text.normalize("NFC")];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const d = DEV_DIGITS.indexOf(c);
    if (d >= 0) { out += String(d); continue; }
    if (CONSONANTS[c] !== undefined) {
      let cons = CONSONANTS[c];
      let j = i + 1;
      if (chars[j] === NUKTA) { cons = NUKTA_FORMS[c] ?? cons; j++; }
      out += cons;
      const next = chars[j];
      if (next !== undefined && MATRAS[next] !== undefined) { out += MATRAS[next]; j++; }
      else if (next === VIRAMA) { j++; }
      else if (isDev(next) && next !== "।") { out += "a"; } // inherent vowel, dropped at word end
      i = j - 1;
      continue;
    }
    if (VOWELS[c] !== undefined) { out += VOWELS[c]; continue; }
    if (c === "ं" || c === "ँ") { out += "n"; continue; }
    if (c === "ः") { out += "h"; continue; }
    if (c === "।" || c === "॥") { out += " . "; continue; }
    if (isDev(c)) continue; // other marks
    out += c;
  }
  return out;
}

/** Normalise one Roman word so spelling variants meet: "attharah" and "athara" both become "athara". */
export function normWord(w: string): string {
  let s = w.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (/^\d+$/.test(s)) return s;
  s = s.replace(/ee/g, "i").replace(/oo/g, "u").replace(/w/g, "v").replace(/z/g, "j").replace(/q/g, "k").replace(/ph/g, "f");
  s = s.replace(/(.)\1+/g, "$1"); // aa->a, tth->th, chh->ch
  if (s.length > 2) s = s.replace(/([aeiou])h$/, "$1"); // final h after a vowel: chhah -> cha
  return s;
}

/** Text to normalised Roman tokens. Digits like 1,800 or ₹600 become plain numbers. */
export function tokens(text: string): string[] {
  const roman = translit(text)
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/₹|rs\.?|\/-/gi, " ")
    .replace(/(\d)([a-zA-Z])/g, "$1 $2")
    .replace(/([a-zA-Z])(\d)/g, "$1 $2");
  return roman.split(/[^a-zA-Z0-9]+/).filter(Boolean).map(normWord).filter(Boolean);
}

// 1..99 in Devanagari. Used for speaking amounts and, via translit, for parsing them.
export const HINDI_1_99 = [
  "", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ", "दस",
  "ग्यारह", "बारह", "तेरह", "चौदह", "पंद्रह", "सोलह", "सत्रह", "अठारह", "उन्नीस", "बीस",
  "इक्कीस", "बाईस", "तेईस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताईस", "अट्ठाईस", "उनतीस", "तीस",
  "इकतीस", "बत्तीस", "तैंतीस", "चौंतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अड़तीस", "उनतालीस", "चालीस",
  "इकतालीस", "बयालीस", "तैंतालीस", "चवालीस", "पैंतालीस", "छियालीस", "सैंतालीस", "अड़तालीस", "उनचास", "पचास",
  "इक्यावन", "बावन", "तिरपन", "चौवन", "पचपन", "छप्पन", "सत्तावन", "अट्ठावन", "उनसठ", "साठ",
  "इकसठ", "बासठ", "तिरसठ", "चौंसठ", "पैंसठ", "छियासठ", "सड़सठ", "अड़सठ", "उनहत्तर", "सत्तर",
  "इकहत्तर", "बहत्तर", "तिहत्तर", "चौहत्तर", "पचहत्तर", "छिहत्तर", "सतहत्तर", "अठहत्तर", "उन्यासी", "अस्सी",
  "इक्यासी", "बयासी", "तिरासी", "चौरासी", "पचासी", "छियासी", "सत्तासी", "अट्ठासी", "नवासी", "नब्बे",
  "इक्यानवे", "बानवे", "तिरानवे", "चौरानवे", "पचानवे", "छियानवे", "सत्तानवे", "अट्ठानवे", "निन्यानवे",
];

// Roman spellings people actually type, on top of what translit gives us.
const EXTRA_WORDS: Record<string, number> = {
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, panch: 5, paanch: 5, pach: 5,
  che: 6, chhe: 6, chhah: 6, chah: 6, cheh: 6, chha: 6,
  sat: 7, saat: 7, aath: 8, ath: 8, nau: 9, no: 9, das: 10, dus: 10,
  gyarah: 11, gyara: 11, barah: 12, bara: 12, terah: 13, tera: 13, chaudah: 14, chauda: 14,
  pandrah: 15, pandra: 15, solah: 16, sola: 16, satrah: 17, satra: 17,
  attharah: 18, athara: 18, atharah: 18, unnis: 19, unis: 19, bis: 20, bees: 20,
  pachchis: 25, pachis: 25, tis: 30, tees: 30, chalis: 40, chaalis: 40,
  pachas: 50, pachaas: 50, sath: 60, saath: 60, satar: 70, sattar: 70,
  assi: 80, asi: 80, nabbe: 90, nabe: 90,
};

const WORD_VALUE = new Map<string, number>();
HINDI_1_99.forEach((w, n) => { if (n > 0) WORD_VALUE.set(normWord(translit(w)), n); });
for (const [w, n] of Object.entries(EXTRA_WORDS)) WORD_VALUE.set(normWord(w), n);

const HUNDRED = new Set(["sau", "so", "sav", "hundred"].map(normWord));
const THOUSAND = new Set(["hajar", "hajaar", "hazar", "thousand", "hjar"].map(normWord));
const SAADE = new Set(["sade", "sadhe", "sarhe", "sare"].map(normWord));
const SAVA = new Set(["sava", "sawa"].map(normWord));
const PAUNE = new Set(["paune", "pone", "poune"].map(normWord));
const DEDH = new Set(["ded", "dedh", "derh", "dhed"].map(normWord));
const DHAI = new Set(["dhai", "dhaai", "dai", "arhai", "adhai"].map(normWord));

const baseValue = (t: string | undefined): number | null => {
  if (t === undefined) return null;
  if (/^\d+$/.test(t)) return Number(t);
  return WORD_VALUE.get(t) ?? null;
};

export interface NumberHit { value: number; start: number; end: number; digits: boolean }

/** Read one number phrase at tokens[i]: "saade teen sau", "do hajar panch sau", "1800", "dhai hajar". */
export function readNumber(t: string[], i: number): NumberHit | null {
  let j = i;
  let frac = 0; // +0.5 saade, +0.25 sava, -0.25 paune
  if (SAADE.has(t[j])) { frac = 0.5; j++; }
  else if (SAVA.has(t[j])) { frac = 0.25; j++; }
  else if (PAUNE.has(t[j])) { frac = -0.25; j++; }

  let base: number | null;
  if (DEDH.has(t[j])) base = 1.5;
  else if (DHAI.has(t[j])) base = 2.5;
  else base = baseValue(t[j]);

  if (base === null) {
    // bare "sau" or "hajar" means one hundred / one thousand
    if (frac === 0 && HUNDRED.has(t[j])) return { value: 100, start: i, end: j + 1, digits: false };
    if (frac === 0 && THOUSAND.has(t[j])) return { value: 1000, start: i, end: j + 1, digits: false };
    return null;
  }
  const digits = /^\d+$/.test(t[j]);
  j++;

  let total = 0;
  if (THOUSAND.has(t[j])) {
    total = Math.round((base + frac) * 1000);
    j++;
    const h = baseValue(t[j]);
    if (h !== null && h < 10 && HUNDRED.has(t[j + 1])) { total += h * 100; j += 2; }
    const rest = baseValue(t[j]);
    if (rest !== null && rest < 100 && !HUNDRED.has(t[j + 1]) && !THOUSAND.has(t[j + 1])) { total += rest; j++; }
  } else if (HUNDRED.has(t[j])) {
    total = Math.round((base + frac) * 100);
    j++;
    const rest = baseValue(t[j]);
    if (rest !== null && rest < 100 && !HUNDRED.has(t[j + 1]) && !THOUSAND.has(t[j + 1])) { total += rest; j++; }
  } else if (digits && frac !== 0) {
    // "saade 300" style output from speech-to-text
    if (base % 1000 === 0) total = base + frac * 1000;
    else if (base % 100 === 0) total = base + frac * 100;
    else total = base;
  } else if (base === 1.5 || base === 2.5) {
    return null; // "dedh"/"dhai" without sau/hajar is not an amount
  } else {
    total = base;
  }
  return { value: total, start: i, end: j, digits };
}

/** All number phrases in a token list, left to right, non-overlapping. */
export function findNumbers(t: string[]): NumberHit[] {
  const hits: NumberHit[] = [];
  for (let i = 0; i < t.length; ) {
    const h = readNumber(t, i);
    if (h) { hits.push(h); i = h.end; } else i++;
  }
  return hits;
}

/** Amount in Devanagari words the way workers say it: 600 छह सौ, 1800 अठारह सौ, 3600 तीन हज़ार छह सौ. */
export function amountHi(n: number): string {
  n = Math.round(Math.abs(n));
  if (n === 0) return "शून्य";
  const parts: string[] = [];
  if (n >= 1100 && n < 2000 && n % 100 === 0) return `${HINDI_1_99[n / 100]} सौ`;
  if (n >= 100000) { parts.push(`${amountHi(Math.floor(n / 100000))} लाख`); n %= 100000; }
  if (n >= 1000) { parts.push(`${HINDI_1_99[Math.floor(n / 1000)]} हज़ार`); n %= 1000; }
  if (n >= 100) { parts.push(`${HINDI_1_99[Math.floor(n / 100)]} सौ`); n %= 100; }
  if (n > 0) parts.push(HINDI_1_99[n]);
  return parts.join(" ");
}

export const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

const DIGIT_HI = ["शून्य", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ"];
/** "9876543210" -> "नौ आठ सात, छह पाँच चार, तीन दो एक शून्य" (3-3-4 groups) */
export function phoneHi(p: string): string {
  const g = [p.slice(0, 3), p.slice(3, 6), p.slice(6)];
  return g.map((x) => [...x].map((d) => DIGIT_HI[Number(d)]).join(" ")).join(", ");
}
export const phoneShow = (p: string) => `${p.slice(0, 3)} ${p.slice(3, 6)} ${p.slice(6)}`;

const DIGIT_WORDS = new Map<string, string>([
  ["shunya", "0"], ["sunya", "0"], ["jiro", "0"], ["jero", "0"], ["zero", "0"],
  ["ek", "1"], ["do", "2"], ["tin", "3"], ["char", "4"], ["panch", "5"], ["che", "6"], ["cha", "6"],
  ["sat", "7"], ["ath", "8"], ["nau", "9"], ["no", "9"],
  ["one", "1"], ["two", "2"], ["thre", "3"], ["four", "4"], ["five", "5"], ["six", "6"], ["seven", "7"], ["eight", "8"], ["nine", "9"],
].map(([k, v]) => [normWord(k), v]));

/** Pull a 10-digit phone number out of digits and spoken digit words. */
export function findPhone(t: string[]): string | null {
  let s = "";
  for (const tok of t) {
    if (/^\d+$/.test(tok)) s += tok;
    else if (DIGIT_WORDS.has(tok)) s += DIGIT_WORDS.get(tok);
    else if (WORD_VALUE.has(tok)) s += String(WORD_VALUE.get(tok));
  }
  s = s.replace(/^(91|0)(?=\d{10}$)/, "");
  return /^\d{10}$/.test(s) ? s : null;
}

/** A name or place as people would write it in English: "दिल्ली" -> "Dilli", "भट्ट" -> "Bhatt". Typed English stays as typed. */
export function romanize(raw: string): string {
  const clean = raw.replace(/[।.,!?]/g, " ").trim();
  if (!/[\u0900-\u097F]/.test(clean)) return clean.split(/\s+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  const r = translit(clean).toLowerCase().replace(/[^a-z\s]/g, "").replace(/aa/g, "a").replace(/ee/g, "i").replace(/oo/g, "u");
  return r.split(/\s+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
