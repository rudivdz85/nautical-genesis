export type Settings = { speed: number; temperature: number | null; seed: number | null };
export type Voice = {
  id: string; name: string; description: string; language: string;
  origin: "stock" | "designed" | "cloned"; created: string; controls: (keyof Settings)[];
};
export type Take = {
  id: string; passage_id: string | null; text: string; voice_id: string; voice_name: string; settings: Settings;
  seconds: number; contour: (number | null)[]; guessed: string[]; created: string;
  heard: { text: string; error_rate: number; missing: string[] } | null;
};
export type Passage = { id: string; text: string; voice_id: string; settings: Settings };
export type Project = { id: string; title: string; updated: string; passages: (Passage & { take: Take | null })[] };
export type ProjectSummary = { id: string; title: string; updated: string; passage_count: number; ready_count: number };

export const DEFAULTS: Settings = { speed: 1, temperature: null, seed: null };

export async function request(path: string, init?: RequestInit): Promise<Response> {
  const reply = await fetch(`/api${path}`, init).catch((error) => {
    if (error.name === "AbortError") throw error;
    throw new Error("The speech engine is not reachable. Start it, then try again.");
  });
  if (reply.ok) return reply;
  const detail = await reply.json().then((body) => body.detail, () => null);
  throw new Error(typeof detail === "string" ? detail : reply.status === 422
    ? "Something in that form is missing or too long."
    : "The speech engine is not responding. Check that it is running, then try again.");
}

export const get = <T,>(path: string): Promise<T> => request(path).then((r) => r.json());

export const send = (method: string, path: string, body?: unknown): Promise<Response> =>
  request(path, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

/** True when a passage has no audio, or was changed since its audio was made. */
export function needsAudio(passage: Passage, take: Take | null | undefined): boolean {
  if (!passage.text.trim()) return false;
  return !take || take.text !== passage.text || take.voice_id !== passage.voice_id
    || (Object.keys(DEFAULTS) as (keyof Settings)[]).some((k) => take.settings[k] !== passage.settings[k]);
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export const message = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Try again.");

/** True when every searched word starts some word in `text`. */
export function matches(text: string, search: string): boolean {
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  return search.toLowerCase().split(/\s+/).every((s) => words.some((w) => w.startsWith(s)));
}
