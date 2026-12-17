"use client";
import { press } from "@/lib/motion";

const PATHS = {
  play: "M7 5v14l11-7z", pause: "M8 5v14M16 5v14", plus: "M12 5v14M5 12h14", trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  up: "M6 15l6-6 6 6", down: "M6 9l6 6 6-6", stop: "M7 7h10v10H7z",
};

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill={name === "play" || name === "stop" ? "currentColor" : "none"} stroke="currentColor"
      strokeWidth="2" strokeLinecap="square" aria-hidden="true"><path d={PATHS[name]} /></svg>
  );
}

const LOOKS = {
  primary: "bg-rubric text-white hover:bg-rubric-deep px-4 py-2 font-semibold disabled:bg-lapis-200 disabled:text-muted",
  plain: "bg-white text-lapis-900 ring-1 ring-inset ring-lapis-300 enabled:hover:bg-lapis-100 px-3.5 py-2",
  quiet: "text-lapis-700 enabled:hover:bg-lapis-200 px-2.5 py-1.5",
  icon: "grid size-9 place-items-center text-lapis-700 enabled:hover:bg-lapis-200",
};

export function Button({ look = "plain", className = "", ...props }: React.ComponentProps<"button"> & { look?: keyof typeof LOOKS }) {
  return <button type="button" {...press} {...props} className={`rounded-md ${look === "primary" ? "" : "disabled:opacity-50"} ${LOOKS[look]} ${className}`} />;
}

export const field = "w-full rounded-md bg-white px-3 py-2 ring-1 ring-inset ring-lapis-300 placeholder:text-muted";

export function Problem({ children }: { children: React.ReactNode }) {
  return children ? <p role="alert" className="rounded-md bg-white px-3 py-2 text-rubric-deep ring-1 ring-inset ring-rubric">{children}</p> : null;
}

export function Slider({ value, min, max, ...props }: Omit<React.ComponentProps<"input">, "value" | "min" | "max"> & { value: number; min: number; max: number }) {
  const fill = { "--fill": `${(100 * (value - min)) / (max - min)}%` } as React.CSSProperties;
  return <input type="range" value={value} min={min} max={max} style={fill} {...props} />;
}
