"use client";
// The set a being stands on: its own light, haze and dust, and a picture that turns slightly with the pointer so it feels like
// something standing in front of you. It is a photograph on a lit set, not a rotating 3D model.
import { useRef, type PointerEvent, type ReactNode } from "react";
import type { SpeciesKey } from "@/features/species/species";
import { WORLDS } from "./worlds";

const DUST = [[12, 78, 0], [26, 88, 1.6], [38, 70, 3.1], [52, 92, 0.8], [63, 76, 2.4], [74, 86, 4], [86, 72, 1.2], [92, 90, 3.4]];

export function Stage({ species, children, over, className = "", tilt = true }: {
  /** null before a being is chosen: neutral light. */
  species: SpeciesKey | null;
  /** The picture, moved in depth. */
  children: ReactNode;
  /** Text and controls on top, which never move. */
  over?: ReactNode;
  className?: string;
  tilt?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const w = species ? WORLDS[species] : { key: "#7d8a99", rim: "#d3f82b" };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const el = box.current;
    if (!tilt || !el || e.pointerType === "touch" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--ry", `${x * 9}deg`); el.style.setProperty("--rx", `${-y * 6}deg`);
    el.style.setProperty("--lx", `${50 + x * 70}%`); el.style.setProperty("--ly", `${35 + y * 60}%`);
  };
  const rest = () => ["--ry", "--rx", "--lx", "--ly"].forEach((p) => box.current?.style.removeProperty(p));
  return (
    <div ref={box} onPointerMove={move} onPointerLeave={rest} className={`relative isolate overflow-hidden rounded-[28px] bg-[#05070a] [perspective:1100px] ${className}`}
      style={{ boxShadow: `0 24px 80px -24px ${w.key}88, inset 0 0 0 1px ${w.key}40` }}>
      <div className="absolute inset-0 transition-transform duration-300 ease-out will-change-transform" style={{ transform: "rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg)) scale(1.05)" }}>{children}</div>
      <div aria-hidden className="pointer-events-none absolute inset-0 mix-blend-screen transition-[background] duration-700" style={{ background: `radial-gradient(60% 45% at var(--lx,50%) var(--ly,35%), ${w.rim}1f, transparent 70%), radial-gradient(90% 40% at 50% 108%, ${w.key}59, transparent 70%)` }} />
      <div aria-hidden className="pointer-events-none absolute inset-0 motion-reduce:hidden">
        {DUST.map(([x, y, d]) => <span key={x} className="absolute h-1 w-1 rounded-full" style={{ left: `${x}%`, top: `${y}%`, background: w.rim, boxShadow: `0 0 8px 1px ${w.key}`, animation: `ab-dust 7s linear ${d}s infinite`, opacity: 0 }} />)}
      </div>
      {over}
    </div>
  );
}
