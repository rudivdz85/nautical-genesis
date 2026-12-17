"use client";
import { useParams } from "next/navigation";
import { Editor } from "@/components/editor";
import { Problem } from "@/components/ui";
import type { Project, Voice } from "@/lib/api";
import { useData } from "@/lib/use-data";

export default function ScriptPage() {
  const { id } = useParams<{ id: string }>();
  const project = useData<Project>(`/projects/${id}`);
  const voices = useData<Voice[]>("/voices");
  const error = project.error ?? voices.error;
  if (error) return <div className="p-8"><Problem>{error}</Problem></div>;
  if (!project.data || !voices.data) return <p className="p-8 text-muted" role="status">Opening script</p>;
  return <Editor key={id} project={project.data} voices={voices.data} />;
}
