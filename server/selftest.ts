// Runs the demo script and tricky inputs through the real dialog code, with no keys.
// npm test

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHmac } from "node:crypto";
import { weekPeriod, weeklyTotals } from "../shared/ledger.ts";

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
let r = await say("Aaj Sharma thekedar ki Gharaunda wali site pe kaam kiya, chhe sau dihadi thi, teen sau mile.");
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
r = await say("आज शर्मा ठेकेदार की घरौंडा वाली साइट पे काम किया 600 दिहाड़ी थी 300 मिले");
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
r = await say("इंद्री में।");
ok(r.reply.show === "Dihadi kitni thi?" && r.state === "ask_field", "site alone starts an entry and asks the wage");
ok(r.suggestions.includes("600 dihadi"), "suggests a wage line");
r = await say("500 dihadi, 200 mile");
ok(r.reply.show.includes("Verma ji, Indri site. Dihadi ₹500, mile ₹200"), "Indri means Verma; both amounts taken from one answer", r.reply.show);
ok(r.suggestions[0] === "Haan" && r.suggestions.includes("200 nahi, 300"), "confirm suggestions", r.suggestions.join(" | "));
r = await say("haan");
ok(r.reply.show.includes("Verma ji pe ab kul ₹300 baaki"), "saved");
db.reset(); dialog.greet(W);
r = await say("aaj kaam kiya 600 dihadi 300 mile");
ok(r.reply.show === "Kis thekedar ke yahan kaam kiya?", "asks thekedar when missing");
r = await say("haan");
ok(r.reply.show === "Kis thekedar ke yahan kaam kiya?", "\"haan\" is not taken as a thekedar's name");
r = await say("Gharaunda wali site");
ok(r.reply.show.includes("Sharma ji, Gharaunda site"), "answering with the site finds the thekedar", r.reply.show);
db.reset(); dialog.greet(W);
r = await say("aaj sharma ke yahan 600 dihadi");
r = await say("teen sau rupae mile");
ok(r.reply.show.includes("mile ₹300"), "\"rupae\" is ignored", r.reply.show);
r = await say("nahi kal ka tha");
ok(r.reply.show.startsWith("Kal,"), "date correction during readback", r.reply.show);

console.log("\nReal session from 29 Nov (what Sarvam actually heard)");
db.reset(); dialog.greet(W);
r = await say("शर्मा जी, घरौंडा site, 1000 दिहाड़ी, मिले 700.");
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
r = await say("शाम को घरौंडा में दुबे जी के यहाँ ₹5000।");
ok(/Dihadi ₹5,000 suni/.test(r.reply.show), "5000 dihadi is asked again", r.reply.show);
r = await say("500");
ok(r.reply.show.includes("Naye thekedar Dube ji, Gharaunda site"), "Dube at Gharaunda", r.reply.show);

