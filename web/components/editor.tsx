"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { clock, DEFAULTS, get, message, needsAudio, request, send, type Passage, type Project, type Take, type Voice } from "@/lib/api";
import { play, playLive, type Track } from "@/lib/player";
import { pcmDecoder } from "@/lib/sound";
import { DeliveryPanel } from "./delivery-panel";
import { PassageRow } from "./passage-row";
import { Button, field, Problem } from "./ui";

const SAVE_DELAY = 600;
const NOT_SAVED = "Not saved yet, but kept in this browser.";
const FORMATS = [["mp3", "MP3"], ["wav", "WAV"], ["flac", "FLAC"], ["m4a", "M4A"]] as const;

const blank = (like?: Passage, voice = "maren"): Passage =>
  ({ id: crypto.randomUUID(), text: "", voice_id: like?.voice_id ?? voice, settings: like?.settings ?? DEFAULTS });

const focusPassage = (id: string) => requestAnimationFrame(() => document.getElementById(`text-${id}`)?.focus());

export function Editor({ project, voices }: { project: Project; voices: Voice[] }) {
  // Edits the engine never received. The browser keeps them when a save fails, until one succeeds.
  const draftKey = `genesis-unsaved-${project.id}`;
  const [draft] = useState<{ title: string; passages: Passage[] } | null>(() => JSON.parse(localStorage.getItem(draftKey) ?? "null"));
  const [title, setTitle] = useState(draft?.title ?? project.title);
  const [passages, setPassages] = useState<Passage[]>(() => draft?.passages ?? (project.passages.length
    ? project.passages.map(({ id, text, voice_id, settings }) => ({ id, text, voice_id, settings })) : [blank()]));
  const [takes, setTakes] = useState<Record<string, Take | null>>(() => Object.fromEntries(project.passages.map((p) => [p.id, p.take])));
  const [selectedId, setSelectedId] = useState(passages[0].id);
  const [busy, setBusy] = useState<{ ids: string[]; stop: AbortController } | null>(null);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [compact, setCompact] = useState(false);
  const [format, setFormat] = useState<string>("mp3");

  // Saving: a short pause after typing, one save at a time, always the newest text.
  const latest = useRef({ title, passages });
  const dirty = useRef(Boolean(draft));
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const save = useCallback(() => {
    saving.current = saving.current.catch(() => {}).then(() => {
      if (!dirty.current) return;
      dirty.current = false;
      const body = { title: latest.current.title.trim() || "Untitled script", passages: latest.current.passages };
      return send("PUT", `/projects/${project.id}`, body).then(() => localStorage.removeItem(draftKey), (error) => {
        dirty.current = true;
        localStorage.setItem(draftKey, JSON.stringify(latest.current));
        throw error;
      });
    });
    return saving.current;
  }, [project.id, draftKey]);

  useEffect(() => {
    if (!dirty.current && latest.current.title === title && latest.current.passages === passages) return;
    latest.current = { title, passages };
    dirty.current = true;
    const timer = setTimeout(() => save().then(
      () => setProblem((p) => (p?.startsWith(NOT_SAVED) ? null : p)),
      (e) => setProblem(`${NOT_SAVED} ${message(e)}`),
    ), SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [title, passages, save]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current || busy) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);
  useEffect(() => () => void save().catch(() => {}), [save]);

  const voiceOf = (p: Passage) => voices.find((v) => v.id === p.voice_id);
  const selected = passages.find((p) => p.id === selectedId) ?? passages[0];
  const unready = passages.filter((p) => needsAudio(p, takes[p.id]));
  const makeable = unready.filter(voiceOf);
  const voiceless = unready.length - makeable.length;
  const written = passages.filter((p) => p.text.trim());
  const ready = written.flatMap((p) => takes[p.id] ?? []);

  const edit = (id: string, change: Partial<Passage>) => setPassages((all) => all.map((p) => (p.id === id ? { ...p, ...change } : p)));

  function insertAfter(id: string, texts: string[], keepOriginal = true) {
    const at = passages.findIndex((p) => p.id === id);
    const added = texts.map((text) => ({ ...blank(passages[at]), text }));
    setPassages(passages.toSpliced(keepOriginal ? at + 1 : at, keepOriginal ? 0 : 1, ...added));
    const last = added[added.length - 1];
    setSelectedId(last.id);
    focusPassage(last.id);
  }

  function remove(id: string) {
    const at = passages.findIndex((p) => p.id === id);
    const rest = passages.filter((p) => p.id !== id);
    const next = rest.length ? rest : [blank(passages[at])];
    const neighbour = next[Math.max(at - 1, 0)];
    setPassages(next);
    setSelectedId(neighbour.id);
    focusPassage(neighbour.id);
  }

  function move(id: string, by: number) {
    const at = passages.findIndex((p) => p.id === id);
    if (at + by < 0 || at + by >= passages.length) return;
    setPassages(passages.toSpliced(at, 1).toSpliced(at + by, 0, passages[at]));
  }

  async function paste(id: string, text: string) {
    try {
      const parts: string[] = await send("POST", "/split", { text }).then((r) => r.json());
      if (parts.length) insertAfter(id, parts, Boolean(passages.find((p) => p.id === id)?.text.trim()));
    } catch (error) {
      setProblem(message(error));
    }
  }

  const refreshTake = async (id: string) => {
    const all = await get<Take[]>(`/passages/${id}/takes`);
    setTakes((t) => ({ ...t, [id]: all[0] ?? null }));
    return all.slice(0, 1);
  };

  async function generate(targets: Passage[]) {
    const stop = new AbortController();
    const ids = targets.map((p) => p.id);
    const made: Take[] = [];
    setProblem(null);
    setBusy({ ids, stop });
    try {
      await save();
      for (const [i, passage] of targets.entries()) {
        setBusy({ ids: ids.slice(i), stop });
        const reply = await request(`/passages/${passage.id}/takes`, { method: "POST", signal: stop.signal });
        // Only a single passage plays while it is made; a batch would talk over itself.
        const sink = targets.length === 1 ? playLive(passage.id, voiceOf(passage)?.name ?? "") : null;
        const decode = pcmDecoder();
        const reader = reply.body!.getReader();
        try {
          for (let piece = await reader.read(); !piece.done; piece = await reader.read()) sink?.push(decode(piece.value));
        } finally {
          sink?.end();
        }
        made.push(...await refreshTake(passage.id));
      }
    } catch (error) {
      if (!stop.signal.aborted) setProblem(error instanceof TypeError ? "Generation stopped partway. Try that passage again." : message(error));
    } finally {
      setBusy(null);
    }
    await check(made);
  }

  /** Listen back to takes and flag script words that were not heard. Runs by itself after every generation. */
  async function check(targets: Take[]) {
    if (!targets.length) return;
    setChecking(true);
    try {
      for (const take of targets) {
        const checked: Take = await send("POST", `/takes/${take.id}/check`).then((r) => r.json());
        setTakes((t) => (t[take.passage_id!]?.id === take.id ? { ...t, [take.passage_id!]: checked } : t));
      }
    } catch (error) {
      setProblem(message(error));
    } finally {
      setChecking(false);
    }
  }

  async function exportAudio() {
    setProblem(null);
    try {
      await save();
      const url = URL.createObjectURL(await request(`/projects/${project.id}/export?format=${format}`).then((r) => r.blob()));
      Object.assign(document.createElement("a"), { href: url, download: `${title.trim() || "script"}.${format}` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      setProblem(message(error));
    }
  }

  const track = (p: Passage, take: Take): Track => ({ key: p.id, label: take.voice_name, src: `/api/takes/${take.id}/audio`, seconds: take.seconds });
  const playFrom = (from: number) => play(passages.slice(from).flatMap((p) => { const t = takes[p.id]; return t ? [track(p, t)] : []; }));
  const unchecked = ready.filter((t) => !t.heard).length;

  return (
    <div className="flex min-h-full flex-col lg:grid lg:h-full lg:grid-cols-[1fr_20rem] lg:grid-rows-[minmax(0,1fr)_auto]">
      <div className="min-w-0 px-5 py-6 md:px-10 lg:row-span-2 lg:overflow-y-auto">
        <header className="mx-auto mb-5 max-w-3xl">
          <input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Script title" maxLength={80}
            className="w-full rounded-md bg-transparent py-1 text-2xl font-semibold" />
          <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
            <p className="mr-auto text-muted tabular-nums">
              {written.length} {written.length === 1 ? "passage" : "passages"}, {clock(ready.reduce((sum, t) => sum + t.seconds, 0))} of audio
            </p>
            {unchecked > 0 && !checking && !busy && <Button look="quiet" onClick={() => check(ready.filter((t) => !t.heard))}>Check audio</Button>}
            <Button look="quiet" aria-pressed={compact} onClick={() => setCompact(!compact)}>{compact ? "Show melody" : "Hide melody"}</Button>
            <Button look="quiet" disabled={!ready.length} onClick={() => playFrom(0)}>Play all</Button>
            <span className="flex gap-2">
              <select value={format} onChange={(e) => setFormat(e.target.value)} aria-label="Export format" className={`${field} w-auto!`}>
                {FORMATS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <Button disabled={!written.length || unready.length > 0} onClick={exportAudio}
                aria-describedby={unready.length ? "export-blocked" : undefined}>Export</Button>
            </span>
          </div>
          {/* Always takes up its line, so the script does not move while someone types. */}
          <p id="export-blocked" className={`mt-1 text-right text-sm text-muted ${unready.length ? "" : "invisible"}`}>Generate the remaining passages to export</p>
        </header>
        <ol className="mx-auto max-w-3xl">
          {passages.map((p, i) => (
            <PassageRow key={p.id} passage={p} take={takes[p.id] ?? null} voice={voiceOf(p)} selected={p.id === selected.id} compact={compact} checking={checking}
              work={busy?.ids[0] === p.id ? "making" : busy?.ids.includes(p.id) ? "waiting" : null}
              onSelect={() => setSelectedId(p.id)} onText={(text) => edit(p.id, { text })} onPaste={(text) => paste(p.id, text)}
              onSplit={(before, after) => { const next = { ...blank(p), text: after };
                setPassages(passages.map((x) => (x.id === p.id ? { ...x, text: before } : x)).toSpliced(i + 1, 0, next)); setSelectedId(next.id); focusPassage(next.id); }}
              onRemove={() => remove(p.id)} onMove={(by) => move(p.id, by)} onPlay={() => playFrom(i)} />
          ))}
        </ol>
        <div className="mx-auto max-w-3xl py-4">
          <Button look="quiet" onClick={() => insertAfter(passages[passages.length - 1].id, [""])}>Add passage</Button>
        </div>
      </div>
      <DeliveryPanel key={selected.id} passage={selected} take={takes[selected.id] ?? null} voices={voices} busy={Boolean(busy)}
        onChange={(change) => edit(selected.id, change)}
        onApplyToAll={() => setPassages(passages.map((p) => ({ ...p, voice_id: selected.voice_id, settings: selected.settings })))}
        onGenerate={() => generate([selected])} onTake={(take) => setTakes((t) => ({ ...t, [selected.id]: take }))} onProblem={setProblem} />
      {/* Always in view. Problems show here, where they cannot push the script around. */}
      <section aria-label="Generate" className="sticky bottom-0 z-10 flex flex-col gap-2 bg-lapis-100 px-5 py-4 lg:static">
        <Problem>{problem}</Problem>
        {busy ? <Button onClick={() => busy.stop.abort()}>Stop</Button> : (
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            <Button look="primary" className="max-sm:px-2! max-sm:text-sm" disabled={!makeable.length} onClick={() => generate(makeable)}>
              {makeable.length ? `Generate ${makeable.length} ${makeable.length === 1 ? "passage" : "passages"}`
                : voiceless ? `${voiceless} ${voiceless === 1 ? "passage needs" : "passages need"} a voice` : "All audio is up to date"}
            </Button>
            <Button className="max-sm:px-2! max-sm:text-sm" disabled={!selected.text.trim() || !voiceOf(selected)} onClick={() => generate([selected])}>
              {takes[selected.id] ? "Redo this passage" : "Generate this passage"}
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
