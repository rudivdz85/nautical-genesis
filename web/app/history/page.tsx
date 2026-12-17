"use client";
import { useRouter } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { Button, field, Icon, Problem } from "@/components/ui";
import { clock, get, message, send, type Project, type Take, type Voice } from "@/lib/api";
import { play } from "@/lib/player";
import { useData } from "@/lib/use-data";

const PAGE = 50;
const MOST = 500;
const when = (utc: string) => new Date(`${utc.replace(" ", "T")}Z`).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export default function History() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [problem, setProblem] = useState<string | null>(null);
  const { data, error, reload } = useData<Take[]>(`/takes?limit=${limit}&search=${encodeURIComponent(useDeferredValue(search))}`);
  const remove = (t: Take) => {
    if (confirm("Delete this take? Its audio cannot be brought back.")) send("DELETE", `/takes/${t.id}`).then(reload, (e) => setProblem(message(e)));
  };

  /** Start a new script with the same words, voice and settings. */
  async function reuse(t: Take) {
    try {
      const voices = await get<Voice[]>("/voices");
      if (!voices.some((v) => v.id === t.voice_id)) throw new Error(`${t.voice_name} was deleted, so this take cannot be set up again.`);
      const title = t.text.slice(0, 40).trim();
      const project: Project = await send("POST", "/projects", { title }).then((r) => r.json());
      await send("PUT", `/projects/${project.id}`, { title, passages: [{ text: t.text, voice_id: t.voice_id, settings: t.settings }] });
      router.push(`/scripts/${project.id}`);
    } catch (e) {
      setProblem(message(e));
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-5 py-8 md:px-10">
      <header className="mb-4 flex flex-wrap items-center gap-4">
        <h1 className="mr-auto text-2xl font-semibold">History</h1>
        <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }} placeholder="Search words or voice" aria-label="Search history" className={`${field} sm:w-72!`} />
      </header>
      <Problem>{problem ?? error}</Problem>
      {data?.length === 0 && <p className="text-muted">{search ? "Nothing matches that search." : "Every take you make is kept here, even after you change or delete its script."}</p>}
      <ul className="divide-y divide-lapis-200">
        {data?.map((t) => (
          <li key={t.id} className="flex flex-wrap items-start gap-x-3 py-3 sm:flex-nowrap">
            <Button look="icon" aria-label="Play this take" onClick={() => play([{ key: `take-${t.id}`, label: t.voice_name, src: `/api/takes/${t.id}/audio`, seconds: t.seconds }])}><Icon name="play" /></Button>
            <div className="min-w-0 flex-1">
              <p className="break-words font-script text-lg">{t.text}</p>
              <p className="text-muted tabular-nums">{t.voice_name}, {clock(t.seconds)}, {when(t.created)}</p>
            </div>
            <div className="flex items-center">
              <Button look="quiet" onClick={() => reuse(t)}>Use again</Button>
              {["mp3", "wav"].map((f) => <a key={f} href={`/api/takes/${t.id}/audio?format=${f}`} download className="rounded-md px-2.5 py-1.5 text-lapis-700 hover:bg-lapis-200">{f.toUpperCase()}</a>)}
              <Button look="icon" aria-label="Delete this take" onClick={() => remove(t)}><Icon name="trash" /></Button>
            </div>
          </li>
        ))}
      </ul>
      {data?.length === limit && limit < MOST && <Button className="mt-4" onClick={() => setLimit(Math.min(limit * 2, MOST))}>Show more</Button>}
    </div>
  );
}
