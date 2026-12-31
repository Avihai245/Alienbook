"use client";
// Pieces that turn reading into learning: an optional self-check (closed until asked for), a marker that notices you read to the end, and
// "Go deeper" links to the next most related pieces inside Alienbook.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown, Flame, Sparkles, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { hrefFor, isDone, recordLearning, relatedBriefs, useLearning } from "./learning";

export type QuizItem = { q: string; options: string[]; answer: number; why: string };

export function Quiz({ refKey, items }: { refKey: string; items: QuizItem[] }) {
  const { user } = useAuth();
  const learning = useLearning();
  const [picked, setPicked] = useState<(number | null)[]>(() => items.map(() => null));
  const answered = picked.filter((p) => p !== null).length;
  const score = picked.reduce<number>((n, p, i) => n + (p === items[i].answer ? 1 : 0), 0);
  const already = isDone(learning, refKey, "quiz");
  useEffect(() => {
    if (answered === items.length && items.length) void recordLearning(refKey, "quiz", score);
  }, [answered, items.length, refKey, score]);
  if (!items.length) return null;
  return (
    <details className="group mt-8 rounded-2xl border border-ab-line px-5">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2 text-[15px] font-bold text-ab-text"><Sparkles className="h-4 w-4 text-ab-ink" />Test yourself <span className="font-normal text-ab-muted">if you like{user && !already ? " · +1 karma" : ""}</span></span>
        <ChevronDown className="h-5 w-5 shrink-0 text-ab-muted transition-transform group-open:rotate-180" />
      </summary>
      <ol className="mt-1 space-y-5 pb-5">
        {items.map((it, i) => {
          const p = picked[i];
          return (
            <li key={i}>
              <p className="text-[16px] font-bold leading-6 text-ab-text">{i + 1}. {it.q}</p>
              <div className="mt-2 grid gap-2">
                {it.options.map((o, j) => {
                  const chosen = p === j, right = j === it.answer, show = p !== null;
                  const cls = !show ? "border-ab-line2 hover:bg-ab-text/[0.04]" : right ? "border-emerald-500 bg-emerald-500/10" : chosen ? "border-rose-500 bg-rose-500/10" : "border-ab-line opacity-60";
                  return (
                    <button key={j} disabled={show} onClick={() => setPicked((x) => x.map((v, k) => (k === i ? j : v)))}
                      className={`flex min-h-11 items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-left text-[15px] text-ab-text transition-colors ${cls}`}>
                      <span>{o}</span>{show && right ? <Check className="h-4 w-4 shrink-0 text-emerald-500" /> : show && chosen ? <X className="h-4 w-4 shrink-0 text-rose-500" /> : null}
                    </button>
                  );
                })}
              </div>
              {p !== null ? <p className="mt-2 text-[14px] leading-5 text-ab-muted">{it.why}</p> : null}
            </li>
          );
        })}
      </ol>
      {answered === items.length ? <p className="pb-5 text-[15px] font-bold text-ab-text">{score}/{items.length} right{score === items.length ? ". Sharp mind." : score ? ". Read it once more and the rest will click." : ". The answers are in the piece above; try another one."}</p> : null}
    </details>
  );
}

/** Invisible marker at the end of a piece: once it is on screen for a moment, the read counts. */
export function ReadMarker({ refKey }: { refKey: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = el.current; if (!node) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) t = setTimeout(() => { void recordLearning(refKey, "read"); io.disconnect(); }, 1200);
      else if (t) clearTimeout(t);
    }, { threshold: 0.5 });
    io.observe(node);
    return () => { io.disconnect(); if (t) clearTimeout(t); };
  }, [refKey]);
  return <div ref={el} aria-hidden className="h-px w-full" />;
}

const KIND_LABEL: Record<string, string> = { wire: "In the news", archive: "The Archive", timeline: "The Record", lesson: "Academy" };

export function GoDeeper({ refKey }: { refKey: string }) {
  const [items, setItems] = useState<{ ref: string; kind: string; title: string; summary: string | null }[] | null>(null);
  useEffect(() => { let on = true; relatedBriefs(refKey, 3).then((x) => on && setItems(x)).catch(() => on && setItems([])); return () => { on = false; }; }, [refKey]);
  if (!items?.length) return null;
  return (
    <section aria-label="Go deeper" className="mt-8">
      <h2 className="text-[18px] font-extrabold text-ab-text">Go deeper</h2>
      <ul className="mt-2 grid gap-2">
        {items.map((r) => (
          <li key={r.ref}>
            <Link href={hrefFor(r.ref)} className="group flex items-start gap-3 rounded-2xl border border-ab-line p-4 transition-colors hover:bg-ab-text/[0.03]">
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-ab-ink">{KIND_LABEL[r.kind] ?? "Alienbook"}</p>
                <p className="mt-0.5 text-[16px] font-bold leading-6 text-ab-text">{r.title}</p>
                {r.summary ? <p className="mt-1 line-clamp-2 text-[14px] leading-5 text-ab-muted">{r.summary}</p> : null}
              </div>
              <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-ab-muted transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A small streak chip for headers. */
export function StreakChip() {
  const { user } = useAuth();
  const l = useLearning();
  if (!user || !l.loaded) return null;
  return (
    <Link href="/learn" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ab-line2 px-3 text-[13px] font-bold text-ab-text hover:bg-ab-text/[0.04]" aria-label={`${l.streak}-day learning streak`}>
      <Flame className={`h-4 w-4 ${l.streak ? "text-orange-500" : "text-ab-muted"}`} />{l.streak}
    </Link>
  );
}
