"use client";
import { useEffect, useRef } from "react";

// The quiet sky behind the app: a still field of stars and two faint glows, drawn once and redrawn only on resize
// or a theme change. No drift, no shooting stars, no mouse parallax: the content columns sit on a solid
// background, and the sky stays in the margins where it frames the product instead of moving behind the text.
export function SpaceBackground() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext("2d"); if (!ctx) return;
    // Seeded so the sky does not reshuffle on every resize.
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const draw = () => {
      seed = 7;
      const dpr = Math.min(2, devicePixelRatio || 1);
      const W = (cv.width = Math.round(innerWidth * dpr)), H = (cv.height = Math.round(innerHeight * dpr));
      const LT = document.documentElement.getAttribute("data-theme") === "light";
      ctx.clearRect(0, 0, W, H);
      const glow = (x: number, y: number, r: number, c0: string, c1: string) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
      glow(W * 0.85, H * 0.05, Math.max(W, H) * 0.55, LT ? "rgba(255,214,120,0.22)" : "rgba(211,248,43,0.05)", LT ? "rgba(255,214,120,0)" : "rgba(211,248,43,0)");
      glow(W * 0.08, H * 0.95, Math.max(W, H) * 0.5, LT ? "rgba(190,170,255,0.18)" : "rgba(90,110,255,0.06)", LT ? "rgba(190,170,255,0)" : "rgba(90,110,255,0)");
      const n = Math.round((innerWidth * innerHeight) / 11000);
      for (let i = 0; i < n; i++) {
        const z = rnd(), a = 0.12 + z * 0.45, r = (0.35 + z * 0.9) * dpr;
        ctx.fillStyle = LT ? `hsla(38,70%,55%,${a * 0.8})` : `rgba(255,255,255,${a})`;
        ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, r, 0, 6.283); ctx.fill();
      }
    };
    draw();
    addEventListener("resize", draw);
    const mo = new MutationObserver(draw);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => { removeEventListener("resize", draw); mo.disconnect(); };
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-0 h-full w-full" />;
}
