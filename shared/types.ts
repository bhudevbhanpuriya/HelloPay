export type PaidType = "cash" | "UPI" | "kharchi" | "advance";
export type EntryStatus = "pakka" | "kachcha";

export interface EntryAmounts {
  wage: number;
  paid: number;
  paidType: PaidType;
}

export interface EntryRevision {
  at: string;
  before: EntryAmounts;
  after: EntryAmounts;
  transcript: string | null;
}

export interface Worker {
  id: string;
  name: string; // Roman, for screen
  nameHi: string; // Devanagari, for speech
  phone: string;
  village: string;
  workType: string;
  consentAudio: boolean;
}

export interface Thekedar {
  id: string;
  workerId: string;
  name: string;
  nameHi: string;
  aliases: string[]; // normalised Roman forms
  phone: string | null;
  site: string;
  siteHi: string;
  siteAliases: string[];
  siteAddress: string | null;
}

export interface Entry extends EntryAmounts {
  id: string;
  kind?: "work" | "payment"; // Older entries are workdays.
  workerId: string;
  thekedarId: string | null; // null for an unclear recording kept as kachcha
  date: string; // YYYY-MM-DD
  site: string;
  workType: string;
  status: EntryStatus;
  transcript: string;
  audioUrl: string | null;
  createdAt: string;
  revisions?: EntryRevision[];
}

export interface ThekedarTotals {
  thekedar: Thekedar;
  din: number;
  banta: number;
  mila: number;
  baaki: number;
}

export interface Khata {
  worker: Worker;
  totals: ThekedarTotals[];
  entries: Entry[];
}

export interface Reply {
  speak: string; // Devanagari, sent to TTS
  show: string; // Roman with digits, shown on screen
}

export interface VoiceResponse {
  transcript: string;
  sttSource: "sarvam" | "browser" | "typed" | "none";
  reply: Reply;
  audio: string | null; // base64 mp3 from Sarvam, or null to use browser speech
  khata: Khata;
  keypad: boolean; // show the 1 Haan / 2 Nahi buttons
  openShikayat: string | null; // thekedarId
  state: string;
  notice: string | null; // e.g. "Sarvam unavailable, switched to browser speech"
  suggestions: string[]; // lines the user can tap instead of speaking
  speech: string[]; // the reply's sentences, each voiced at /api/tts?text=...
  hangup: boolean; // he said thanks/bye: end the call after this reply
}

export interface AppConfig {
  sarvam: boolean;
  serverVoice?: boolean;
  streaming: boolean; // live speech-to-text over a WebSocket (Sarvam realtime)
  build: string | null; // name of the current client bundle, to reload stale tabs
  callbackNumber?: string | null;
  publicDemo?: boolean;
}
