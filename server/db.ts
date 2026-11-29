// A small JSON-file store. One file, loaded into memory, written on every change.
// Enough for a prototype and it needs no database container or keys.

import fs from "node:fs";
import path from "node:path";
import type { Entry, EntryAmounts, Khata, PaidType, Thekedar, ThekedarTotals, Worker } from "../shared/types.ts";
import { indiaDate, validAmounts } from "../shared/ledger.ts";
import { amountHi, normWord, translit } from "./hindi.ts";

/** What the worker said, before it is confirmed and saved as one entry per day. */
export interface Draft {
  thekedarId: string | null;
  newThekedar: { name: string; nameHi: string } | null;
  dates: string[];
  site: string | null;
  siteHi?: string | null;
  wage: number | null;
  paid: number | null;
  paidType: PaidType;
  transcript: string;
  audioUrl: string | null;
}

export interface CallState {
  workerId: string;
  key?: string; // worker + browser tab: each tab has its own conversation, the khata is shared
  state: "idle" | "confirm" | "ask_field" | "complaint_confirm" | "complaint_pick" | "complaint_phone" | "complaint_phone_confirm" | "complaint_address"
    | "add_name" | "add_site" | "add_phone" | "add_confirm" | "payment_field" | "payment_confirm" | "revision_find" | "revision_confirm";
  draft: Draft | null;
  field: "wage" | "paid" | "thekedar" | null;
  retries: number; // failed readbacks for the current draft
  unclear: number; // unclear recordings in a row
  thekedarId: string | null;
  phone: string | null;
  newTh: NewThekedar | null; // a thekedar being added by voice
  payment?: PaymentDraft;
  revision?: RevisionDraft;
}

export interface PaymentDraft {
  id: string;
  thekedarId: string | null;
  date: string | null;
  paid: number | null;
  paidType: PaidType;
  transcript: string;
  audioUrl: string | null;
}

export interface RevisionDraft {
  date: string | null;
  thekedarId: string | null;
  changes: Partial<EntryAmounts>;
  kind?: "work" | "payment";
  candidates?: string[];
  entryId?: string;
  version?: number;
  transcript: string;
}

export interface NewThekedar {
  name: string; nameHi: string;
  site: string | null; siteHi: string | null; siteAsked: boolean; // "" = he said he doesn't know
  phone: string | null; phoneAsked: boolean;
}

interface Data {
  workers: Worker[];
  thekedars: Thekedar[];
  entries: Entry[];
  calls: Record<string, CallState>;
}

export const DATA_DIR = process.env.DATA_DIR || path.resolve("data");
const FILE = path.join(DATA_DIR, "db.json");
export const AUDIO_DIR = path.join(DATA_DIR, "audio");

let data: Data;

export const uid = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** YYYY-MM-DD for a day offset from today, in India time. */
export const isoDay = indiaDate;

