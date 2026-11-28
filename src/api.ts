import type { AppConfig, Khata, Reply, VoiceResponse, Worker } from "../shared/types.ts";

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

export const api = {
  config: () => call<AppConfig>("/api/config"),
  workers: () => call<Worker[]>("/api/workers"),
  khata: (workerId: string) => call<Khata>(`/api/khata/${workerId}`),
  greet: (workerId: string) => post<{ reply: Reply; audio: string | null; notice: string | null }>("/api/greet", { workerId }),
  voiceText: (workerId: string, text: string, source: "browser" | "typed") => post<VoiceResponse>("/api/voice", { workerId, text, source }),
  voiceAudio: (workerId: string, audio: string, mime: string) => post<VoiceResponse>("/api/voice", { workerId, audio, mime }),
  reset: () => post<{ ok: true }>("/api/reset", {}),
};
