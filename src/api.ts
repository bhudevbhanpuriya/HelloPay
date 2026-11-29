import type { AppConfig, EntryAmounts, Khata, Reply, Thekedar, VoiceResponse, Worker } from "../shared/types.ts";

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

const post = <T>(url: string, body: unknown) =>
  call<T>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

// One id per browser tab, so two tabs never share a conversation (the khata itself is shared)
const SESSION = (() => {
  try {
    const k = "hp-session";
    const v = sessionStorage.getItem(k) ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
    sessionStorage.setItem(k, v);
    return v;
  } catch {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
})();

export const api = {
  config: () => call<AppConfig>("/api/config"),
  workers: () => call<Worker[]>("/api/workers"),
  khata: (workerId: string) => call<Khata>(`/api/khata/${workerId}`),
  greet: (workerId: string) => post<{ reply: Reply; audio: string | null; notice: string | null; suggestions: string[]; speech: string[] }>("/api/greet", { workerId, session: SESSION }),
  addThekedar: (workerId: string, name: string, site: string, phone: string) => post<{ thekedar: Thekedar; khata: Khata }>("/api/thekedars", { workerId, name, site, phone }),
  updateThekedar: (id: string, change: { name: string; site: string; phone: string }) =>
    call<{ thekedar: Thekedar; khata: Khata }>(`/api/thekedars/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) }),
  reviseEntry: (workerId: string, id: string, version: number, amounts: EntryAmounts) =>
    call<Khata>(`/api/entries/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workerId, version, ...amounts }) }),
  voiceText: (workerId: string, text: string, source: "browser" | "typed") => post<VoiceResponse>("/api/voice", { workerId, text, source, session: SESSION }),
  voiceAudio: (workerId: string, audio: string, mime: string) => post<VoiceResponse>("/api/voice", { workerId, audio, mime, session: SESSION }),
  // Sarvam already heard him live; the recording only comes along to be kept with the entry
  voiceLive: (workerId: string, text: string, audio: string, mime: string) => post<VoiceResponse>("/api/voice", { workerId, text, audio, mime, source: "live", session: SESSION }),
  reset: () => post<{ ok: true }>("/api/reset", {}),
};
