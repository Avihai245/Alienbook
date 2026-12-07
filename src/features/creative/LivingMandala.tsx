"use client";
// The visual to watch while a session plays: a slowly turning flower-of-life mandala that breathes at six breaths
// a minute and swells with the sound level, with a gentle "breathe in / breathe out" cue. Still when the viewer
// prefers reduced motion.
import { useEffect, useRef, useState } from "react";

export function LivingMandala({ color, level, playing, className = "" }: { color: string; level: () => number; playing: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"in" | "out">("in");
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last: "in" | "out" = "in";
    const draw = () => {
      const r = el.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
      if (el.width !== W || el.height !== H) { el.width = W; el.height = H; }
      const x = el.getContext("2d"); if (!x) return;
      const t = performance.now() / 1000, cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.42;
      const breath = (1 - Math.cos((t / 10) * Math.PI * 2)) / 2; // 10 s cycle: 5 in, 5 out
      const now: "in" | "out" = (t % 10) < 5 ? "in" : "out";
      if (now !== last) { last = now; setPhase(now); }
      const lvl = playing ? level() : 0.2;
      const s = 0.72 + breath * 0.2 + lvl * 0.04;
      x.clearRect(0, 0, W, H);
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, R * 1.25);
      g.addColorStop(0, color); g.addColorStop(0.35, "rgba(255,255,255,0.05)"); g.addColorStop(1, "rgba(0,0,0,0)");
      x.globalAlpha = 0.28 + breath * 0.22; x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * 1.25, 0, Math.PI * 2); x.fill();
      x.lineWidth = Math.max(1, dpr); x.strokeStyle = color;
      for (let ring = 0; ring < 3; ring++) {
        const n = 6 * (ring + 1), rr = R * s * (ring + 1) / 3 * 0.5, rot = t * (0.05 + ring * 0.02) * (ring % 2 ? -1 : 1);
        x.globalAlpha = 0.55 - ring * 0.13;
        for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; x.beginPath(); x.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, R * s * 0.26, 0, Math.PI * 2); x.stroke(); }
      }
      x.globalAlpha = 0.9; x.beginPath(); x.arc(cx, cy, R * s * 0.26, 0, Math.PI * 2); x.stroke();
      x.globalAlpha = 0.35; x.beginPath(); x.arc(cx, cy, R * s * 1.02, 0, Math.PI * 2); x.stroke();
      for (let i = 0; i < 24; i++) { // slow orbiting motes
        const a = t * 0.08 + i * 0.262, d = R * (0.6 + 0.5 * Math.sin(t * 0.13 + i * 1.7) ** 2);
        x.globalAlpha = 0.25 + 0.25 * Math.sin(t + i); x.fillStyle = "#fff"; x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, dpr * 1.1, 0, Math.PI * 2); x.fill();
      }
      x.globalAlpha = 1;
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [color, level, playing]);
  return (
    <div className={`relative overflow-hidden rounded-2xl bg-black/40 ${className}`}>
      <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />
      <p aria-live="off" className="absolute inset-x-0 bottom-4 text-center text-[13px] font-bold uppercase tracking-[0.3em] text-white/70 transition-opacity duration-1000">{phase === "in" ? "Breathe in" : "Breathe out"}</p>
    </div>
  );
}
