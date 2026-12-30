"use client";
// The sky behind the star finder. It drifts until there is a star to go to, then turns and flies to it while a year
// counter runs back to the day the light set out.
import { useEffect, useRef } from "react";
import { useCanvasLoop } from "@/features/brand/useCanvasLoop";
import { drawSky } from "./draw";
import type { Found } from "./star";

const FLY = 4.6, ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

export function StarSky({ found, className = "", onArrive }: { found: Found | null; className?: string; onArrive?: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null), year = useRef<HTMLParagraphElement>(null);
  const cam = useRef({ ra: 84, dec: 8, fov: 100 }), from = useRef({ ra: 84, dec: 8, fov: 100 }), start = useRef<number | null>(null), told = useRef(false);
  const key = found ? found.kind.key + found.date : "";
  useEffect(() => { start.current = null; told.current = false; from.current = { ...cam.current }; }, [key]);
  useCanvasLoop(cv, (c, w, h, t, still) => {
    const cx = w > 900 ? 0.7 : 0.5, cy = w > 900 ? 0.44 : 0.26;
    if (!found) { cam.current = { ra: (84 + t * 0.7) % 360, dec: 8, fov: 100 }; drawSky(c, w, h, { ...cam.current, cx, cy: 0.5 }, t); return; }
    start.current ??= t;
    const u = still ? 1 : Math.min(1, (t - start.current) / FLY), e = ease(u), a = from.current, s = found.star;
    const turn = ((s.ra - a.ra + 540) % 360) - 180;
    cam.current = { ra: a.ra + turn * e, dec: a.dec + (s.dec - a.dec) * e, fov: a.fov + (46 - a.fov) * e + Math.sin(Math.PI * u) * 24 };
    drawSky(c, w, h, { ...cam.current, cx, cy }, t, { ra: s.ra, dec: s.dec, con: s.con, color: "#d3f82b", show: Math.max(0, (u - 0.72) / 0.28), t });
    const y = year.current, now = new Date().getFullYear();
    if (y) { y.textContent = String(Math.round(now + (found.year - now) * e)); y.style.opacity = u >= 1 ? "0" : String(Math.min(1, u * 6)); y.style.top = `${cy * 100}%`; y.style.left = `${cx * 100}%`; }
    if (u >= 0.86 && !told.current) { told.current = true; onArrive?.(); }
  }, key);
  return (
    <div aria-hidden className={`pointer-events-none ${className}`}>
      <canvas ref={cv} className="absolute inset-0 h-full w-full" />
      <p ref={year} className="absolute -translate-x-1/2 -translate-y-1/2 text-[clamp(72px,13vw,190px)] leading-none tabular-nums text-white opacity-0 transition-opacity duration-500" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 300, letterSpacing: "-.05em" }} />
    </div>
  );
}
