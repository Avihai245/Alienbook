"use client";
// A full page for one Archive item or one Record (timeline) event: the entry as we list it, then the complete
// Alienbook write-up, with the official source as a citation at the end.
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { BriefArticle, BriefPending } from "@/features/briefs/BriefArticle";
import { fetchBrief, hostOf, type Brief } from "@/features/briefs/brief";
import { siteUrl } from "@/lib/site";
import { ReadingLinks } from "@/features/readings/parts";
import { readingsAbout } from "@/features/readings/readings";
import { LedgerBadge } from "./Ledger";
import { entries } from "./entries";

export function EntryView({ kind, id, initialBrief }: { kind: "archive" | "timeline"; id: string; initialBrief?: Brief | null }) {
  const list = entries(kind);
  const i = list.findIndex((e) => e.ref === `${kind}:${id}`);
  const e = list[i];
  // The server renders the write-up into the page; the client fetches only when it was not sent.
  const [brief, setBrief] = useState<Brief | null | undefined>(initialBrief === undefined ? undefined : initialBrief);
  useEffect(() => {
    let on = true;
    if (e && initialBrief === undefined) fetchBrief(e.ref).then((b) => on && setBrief(b)).catch(() => on && setBrief(null));
    return () => { on = false; };
  }, [e, initialBrief]);
  if (!e) return null;
  const prev = list[i - 1], next = list[i + 1];
  const here = `${siteUrl()}${e.href}`;
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title={kind === "archive" ? "The Archive" : "The Record"} sub={e.meta} />
      <header className="border-b border-ab-line px-5 py-6 md:px-8">
        <div className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-ab-ink">{e.meta}<LedgerBadge kind={e.ledger} /></div>
        <h1 className="mt-2 text-[28px] font-black leading-9 text-ab-text md:text-[32px] md:leading-10">{e.title}</h1>
        <p className="mt-3 text-[16px] leading-7 text-ab-muted">{e.lead}</p>
        {e.watchFor ? <p className="mt-3 rounded-xl bg-ab-surf p-3 text-[14px] leading-6 text-ab-muted"><b className="text-ab-text">What to watch for: </b>{e.watchFor}</p> : null}
      </header>
      <ReadingLinks list={readingsAbout(e.ref)} title="Read the original" className="border-b border-ab-line px-5 py-5 md:px-8" />
      <section className="pt-6">
        {brief === undefined ? <div className="space-y-3 px-5 pb-6 md:px-8"><div className="ab-skeleton h-6 w-3/4 rounded" /><div className="ab-skeleton h-48 rounded-2xl" /></div>
          : brief ? <BriefArticle brief={brief} discussText={`${brief.question ?? e.title}\n${here}\n\n#Disclosure `} discussNext={e.href} />
          : (
            <>
              <BriefPending note="The full Alienbook write-up of this entry appears here within a few minutes." />
              {e.url ? <p className="px-5 pb-6 md:px-8"><a href={e.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[13px] text-ab-muted hover:text-ab-text hover:underline">Official source · {hostOf(e.url)}<ExternalLink className="h-3 w-3" /></a></p> : null}
            </>
          )}
      </section>
      <nav aria-label="More entries" className="grid grid-cols-2 gap-3 border-t border-ab-line p-4 md:p-6">
        {prev ? <Link href={prev.href} className="rounded-2xl border border-ab-line p-3 hover:bg-ab-text/[0.03]"><span className="flex items-center gap-1 text-[12px] text-ab-muted"><ChevronLeft className="h-3.5 w-3.5" />Previous</span><span className="mt-0.5 line-clamp-2 block text-[14px] font-bold leading-5 text-ab-text">{prev.title}</span></Link> : <span />}
        {next ? <Link href={next.href} className="rounded-2xl border border-ab-line p-3 text-right hover:bg-ab-text/[0.03]"><span className="flex items-center justify-end gap-1 text-[12px] text-ab-muted">Next<ChevronRight className="h-3.5 w-3.5" /></span><span className="mt-0.5 line-clamp-2 block text-[14px] font-bold leading-5 text-ab-text">{next.title}</span></Link> : <span />}
      </nav>
    </main>
  );
}

