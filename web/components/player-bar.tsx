"use client";
import { useEffect, useRef } from "react";
import { clock } from "@/lib/api";
import { position, seek, stop, toggle, usePlayer } from "@/lib/player";
import { Icon } from "./ui";

export function PlayerBar() {
  const { key, label, seconds, playing, live, error } = usePlayer();
  const time = useRef<HTMLSpanElement>(null);
  const slider = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!key) return;
    let frame = 0;
    const tick = () => {
      if (time.current) time.current.textContent = clock(position());
      if (slider.current) {
        slider.current.value = String(position());
        slider.current.style.setProperty("--fill", `${(100 * position()) / Number(slider.current.max)}%`);
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [key]);

  const round = "grid size-10 shrink-0 place-items-center rounded-full";
  return (
    <section aria-label="Player" className="on-lapis flex min-h-16 items-center gap-4 bg-lapis-900 px-4 py-2 text-white md:col-span-2 md:px-6">
      {key ? (
        <>
          <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"} className={`${round} bg-white text-lapis-900`}>
            <Icon name={playing ? "pause" : "play"} />
          </button>
          <span className="min-w-0 max-w-64 truncate">{label}</span>
          <span ref={time} className="tabular-nums">0:00</span>
          {seconds ? (
            <input ref={slider} type="range" aria-label="Position" min={0} max={seconds} step={0.05} defaultValue={0} disabled={live}
              onChange={(e) => seek(Number(e.target.value))} className="min-w-0 flex-1" />
          ) : <span className="flex-1 text-lapis-200">{live ? "Playing as it is made" : ""}</span>}
          {seconds ? <span className="tabular-nums">{clock(seconds)}</span> : null}
          <button type="button" onClick={stop} aria-label="Stop" className={`${round} hover:bg-lapis-700`}><Icon name="stop" /></button>
        </>
      ) : <p role={error ? "alert" : undefined} className="text-lapis-200">{error ?? "Nothing playing"}</p>}
    </section>
  );
}
