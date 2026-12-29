"use client";
import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Portal } from "@/features/communities/Portal";
import { formatSearch, hasOperators, parseSearch, type SearchHas, type SearchQuery } from "@/features/social/searchQuery";

/** Filters for a post search. They are written into the query (from:, since: …), so a result page can be shared and edited. */
export function AdvancedSearch({ q, onSubmit }: { q: string; onSubmit: (q: string) => void }) {
  const [s, setS] = useState<SearchQuery | null>(null);
  const on = hasOperators(parseSearch(q));
  const field = "mt-1 h-11 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[15px] font-normal text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none";
  const label = "block text-[13px] font-bold text-ab-text";
  const set = (p: Partial<SearchQuery>) => setS((x) => (x ? { ...x, ...p } : x));
  return (
    <>
      <button type="button" onClick={() => setS(parseSearch(q))} aria-label="Search filters" title="Search filters" className={`flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full transition-colors hover:bg-ab-text/[0.08] ${on ? "text-ab-ink" : "text-ab-text"}`}><SlidersHorizontal className="h-5 w-5" strokeWidth={1.75} /></button>
      {s ? (
        <Portal><Modal open onClose={() => setS(null)} title="Search filters" width={480}>
          <form onSubmit={(e) => { e.preventDefault(); onSubmit(formatSearch({ ...s, from: s.from?.trim().replace(/^@/, "") || undefined })); setS(null); }} className="space-y-4 px-4 pb-5">
            <label className={label}>Words<input dir="auto" value={s.text} maxLength={80} onChange={(e) => set({ text: e.target.value })} className={field} /></label>
            <label className={label}>From account<input value={s.from ?? ""} maxLength={31} pattern="@?[A-Za-z0-9_]{2,30}" title="A handle: letters, digits and _" onChange={(e) => set({ from: e.target.value })} placeholder="@handle" className={field} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className={label}>From date<input type="date" value={s.since ?? ""} max={s.until} onChange={(e) => set({ since: e.target.value || undefined })} className={field} /></label>
              <label className={label}>To date<input type="date" value={s.until ?? ""} min={s.since} onChange={(e) => set({ until: e.target.value || undefined })} className={field} /></label>
              <label className={label}>Contains<select value={s.has ?? ""} onChange={(e) => set({ has: (e.target.value || undefined) as SearchHas | undefined })} className={`${field} bg-ab-bg`}><option value="">Anything</option><option value="media">Photos or video</option><option value="video">Video</option><option value="link">A link</option></select></label>
              <label className={label}>Minimum likes<input type="number" inputMode="numeric" min={0} max={9999999} value={s.minLikes ?? ""} onChange={(e) => set({ minLikes: e.target.value === "" ? undefined : Math.max(0, Math.floor(Number(e.target.value))) })} className={field} /></label>
            </div>
            <div className="flex justify-between">
              <button type="button" onClick={() => setS({ text: s.text })} className="h-10 text-[14px] font-bold text-ab-muted hover:text-ab-text">Clear filters</button>
              <button type="submit" className="h-10 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Search</button>
            </div>
          </form>
        </Modal></Portal>
      ) : null}
    </>
  );
}
