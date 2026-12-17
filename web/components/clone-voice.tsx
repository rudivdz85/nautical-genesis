"use client";
import { useEffect, useRef, useState } from "react";
import { message, request } from "@/lib/api";
import { LanguageSelect } from "./language-select";
import { Button, field, Problem } from "./ui";

const LIMIT = 30_000;

export function CloneVoice({ onSaved }: { onSaved: () => void }) {
  const [recording, setRecording] = useState<{ blob: Blob; url: string } | null>(null);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  useEffect(() => () => recorder.current?.stream.getTracks().forEach((t) => t.stop()), []);

  async function record() {
    if (live) return recorder.current?.stop();
    setProblem(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const parts: Blob[] = [];
      const machine = new MediaRecorder(stream);
      recorder.current = machine;
      machine.ondataavailable = (e) => parts.push(e.data);
      machine.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(parts, { type: machine.mimeType });
        setRecording({ blob, url: URL.createObjectURL(blob) });
        setLive(false);
      };
      machine.start();
      setLive(true);
      setTimeout(() => machine.state === "recording" && machine.stop(), LIMIT);
    } catch {
      setProblem("The microphone is not available. Allow it in your browser, or upload a file instead.");
    }
  }

  async function clone(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (recording) form.set("file", recording.blob, "recording");
    if (!(form.get("file") as File | null)?.size) return setProblem("Record yourself or choose a file first.");
    if (!String(form.get("name")).trim()) return setProblem("Give the voice a name.");
    if (!form.get("consent")) return setProblem("Say whose voice this is. Cloning needs the speaker's agreement.");
    setBusy(true); setProblem(null);
    try {
      await request("/voices/clone", { method: "POST", body: form });
      onSaved();
    } catch (error) { setProblem(message(error)); } finally { setBusy(false); }
  }

  return (
    <section aria-label="Clone a voice" className="mb-8 rounded-lg bg-lapis-100 p-5">
      <form noValidate onSubmit={clone} className="grid gap-4">
        <div>
          <p>Use 5 to 15 seconds of one person speaking clearly, with no music or echo.</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Button onClick={record}>{live ? "Stop recording" : recording ? "Record again" : "Record"}</Button>
            {recording && !live ? <audio controls src={recording.url} aria-label="Your recording" /> : null}
            {!recording && !live && <label>or choose a file <input type="file" name="file" accept="audio/*" className="ml-2" /></label>}
            {live && <span role="status">Recording. It stops by itself after 30 seconds.</span>}
          </div>
        </div>
        <label className="block">What is said in the recording
          <textarea name="transcript" maxLength={1000} rows={2} className={`${field} mt-1`} placeholder="Leave empty and Genesis will write it down for you" />
          <span className="text-sm text-muted">An exact transcript gives a closer match.</span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">Name<input name="name" required maxLength={80} className={`${field} mt-1`} /></label>
          <LanguageSelect />
        </div>
        <label className="block">Description<input name="description" maxLength={1000} className={`${field} mt-1`} /></label>
        <fieldset className="grid gap-1"><legend className="mb-1 font-semibold">Whose voice is this?</legend>
          {["This is my own voice.", "The speaker has given me permission to clone their voice."].map((text) => (
            <label key={text} className="flex items-baseline gap-2"><input type="radio" name="consent" value={text} />{text}</label>
          ))}
          <p className="text-sm text-muted">Your answer and the date are saved with the voice.</p>
        </fieldset>
        <Problem>{problem}</Problem>
        <Button type="submit" look="primary" disabled={busy || live} className="justify-self-start">{busy ? "Cloning" : "Clone this voice"}</Button>
      </form>
    </section>
  );
}
