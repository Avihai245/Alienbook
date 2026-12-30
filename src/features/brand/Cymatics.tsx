"use client";
// The figure a tone draws: thousands of grains wander on a round plate and settle where it is still, as sand does on a
// Chladni plate. Each tone has its own figure. In the middle, the Alienbook eye, which opens while the sound plays.
import { useRef } from "react";
import { useCanvasLoop } from "./useCanvasLoop";

export type Figure = { petals: number; rings: number; twist: number };
type Grain = { x: number; y: number };

/** How strongly the plate moves at a point of the unit disc (0 = still, where grains gather). */
export function sway(f: Figure, x: number, y: number) {
  const r = Math.hypot(x, y), a = Math.atan2(y, x);
  return Math.cos(f.petals * a) * Math.sin(f.rings * Math.PI * r) + 0.75 * Math.cos(f.twist * Math.PI * r);
}

export function Cymatics({ figure, color, playing, level, className = "" }: { figure: Figure; color: string; playing: boolean; level: () => number; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null), grains = useRef<Grain[]>([]), open = useRef(0);
  const step = (loud: number) => {
    const e = 0.004;
    for (const g of grains.current) {
      const v = sway(figure, g.x, g.y), gx = (sway(figure, g.x + e, g.y) - v) / e, gy = (sway(figure, g.x, g.y + e) - v) / e;
      const pull = (0.12 * v) / (gx * gx + gy * gy + 6), jump = 0.013 + Math.abs(v) * 0.03 * loud;
      g.x -= gx * pull; g.y -= gy * pull;
      g.x += (Math.random() - 0.5) * jump; g.y += (Math.random() - 0.5) * jump;
      const r = Math.hypot(g.x, g.y);
      if (r > 1 || r < 0.2) { const a = Math.random() * Math.PI * 2, n = 0.24 + Math.random() * 0.74; g.x = Math.cos(a) * n; g.y = Math.sin(a) * n; }
    }
  };
  useCanvasLoop(cv, (c, w, h, t, still) => {
    const R = Math.min(w, h) * 0.47, loud = playing ? 0.5 + level() : 0.35;
    if (!grains.current.length) {
      grains.current = Array.from({ length: w < 420 ? 2400 : 4200 }, (_, i) => { const a = i * 2.39996, n = 0.22 + 0.77 * Math.sqrt(Math.random()); return { x: Math.cos(a) * n, y: Math.sin(a) * n }; });
    }
    if (still) for (let i = 0; i < 90; i++) step(0.2); else step(loud);
    c.save(); c.translate(w / 2, h / 2);
    const halo = c.createRadialGradient(0, 0, 0, 0, 0, R * 1.05);
    halo.addColorStop(0, color); halo.addColorStop(1, "transparent");
    c.globalAlpha = playing ? 0.12 + 0.1 * Math.min(1, level()) : 0.09; c.fillStyle = halo; c.beginPath(); c.arc(0, 0, R * 1.05, 0, 7); c.fill();
    c.rotate(still ? 0 : t * 0.02);
    c.globalAlpha = playing ? 0.95 : 0.7; c.fillStyle = color;
    const d = w < 420 ? 1.3 : 1.6;
    for (const g of grains.current) c.fillRect(g.x * R, g.y * R, d, d);
    c.restore();
    // The eye: a slit at rest, wide open while the tone plays.
    const want = playing ? 1 : 0.16; open.current = still ? want : open.current + (want - open.current) * 0.05;
    const eh = R * 0.17, ew = eh * 0.56 * open.current * (playing ? 0.92 + 0.12 * level() : 1);
    c.save(); c.translate(w / 2, h / 2); c.shadowColor = "#d3f82b"; c.shadowBlur = playing ? 48 : 16;
    const iris = c.createRadialGradient(0, 0, 0, 0, 0, eh); iris.addColorStop(0, playing ? "#fbffe6" : "#d3f82b"); iris.addColorStop(0.45, "#d3f82b"); iris.addColorStop(1, "#a9d010"); c.fillStyle = iris;
    c.beginPath(); c.moveTo(0, -eh); c.bezierCurveTo(ew * 1.35, -eh * 0.45, ew * 1.35, eh * 0.45, 0, eh); c.bezierCurveTo(-ew * 1.35, eh * 0.45, -ew * 1.35, -eh * 0.45, 0, -eh); c.fill();
    c.restore();
  }, `${figure.petals}-${figure.rings}-${playing}`);
  return <canvas ref={cv} aria-hidden className={`block h-full w-full ${className}`} />;
}
