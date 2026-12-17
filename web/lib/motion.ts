import { animate } from "animejs";

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Press feedback for pointers only; keyboard presses stay instant. */
export const press = {
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => { if (!calm()) animate(e.currentTarget, { scale: 0.97, duration: 90, ease: "outQuad" }); },
  onPointerUp: (e: React.PointerEvent<HTMLElement>) => release(e.currentTarget),
  onPointerLeave: (e: React.PointerEvent<HTMLElement>) => release(e.currentTarget),
};

function release(element: HTMLElement) {
  if (!calm()) animate(element, { scale: 1, duration: 140, ease: "outQuart" });
}
