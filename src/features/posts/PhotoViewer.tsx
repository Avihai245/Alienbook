"use client";
// A photo at full size: arrows, swipe and Escape. It sits above everything and gives the focus back when it closes.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export function PhotoViewer({ images, start, onClose }: { images: { src: string; alt: string }[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  const box = useRef<HTMLDivElement>(null), x0 = useRef<number | null>(null), close = useRef(onClose);
  close.current = onClose;
  const n = images.length, go = (d: number) => setI((v) => Math.min(n - 1, Math.max(0, v + d)));
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); close.current(); }
      else if (e.key === "ArrowRight") setI((v) => Math.min(n - 1, v + 1));
      else if (e.key === "ArrowLeft") setI((v) => Math.max(0, v - 1));
      else if (e.key === "Tab") {
        const f = [...(box.current?.querySelectorAll<HTMLElement>("button") ?? [])]; if (!f.length) return;
        const at = f.indexOf(document.activeElement as HTMLElement); e.preventDefault(); f[(at + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    };
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("keydown", key, true); document.body.style.overflow = overflow; before?.focus?.({ preventScroll: true }); };
  }, [n]);
  const p = images[i], round = "absolute flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition-colors hover:bg-white/30";
  return createPortal(
    <div ref={box} role="dialog" aria-modal="true" aria-label={n > 1 ? `Photo ${i + 1} of ${n}` : "Photo"} tabIndex={-1} onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}
      onPointerDown={(e) => { x0.current = e.clientX; }} onPointerUp={(e) => { const d = x0.current === null ? 0 : e.clientX - x0.current; x0.current = null; if (Math.abs(d) > 60) go(d < 0 ? 1 : -1); }}
      className="ab-fade fixed inset-0 z-[95] flex touch-pan-y flex-col items-center justify-center bg-black/95 p-2 outline-none sm:p-10">
      <img key={p.src} src={p.src} alt={p.alt || "Photo, no description"} draggable={false} className="ab-zoom max-h-full max-w-full rounded-xl object-contain" />
      {p.alt ? <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-6 pb-6 pt-12 text-center text-[15px] text-white">{p.alt}</p> : null}
      <button onClick={onClose} aria-label="Close" className={`${round} right-3 top-3`}><X className="h-6 w-6" /></button>
      {i > 0 ? <button onClick={() => go(-1)} aria-label="Previous photo" className={`${round} left-3 top-1/2 -translate-y-1/2`}><ChevronLeft className="h-7 w-7" /></button> : null}
      {i < n - 1 ? <button onClick={() => go(1)} aria-label="Next photo" className={`${round} right-3 top-1/2 -translate-y-1/2`}><ChevronRight className="h-7 w-7" /></button> : null}
    </div>, document.body);
}
