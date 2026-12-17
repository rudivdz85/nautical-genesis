"use client";
import { clock, needsAudio, type Passage, type Take, type Voice } from "@/lib/api";
import { toggle, usePlayer } from "@/lib/player";
import { Staff } from "./staff";
import { Button, Icon } from "./ui";

const LONG_PASTE = 240;

function stateOf(passage: Passage, take: Take | null, work: "making" | "waiting" | null, checking: boolean): { text: string; alert?: boolean } {
  if (work) return { text: work === "making" ? "Generating" : "Waiting" };
  if (!take) return { text: "No audio yet" };
  if (needsAudio(passage, take)) return { text: "Changed since this take" };
  if (take.heard?.missing.length) return { text: `Not heard clearly: ${take.heard.missing.join(", ")}`, alert: true };
  if (take.guessed.length && !take.heard) return { text: `Guessed how to say: ${take.guessed.join(", ")}`, alert: true };
  return { text: take.heard ? "Checked" : checking ? "Checking" : "Ready" };
}

export function PassageRow({ passage, take, voice, selected, compact, checking, work, onSelect, onText, onPaste, onSplit, onRemove, onMove, onPlay }: {
  passage: Passage; take: Take | null; voice: Voice | undefined; selected: boolean; compact: boolean; checking: boolean; work: "making" | "waiting" | null;
  onSelect: () => void; onText: (text: string) => void; onPaste: (text: string) => void; onSplit: (before: string, after: string) => void;
  onRemove: () => void; onMove: (by: number) => void; onPlay: () => void;
}) {
  const player = usePlayer();
  const playing = player.key === passage.id;
  const state = stateOf(passage, take, work, checking);

  function keys(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    const { selectionStart: from, selectionEnd: to, value } = e.currentTarget;
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onSplit(value.slice(0, from).trimEnd(), value.slice(to).trimStart());
    } else if (e.key === "Backspace" && !value) {
      e.preventDefault();
      onRemove();
    }
  }

  return (
    <li className={`rounded-lg px-3 py-3 has-[textarea:focus]:ring-2 has-[textarea:focus]:ring-lapis-700 ${selected ? "bg-white ring-1 ring-lapis-300" : ""}`} onFocus={onSelect}>
      <div className="flex min-h-9 flex-wrap items-center gap-x-3">
        <Button look="icon" disabled={!take} onClick={playing ? toggle : onPlay} aria-label={playing && player.playing ? "Pause" : "Play from here"}>
          <Icon name={playing && player.playing ? "pause" : "play"} />
        </Button>
        <span className="font-semibold">{voice?.name ?? "Deleted voice"}</span>
        {take && <span className="text-muted tabular-nums">{clock(take.seconds)}</span>}
        <span role="status" className={`order-last basis-full sm:order-none sm:min-w-0 sm:flex-1 sm:basis-0 ${state.alert ? "font-semibold text-rubric-deep" : "text-muted"}`}>{state.text}</span>
        {selected && (
          <span className="ml-auto flex shrink-0">
            <Button look="icon" onClick={() => onMove(-1)} aria-label="Move passage up"><Icon name="up" /></Button>
            <Button look="icon" onClick={() => onMove(1)} aria-label="Move passage down"><Icon name="down" /></Button>
            <Button look="icon" onClick={onRemove} aria-label="Delete passage"><Icon name="trash" /></Button>
          </span>
        )}
      </div>
      {!compact && <Staff playKey={passage.id} takeId={take?.id ?? null} contour={take?.contour ?? []} seconds={take?.seconds ?? 0} stale={needsAudio(passage, take)} />}
      <textarea id={`text-${passage.id}`} value={passage.text} rows={1} maxLength={600} aria-label="Passage text" placeholder="Write or paste your script"
        onChange={(e) => onText(e.target.value)} onKeyDown={keys}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text/plain");
          if (text.length > LONG_PASTE || text.trim().includes("\n")) { e.preventDefault(); onPaste(text); }
        }}
        className="mt-1 block field-sizing-content w-full resize-none rounded-sm bg-transparent font-script text-xl leading-relaxed outline-none placeholder:text-muted" />
    </li>
  );
}
