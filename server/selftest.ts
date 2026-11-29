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

console.log("\nPartial sentences (what got cut off in real use)");
db.reset(); dialog.greet(W);
r = await say("थाटीपुर में।");
ok(r.reply.show === "Dihadi kitni thi?" && r.state === "ask_field", "site alone starts an entry and asks the wage");
ok(r.suggestions.includes("600 dihadi"), "suggests a wage line");
r = await say("500 dihadi, 200 mile");
ok(r.reply.show.includes("Verma ji, Thatipur site. Dihadi ₹500, mile ₹200"), "Thatipur means Verma; both amounts taken from one answer", r.reply.show);
ok(r.suggestions[0] === "Haan" && r.suggestions.includes("200 nahi, 300"), "confirm suggestions", r.suggestions.join(" | "));
r = await say("haan");
ok(r.reply.show.includes("Verma ji pe ab kul ₹300 baaki"), "saved");
db.reset(); dialog.greet(W);
r = await say("aaj kaam kiya 600 dihadi 300 mile");
ok(r.reply.show === "Kis thekedar ke yahan kaam kiya?", "asks thekedar when missing");
r = await say("haan");
ok(r.reply.show === "Kis thekedar ke yahan kaam kiya?", "\"haan\" is not taken as a thekedar's name");
r = await say("Morar wali site");
ok(r.reply.show.includes("Sharma ji, Morar site"), "answering with the site finds the thekedar", r.reply.show);
db.reset(); dialog.greet(W);
r = await say("aaj sharma ke yahan 600 dihadi");
r = await say("teen sau rupae mile");
ok(r.reply.show.includes("mile ₹300"), "\"rupae\" is ignored", r.reply.show);
r = await say("nahi kal ka tha");
ok(r.reply.show.startsWith("Kal,"), "date correction during readback", r.reply.show);

console.log("\nReal session from 29 Nov (what Sarvam actually heard)");
db.reset(); dialog.greet(W);
r = await say("शर्मा जी, मोरार site, 1000 दिहाड़ी, मिले 700.");
r = await say("जी।");
ok(r.reply.show.startsWith("Pakka ho gaya"), "\"जी\" alone means yes", r.reply.show);
r = await say("धन्यवाद।");
ok(r.hangup && r.reply.show.startsWith("Dhanyavaad"), "\"धन्यवाद\" thanks him and ends the call");
db.reset(); dialog.greet(W);
r = await say("सुनीता जी के वहाँ काम किया था। ₹3000 दिहाड़ी थी, ₹1500 मिले।");
ok(r.reply.show.startsWith("Dihadi ₹3,000 suni"), "\"के वहाँ\" marks a new thekedar; 3000 asked again", r.reply.show);
r = await say("700 dihadi");
ok(r.reply.show.includes("Naye thekedar Sunita ji") && r.reply.show.includes("Dihadi ₹700, mile ₹1,500"), "new thekedar read back by name", r.reply.show);
db.reset(); dialog.greet(W);
r = await say("ये नए ठेकेदार हैं और मैंने नई site है ये वहाँ पे काम किया था। इनका नाम है गुप्ता जी।");
ok(r.state === "add_site" && r.reply.show === "Gupta ji ki site kahan hai?", "\"नए/नई\" are not names; \"नाम है गुप्ता\" is", r.reply.show);
db.reset(); dialog.greet(W);
await say("aaj kaam kiya 600 dihadi 300 mile");
r = await say("ये नए ठेकेदार हैं और मैंने नई site है ये वहाँ पे काम किया था। इनका नाम है गुप्ता जी।");
ok(r.reply.show.includes("Naye thekedar Gupta ji") && !/Nae|Nai/.test(r.reply.show), "same sentence when asked 'kis thekedar': Gupta, no fake site", r.reply.show);
r = await say("शाम को मुरार में दुबे जी के यहाँ ₹5000।");
ok(/Dihadi ₹5,000 suni/.test(r.reply.show), "5000 dihadi is asked again", r.reply.show);
r = await say("500");
ok(r.reply.show.includes("Naye thekedar Dube ji, Morar site"), "Dube at Morar", r.reply.show);

