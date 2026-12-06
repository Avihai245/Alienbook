"use client";
// One picker for every place a being chooses their lineage (onboarding, edit profile). Grouped by family, with
// search, so all 29 lineages stay easy to scan on a 390 px screen.
import { useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import { LineagePhoto } from "./LineagePhoto";
import { SPECIES, SPECIES_FAMILIES, SPECIES_KEYS, type SpeciesFamily, type SpeciesKey } from "./species";

export function SpeciesPicker({ value, onChange, aura, compact = false }: {
  value: SpeciesKey | null;
  onChange: (k: SpeciesKey) => void;
  aura?: string;
  /** Smaller cards for dialogs. */
  compact?: boolean;
}) {
  const [family, setFamily] = useState<"all" | SpeciesFamily>("all");
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const pool = family === "all" ? SPECIES_KEYS : SPECIES_FAMILIES.find((f) => f.key === family)!.members;
    return pool.filter((k) => !needle || SPECIES[k].name.toLowerCase().includes(needle) || SPECIES[k].description.toLowerCase().includes(needle));
  }, [family, q]);

  const chip = (on: boolean) => `shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors ${on ? "border-ab-accent bg-ab-accent/15 text-ab-text" : "border-ab-line2 text-ab-muted hover:text-ab-text"}`;

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Search lineages</span>
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ab-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search 29 lineages — Reptilian, Anunnaki, Grey…"
          className="h-11 w-full rounded-full border border-ab-line2 bg-transparent pl-9 pr-4 text-[15px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none" />
      </label>
      <div role="group" aria-label="Lineage families" className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        <button type="button" aria-pressed={family === "all"} onClick={() => setFamily("all")} className={chip(family === "all")}>All</button>
        {SPECIES_FAMILIES.map((f) => (
          <button type="button" key={f.key} aria-pressed={family === f.key} onClick={() => setFamily(f.key)} className={chip(family === f.key)}>{f.name}</button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="mt-6 text-center text-[14px] text-ab-muted">No lineage matches “{q}”. Not sure? Pick <button type="button" className="font-bold text-ab-ink underline" onClick={() => { setQ(""); setFamily("all"); onChange("starseed"); }}>Starseed</button>.</p>
      ) : (
        <div role="radiogroup" aria-label="Lineage" className={`mt-4 grid gap-2.5 ${compact ? "grid-cols-3 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-3"}`}>
          {list.map((k) => {
            const s = SPECIES[k];
            const on = value === k;
            return (
              <button type="button" role="radio" aria-checked={on} key={k} onClick={() => onChange(k)}
                className={`group relative flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition-all ${on ? "border-ab-accent bg-ab-accent/10 shadow-[0_0_24px_rgba(211,248,43,0.18)]" : "border-ab-line hover:-translate-y-0.5 hover:border-ab-line2"}`}>
                {on ? <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><Check className="h-3 w-3" strokeWidth={3} /></span> : null}
                <span className={`block overflow-hidden rounded-full ring-2 ring-offset-2 ring-offset-ab-bg ${compact ? "h-14 w-14" : "h-20 w-20"}`} style={{ ["--tw-ring-color" as string]: on ? "var(--ab-accent)" : (aura ?? s.badgeColor) + "66" }}><LineagePhoto species={k} /></span>
                <span className="text-[14px] font-bold leading-tight text-ab-text">{s.name}</span>
                {!compact ? <span className="line-clamp-2 text-[12px] leading-4 text-ab-muted">{s.description}</span> : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
