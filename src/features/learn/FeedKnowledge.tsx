"use client";
// Knowledge in the feed: a compact card that gives the point away, no question asked.
import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { hrefFor, isDone, useLearning } from "./learning";
import { KIND_LABEL, type Knowledge } from "./knowledge";

export function KnowledgeCard({ k }: { k: Knowledge }) {
  return (
    <article aria-label={`Knowledge: ${k.title}`} className="border-b border-ab-line px-4 py-4">
      <div className="rounded-2xl border border-ab-line bg-gradient-to-br from-ab-accent/[0.07] via-transparent to-transparent p-4">
        <p className="flex items-center gap-1.5 text-[13px] font-bold text-ab-ink"><Sparkles className="h-3.5 w-3.5" />{KIND_LABEL[k.kind] ?? "Alienbook"}</p>
        <Link href={hrefFor(k.ref)} className="mt-1.5 block text-[18px] font-extrabold leading-6 text-ab-text hover:underline">{k.title}</Link>
        {k.key_points?.length ? (
          <ul className="mt-2.5 space-y-1.5">
            {k.key_points.slice(0, 3).map((p, i) => <li key={i} className="flex gap-2.5 text-[15px] leading-[22px] text-ab-text2"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ab-accent" />{p}</li>)}
          </ul>
        ) : k.summary ? <p className="mt-1.5 text-[15px] leading-6 text-ab-text2">{k.summary}</p> : null}
        <Link href={hrefFor(k.ref)} className="mt-2 inline-flex min-h-11 items-center gap-1 text-[15px] font-bold text-ab-ink hover:underline">Read the full story<ArrowRight className="h-4 w-4" /></Link>
      </div>
    </article>
  );
}

/** Picks knowledge cards for the feed, skipping what the being has already read. */
export function useFeedKnowledge(pool: Knowledge[]) {
  const l = useLearning();
  return useMemo(() => pool.filter((k) => !isDone(l, k.ref)), [pool, l]);
}
