// Runs the demo script and tricky inputs through the real dialog code, with no keys.
// npm test

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hellopay-test-"));
const db = await import("./db.ts");
const dialog = await import("./dialog.ts");
const { findNumbers, tokens, amountHi } = await import("./hindi.ts");

let fails = 0;
const ok = (cond: boolean, label: string, extra = "") => {
  console.log(`${cond ? "  ok  " : "  FAIL"} ${label}${extra ? `  ->  ${extra}` : ""}`);
  if (!cond) fails++;
};

console.log("\nNumber words");
const num = (s: string) => findNumbers(tokens(s)).map((h) => h.value).join(",");
const cases: [string, string][] = [
  ["chhe sau", "600"], ["saade teen sau", "350"], ["dhai hazaar", "2500"], ["dedh sau", "150"],
  ["sawa paanch sau", "525"], ["paune do sau", "175"], ["atthaarah sau", "1800"], ["do hazaar paanch sau", "2500"],
  ["barah sau pachaas", "1250"], ["teen sau pachas", "350"], ["1,800", "1800"], ["₹600", "600"],
  ["साढ़े तीन सौ", "350"], ["छह सौ", "600"], ["अठारह सौ", "1800"], ["ढाई हज़ार", "2500"], ["साढ़े 300", "350"],
  ["saath", "60"], ["saat sau", "700"], ["तीन हज़ार छह सौ", "3600"],
];
for (const [s, want] of cases) ok(num(s) === want, `"${s}" = ${want}`, num(s));
ok(amountHi(1800) === "अठारह सौ", "1800 spoken as अठारह सौ", amountHi(1800));
ok(amountHi(3600) === "तीन हज़ार छह सौ", "3600 spoken", amountHi(3600));

db.load();
db.reset();
const W = "ramesh";
const say = async (text: string) => {
  const r = await dialog.turn(W, text, null);
  console.log(`      > ${text}\n      < ${r.reply.show}`);
  return r;
};

console.log("\nDemo script (Roman, as typed)");
dialog.greet(W);
let r = await say("Aaj Sharma thekedar ki Morar wali site pe kaam kiya, chhe sau dihadi thi, teen sau mile.");
ok(r.reply.show.includes("Dihadi ₹600, mile ₹300") && r.state === "confirm", "readback before saving");
r = await say("haan");
ok(r.reply.show.includes("₹1,800 baaki"), "saved, Sharma owes 1,800");
r = await say("Mera kitna baaki hai?");
ok(r.reply.show.includes("Sharma ji pe ₹1,800"), "balance");
r = await say("Sharma paise nahi de raha");
ok(r.reply.show.includes("6 din, ₹3,600 banta, ₹1,800 mila, ₹1,800 baaki"), "complaint summary");
r = await say("haan");
ok(r.state === "complaint_phone", "asks thekedar's phone");
r = await say("98765 43210");
ok(r.reply.show.includes("987 654 3210"), "phone read back 3-3-4");
r = await say("haan");
ok(r.openShikayat === "ramesh_sharma" && r.reply.show.includes("1800 833 9020"), "shikayat opens with Labourline number");

console.log("\nDemo script (Devanagari, as Chrome or Sarvam returns it)");
db.reset(); dialog.greet(W);
r = await say("आज शर्मा ठेकेदार की मुरार वाली साइट पे काम किया 600 दिहाड़ी थी 300 मिले");
ok(r.reply.show.includes("Dihadi ₹600, mile ₹300"), "Devanagari readback");
ok(r.reply.speak.includes("दिहाड़ी छह सौ, मिले तीन सौ"), "spoken amounts in words", r.reply.speak);
r = await say("हाँ");
ok(r.reply.show.includes("₹1,800 baaki"), "हाँ saves it");
r = await say("मेरा कितना बाकी है");
ok(r.reply.show.includes("₹1,800"), "Devanagari balance");

console.log("\nCorrections");
db.reset(); dialog.greet(W);
await say("aaj sharma ki site pe kaam kiya 600 dihadi 300 mile");
r = await say("teen sau nahi, chaar sau");
ok(r.reply.show.includes("mile ₹400"), "\"teen sau nahi, chaar sau\" changes only paid");
r = await say("nahi");
r = await say("dihadi saat sau");
ok(r.reply.show.includes("Dihadi ₹700, mile ₹400") && r.keypad, "second failed readback shows keypad");
r = await say("1");
ok(r.reply.show.startsWith("Pakka"), "keypad 1 saves");

console.log("\nMissing fields and bounds");
db.reset(); dialog.greet(W);
r = await say("aaj sharma ke yahan kaam kiya 600 dihadi");
ok(r.reply.show === "Paise kitne mile?", "asks only for the missing amount");
r = await say("teen sau");
ok(r.reply.show.includes("mile ₹300"), "fills it and reads back");
await say("haan");
r = await say("aaj verma ke yahan dihadi saath");
ok(r.reply.show.includes("Dihadi ₹60 suni"), "saath (60) is asked again, not saved");
r = await say("saat sau");
ok(r.reply.show === "Paise kitne mile?", "accepts saat sau, then asks what was paid");
r = await say("kuch nahi mila");
ok(r.reply.show.includes("Dihadi ₹700, mile kuch nahi"), "\"kuch nahi mila\" means 0 paid");

console.log("\nMulti-day and kharchi");
db.reset(); dialog.greet(W);
r = await say("Somvaar se budhvaar Verma ke yahan, roz paanch sau");
ok(r.reply.show.includes("kul kitne paise"), "asks total paid for the days");
r = await say("ek hazaar kharchi");
ok(/3 din, Verma ji.*Roz dihadi ₹500, kul mile ₹1,000 kharchi/.test(r.reply.show), "3 days read back", r.reply.show);
r = await say("haan");
ok(r.reply.show.includes("Verma ji pe ab kul ₹500 baaki"), "3 x 500 - 1000 = 500");

console.log("\nNew thekedar and full payment");
db.reset(); dialog.greet(W);
r = await say("Aaj Gupta thekedar ke yahan kaam kiya, saat sau dihadi, poore mile");
ok(r.reply.show.includes("Naye thekedar Gupta ji") && r.reply.show.includes("mile ₹700"), "new name confirmed once");
r = await say("haan");
ok(r.reply.show.includes("Gupta ji ka hisaab barabar"), "saved new thekedar");

console.log("\nUnclear and unknown");
db.reset(); dialog.greet(W);
r = await say("");
ok(r.reply.show.startsWith("Awaaz saaf nahi"), "empty -> ask again");
r = await say("");
ok(r.reply.show.startsWith("Shaant jagah"), "second empty -> quieter place");
r = await say("namaste kaise ho");
ok(r.reply.show.startsWith("Aaj ka kaam bataiye"), "unknown -> menu");

console.log(fails ? `\n${fails} FAILED\n` : "\nAll passed\n");
fs.rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
