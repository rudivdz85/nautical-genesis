"use client";
import { useState } from "react";
import { CloneVoice } from "@/components/clone-voice";
import { DesignVoice } from "@/components/design-voice";
import { Button, field, Icon, Problem } from "@/components/ui";
import { matches, message, send, type Voice } from "@/lib/api";
import { play } from "@/lib/player";
import { useData } from "@/lib/use-data";

const ORIGINS = { stock: "Built in", designed: "Designed", cloned: "Cloned" };

export default function Voices() {
  const { data, error, reload } = useData<Voice[]>("/voices");
  const [search, setSearch] = useState("");
  const [origin, setOrigin] = useState("");
  const [making, setMaking] = useState<"design" | "clone" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const shown = data?.filter((v) => (!origin || v.origin === origin)
    && matches(`${v.name} ${v.description} ${v.language}`, search));
  const saved = () => { setMaking(null); void reload(); };
  const remove = (v: Voice) => {
    if (confirm(`Delete ${v.name}? Passages that use it will need another voice. Audio already made is kept.`))
      send("DELETE", `/voices/${v.id}`).then(reload, (e) => setProblem(message(e)));
  };

  return (
    <div className="mx-auto max-w-4xl px-5 py-8 md:px-10">
      <header className="mb-6 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-semibold">Voices</h1>
        <Button aria-expanded={making === "design"} onClick={() => setMaking(making === "design" ? null : "design")}>Design a voice</Button>
        <Button aria-expanded={making === "clone"} onClick={() => setMaking(making === "clone" ? null : "clone")}>Clone a voice</Button>
      </header>
      {making === "design" && <DesignVoice onSaved={saved} />}
      {making === "clone" && <CloneVoice onSaved={saved} />}
      <Problem>{problem ?? error}</Problem>
      <div className="mb-2 grid gap-2 sm:grid-cols-[1fr_12rem]">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, description or language" aria-label="Search voices" className={field} />
        <select value={origin} onChange={(e) => setOrigin(e.target.value)} aria-label="Type of voice" className={field}>
          <option value="">All voices</option>
          {Object.entries(ORIGINS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      {shown?.length === 0 && <p className="py-6 text-muted">No voices match. Clear the search, or design one that fits.</p>}
      <ul className="divide-y divide-lapis-200">
        {shown?.map((v) => (
          <li key={v.id} className="flex items-center gap-3 py-3">
            <Button look="icon" aria-label={`Hear ${v.name}`} onClick={() => play([{ key: `voice-${v.id}`, label: v.name, src: `/api/voices/${v.id}/sample`, seconds: 0 }])}><Icon name="play" /></Button>
            <div className="min-w-0 flex-1"><p className="font-semibold">{v.name}</p><p className="line-clamp-2 text-muted">{v.description}</p></div>
            <span className="text-right text-muted"><span className="block">{ORIGINS[v.origin]}</span><span className="block capitalize">{v.language}</span></span>
            {v.origin === "stock" ? <span className="size-9" /> : <Button look="icon" aria-label={`Delete ${v.name}`} onClick={() => remove(v)}><Icon name="trash" /></Button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
