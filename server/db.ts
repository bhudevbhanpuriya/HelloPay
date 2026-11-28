// A small JSON-file store. One file, loaded into memory, written on every change.
// Enough for a prototype and it needs no database container or keys.

import fs from "node:fs";
import path from "node:path";
import type { Entry, Khata, PaidType, Thekedar, ThekedarTotals, Worker } from "../shared/types.ts";
import { amountHi, normWord } from "./hindi.ts";

/** What the worker said, before it is confirmed and saved as one entry per day. */
export interface Draft {
  thekedarId: string | null;
  newThekedar: { name: string; nameHi: string } | null;
  dates: string[];
  site: string | null;
  wage: number | null;
  paid: number | null;
  paidType: PaidType;
  transcript: string;
  audioUrl: string | null;
}

export interface CallState {
  workerId: string;
  state: "idle" | "confirm" | "ask_field" | "complaint_confirm" | "complaint_pick" | "complaint_phone" | "complaint_phone_confirm" | "complaint_address";
  draft: Draft | null;
  field: "wage" | "paid" | "thekedar" | null;
  retries: number; // failed readbacks for the current draft
  unclear: number; // unclear recordings in a row
  thekedarId: string | null;
  phone: string | null;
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
export function isoDay(offset = 0): string {
  const d = new Date(Date.now() + 5.5 * 3600_000 + offset * 86400_000);
  return d.toISOString().slice(0, 10);
}

function seed(): Data {
  const workers: Worker[] = [
    { id: "ramesh", name: "Ramesh", nameHi: "रमेश", phone: "9000000001", village: "Gohad, Bhind", workType: "mistri", consentAudio: true },
    { id: "sunita", name: "Sunita", nameHi: "सुनीता", phone: "9000000002", village: "Dabra, Gwalior", workType: "helper", consentAudio: true },
    { id: "manoj", name: "Manoj", nameHi: "मनोज", phone: "9000000003", village: "Seondha, Datia", workType: "painter", consentAudio: false },
  ];
  const thekedars: Thekedar[] = [];
  const entries: Entry[] = [];
  const addThekedars = (workerId: string) => {
    thekedars.push(
      {
        id: `${workerId}_sharma`, workerId, name: "Sharma", nameHi: "शर्मा", aliases: ["sharma", "sharmaji", "sarma"].map(normWord),
        phone: null, site: "Morar", siteHi: "मुरार", siteAliases: ["morar", "murar", "moraar"].map(normWord),
        siteAddress: "Naya plot, near Shiv Mandir, Morar, Gwalior",
      },
      {
        id: `${workerId}_verma`, workerId, name: "Verma", nameHi: "वर्मा", aliases: ["verma", "varma", "vermaji", "varmaji"].map(normWord),
        phone: "9000000099", site: "Thatipur", siteHi: "थाटीपुर", siteAliases: ["thatipur", "thatipura", "tatipur", "thathipur"].map(normWord),
        siteAddress: "Darpan Colony, Thatipur, Gwalior",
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
  } catch {
    data = seed();
    save();
  }
}

export function save() {
  fs.writeFileSync(FILE, JSON.stringify(data, null, 1));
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

export function addEntries(list: Entry[]) {
  data.entries.push(...list);
  save();
}

export function updateThekedar(id: string, patch: Partial<Thekedar>) {
  const t = thekedar(id);
  if (t) Object.assign(t, patch);
  save();
}

export function callState(workerId: string): CallState {
  return (data.calls[workerId] ??= freshCall(workerId));
}

export function freshCall(workerId: string): CallState {
  return { workerId, state: "idle", draft: null, field: null, retries: 0, unclear: 0, thekedarId: null, phone: null };
}

export function setCall(c: CallState) {
  data.calls[c.workerId] = c;
  save();
}

/** din / banta / mila / baaki per thekedar, pakka entries only. */
export function totals(workerId: string): ThekedarTotals[] {
  return thekedarsOf(workerId).map((t) => {
    const es = data.entries.filter((e) => e.thekedarId === t.id && e.status === "pakka");
    const banta = es.reduce((s, e) => s + e.wage, 0);
    const mila = es.reduce((s, e) => s + e.paid, 0);
    return { thekedar: t, din: es.length, banta, mila, baaki: banta - mila };
  });
}

export function khata(workerId: string): Khata {
  return { worker: worker(workerId)!, totals: totals(workerId), entries: entriesOf(workerId) };
}