function seed(): Data {
  const workers: Worker[] = [
    { id: "ramesh", name: "Ramesh", nameHi: "रमेश", phone: "9000000001", village: "Siwan, Bihar", workType: "mistri", consentAudio: true },
    { id: "sunita", name: "Sunita", nameHi: "सुनीता", phone: "9000000002", village: "Gonda, Uttar Pradesh", workType: "helper", consentAudio: true },
    { id: "manoj", name: "Manoj", nameHi: "मनोज", phone: "9000000003", village: "Nissing, Karnal", workType: "painter", consentAudio: false },
  ];
  const thekedars: Thekedar[] = [];
  const entries: Entry[] = [];
  const addThekedars = (workerId: string) => {
    thekedars.push(
      {
        id: `${workerId}_sharma`, workerId, name: "Sharma", nameHi: "शर्मा", aliases: ["sharma", "sharmaji", "sarma"].map(normWord),
        phone: null, site: "Gharaunda", siteHi: "घरौंडा", siteAliases: ["gharaunda", "gharonda", "gharaonda", "घरौंदा"].map((x) => normWord(translit(x))),
        siteAddress: "Anaj Mandi Road, Gharaunda, Karnal",
      },
      {
        id: `${workerId}_verma`, workerId, name: "Verma", nameHi: "वर्मा", aliases: ["verma", "varma", "vermaji", "varmaji"].map(normWord),
        phone: "9000000099", site: "Indri", siteHi: "इंद्री", siteAliases: ["indri", "indari", "indree"].map(normWord),
        siteAddress: "Kunjpura Road, Indri, Karnal",
      },
    );
  };
  workers.forEach((w) => addThekedars(w.id));

  const add = (workerId: string, th: "sharma" | "verma", dayOffset: number, wage: number, paid: number, paidType: Entry["paidType"] = "cash") => {
    const t = thekedars.find((x) => x.id === `${workerId}_${th}`)!;
    const got = paid ? `${amountHi(paid)}${paidType === "kharchi" ? " खर्ची" : paidType === "UPI" ? " यूपीआई से" : ""} मिले` : "कुछ नहीं मिला";
    const date = isoDay(dayOffset);
    entries.push({
      id: uid("e"), workerId, thekedarId: t.id, date, site: t.site,
      workType: workers.find((w) => w.id === workerId)!.workType, wage, paid, paidType, status: "pakka",
      transcript: `आज ${t.nameHi} जी की ${t.siteHi} वाली साइट पे काम किया, ${amountHi(wage)} दिहाड़ी, ${got}`,
      audioUrl: null, createdAt: `${date}T14:00:00.000Z`, // 7:30 pm IST, when he called that day
    });
  };
  // Ramesh: 5 days with Sharma at 600, 1,500 paid. The demo entry (600, 300 mile) makes it 1,800 baaki.
  add("ramesh", "sharma", -6, 600, 300);
  add("ramesh", "sharma", -5, 600, 500, "kharchi");
  add("ramesh", "sharma", -4, 600, 200);
  add("ramesh", "sharma", -3, 600, 500);
  add("ramesh", "sharma", -2, 600, 0);
  // Sunita: 4 days with Verma at 450, 1,000 paid.
  add("sunita", "verma", -5, 450, 500, "kharchi");
  add("sunita", "verma", -4, 450, 0);
  add("sunita", "verma", -3, 450, 500, "UPI");
  add("sunita", "verma", -2, 450, 0);
  // Manoj: Sharma paid in full, Verma owes 1,100.
  add("manoj", "sharma", -6, 550, 550);
  add("manoj", "sharma", -5, 550, 550);
  add("manoj", "sharma", -4, 550, 550);
  add("manoj", "verma", -2, 550, 0);
  add("manoj", "verma", -1, 550, 0);

  return { workers, thekedars, entries, calls: {} };
}

export function load() {
  fs.mkdirSync(AUDIO_DIR, { recursive: true });
  try {
    data = JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    data = seed();
    save();
  }
}

export function save() {
  const next = `${FILE}.tmp`;
  fs.writeFileSync(next, JSON.stringify(data, null, 1));
  fs.renameSync(next, FILE);
}

export function reset() {
  data = seed();
  save();
  for (const f of fs.readdirSync(AUDIO_DIR)) fs.rmSync(path.join(AUDIO_DIR, f), { force: true });
}

export const workers = () => data.workers;
export const worker = (id: string) => data.workers.find((w) => w.id === id) ?? null;
export const thekedarsOf = (workerId: string) => data.thekedars.filter((t) => t.workerId === workerId);
export const thekedar = (id: string) => data.thekedars.find((t) => t.id === id) ?? null;
export const entriesOf = (workerId: string) =>
  data.entries.filter((e) => e.workerId === workerId).sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)));

export function addThekedar(t: Thekedar) {
  data.thekedars.push(t);
  save();
}

/** The thekedar this worker already has under that name, if any. */
export function findThekedarByName(workerId: string, name: string): Thekedar | null {
  const k = normWord(name.replace(/\s*(ji|जी)$/i, ""));
  return thekedarsOf(workerId).find((t) => t.aliases.includes(k) || normWord(t.name) === k) ?? null;
}

