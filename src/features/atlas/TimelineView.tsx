"use client";
// The disclosure record, 1947 to now, filterable by era and by ledger.
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { timelineSlug } from "@/features/briefs/slug";
import { BackHeader } from "@/features/thread/PostDetail";
import { TIMELINE, TIMELINE_REVIEWED } from "./timeline";
import { LedgerBadge, LEDGER } from "./Ledger";
import { eventDate } from "./format";
import type { Ledger, TimelineEvent } from "./types";

const ERAS: { key: TimelineEvent["era"] | "all"; label: string }[] = [
  { key: "all", label: "All" }, { key: "early", label: "1947 wave" }, { key: "bluebook", label: "Blue Book" }, { key: "cold", label: "Cold War cases" }, { key: "modern", label: "Navy era" }, { key: "disclosure", label: "Disclosure era" },
];

export function TimelineView() {
  const [era, setEra] = useState<(typeof ERAS)[number]["key"]>("all");
  const [ledger, setLedger] = useState<Ledger | "all">("all");
  const items = useMemo(() => TIMELINE.filter((e) => (era === "all" || e.era === era) && (ledger === "all" || e.kind === ledger)).slice().reverse(), [era, ledger]);
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="The Record" sub={`Disclosure timeline · reviewed ${eventDate(TIMELINE_REVIEWED)}`} />
      <div className="space-y-2 border-b border-ab-line px-4 py-3">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">{ERAS.map((e) => <button key={e.key} onClick={() => setEra(e.key)} aria-pressed={era === e.key} className={`h-8 shrink-0 rounded-full px-3.5 text-[13px] font-bold ${era === e.key ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-muted"}`}>{e.label}</button>)}</div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          <button onClick={() => setLedger("all")} aria-pressed={ledger === "all"} className={`h-7 shrink-0 rounded-full px-3 text-[12px] font-bold ${ledger === "all" ? "bg-ab-accent text-ab-onaccent" : "border border-ab-line2 text-ab-muted"}`}>Every ledger</button>
          {(["documented", "testimony"] as Ledger[]).map((l) => <button key={l} onClick={() => setLedger(l)} aria-pressed={ledger === l} className={`h-7 shrink-0 rounded-full px-3 text-[12px] font-bold ${ledger === l ? "bg-ab-accent text-ab-onaccent" : "border border-ab-line2 text-ab-muted"}`}>{LEDGER[l].label} only</button>)}
        </div>
      </div>
      <ol className="relative px-4 py-4 md:px-8">
        <span aria-hidden className="absolute bottom-4 left-[27px] top-4 w-px bg-ab-line2 md:left-[43px]" />
        {items.map((e) => (
          <li key={e.date + e.title} className="relative flex gap-4 pb-6">
            <span aria-hidden className={`relative z-10 mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ring-ab-bg ${e.kind === "documented" ? "bg-ab-accent" : e.kind === "tradition" ? "bg-amber-500" : "bg-sky-500"}`} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><time dateTime={e.date} className="text-[13px] font-bold text-ab-ink">{eventDate(e.date)}</time><LedgerBadge kind={e.kind} /></div>
              <h2 className="mt-1 text-[17px] font-extrabold leading-6 text-ab-text"><Link href={`/atlas/timeline/${timelineSlug(e)}`} className="hover:underline">{e.title}</Link></h2>
              <p className="mt-1 text-[15px] leading-6 text-ab-muted">{e.body}</p>
              <Link href={`/atlas/timeline/${timelineSlug(e)}`} className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-bold text-ab-ink hover:underline">Read the full story<ArrowRight className="h-3 w-3" /></Link>
            </div>
          </li>
        ))}
      </ol>
    </main>
  );
}
