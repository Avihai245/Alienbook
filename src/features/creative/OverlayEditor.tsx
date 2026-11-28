"use client";
import { useMemo, useRef, useState } from "react";
import { Plus, Trash2, Type, Smile } from "lucide-react";
import { STICKER_PACKS, mineFor } from "./stickers";
import { SWATCHES, TEXT_STYLES, newSticker, newText, textCss, type Overlay, type TextOverlay } from "./overlays";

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

/** Panel: add/edit text lines and pick stickers (design's Beam Studio "Text" tab plus the sticker packs). */
export function OverlayEditor({ overlays, selected, onSelect, setOverlays, species }: {
  overlays: Overlay[]; selected: string | null; onSelect: (id: string | null) => void; setOverlays: (fn: (o: Overlay[]) => Overlay[]) => void; species?: string | null;
}) {
  const packs = useMemo(() => [mineFor(species), ...STICKER_PACKS], [species]);
  const [pack, setPack] = useState(packs[0].id);
  const sel = overlays.find((o) => o.id === selected) ?? null;
  const up = (id: string, patch: Partial<Overlay>) => setOverlays((os) => os.map((o) => (o.id === id ? ({ ...o, ...patch } as Overlay) : o)));
  const del = (id: string) => { setOverlays((os) => os.filter((o) => o.id !== id)); if (selected === id) onSelect(null); };
  const texts = overlays.filter((o): o is TextOverlay => o.kind === "text");
  const current = packs.find((p) => p.id === pack) ?? packs[0];

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ab-text"><Type className="h-4 w-4" strokeWidth={2} />Text</p>
          <button type="button" onClick={() => { const t = newText(); setOverlays((os) => [...os, t]); onSelect(t.id); }} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ab-line2 px-4 text-[13px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Plus className="h-4 w-4" strokeWidth={2} />Add text</button>
        </div>
        <p className="mt-1 text-[12px] text-ab-muted">Select a layer, then drag it on the preview to place it.</p>
        <div className="mt-2 space-y-2">
          {texts.map((t) => (
            <div key={t.id} className={`flex items-center gap-2 rounded-xl border p-2 ${selected === t.id ? "border-ab-accent bg-ab-accent/5" : "border-ab-line"}`}>
              <input aria-label="Text" value={t.text} onFocus={() => onSelect(t.id)} onChange={(e) => up(t.id, { text: e.target.value.slice(0, 120) })} className="h-9 min-w-0 flex-1 bg-transparent text-[15px] text-ab-text outline-none" />
              <button type="button" onClick={() => del(t.id)} aria-label="Delete text" className="text-ab-muted hover:text-ab-danger"><Trash2 className="h-4 w-4" strokeWidth={2} /></button>
            </div>
          ))}
        </div>
      </div>

      {sel ? (
        <div className="space-y-3 rounded-xl border border-ab-line p-3">
          <label className="block">
            <span className="flex justify-between text-[13px] font-semibold text-ab-text"><span>Size</span><span className="tabular-nums text-ab-muted">{Math.round(sel.size * 100)}%</span></span>
            <input type="range" min={sel.kind === "text" ? 0.03 : 0.08} max={sel.kind === "text" ? 0.2 : 0.7} step={0.005} value={sel.size} onChange={(e) => up(sel.id, { size: +e.target.value })} className="mt-1 w-full accent-[var(--ab-accent)]" />
          </label>
          {sel.kind === "text" ? (
            <>
              <div className="flex flex-wrap gap-2">{SWATCHES.map((c) => <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={sel.color === c} onClick={() => up(sel.id, { color: c })} className={`h-8 w-8 rounded-full border-2 ${sel.color === c ? "border-ab-accent" : "border-ab-line2"}`} style={{ background: c }} />)}</div>
              <div className="flex flex-wrap gap-2">{TEXT_STYLES.map(([k, l]) => <button key={k} type="button" aria-pressed={sel.style === k} onClick={() => up(sel.id, { style: k })} className={chip(sel.style === k)}>{l}</button>)}</div>
            </>
          ) : (
            <button type="button" onClick={() => del(sel.id)} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ab-muted hover:text-ab-danger"><Trash2 className="h-4 w-4" strokeWidth={2} />Remove sticker</button>
          )}
        </div>
      ) : null}

      <div>
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ab-text"><Smile className="h-4 w-4" strokeWidth={2} />Stickers</p>
        <div className="ab-noscroll mt-2 flex gap-2 overflow-x-auto pb-1">
          {packs.map((p) => <button key={p.id} type="button" aria-pressed={pack === p.id} onClick={() => setPack(p.id)} className={chip(pack === p.id)}>{p.name}</button>)}
        </div>
        <div className="mt-2 grid grid-cols-5 gap-1.5 sm:grid-cols-6">
          {current.items.map((s) => (
            <button key={s.id} type="button" title={s.name} aria-label={`Add sticker ${s.name}`} onClick={() => { const o = newSticker(s); setOverlays((os) => [...os, o]); onSelect(o.id); }}
              className="aspect-square rounded-xl border border-ab-line bg-ab-surf p-1 transition-transform hover:scale-105 hover:border-ab-line2">
              <img src={s.url} alt="" className="h-full w-full" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
