import { useSyncExternalStore } from "react";

export type Track = { key: string; label: string; src: string; seconds: number };
type State = { key: string | null; label: string; seconds: number | null; playing: boolean; live: boolean; error: string | null };

const RATE = 24000;
const IDLE: State = { key: null, label: "", seconds: null, playing: false, live: false, error: null };

let state = IDLE;
const listeners = new Set<() => void>();
let element: HTMLAudioElement | null = null;
let queue: Track[] = [];
let live: { context: AudioContext; start: number; next: number; done: boolean } | null = null;

function set(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
}

export function usePlayer(): State {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state, () => IDLE);
}

/** Seconds into the current track. Read on animation frames, so playback never re-renders the page. */
export const position = () => (live ? Math.max(0, live.context.currentTime - live.start) : element?.currentTime ?? 0);

function audio(): HTMLAudioElement {
  if (!element) {
    element = new Audio();
    element.onended = () => (queue.length ? start(queue.shift()!) : set({ playing: false }));
    element.onloadedmetadata = () => set({ seconds: element!.duration });
    element.onerror = () => set({ playing: false, error: "That audio could not be played. Generate it again." });
  }
  return element;
}

function start(track: Track) {
  const player = audio();
  player.src = track.src;
  set({ key: track.key, label: track.label, seconds: track.seconds || null, playing: true, live: false, error: null });
  player.play().catch((error) => error.name !== "AbortError" && set({ playing: false }));
}

export function play(tracks: Track[]) {
  stop();
  if (!tracks.length) return;
  queue = tracks.slice(1);
  start(tracks[0]);
}

export function stop() {
  queue = [];
  element?.pause();
  live?.context.close();
  live = null;
  set(IDLE);
}

export function toggle() {
  if (!state.key) return;
  if (live) void (state.playing ? live.context.suspend() : live.context.resume());
  else if (state.playing) audio().pause();
  else void audio().play();
  set({ playing: !state.playing });
}

export function seek(seconds: number) {
  if (!live && element) element.currentTime = seconds;
}

/** Play audio while it is still being made. Call `push` with each piece and `end` after the last. */
export function playLive(key: string, label: string) {
  stop();
  const context = new AudioContext({ sampleRate: RATE });
  const session = { context, start: context.currentTime + 0.1, next: context.currentTime + 0.1, done: false };
  live = session;
  set({ key, label, seconds: null, playing: true, live: true, error: null });
  const finish = () => { if (live === session && session.done) stop(); };
  let last: AudioBufferSourceNode | null = null;
  return {
    push(samples: Float32Array<ArrayBuffer>) {
      if (live !== session || !samples.length) return;
      const buffer = context.createBuffer(1, samples.length, RATE);
      buffer.copyToChannel(samples, 0);
      last = context.createBufferSource();
      last.buffer = buffer;
      last.connect(context.destination);
      session.next = Math.max(session.next, context.currentTime + 0.02);
      last.start(session.next);
      session.next += buffer.duration;
    },
    end() {
      session.done = true;
      if (live === session) set({ seconds: session.next - session.start });
      if (last) last.onended = finish;
      else finish();
    },
  };
}
