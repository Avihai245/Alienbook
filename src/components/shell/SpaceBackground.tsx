"use client";
import { useEffect, useRef } from "react";

// Port of the <ab-space> canvas from freq-field.js: drifting stars, soft nebula glows and an
// occasional shooting star. Honors prefers-reduced-motion and pauses when the tab is hidden.
export function SpaceBackground() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext("2d"); if (!ctx) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, dpr = 1, raf = 0, last = 0, mx = 0, my = 0;
    type Star = { x: number; y: number; z: number; tw: number; hue: number };
    let stars: Star[] = [];
    let shoot: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
    const init = () => {
      dpr = Math.min(2, devicePixelRatio || 1); W = cv.width = Math.round(innerWidth * dpr); H = cv.height = Math.round(innerHeight * dpr);
      const n = Math.round((innerWidth * innerHeight) / 5200);
      stars = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, z: Math.random(), tw: Math.random() * 6.28, hue: Math.random() < 0.12 ? (Math.random() < 0.5 ? 72 : 205) : 0 }));
    };
    const mm = (e: MouseEvent) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; };
    init(); addEventListener("resize", init); addEventListener("mousemove", mm, { passive: true });
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < 33) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; if (document.hidden) return;
      ctx.clearRect(0, 0, W, H);
      const LT = document.documentElement.getAttribute("data-theme") === "light";
      const glow = (x: number, y: number, r: number, c0: string, c1: string) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
      glow(W * 0.82, H * 0.08, Math.max(W, H) * 0.6, LT ? "rgba(255,214,120,0.30)" : "rgba(211,248,43,0.075)", LT ? "rgba(255,214,120,0)" : "rgba(211,248,43,0)");
      glow(W * 0.1, H * 0.95, Math.max(W, H) * 0.55, LT ? "rgba(190,170,255,0.26)" : "rgba(90,110,255,0.08)", LT ? "rgba(190,170,255,0)" : "rgba(90,110,255,0)");
      glow(W * 0.5, H * 0.5, Math.max(W, H) * 0.7, "rgba(156,123,255,0.035)", "rgba(156,123,255,0)");
      for (const s of stars) {
        if (!reduce) { s.y -= (3 + s.z * 14) * dt * dpr; if (s.y < -2) { s.y = H + 2; s.x = Math.random() * W; } s.tw += dt * (0.6 + s.z * 1.6); }
        const px = s.x + mx * 22 * s.z * dpr, py = s.y + my * 22 * s.z * dpr;
        const a = 0.18 + s.z * 0.55 * (0.65 + 0.35 * Math.sin(s.tw)), r = (0.4 + s.z * 1.15) * dpr;
        ctx.fillStyle = LT ? `hsla(${s.hue ? 44 : 38},75%,58%,${a * 0.9})` : s.hue ? `hsla(${s.hue},90%,70%,${a})` : `rgba(255,255,255,${a})`;
        ctx.beginPath(); ctx.arc(px, py, r, 0, 6.283); ctx.fill();
      }
      if (!reduce) {
        if (!shoot && Math.random() < 0.004) shoot = { x: Math.random() * W * 0.8 + W * 0.2, y: Math.random() * H * 0.4, vx: -(520 + Math.random() * 380) * dpr, vy: (260 + Math.random() * 180) * dpr, life: 1 };
        if (shoot) {
          const s = shoot; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt * 1.1; const L = 0.12;
          const gr = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * L, s.y - s.vy * L);
          gr.addColorStop(0, (LT ? "rgba(214,170,70," : "rgba(255,255,255,") + Math.max(0, s.life) + ")"); gr.addColorStop(1, LT ? "rgba(214,170,70,0)" : "rgba(255,255,255,0)");
          ctx.strokeStyle = gr; ctx.lineWidth = 1.6 * dpr; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * L, s.y - s.vy * L); ctx.stroke();
          if (s.life <= 0) shoot = null;
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", init); removeEventListener("mousemove", mm); };
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-0 h-full w-full" />;
}
