"use client";
// Rings spreading over the water of the opening picture, from the light the figure holds: the louder the sound, the
// brighter they are. `cover` says where that point is in the picture, which is fitted like object-fit: cover.
import { useRef } from "react";
import { useCanvasLoop } from "@/features/brand/useCanvasLoop";

export type Cover = { w: number; h: number; x: number; y: number; pos: number };
export function Ripples({ level, playing, cover, color = "#dff6ff", className = "" }: { level: () => number; playing: boolean; cover: Cover; color?: string; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null), rings = useRef<{ at: number; loud: number }[]>([]), next = useRef(0);
  useCanvasLoop(cv, (c, w, h, t, still) => {
    const z = Math.max(w / cover.w, h / cover.h), cx = cover.x * cover.w * z - (cover.w * z - w) * cover.pos, cy = cover.y * cover.h * z - (cover.h * z - h) / 2;
    const loud = Math.min(1, playing ? level() : 0.25), R = cover.w * z * 0.42, LIFE = 11;
    if (still) rings.current = [0.12, 0.3, 0.5].map((k) => ({ at: t - k * LIFE, loud: 0.3 }));
    else if (t >= next.current) { rings.current.push({ at: t, loud }); next.current = t + (playing ? 1.3 - loud * 0.5 : 2.6); }
    rings.current = rings.current.filter((r) => t - r.at < LIFE);
    c.strokeStyle = color; c.lineWidth = 1.1;
    for (const r of rings.current) {
      const p = (t - r.at) / LIFE, a = Math.sin(Math.PI * p) * (0.08 + 0.42 * r.loud); if (a <= 0) continue;
      for (const [k, s] of [[1, 1], [0.955, 0.4]] as const) { c.globalAlpha = a * s; c.beginPath(); c.ellipse(cx, cy, R * p * k, R * p * k * 0.17, 0, 0, 7); c.stroke(); }
    }
    c.globalAlpha = 1;
  }, playing);
  return <canvas ref={cv} aria-hidden className={`pointer-events-none block h-full w-full ${className}`} />;
}
