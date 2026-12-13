"use client";
// Knowledge in the feed: a compact card with one question to answer in a tap, and the strip that keeps today's
// quest and streak in view at the top of Home.
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Check, Flame, Sparkles, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { DAILY_CAP, hrefFor, isDone, useLearning } from "./learning";
import { KIND_LABEL, type Knowledge } from "./knowledge";

export function KnowledgeCard({ k }: { k: Knowledge }) {
  const q = k.quiz?.[0];
  const [pick, setPick] = useState<number | null>(null);
  return (
    <article aria-label={`Knowledge: ${k.title}`} className="border-b border-ab-line px-4 py-4">
      <div className="rounded-2xl border border-ab-line bg-gradient-to-br from-ab-accent/[0.07] via-transparent to-transparent p-4">
        <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.16em] text-ab-ink"><Sparkles className="h-3.5 w-3.5" />{KIND_LABEL[k.kind] ?? "Alienbook"}</p>
        <Link href={hrefFor(k.ref)} className="mt-1.5 block text-[18px] font-extrabold leading-6 text-ab-text hover:underline">{k.title}</Link>
        {k.summary ? <p className="mt-1.5 text-[15px] leading-6 text-ab-muted">{k.summary}</p> : null}
        {q ? (
          <div className="mt-3">
            <p className="text-[15px] font-bold leading-6 text-ab-text">{q.q}</p>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {q.options.map((o, j) => {
                const show = pick !== null, right = j === q.answer, chosen = pick === j;
                return (
                  <button key={j} disabled={show} onClick={() => setPick(j)}
                    className={`flex min-h-10 items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-[14px] text-ab-text transition-colors ${!show ? "border-ab-line2 hover:bg-ab-text/[0.04]" : right ? "border-emerald-500 bg-emerald-500/10" : chosen ? "border-rose-500 bg-rose-500/10" : "border-ab-line opacity-60"}`}>
                    <span>{o}</span>{show && right ? <Check className="h-4 w-4 shrink-0 text-emerald-500" /> : show && chosen ? <X className="h-4 w-4 shrink-0 text-rose-500" /> : null}
                  </button>
                );
              })}
            </div>
            {pick !== null ? <p className="mt-2 text-[13px] leading-5 text-ab-muted">{q.why}</p> : null}
          </div>
        ) : null}
        <Link href={hrefFor(k.ref)} className="mt-3 inline-flex items-center gap-1 text-[14px] font-bold text-ab-ink hover:underline">{pick === null ? "Read it here" : "Read the full story and earn karma"}<ArrowRight className="h-4 w-4" /></Link>
      </div>
    </article>
  );
}

/** Picks knowledge cards for the feed, skipping what the being has already read. */
export function useFeedKnowledge(pool: Knowledge[]) {
  const l = useLearning();
  return useMemo(() => pool.filter((k) => !isDone(l, k.ref)), [pool, l]);
}

export function QuestStrip() {
  const { user } = useAuth();
  const l = useLearning();
  if (!user || !l.loaded) return null;
  const pct = Math.min(100, Math.round((l.today / DAILY_CAP) * 100));
  return (
    <Link href="/learn" className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-ab-line px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${l.streak ? "bg-orange-500/15 text-orange-500" : "bg-ab-surf text-ab-muted"}`}><Flame className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-bold text-ab-text">{l.streak ? `${l.streak}-day streak` : "Start a learning streak"} <span className="font-normal text-ab-muted">· {l.today}/{DAILY_CAP} karma today</span></p>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ab-surf"><div className="h-full rounded-full bg-ab-accent transition-all" style={{ width: `${pct}%` }} /></div>
      </div>
      <span className="shrink-0 text-[13px] font-bold text-ab-ink">Today&apos;s quest</span>
    </Link>
  );
}
