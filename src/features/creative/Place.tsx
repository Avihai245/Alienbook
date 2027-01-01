"use client";
// The place a sound belongs to, filling its box. While the sound plays the picture breathes with it: it comes a little
// closer and brighter as the sound swells. Still under reduced motion.
import { useEffect, useRef } from "react";
import { reducedMotion } from "@/features/brand/useCanvasLoop";
import { soundPlace } from "./SoundArt";
import { trackArt, type Track } from "./sound-engine";

export function Place({ track, playing, level, className = "" }: { track: Track; playing: boolean; level: () => number; className?: string }) {
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = img.current; if (!el || !playing || reducedMotion()) return;
    let raf = 0, v = 0; const t0 = performance.now();
    const f = (now: number) => { raf = requestAnimationFrame(f); v += (Math.min(1, level()) - v) * 0.04; const t = (now - t0) / 1000; el.style.transform = `scale(${1.04 + 0.03 * (1 - Math.cos(t * 0.12)) + v * 0.05})`; el.style.filter = `brightness(${0.94 + v * 0.3})`; };
    raf = requestAnimationFrame(f); return () => { cancelAnimationFrame(raf); el.style.transform = ""; el.style.filter = ""; };
  }, [playing, level, track.id]);
  return <span aria-hidden className={`block overflow-hidden ${className}`} style={{ background: trackArt(track) }}><img ref={img} key={track.id} src={soundPlace(track.id)} alt="" draggable={false} className="ab-fade h-full w-full object-cover will-change-transform" /></span>;
}
