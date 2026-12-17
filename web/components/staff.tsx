"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { animate } from "animejs";
import { calm } from "@/lib/motion";
import { position, usePlayer } from "@/lib/player";
import { NOTE_SECONDS, toNotes, toRows } from "@/lib/sound";

const PITCH = 11; // pixels per note, the same for every passage so lengths compare
const NOTE = 8;
const HEIGHT = 48;
const LINES = [9, 19, 29, 39];
const toY = (step: number) => 24 - step * 5;

/** The pitch of a take, drawn as square notes on four-line staffs that wrap like written music. Notes turn red as they play. */
export function Staff({ playKey, takeId, contour, seconds, stale }: {
  playKey: string; takeId: string | null; contour: (number | null)[]; seconds: number; stale: boolean;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const shownTake = useRef(takeId);
  const [width, setWidth] = useState(720);
  const active = usePlayer().key === playKey;
  const perRow = Math.max(1, Math.floor(width / PITCH));
  const total = Math.ceil(seconds / NOTE_SECONDS);
  const rows = useMemo(() => toRows(toNotes(contour), perRow, total), [contour, perRow, total]);

  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (shownTake.current === takeId) return;
    shownTake.current = takeId;
    if (!takeId || calm()) return;
    const reveal = animate(box.current!.querySelectorAll("[data-reveal]"), { width: { from: 0 }, duration: 400, ease: "outQuart" });
    return () => { reveal.revert(); };
  }, [takeId]);

  useEffect(() => {
    const bars = box.current?.querySelectorAll("[data-played]");
    if (!active || !bars) return;
    let frame = 0;
    const tick = () => {
      const reached = (position() / NOTE_SECONDS) * PITCH;
      bars.forEach((bar, row) => bar.setAttribute("width", String(Math.min(width, Math.max(0, reached - row * perRow * PITCH)))));
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(frame); bars.forEach((bar) => bar.setAttribute("width", "0")); };
  }, [active, perRow, width, rows]);

  return (
    <div ref={box} aria-hidden="true">
      {rows.map((notes, row) => {
        const marks = notes.map((n, i) => {
          const before = notes[i - 1];
          return (
            <g key={n.column}>
              {before?.column === n.column - 1 && before.step !== n.step
                && <line x1={n.column * PITCH + 0.5} x2={n.column * PITCH + 0.5} y1={toY(before.step)} y2={toY(n.step)} stroke="currentColor" />}
              <rect x={n.column * PITCH} y={toY(n.step) - NOTE / 2} width={NOTE} height={NOTE} />
            </g>
          );
        });
        return (
          <svg key={row} width="100%" height={HEIGHT} className="block">
            <clipPath id={`${id}d${row}`}><rect data-reveal width={width} height={HEIGHT} /></clipPath>
            <clipPath id={`${id}p${row}`}><rect data-played width="0" height={HEIGHT} /></clipPath>
            {LINES.map((y) => <line key={y} x2="100%" y1={y} y2={y} className="stroke-rubric" strokeOpacity={takeId ? 0.55 : 0.3} />)}
            <g clipPath={`url(#${id}d${row})`}>
              <g className="fill-current text-ink" opacity={stale ? 0.45 : 1}>{marks}</g>
              <g className="fill-current text-rubric" clipPath={`url(#${id}p${row})`}>{marks}</g>
            </g>
            {stale && takeId && <line x2={Math.min(perRow, total - row * perRow) * PITCH} y1="24" y2="24" className="stroke-ink" strokeWidth="2" />}
          </svg>
        );
      })}
    </div>
  );
}
