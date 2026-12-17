"use client";
import { useState } from "react";
import { Button, field, Icon, Problem } from "@/components/ui";
import { message, send } from "@/lib/api";
import { useData } from "@/lib/use-data";

export default function Pronunciation() {
  const { data, error, reload } = useData<Record<string, string>>("/pronunciations");
  const [problem, setProblem] = useState<string | null>(null);
  const change = (work: Promise<unknown>) => work.then(() => { setProblem(null); return reload(); }, (e) => setProblem(message(e)));
  const entries = Object.entries(data ?? {});

  function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = new FormData(form);
    void change(send("PUT", `/pronunciations/${encodeURIComponent(String(values.get("word")).trim())}`, { say: String(values.get("say")).trim() }).then(() => form.reset()));
  }

  return (
    <div className="mx-auto max-w-4xl px-5 py-8 md:px-10">
      <h1 className="text-2xl font-semibold">Pronunciation</h1>
      <p className="mb-6 mt-1 max-w-prose text-muted">Spell a word the way it sounds. Every voice uses it from the next take on, and your script keeps the real spelling. Capitals matter.</p>
      <form onSubmit={add} className="mb-6 grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <label className="block">Word<input name="word" required pattern="[^\/]*\S[^\/]*" title="Any word or phrase without a slash" maxLength={100} className={`${field} mt-1`} /></label>
        <label className="block">Sounds like<input name="say" required pattern=".*\S.*" maxLength={200} className={`${field} mt-1`} /></label>
        <Button type="submit" look="primary">Add word</Button>
      </form>
      <Problem>{problem ?? error}</Problem>
      {data && !entries.length && <p className="text-muted">No words yet. Names and places are the usual ones to add.</p>}
      <ul className="divide-y divide-lapis-200">
        {entries.map(([word, say]) => (
          <li key={word} className="grid grid-cols-[1fr_1fr_auto] items-center gap-3 py-2">
            <span className="break-words font-semibold">{word}</span><span className="break-words">{say}</span>
            <Button look="icon" aria-label={`Delete ${word}`} onClick={() => change(send("DELETE", `/pronunciations/${encodeURIComponent(word)}`))}><Icon name="trash" /></Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