console.log("\nNaya thekedar by voice");
db.reset(); dialog.greet(W);
r = await say("Naya thekedar jodna hai");
ok(r.reply.show === "Naye thekedar ka naam boliye.", "asks the name");
r = await say("Gupta ji");
ok(r.reply.show === "Gupta ji ki site kahan hai?", "asks the site");
r = await say("Lashkar");
ok(r.reply.show.startsWith("Gupta ji ka phone number boliye"), "asks the phone");
r = await say("98270 12345");
ok(r.reply.show === "Naye thekedar Gupta ji, Lashkar site, number 982 701 2345. Jod doon?", "reads it all back", r.reply.show);
r = await say("haan");
ok(r.reply.show.startsWith("Gupta ji khate mein jud gaye"), "added");
ok(r.suggestions[0] === "Aaj Gupta ki Lashkar site, 600 dihadi, 300 mile", "suggests logging work for him", r.suggestions[0]);
r = await say(r.suggestions[0]);
ok(r.reply.show.startsWith("Aaj, Gupta ji, Lashkar site. Dihadi ₹600, mile ₹300"), "work for the new thekedar", r.reply.show);
r = await say("haan");
ok(r.reply.show.includes("Gupta ji pe ab kul ₹300 baaki"), "saved against Gupta");
r = await say("Gupta ka kitna baaki hai?");
ok(r.reply.show.includes("Gupta ji pe ab kul ₹300 baaki"), "balance for him by name", r.reply.show);
r = await say("नया ठेकेदार जोड़ना है, नाम यादव, साइट लश्कर");
ok(r.state === "add_phone", "name and site in one sentence skip straight to phone", `${r.state}: ${r.reply.show}`);
r = await say("nahi pata");
ok(r.reply.show.startsWith("Naye thekedar Yadav ji, Lashkar site. Jod doon?") || r.reply.show.startsWith("Naye thekedar Yadav ji, लश्कर site"), "no phone is fine", r.reply.show);
r = await say("nahi, naam Yadav nahi Jadhav hai");
ok(r.reply.show.includes("Jadhav ji"), "fix the name before saving", r.reply.show);
r = await say("haan");
ok(r.reply.show.startsWith("Jadhav ji khate mein jud gaye"), "saved after the fix", r.reply.show);
r = await say("naya thekedar");
r = await say("Sharma");
ok(r.reply.show.startsWith("Sharma ji pehle se aapke khate mein hain"), "no duplicate thekedar", r.reply.show);
r = await say("naya thekedar add karna hai");
r = await say("nahi");
ok(r.state === "idle" && r.reply.show.startsWith("Theek hai."), "can back out");

r = await say("Bas, dhanyavaad");
ok(r.hangup, "\"Bas, dhanyavaad\" ends the call");

