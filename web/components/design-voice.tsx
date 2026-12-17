"use client";
import { useState } from "react";
import { message, send } from "@/lib/api";
import { play } from "@/lib/player";
import { LanguageSelect } from "./language-select";
import { Button, field, Icon, Problem } from "./ui";

const VERSIONS = 3;
const SAMPLE = "We waited on the slipway until the water came up, and then nobody wanted to be the first to leave.";
type Brief = { description: string; sample: string; language: string };

export function DesignVoice({ onSaved }: { onSaved: () => void }) {
  const [brief, setBrief] = useState<Brief | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function make(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const next = Object.fromEntries(new FormData(e.currentTarget)) as Brief;
    setBrief(next); setPreviews([]); setChosen(null); setProblem(null); setBusy(true);
    try {
      for (let i = 0; i < VERSIONS; i++) {
        const seed = crypto.getRandomValues(new Uint32Array(1))[0];
        const { preview_id } = await send("POST", "/voices/design", { ...next, seed }).then((r) => r.json());
        setPreviews((all) => [...all, preview_id]);
      }
    } catch (error) { setProblem(message(error)); } finally { setBusy(false); }
  }

  async function keep(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await send("POST", "/voices", { ...brief, preview_id: chosen, name: new FormData(e.currentTarget).get("name") });
      onSaved();
    } catch (error) { setProblem(message(error)); }
  }

  return (
    <section aria-label="Design a voice" className="mb-8 rounded-lg bg-lapis-100 p-5">
      <form onSubmit={make} className="grid gap-4">
        <label className="block">Describe the voice
          <textarea name="description" required minLength={10} maxLength={1000} rows={3} className={`${field} mt-1`}
            placeholder="A man in his sixties with a deep, gravelly voice. Patient and amused, speaking slowly." />
          <span className="text-sm text-muted">Age, pitch, texture, mood and pace all help. Describe a kind of person, not a real one.</span>
        </label>
        <label className="block">What it should say
          <textarea name="sample" required minLength={40} maxLength={400} rows={2} defaultValue={SAMPLE} className={`${field} mt-1`} />
          <span className="text-sm text-muted">Write this in the language you choose.</span>
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <LanguageSelect />
          <Button type="submit" look="primary" disabled={busy}>{busy ? `Making version ${previews.length + 1} of ${VERSIONS}` : previews.length ? "Make three more" : "Make three versions"}</Button>
        </div>
      </form>
      <div className="mt-4"><Problem>{problem}</Problem></div>
      {previews.length > 0 && (
        <fieldset className="mt-4"><legend className="mb-1 font-semibold">Pick the one to keep</legend>
          {previews.map((id, i) => (
            <div key={id} className="flex items-center gap-2 py-1">
              <Button look="icon" aria-label={`Hear version ${i + 1}`} onClick={() => play([{ key: `preview-${id}`, label: `Version ${i + 1}`, src: `/api/previews/${id}`, seconds: 0 }])}><Icon name="play" /></Button>
              <label className="flex items-center gap-2"><input type="radio" name="version" checked={chosen === id} onChange={() => setChosen(id)} />Version {i + 1}</label>
            </div>
          ))}
        </fieldset>
      )}
      {chosen && (
        <form onSubmit={keep} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="block">Name<input name="name" required maxLength={80} className={`${field} mt-1`} /></label>
          <Button type="submit">Keep this voice</Button>
        </form>
      )}
    </section>
  );
}
