"use client";
// The real sky behind the page. With no chart it travels along the Sun's path past the zodiac; with one it flies to where
// the Sun really was, with the Moon and planets at their true places.
import { useEffect, useRef } from "react";
import { useCanvasLoop } from "@/features/brand/useCanvasLoop";
import { drawSky, projector, type View } from "@/features/star/draw";
import type { Place } from "./chart";
import { PLANETS, REAL } from "./signs";
import { middle } from "./figure";

const R = Math.PI / 180, E = 23.44 * R;
const onPath = (l: number) => ({ ra: ((Math.atan2(Math.cos(E) * Math.sin(l * R), Math.cos(l * R)) / R) + 360) % 360, dec: Math.asin(Math.sin(E) * Math.sin(l * R)) / R });
const PATH = Array.from({ length: 181 }, (_, i) => onPath(i * 2));
const NAMES = Object.entries(REAL).map(([con, r]) => ({ con, name: r.name, ...middle(con) }));
const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

/** The Sun's path, the names of the constellations it crosses, and the wanderers. Also used in the saved picture. */
export function drawZodiac(c: CanvasRenderingContext2D, w: number, h: number, v: View, places: Place[], real: string | null, show: number, scale = 1) {
  const at = projector(v, w, h);
  c.save(); c.setLineDash([2 * scale, 7 * scale]); c.strokeStyle = "#ffd25e"; c.globalAlpha = 0.5; c.lineWidth = 1.3 * scale; c.beginPath(); let pen = false;
  for (const p of PATH) { const q = at(p.ra, p.dec); if (!q || Math.abs(q[0]) > w * 3 || Math.abs(q[1]) > h * 3) { pen = false; continue; } if (pen) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); pen = true; }
  c.stroke(); c.restore();
  c.textAlign = "center"; c.textBaseline = "middle";
  for (const n of NAMES) { const q = at(n.ra, n.dec); if (!q || q[0] < 0 || q[0] > w || q[1] < 0 || q[1] > h) continue; const own = n.con === real; c.font = `${own ? 700 : 600} ${(own ? 15 : 13) * scale}px Figtree, sans-serif`; c.fillStyle = own ? "#d3f82b" : "#fff"; c.globalAlpha = own ? 0.35 + 0.6 * show : 0.5; c.fillText(n.name, q[0], q[1] + (own ? 78 : 26) * scale); }
  for (const p of places) {
    if (p.key === "Sun") continue;
    const q = at(p.ra, p.dec), o = PLANETS.find((x) => x.key === p.key)!; if (!q || q[0] < 0 || q[0] > w || q[1] < 0 || q[1] > h) continue;
    const r = (p.key === "Moon" ? 8 : p.key === "Jupiter" || p.key === "Venus" ? 5.5 : 4.2) * scale;
    c.globalAlpha = show * 0.22; c.fillStyle = o.color; c.beginPath(); c.arc(q[0], q[1], r * 2.3, 0, 7); c.fill(); c.globalAlpha = show; c.beginPath(); c.arc(q[0], q[1], r, 0, 7); c.fill();
    c.font = `700 ${12.5 * scale}px Figtree, sans-serif`; c.fillText(o.name, q[0], q[1] - r - 11 * scale);
  }
  c.globalAlpha = 1;
}

export function SkyStage({ places, real, redraw, cy = 0.27, className = "", onArrive }: { places: Place[] | null; real: string | null; redraw: string; cy?: number; className?: string; onArrive?: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null), cam = useRef({ ra: 60, dec: 20, fov: 74 }), from = useRef(cam.current), start = useRef<number | null>(null), told = useRef(false);
  useEffect(() => { start.current = null; told.current = false; from.current = { ...cam.current }; }, [redraw]);
  useCanvasLoop(cv, (c, w, h, t, still) => {
    const sun = places?.find((p) => p.key === "Sun");
    if (!places || !sun) { const p = onPath(70 + t * 1.3); cam.current = { ...p, fov: 74 }; const v = { ...cam.current, cx: 0.5, cy }; drawSky(c, w, h, v, t); drawZodiac(c, w, h, v, [], null, 1); return; }
    start.current ??= t;
    const u = still ? 1 : Math.min(1, (t - start.current) / 3.4), e = ease(u), a = from.current, turn = ((sun.ra - a.ra + 540) % 360) - 180;
    cam.current = { ra: a.ra + turn * e, dec: a.dec + (sun.dec - a.dec) * e, fov: a.fov + (58 - a.fov) * e + Math.sin(Math.PI * u) * 22 };
    const v = { ...cam.current, cx: 0.5, cy }, show = Math.max(0, (u - 0.6) / 0.4);
    drawSky(c, w, h, v, t, { ra: sun.ra, dec: sun.dec, con: real ?? "", color: "#ffd25e", show, t }); drawZodiac(c, w, h, v, places, real, show);
    if (u >= 0.8 && !told.current) { told.current = true; onArrive?.(); }
  }, redraw);
  return <canvas ref={cv} aria-hidden className={`pointer-events-none ${className}`} />;
}