console.log("\nNew site names (session of 29 Nov, afternoon)");
db.reset(); dialog.greet(W);
await say("नया ठेकेदार जोड़ें।");
await say("शुभ्रमित।");
r = await say("उनकी site है, थाटीपुर।");
ok(r.state === "add_phone", "'unki site hai, Thatipur' takes Thatipur");
await say("नहीं। नहीं।");
r = await say("उनकी site दिल्ली है।");
ok(r.reply.show === "Naye thekedar Shubhramit ji, Dilli site. Jod doon?" && r.reply.speak.includes("दिल्ली साइट"), "'unki site Dilli hai' changes the site to Dilli (not 'Unaki')", r.reply.show);
r = await say("जी जोड़ दीजिए। हाँ।");
ok(db.thekedarsOf(W).some((t) => t.name === "Shubhramit" && t.site === "Dilli" && t.siteHi === "दिल्ली"), "saved as Shubhramit, site Dilli / दिल्ली");
r = await say("दिहाड़ी 1000 दिए 800।");
r = await say("शुभ्रमित।");
ok(r.reply.show.startsWith("Aaj, Shubhramit ji, Dilli site. Dihadi ₹1,000, mile ₹800"), "work for him reads back Dilli", r.reply.show);
await say("haan");
r = await say("Shubhramit ji ki site Lashkar hai");
ok(r.reply.show === "Theek hai. Shubhramit ji ki site ab Lashkar." && db.thekedarsOf(W).find((t) => t.name === "Shubhramit")!.site === "Lashkar", "change a thekedar's site by voice", r.reply.show);
r = await say("Sharma ji ka number 98765 43210 hai");
ok(r.reply.show === "Theek hai. Sharma ji ka number 987 654 3210 likh liya." && db.thekedar("ramesh_sharma")!.phone === "9876543210", "save a thekedar's number by voice", r.reply.show);
db.reset(); dialog.greet(W);
const siteOf = async (line: string) => { db.setCall(db.freshCall(W)); const x = await say(line); return x.reply.show; };
ok((await siteOf("aaj sharma ji ki nayi site pe kaam kiya, site ka naam Hazira, 600 dihadi 300 mile")).includes("Sharma ji, Hazira site"), "'site ka naam Hazira'");
ok((await siteOf("आज वर्मा जी के यहाँ लश्कर में काम किया, 500 दिहाड़ी, 500 मिले")).includes("Verma ji, Lashkar site"), "'Lashkar mein kaam kiya'");
ok((await siteOf("aaj verma ji ki site Phool Bagh hai, 500 dihadi 200 mile")).includes("Verma ji, Phool Bagh site"), "two-word place 'Phool Bagh'");
ok(!(await siteOf("aaj sharma ji ki unki site pe kaam kiya 600 dihadi 300 mile")).includes("Unki"), "'unki site' is never a site name");
ok((await siteOf("aaj भट्ट thekedar ki site pe kaam kiya, 600 dihadi, 600 mile")).includes("Naye thekedar Bhatt ji"), "'भट्ट' shows as Bhatt (double letters kept)");
// A thekedar saved earlier with the bad site "Unaki" (from before this fix): "उनकी" must not pick him
db.createThekedar(W, { name: "Old", site: "Unaki", siteHi: "उनकी" });
db.setCall(db.freshCall(W));
r = await say("उनकी site दिल्ली है");
ok(!r.reply.show.includes("Old ji") && r.reply.show === "Kis thekedar ke yahan kaam kiya?", "an old bad alias like 'unaki' never matches", r.reply.show);
await siteOf("aaj sharma ki site pe 600 dihadi 300 mile");
r = await say("nahi, site Lashkar hai");
ok(r.reply.show.includes("Sharma ji, Lashkar site"), "fix the site during the readback", r.reply.show);

console.log("\nVoice sentences");
const { sentences } = await import("./tts.ts");
const parts = sentences("आज, शर्मा जी, मुरार साइट। दिहाड़ी छह सौ, मिले तीन सौ। सही है?");
ok(parts.length === 3 && parts[2] === "सही है?", "a readback is three sentences", parts.join(" | "));
ok(dialog.standardLines(W).length > 20, "fixed lines to voice ahead of time", String(dialog.standardLines(W).length));

console.log("\nUnclear and unknown");
db.reset(); dialog.greet(W);
r = await say("");
ok(r.reply.show.startsWith("Awaaz saaf nahi"), "empty -> ask again");
r = await say("");
ok(r.reply.show.startsWith("Shaant jagah"), "second empty -> quieter place");
r = await say("namaste kaise ho");
ok(r.reply.show.startsWith("Aaj ka kaam bataiye"), "unknown -> menu");
ok(r.suggestions.length === 5 && r.suggestions[1] === "Mera kitna baaki hai?" && r.suggestions[4] === "Bas, dhanyavaad", "menu suggests five lines", r.suggestions.join(" | "));
for (const line of r.suggestions.slice(0, 4)) {
  const s2 = await say(line);
  ok(s2.reply.show !== "Aaj ka kaam bataiye, ya poochhiye kitna baaki hai.", `suggested line is understood: "${line}"`, s2.reply.show);
  db.setCall(db.freshCall(W));
}

console.log(fails ? `\n${fails} FAILED\n` : "\nAll passed\n");
fs.rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
