"use client";
import { useMemo, useState } from "react";
import { Plus, Trash2, Type, Smile } from "lucide-react";
import { STICKER_PACKS, mineFor } from "./stickers";
import { SWATCHES, TEXT_STYLES, newSticker, newText, type Overlay, type TextOverlay } from "./overlays";
import { chip } from "./OverlayLayer";

/** Up to this many text lines + stickers per creation: every layer is drawn on every preview frame. */
export const MAX_LAYERS = 20;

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
  const full = overlays.length >= MAX_LAYERS;

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ab-text"><Type className="h-4 w-4" strokeWidth={2} />Text</p>
          <button type="button" disabled={full} onClick={() => { if (full) return; const t = newText(); setOverlays((os) => (os.length >= MAX_LAYERS ? os : [...os, t])); onSelect(t.id); }} className="disabled:opacity-50 inline-flex h-9 items-center gap-1.5 rounded-full border border-ab-line2 px-4 text-[13px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Plus className="h-4 w-4" strokeWidth={2} />Add text</button>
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
        {full ? <p role="status" className="mt-1 text-[12px] text-ab-muted">You can use up to {MAX_LAYERS} stickers and text lines. Remove one to add another.</p> : null}
        <div className="ab-noscroll mt-2 flex gap-2 overflow-x-auto pb-1">
          {packs.map((p) => <button key={p.id} type="button" aria-pressed={pack === p.id} onClick={() => setPack(p.id)} className={chip(pack === p.id)}>{p.name}</button>)}
        </div>
        <div className="mt-2 grid grid-cols-5 gap-1.5 sm:grid-cols-6">
          {current.items.map((s) => (
            <button key={s.id} type="button" title={s.name} aria-label={`Add sticker ${s.name}`} disabled={full} onClick={() => { if (full) return; const o = newSticker(s); setOverlays((os) => (os.length >= MAX_LAYERS ? os : [...os, o])); onSelect(o.id); }}
              className="disabled:cursor-not-allowed disabled:opacity-40 aspect-square rounded-xl border border-ab-line bg-ab-surf p-1 transition-transform hover:scale-105 hover:border-ab-line2">
              <img src={s.url} alt="" className="h-full w-full" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