/** Create a thekedar for a worker, reusing the Devanagari name of a known site when there is one. */
export function createThekedar(workerId: string, n: { name: string; nameHi?: string; site?: string; siteHi?: string; phone?: string | null }): Thekedar {
  const site = (n.site ?? "").trim();
  const known = site ? data.thekedars.find((t) => t.site.toLowerCase() === site.toLowerCase()) : undefined;
  const name = n.name.trim().replace(/\s*(ji|जी)$/i, "");
  const t: Thekedar = {
    id: uid("t"), workerId, name, nameHi: (n.nameHi || name).trim().replace(/\s*जी$/, ""),
    aliases: [...new Set([normWord(name), normWord(name.split(/\s+/)[0]), normWord(name.replace(/\s+/g, ""))])].filter((x) => x.length >= 2),
    phone: n.phone ?? null, site: known?.site ?? site, siteHi: known?.siteHi ?? (n.siteHi || site),
    siteAliases: site ? [...new Set([normWord(site), ...(known?.siteAliases ?? [])])] : [], siteAddress: null,
  };
  addThekedar(t);
  return t;
}

export function addEntries(list: Entry[]) {
  data.entries.push(...list);
  try { save(); }
  catch (error) { data.entries.splice(-list.length, list.length); throw error; }
}

export function addPayment(entry: Entry) {
  if (data.entries.some((e) => e.id === entry.id)) return;
  if (entry.kind !== "payment" || !validAmounts(entry, true)) throw new Error("Invalid payment");
  addEntries([entry]);
}

export function reviseEntry(workerId: string, id: string, version: number, after: EntryAmounts, transcript: string | null) {
  const entry = data.entries.find((e) => e.id === id && e.workerId === workerId && e.status === "pakka");
  if (!entry) return "missing";
  if ((entry.revisions?.length ?? 0) !== version) return "conflict";
  if (!validAmounts(after, entry.kind === "payment")) return "invalid";
  const before = { wage: entry.wage, paid: entry.paid, paidType: entry.paidType };
  if (before.wage === after.wage && before.paid === after.paid && before.paidType === after.paidType) return "unchanged";
  const updated = { ...entry, ...after, revisions: [...(entry.revisions ?? []), { at: new Date().toISOString(), before, after, transcript }] };
  const index = data.entries.indexOf(entry);
  data.entries[index] = updated;
  try { save(); }
  catch (error) { data.entries[index] = entry; throw error; }
  return "saved";
}

export function updateThekedar(id: string, patch: Partial<Thekedar>) {
  const t = thekedar(id);
  if (t) Object.assign(t, patch);
  save();
}

const callKey = (workerId: string, session?: string) => (session ? `${workerId}|${session}` : workerId);

export function callState(workerId: string, session?: string): CallState {
  const k = callKey(workerId, session);
  return (data.calls[k] ??= freshCall(workerId, session));
}

export function freshCall(workerId: string, session?: string): CallState {
  return { workerId, key: callKey(workerId, session), state: "idle", draft: null, field: null, retries: 0, unclear: 0, thekedarId: null, phone: null, newTh: null };
}

export function setCall(c: CallState) {
  const keys = Object.keys(data.calls);
  if (keys.length > 200) for (const k of keys.slice(0, keys.length - 200)) delete data.calls[k]; // forget old tabs
  data.calls[c.key ?? c.workerId] = c;
  save();
}

/** din / banta / mila / baaki per thekedar, pakka entries only. */
export function totals(workerId: string): ThekedarTotals[] {
  return thekedarsOf(workerId).map((t) => {
    const es = data.entries.filter((e) => e.thekedarId === t.id && e.status === "pakka");
    const banta = es.reduce((s, e) => s + e.wage, 0);
    const mila = es.reduce((s, e) => s + e.paid, 0);
    return { thekedar: t, din: es.filter((e) => e.kind !== "payment").length, banta, mila, baaki: banta - mila };
  });
}

export function khata(workerId: string): Khata {
  return { worker: worker(workerId)!, totals: totals(workerId), entries: entriesOf(workerId) };
}
