"use client";
import { useEffect, useState } from "react";
import { clock, DEFAULTS, get, message, send, type Passage, type Settings, type Take, type Voice } from "@/lib/api";
import { play } from "@/lib/player";
import { Button, field, Icon, Slider } from "./ui";

const GROUPS = [["cloned", "Cloned"], ["designed", "Designed"], ["stock", "Built in"]] as const;
const USUAL_VARIATION = 0.9;

export function DeliveryPanel({ passage, take, voices, busy, onChange, onApplyToAll, onGenerate, onTake, onProblem }: {
  passage: Passage; take: Take | null; voices: Voice[]; busy: boolean;
  onChange: (change: Partial<Passage>) => void; onApplyToAll: () => void; onGenerate: () => void;
  onTake: (take: Take) => void; onProblem: (problem: string) => void;
}) {
  const voice = voices.find((v) => v.id === passage.voice_id);
  const { speed, temperature, seed } = passage.settings;
  const set = (change: Partial<Settings>) => onChange({ settings: { ...passage.settings, ...change } });
  const has = (control: keyof Settings) => voice?.controls.includes(control);

  function chooseVoice(id: string) {
    // Drop settings the new voice does not support, so nothing hidden affects the result.
    const controls = voices.find((v) => v.id === id)!.controls;
    onChange({ voice_id: id, settings: { ...DEFAULTS, ...Object.fromEntries(controls.map((c) => [c, passage.settings[c]])) } });
  }

  return (
    <aside aria-label="Voice and delivery" className="flex grow flex-col gap-6 bg-lapis-100 px-5 py-6 lg:overflow-y-auto">
      <section>
        <label htmlFor="voice" className="mb-2 block font-semibold">Voice</label>
        <div className="flex gap-2">
          <select id="voice" value={voice?.id ?? ""} onChange={(e) => chooseVoice(e.target.value)} className={field}>
            {!voice && <option value="" disabled>Choose a voice</option>}
            {GROUPS.map(([origin, label]) => {
              const group = voices.filter((v) => v.origin === origin);
              return group.length > 0 && <optgroup key={origin} label={label}>{group.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</optgroup>;
            })}
          </select>
          <Button look="icon" className="size-10! shrink-0 bg-white ring-1 ring-inset ring-lapis-300" disabled={!voice} aria-label="Hear this voice"
            onClick={() => voice && play([{ key: `voice-${voice.id}`, label: voice.name, src: `/api/voices/${voice.id}/sample`, seconds: 0 }])}><Icon name="play" /></Button>
        </div>
        {voice && <p className="mt-2 text-muted">{voice.description}</p>}
      </section>

      {voice && <section className="flex flex-col gap-4">
        <h2 className="font-semibold">Delivery</h2>
        {has("speed") && (
          <label className="block">
            <span className="flex justify-between"><span>Speed</span><span className="tabular-nums">{speed.toFixed(2)}×</span></span>
            <Slider min={0.7} max={1.4} step={0.05} value={speed} onChange={(e) => set({ speed: Number(e.target.value) })} className="mt-1 w-full" />
          </label>
        )}
        {has("temperature") && (
          <label className="block">
            <span className="flex justify-between"><span>Variation</span><span className="tabular-nums">{temperature === null ? "Usual" : temperature.toFixed(1)}</span></span>
            <Slider min={0.1} max={1.3} step={0.1} value={temperature ?? USUAL_VARIATION} onChange={(e) => set({ temperature: Number(e.target.value) })} className="mt-1 w-full" />
            <span className="text-sm text-muted">Lower is steadier. Higher is livelier and less predictable.</span>
          </label>
        )}
        {has("seed") && (
          <label className="block">
            <span>Seed</span>
            <input type="number" min={0} max={4294967295} value={seed ?? ""} placeholder="New every time" className={`${field} mt-1`}
              onChange={(e) => set({ seed: e.target.value === "" ? null : Math.min(4294967295, Math.max(0, Math.trunc(Number(e.target.value)))) })} />
            <span className="text-sm text-muted">Keep a number to get the same reading again.</span>
          </label>
        )}
        <Button look="quiet" className="-ml-2.5 self-start" onClick={onApplyToAll}>Use for every passage</Button>
      </section>}

      {take && take.guessed.length > 0 && <Unfamiliar words={take.guessed} onSaved={onGenerate} onProblem={onProblem} busy={busy} />}
      {take && <Takes passageId={passage.id} current={take} onTake={onTake} onProblem={onProblem} />}
    </aside>
  );
}

function Unfamiliar({ words, busy, onSaved, onProblem }: { words: string[]; busy: boolean; onSaved: () => void; onProblem: (p: string) => void }) {
  async function save(form: FormData) {
    const entries = words.map((word) => [word, String(form.get(word) ?? "").trim()]).filter(([, say]) => say);
    if (!entries.length) return;
    try {
      for (const [word, say] of entries) await send("PUT", `/pronunciations/${encodeURIComponent(word)}`, { say });
      onSaved();
    } catch (error) {
      onProblem(message(error));
    }
  }
  return (
    <form action={save} className="flex flex-col gap-2">
      <h2 className="font-semibold">Unfamiliar words</h2>
      <p className="text-sm text-muted">This voice guessed these. Spell them the way they sound.</p>
      {words.map((word) => (
        <label key={word} className="grid grid-cols-[6.5rem_1fr] items-center gap-2"><span className="truncate" title={word}>{word}</span>
          <input name={word} maxLength={200} placeholder="Sounds like" className={field} /></label>
      ))}
      <Button type="submit" disabled={busy} className="self-start">Save and redo</Button>
    </form>
  );
}

function Takes({ passageId, current, onTake, onProblem }: { passageId: string; current: Take; onTake: (take: Take) => void; onProblem: (p: string) => void }) {
  const [takes, setTakes] = useState<Take[]>([]);
  useEffect(() => { get<Take[]>(`/passages/${passageId}/takes`).then(setTakes, () => {}); }, [passageId, current.id]);
  if (takes.length < 2) return null;
  const use = (take: Take) => send("POST", `/takes/${take.id}/choose`).then(() => onTake(take), (e) => onProblem(message(e)));
  return (
    <section>
      <h2 className="mb-1 font-semibold">Takes</h2>
      <ul>
        {takes.map((take, i) => (
          <li key={take.id} className="flex items-center gap-2 py-0.5">
            <Button look="icon" aria-label={`Play take ${takes.length - i}`}
              onClick={() => play([{ key: `take-${take.id}`, label: take.voice_name, src: `/api/takes/${take.id}/audio`, seconds: take.seconds }])}><Icon name="play" /></Button>
            <span>Take {takes.length - i}</span><span className="text-muted tabular-nums">{clock(take.seconds)}</span>
            {take.id === current.id ? <span className="ml-auto px-2.5 font-semibold">In use</span>
              : <Button look="quiet" className="ml-auto" onClick={() => use(take)}>Use</Button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
