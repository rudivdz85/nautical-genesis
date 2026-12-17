"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Icon, Problem } from "@/components/ui";
import { message, send, type ProjectSummary } from "@/lib/api";
import { useData } from "@/lib/use-data";

export default function Scripts() {
  const router = useRouter();
  const { data, error, reload } = useData<ProjectSummary[]>("/projects");
  const [problem, setProblem] = useState<string | null>(null);
  const attempt = (work: Promise<unknown>) => work.catch((e) => setProblem(message(e)));

  const create = () => attempt(send("POST", "/projects", { title: "Untitled script" }).then((r) => r.json()).then((p) => router.push(`/scripts/${p.id}`)));
  const remove = (p: ProjectSummary) => {
    if (confirm(`Delete “${p.title}”? Its audio stays in History.`)) void attempt(send("DELETE", `/projects/${p.id}`).then(reload));
  };

  return (
    <div className="mx-auto max-w-4xl px-5 py-8 md:px-10">
      <header className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Scripts</h1>
        <Button look="primary" onClick={create}>New script</Button>
      </header>
      <Problem>{problem ?? error}</Problem>
      {data?.length === 0 && (
        <p className="max-w-prose text-muted">No scripts yet. Start one, paste your text, and Genesis splits it into passages you can voice and redo one at a time.</p>
      )}
      <ul className="divide-y divide-lapis-200">
        {data?.map((p) => (
          <li key={p.id} className="flex items-center gap-4 py-1">
            <Link href={`/scripts/${p.id}`} className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4 rounded-md px-3 py-3 hover:bg-lapis-100">
              <span className="min-w-0 truncate text-lg">{p.title}</span>
              <span className="text-muted">{p.passage_count ? `${p.ready_count} of ${p.passage_count} passages have audio` : "Empty"}</span>
            </Link>
            <Button look="icon" aria-label={`Delete ${p.title}`} onClick={() => remove(p)}><Icon name="trash" /></Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
