"use client";
// Shared by Post Studio, Being Studio and Beam Studio. Kept apart from OverlayEditor (text + sticker
// packs), which those screens load on demand, so the sticker art stays out of their route bundles.
import dynamic from "next/dynamic";
import { useRef } from "react";
import { Spinner } from "@/components/ui/Spinner";
import { textCss, type Overlay } from "./overlays";

export const chip = (on: boolean) =>
  "h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold transition-colors " + (on ? "border-ab-accent bg-ab-accent/15 text-ab-ink" : "border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]");

/**
 * Positioned DOM preview of overlays inside a `@container` box. Selecting an overlay and dragging moves
 * it (pointer events, works with touch). Arrow keys nudge the selected overlay for keyboard users.
 */
export function OverlayLayer({ overlays, selected, onSelect, onChange }: {
  overlays: Overlay[]; selected: string | null; onSelect: (id: string | null) => void; onChange: (id: string, patch: Partial<Overlay>) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const move = (e: React.PointerEvent) => {
    const d = drag.current, b = box.current?.getBoundingClientRect();
    if (!d || !b) return;
    const x = Math.min(0.97, Math.max(0.03, (e.clientX - b.left) / b.width - d.dx));
    const y = Math.min(0.97, Math.max(0.03, (e.clientY - b.top) / b.height - d.dy));
    onChange(d.id, { x, y });
  };
  return (
    <div ref={box} className="absolute inset-0 touch-none" onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}
      onPointerDown={(e) => { if (e.target === e.currentTarget) onSelect(null); }}>
      {overlays.map((o) => {
        const on = selected === o.id;
        const style: React.CSSProperties = { left: `${o.x * 100}%`, top: `${o.y * 100}%`, transform: "translate(-50%, -50%)" };
        return (
          <button key={o.id} type="button" aria-label={o.kind === "text" ? `Text: ${o.text}` : `Sticker: ${o.name}`} aria-pressed={on}
            className={`absolute cursor-move select-none rounded-md outline-offset-2 ${on ? "outline-2 outline-dashed outline-ab-accent" : "outline-none"}`}
            style={o.kind === "text" ? { ...style, maxWidth: "84%" } : { ...style, width: `${o.size * 100}%` }}
            onPointerDown={(e) => {
              e.stopPropagation(); onSelect(o.id);
              const b = box.current?.getBoundingClientRect(); if (!b) return;
              drag.current = { id: o.id, dx: (e.clientX - b.left) / b.width - o.x, dy: (e.clientY - b.top) / b.height - o.y };
              (e.currentTarget.parentElement as HTMLElement).setPointerCapture?.(e.pointerId);
            }}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 0.05 : 0.01;
              const k: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
              if (k[e.key]) { e.preventDefault(); onChange(o.id, { x: Math.min(0.97, Math.max(0.03, o.x + k[e.key][0])), y: Math.min(0.97, Math.max(0.03, o.y + k[e.key][1])) }); }
            }}>
            {o.kind === "text" ? <span className="block" style={textCss(o)}>{o.text}</span> : <img src={o.url} alt="" draggable={false} className="block h-auto w-full" />}
          </button>
        );
      })}
    </div>
  );
}

/** The text + sticker panel (OverlayEditor), fetched the first time it is shown: the sticker packs are generated SVG art. */
export const LazyOverlayEditor = dynamic(() => import("./OverlayEditor").then((m) => m.OverlayEditor), {
  ssr: false,
  loading: () => <div className="flex justify-center py-8"><Spinner size={5} label="Loading text and stickers" /></div>,
});
