"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { getGatherings, type Gathering } from "./api";
import { GatheringCard } from "./GatheringCard";

export function UpcomingGatherings({ compact = false }: { compact?: boolean }) {
  const [list, setList] = useState<Gathering[] | null>(null);
  useEffect(() => { getGatherings("upcoming", compact ? 3 : 4).then(setList).catch(() => setList([])); }, [compact]);
  return (
    <section aria-labelledby={`gath-${compact ? "c" : "f"}`} className={compact ? "rounded-2xl border border-ab-line p-3" : ""}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id={`gath-${compact ? "c" : "f"}`} className={compact ? "text-[17px] font-extrabold text-ab-text" : "text-[22px] font-extrabold tracking-[-0.02em] text-ab-text"}>Gatherings</h2>
        <Link href="/gatherings" className="text-[13px] font-bold text-ab-ink hover:underline">See all</Link>
      </div>
      {list === null ? <div className="space-y-2">{[0, 1].map((i) => <div key={i} className="ab-skeleton h-[92px] rounded-2xl" />)}</div>
        : list.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ab-line2 p-4 text-center">
            <p className="text-[14px] font-bold text-ab-text">No gatherings yet</p>
            <p className="mt-0.5 text-[13px] text-ab-muted">Host the first circle: a meditation, a full-moon call or a meetup.</p>
            <Link href="/gatherings/new" className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-ab-accent px-4 text-[13px] font-bold text-ab-onaccent"><CalendarPlus className="h-4 w-4" />Host a gathering</Link>
          </div>
        ) : <div className="space-y-2">{list.map((g) => <GatheringCard key={g.id} g={g} compact={compact} />)}</div>}
    </section>
  );
}