console.log("\nNaya thekedar by voice");
db.reset(); dialog.greet(W);
r = await say("Naya thekedar jodna hai");
ok(r.reply.show === "Naye thekedar ka naam boliye.", "asks the name");
r = await say("Gupta ji");
ok(r.reply.show === "Gupta ji ki site kahan hai?", "asks the site");
r = await say("Assandh");
ok(r.reply.show.startsWith("Gupta ji ka phone number boliye"), "asks the phone");
r = await say("98120 12345");
ok(r.reply.show === "Naye thekedar Gupta ji, Assandh site, number 981 201 2345. Jod doon?", "reads it all back", r.reply.show);
r = await say("haan");
ok(r.reply.show.startsWith("Gupta ji khate mein jud gaye"), "added");
ok(r.suggestions[0] === "Aaj Gupta ki Assandh site, 600 dihadi, 300 mile", "suggests logging work for him", r.suggestions[0]);
r = await say(r.suggestions[0]);
ok(r.reply.show.startsWith("Aaj, Gupta ji, Assandh site. Dihadi ₹600, mile ₹300"), "work for the new thekedar", r.reply.show);
r = await say("haan");
ok(r.reply.show.includes("Gupta ji pe ab kul ₹300 baaki"), "saved against Gupta");
r = await say("Gupta ka kitna baaki hai?");
ok(r.reply.show.includes("Gupta ji pe ab kul ₹300 baaki"), "balance for him by name", r.reply.show);
r = await say("नया ठेकेदार जोड़ना है, नाम यादव, साइट असंध");
ok(r.state === "add_phone", "name and site in one sentence skip straight to phone", `${r.state}: ${r.reply.show}`);
r = await say("nahi pata");
ok(r.reply.show.startsWith("Naye thekedar Yadav ji, Assandh site. Jod doon?"), "no phone is fine; spoken 'असंध' reuses the known spelling 'Assandh'", r.reply.show);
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
r = await say("उनकी site है, इंद्री।");
ok(r.state === "add_phone", "'unki site hai, Indri' takes Indri");
await say("नहीं। नहीं।");
r = await say("उनकी site दिल्ली है।");
ok(r.reply.show === "Naye thekedar Shubhramit ji, Dilli site. Jod doon?" && r.reply.speak.includes("दिल्ली साइट"), "'unki site Dilli hai' changes the site to Dilli (not 'Unaki')", r.reply.show);
r = await say("जी जोड़ दीजिए। हाँ।");
ok(db.thekedarsOf(W).some((t) => t.name === "Shubhramit" && t.site === "Dilli" && t.siteHi === "दिल्ली"), "saved as Shubhramit, site Dilli / दिल्ली");
r = await say("दिहाड़ी 1000 दिए 800।");
r = await say("शुभ्रमित।");
ok(r.reply.show.startsWith("Aaj, Shubhramit ji, Dilli site. Dihadi ₹1,000, mile ₹800"), "work for him reads back Dilli", r.reply.show);
await say("haan");
r = await say("Shubhramit ji ki site Assandh hai");
ok(r.reply.show === "Theek hai. Shubhramit ji ki site ab Assandh." && db.thekedarsOf(W).find((t) => t.name === "Shubhramit")!.site === "Assandh", "change a thekedar's site by voice", r.reply.show);
r = await say("Sharma ji ka number 98765 43210 hai");
ok(r.reply.show === "Theek hai. Sharma ji ka number 987 654 3210 likh liya." && db.thekedar("ramesh_sharma")!.phone === "9876543210", "save a thekedar's number by voice", r.reply.show);
db.reset(); dialog.greet(W);
const siteOf = async (line: string) => { db.setCall(db.freshCall(W)); const x = await say(line); return x.reply.show; };
ok((await siteOf("aaj sharma ji ki nayi site pe kaam kiya, site ka naam Nilokheri, 600 dihadi 300 mile")).includes("Sharma ji, Nilokheri site"), "'site ka naam Nilokheri'");
ok((await siteOf("आज वर्मा जी के यहाँ असंध में काम किया, 500 दिहाड़ी, 500 मिले")).includes("Verma ji, Asandh site"), "'Assandh mein kaam kiya'");
ok((await siteOf("aaj verma ji ki site Model Town hai, 500 dihadi 200 mile")).includes("Verma ji, Model Town site"), "two-word place 'Model Town'");
ok((await siteOf("नीलोखेड़ी वाली side पे काम किया, शर्मा जी, 600 दिहाड़ी, 300 मिले")).includes("Sharma ji, Nilokheri site"), "'side' (as Sarvam sometimes hears it) means site");
ok(!(await siteOf("aaj sharma ji ki unki site pe kaam kiya 600 dihadi 300 mile")).includes("Unki"), "'unki site' is never a site name");
ok((await siteOf("aaj भट्ट thekedar ki site pe kaam kiya, 600 dihadi, 600 mile")).includes("Naye thekedar Bhatt ji"), "'भट्ट' shows as Bhatt (double letters kept)");
// A thekedar saved earlier with the bad site "Unaki" (from before this fix): "उनकी" must not pick him
db.createThekedar(W, { name: "Old", site: "Unaki", siteHi: "उनकी" });
db.setCall(db.freshCall(W));
r = await say("उनकी site दिल्ली है");
ok(!r.reply.show.includes("Old ji") && r.reply.show === "Kis thekedar ke yahan kaam kiya?", "an old bad alias like 'unaki' never matches", r.reply.show);
await siteOf("aaj sharma ki site pe 600 dihadi 300 mile");
r = await say("nahi, site Assandh hai");
ok(r.reply.show.includes("Sharma ji, Assandh site"), "fix the site during the readback", r.reply.show);

