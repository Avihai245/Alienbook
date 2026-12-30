"use client";
import { useEffect, useRef, type RefObject } from "react";

export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Drives a 2D canvas: sized to its box, at most 2x density, and running only while it is on screen in a visible tab.
 *  With reduced motion it draws one settled frame, and again whenever `redraw` changes. t is seconds since it was first
 *  seen; `still` tells the drawing to show its final state. */
export function useCanvasLoop(ref: RefObject<HTMLCanvasElement | null>, draw: (c: CanvasRenderingContext2D, w: number, h: number, t: number, still: boolean) => void, redraw?: unknown) {
  const fn = useRef(draw);
  fn.current = draw;
  const paint = useRef<() => void>(() => {});
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const still = reducedMotion();
    let raf = 0, seen = false, elapsed = 0, last = 0, w = 0, h = 0;
    const size = () => {
      const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
      w = r.width; h = r.height;
      cv.width = Math.max(1, Math.round(w * d)); cv.height = Math.max(1, Math.round(h * d));
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    const once = () => { ctx.clearRect(0, 0, w, h); fn.current(ctx, w, h, elapsed, still); };
    const tick = (now: number) => {
      elapsed += last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
      once();
      raf = requestAnimationFrame(tick);
    };
    const run = () => {
      cancelAnimationFrame(raf); last = 0;
      if (still) once(); else if (seen && !document.hidden) raf = requestAnimationFrame(tick);
    };
    size(); paint.current = () => { if (still) once(); };
    const ro = new ResizeObserver(() => { size(); once(); });
    ro.observe(cv);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }, { threshold: 0.05 });
    io.observe(cv);
    document.addEventListener("visibilitychange", run);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", run); };
  }, [ref]);
  useEffect(() => { paint.current(); }, [redraw]);
}
