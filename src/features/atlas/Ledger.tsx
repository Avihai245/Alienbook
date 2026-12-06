// Ledger badges: every Atlas statement shows what kind of claim it is.
import type { Ledger } from "./types";

export const LEDGER: Record<Ledger, { label: string; cls: string; hint: string }> = {
  documented: { label: "Documented", cls: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30", hint: "Official record, archive or peer-reviewed science" },
  testimony: { label: "Testimony", cls: "bg-sky-500/15 text-sky-500 border-sky-500/30", hint: "First-person accounts, on record or under oath" },
  tradition: { label: "Tradition", cls: "bg-amber-500/15 text-amber-500 border-amber-500/30", hint: "Myth, scripture and folklore" },
  channelled: { label: "Channelled", cls: "bg-violet-500/15 text-violet-500 border-violet-500/30", hint: "Received through mediums or contactees" },
  hypothesis: { label: "Hypothesis", cls: "bg-rose-500/15 text-rose-500 border-rose-500/30", hint: "A proposed explanation by a named researcher" },
};

export function LedgerBadge({ kind, className = "" }: { kind: Ledger; className?: string }) {
  const l = LEDGER[kind];
  return <span title={l.hint} className={`inline-flex h-5 shrink-0 items-center rounded-full border px-2 text-[11px] font-bold uppercase tracking-wide ${l.cls} ${className}`}>{l.label}</span>;
}

export function LedgerLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      {(Object.keys(LEDGER) as Ledger[]).map((k) => <span key={k} className="flex items-center gap-1.5 text-[12px] text-ab-muted"><LedgerBadge kind={k} />{LEDGER[k].hint}</span>)}
    </div>
  );
}