console.log("\nVoice sentences");
const { sentences } = await import("./tts.ts");
const parts = sentences("आज, शर्मा जी, घरौंडा साइट। दिहाड़ी छह सौ, मिले तीन सौ। सही है?");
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
ok(r.suggestions.includes("Is hafte ka hisaab batao") && r.suggestions.includes("Jama likho"), "menu includes weekly recap and payments", r.suggestions.join(" | "));
for (const line of r.suggestions.filter((line) => line !== "Bas, dhanyavaad")) {
  const s2 = await say(line);
  ok(s2.reply.show !== "Aaj ka kaam bataiye, ya poochhiye kitna baaki hai.", `suggested line is understood: "${line}"`, s2.reply.show);
  db.setCall(db.freshCall(W));
}

console.log("\nStandalone payments and weekly recap");
db.reset(); dialog.greet(W);
const sharma = `${W}_sharma`;
const totals = () => db.totals(W).find((t) => t.thekedar.id === sharma)!;
r = await say("Sharma ji ne aaj ₹1,000 UPI se diye");
ok(r.state === "payment_confirm" && r.reply.show.includes("₹1,000 UPI") && totals().baaki === 1_500, "standalone payment is read back before saving");
r = await say("Is hafte ka hisaab batao");
ok(r.state === "payment_confirm" && r.reply.show.includes("Aaj tak kul ₹1,500"), "weekly recap leaves pending payment in place");
await say("Haan");
ok(totals().din === 5 && totals().mila === 2_500 && totals().baaki === 500, "payment updates money without adding a workday");
await say("Haan");
ok(db.entriesOf(W).filter((e) => e.kind === "payment").length === 1, "repeated confirmation cannot double-post payment");
r = await say("शर्मा जी का इस हफ़्ते का हिसाब बताओ");
const current = weeklyTotals(db.entriesOf(W), weekPeriod(), sharma);
ok(r.reply.show.includes(`${current.days} din kaam`) && r.reply.show.includes("₹500 baaki"), "Hindi weekly recap is scoped to the contractor");
r = await say("पिछले हफ़्ते का हिसाब बताओ");
ok(r.reply.show.startsWith("Pichhle hafte"), "Devanagari previous-week request");
const midnight = Date.parse("2026-11-29T19:00:00Z");
ok(weekPeriod(false, midnight).start === "2026-11-30" && weekPeriod(true, midnight).end === "2026-11-29", "Monday rollover uses India time");
r = await say("Jama likho");
ok(r.state === "payment_field" && r.reply.show.includes("thekedar"), "missing contractor is asked for");
await say("Sharma ji");
r = await say("dus rupaye mile");
ok(r.state === "payment_confirm" && r.reply.show.includes("₹10"), "small payments are supported");
await say("Nahi");
ok(totals().baaki === 500, "declined payment has no effect");
r = await say("Aaj Sharma ke yahan 300 mile");
ok(r.state === "ask_field" && r.reply.show.includes("Dihadi"), "a partial work log still asks for missing wages");

console.log("\nCorrecting saved entries");
db.reset(); dialog.greet(W);
const original = db.entriesOf(W).at(-1)!;
const yesterday = { ...original, id: "test_yesterday", date: db.isoDay(-1), wage: 600, paid: 300 };
db.addEntries([yesterday]);
r = await say("Kal ki dihadi ₹700 thi");
ok(r.state === "revision_confirm" && r.reply.show.includes("₹700") && r.reply.show.includes("₹600"), "saved wage correction reads back old and new amounts");
await say("Haan");
let revised = db.entriesOf(W).find((e) => e.id === yesterday.id)!;
ok(revised.wage === 700 && revised.paid === 300 && revised.transcript === original.transcript && revised.revisions?.[0].before.wage === 600, "voice correction retains transcript and history");
ok(db.reviseEntry(W, revised.id, 0, { wage: 800, paid: 300, paidType: "cash" }, null) === "conflict", "stale revision is rejected");
ok(db.reviseEntry("sunita", revised.id, 1, { wage: 800, paid: 300, paidType: "cash" }, null) === "missing", "entry belongs to the selected worker");
db.load();
revised = db.entriesOf(W).find((e) => e.id === yesterday.id)!;
ok(revised.revisions?.length === 1 && revised.revisions[0].after.wage === 700, "change history survives reload");
db.addEntries([{ ...yesterday, id: "test_other", thekedarId: `${W}_verma` }]);
r = await say("Kal ki dihadi 800 thi");
ok(r.state === "revision_find" && r.suggestions.length === 2, "ambiguous date presents choices before any edit");
r = await say("दो");
ok(r.state === "revision_confirm" && r.reply.show.includes("Verma"), "spoken selection chooses the right entry");
await say("Nahi");
ok(db.entriesOf(W).find((e) => e.id === "test_other")?.wage === 600, "rejected correction leaves entry intact");
r = await say("Kal Sharma ji ki dihadi 900 thi");
ok(r.state === "revision_confirm", "relative date and contractor can target a saved entry");
r = await say("2099-01-01");
await say("Haan");
ok(r.state === "revision_find" && db.entriesOf(W).find((e) => e.id === yesterday.id)?.wage === 700, "invalid date cannot confirm an unreviewed change");

console.log("\nSigned missed-call callback");
const { createPhoneHandler } = await import("./phone.ts");
db.reset();
const account = `AC${"a".repeat(32)}`;
const token = "test-token-no-network";
const origin = "https://hellopay.test";
const callbackFrom = "+12025550123";
const phone = "+919000000001";
const incomingSid = `CA${"b".repeat(32)}`;
const outgoingSid = `CA${"c".repeat(32)}`;
Object.assign(process.env, { TWILIO_ACCOUNT_SID: account, TWILIO_AUTH_TOKEN: token, TWILIO_PHONE_NUMBER: callbackFrom, HELLOPAY_PHONE_PUBLIC_URL: origin, HELLOPAY_PHONE_WORKERS: `${W}:${phone}` });
let requestBody: URLSearchParams | undefined;
let requests = 0;
const tasks: (() => void)[] = [];
const webhook = createPhoneHandler(async (url, options) => {
  requests++;
  ok(String(url).endsWith("/Calls.json"), "callback uses the Twilio Calls endpoint");
  requestBody = new URLSearchParams(String(options?.body));
  return Response.json({ sid: outgoingSid }, { status: 201 });
}, (task) => tasks.push(task));
function hook(target: string, data: Record<string, string>, signed = true) {
  const form = { AccountSid: account, ...data };
  const input = origin + target + Object.entries(form).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => k + v).join("");
  return webhook(target, new URLSearchParams(form), signed ? createHmac("sha1", token).update(input).digest("base64") : "invalid");
}

const incoming = "/api/phone/incoming";
const inbound = { CallSid: incomingSid, From: phone, To: callbackFrom };
ok((await hook(incoming, inbound, false)).status === 403, "unsigned requests cannot trigger a call");
ok(!(await hook(incoming, { ...inbound, From: "+919000000002" })).afterResponse, "unregistered callers cannot trigger a callback");
const ring = await hook(incoming, inbound);
ok(ring.body.includes("<Reject") && requests === 0, "inbound call is rejected before callback is scheduled");
ring.afterResponse?.();
ok(!(await hook(incoming, inbound)).afterResponse && !(await hook(incoming, { ...inbound, CallSid: `CA${"d".repeat(32)}` })).afterResponse && tasks.length === 1, "webhook retry and rapid redial do not schedule extra calls");
tasks[0]?.();
await new Promise((resolve) => setImmediate(resolve));
const answerUrl = new URL(requestBody?.get("Url") ?? origin);
const session = answerUrl.searchParams.get("session");
ok(requestBody?.get("To") === phone && requestBody.get("From") === callbackFrom && !!session, "outbound call goes to the registered worker");
const outbound = { CallSid: outgoingSid, From: callbackFrom, To: phone };
const turnAt = (step: number) => `/api/phone/turn?session=${session}&step=${step}`;
const answer = await hook(`${answerUrl.pathname}${answerUrl.search}`, outbound);
ok(answer.body.includes('language="hi-IN"') && answer.body.includes("रमेश") && answer.body.includes("&amp;step=1"), "answered callback plays Hindi greeting and listens");
const payment = await hook(turnAt(1), { ...outbound, SpeechResult: "शर्मा जी ने आज हज़ार रुपये दिए" });
ok(payment.body.includes("भुगतान") && payment.body.includes("एक दबाइए") && totals().baaki === 1_500, "phone speech starts the same payment readback");
const confirmation = { ...outbound, Digits: "1" };
const [first, retry] = await Promise.all([hook(turnAt(2), confirmation), hook(turnAt(2), confirmation)]);
ok(first.body === retry.body && totals().baaki === 500 && totals().din === 5, "keypad confirmation and webhook replay commit exactly once");
const finish = await hook(turnAt(3), { ...outbound, SpeechResult: "धन्यवाद" });
ok(finish.body.includes("<Hangup/>"), "worker can end the callback by voice");

console.log(fails ? `\n${fails} FAILED\n` : "\nAll passed\n");
fs.rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
