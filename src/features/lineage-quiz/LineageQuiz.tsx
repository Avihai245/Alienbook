"use client";
// The Lineage Reading UI: one question per screen with a progress bar, then a blended result. Used on its own page
// (/reading) and inside onboarding. The parent decides what happens with the result (actions slot).
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, RotateCcw, Sparkles } from "lucide-react";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import { LOOKS } from "@/features/species/looks";
import { SPECIES } from "@/features/species/species";
import { QUESTIONS, QUICK_QUESTIONS, READING_KEY, read, type Answers, type Reading } from "./quiz";

export function saveReading(r: Reading) { try { localStorage.setItem(READING_KEY, JSON.stringify({ ...r, at: Date.now() })); } catch { /* storage may be unavailable */ } }
export function loadReading(): (Reading & { at: number }) | null { try { const v = localStorage.getItem(READING_KEY); return v ? JSON.parse(v) : null; } catch { return null; } }

export function LineageQuiz({ actions, onReading, onExit, quick = false }: {
  actions: (r: Reading) => React.ReactNode; onReading?: (r: Reading) => void;
  /** Where the back arrow leads from the first question. */
  onExit?: () => void;
  /** The short version, without links that would leave the page (sign-up and the avatar studio). */
  quick?: boolean;
}) {
  const questions = quick ? QUICK_QUESTIONS : QUESTIONS;
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [reading, setReading] = useState<Reading | null>(null);
  const [revealing, setRevealing] = useState(false);
  const q = questions[i];

  const pick = (id: string) => {
    const next = { ...answers, [q.id]: id };
    setAnswers(next);
    if (i < questions.length - 1) { setTimeout(() => setI(i + 1), 180); return; }
    const r = read(next);
    setRevealing(true);
    setTimeout(() => { setReading(r); setRevealing(false); saveReading(r); onReading?.(r); }, 1600);
  };
  const restart = () => { setAnswers({}); setI(0); setReading(null); };

  if (revealing) return <Revealing />;
  if (reading) return <ReadingCard r={reading} quick={quick} actions={actions(reading)} onRestart={restart} />;
  return (
    <section aria-live="polite">
      <div className="flex items-center gap-3">
        <button onClick={() => (i ? setI(i - 1) : onExit?.())} disabled={!i && !onExit} aria-label={i || !onExit ? "Previous question" : "Back to all beings"} className="flex h-9 w-9 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08] disabled:opacity-30"><ArrowLeft className="h-5 w-5" /></button>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ab-line"><div className="h-full rounded-full bg-ab-accent transition-[width] duration-300" style={{ width: `${(i / questions.length) * 100}%` }} /></div>
        <span className="w-12 text-right text-[13px] font-bold tabular-nums text-ab-muted">{i + 1}/{questions.length}</span>
      </div>
      <div key={q.id} className="animate-[fadeUp_.35s_ease-out]">
        <h2 className="mt-8 text-[26px] font-extrabold leading-8 text-ab-text md:text-[30px] md:leading-9">{q.prompt}</h2>
        {q.sub ? <p className="mt-2 text-[15px] text-ab-muted">{q.sub}</p> : null}
        <div className={`mt-6 grid gap-2.5 ${q.kind === "month" ? "grid-cols-3 sm:grid-cols-4" : "sm:grid-cols-2"}`}>
          {q.options.map((o) => {
            const on = answers[q.id] === o.id;
            return (
              <button key={o.id} onClick={() => pick(o.id)} aria-pressed={on}
                className={`flex min-h-[52px] items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-all active:scale-[0.98] ${on ? "border-ab-accent bg-ab-accent/10" : "border-ab-line2 hover:border-ab-text/40 hover:bg-ab-text/[0.03]"} ${q.kind === "month" ? "justify-center px-2 text-center" : ""}`}>
                {o.aura ? <span className="h-6 w-6 shrink-0 rounded-full" style={{ background: o.id === "rainbow" ? "conic-gradient(#f472b6,#f5b800,#10b981,#00bcd4,#8b5cf6,#f472b6)" : o.aura, boxShadow: `0 0 14px ${o.aura}88` }} /> : null}
                <span className="min-w-0"><span className="block text-[15px] font-bold leading-5 text-ab-text">{o.label}</span>{o.hint ? <span className="mt-0.5 block text-[12px] text-ab-muted">{o.hint}</span> : null}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Revealing() {
  const keys = useMemo(() => ["pleiadian", "sirian", "arcturian", "lyran", "andromedan", "grey", "anunnaki", "hathor"] as const, []);
  const [n, setN] = useState(0);
  useEffect(() => { const t = setInterval(() => setN((x) => x + 1), 180); return () => clearInterval(t); }, []);
  return (
    <section className="flex flex-col items-center py-10 text-center" aria-live="polite">
      <div className="relative h-40 w-40 overflow-hidden rounded-full ring-2 ring-ab-accent/60 shadow-[0_0_60px_rgba(211,248,43,0.35)]"><LineagePhoto species={keys[n % keys.length]} /></div>
      <p className="mt-6 text-[18px] font-bold text-ab-text">Reading your lineage…</p>
      <p className="mt-1 text-[14px] text-ab-muted">Weaving your answers across 29 lineages</p>
    </section>
  );
}

export function ReadingCard({ r, actions, onRestart, quick = false }: { r: Reading; quick?: boolean; actions: React.ReactNode; onRestart?: () => void }) {
  const s = SPECIES[r.primary];
  return (
    <section className="animate-[fadeUp_.45s_ease-out]">
      <div className="relative overflow-hidden rounded-3xl border border-ab-line">
        <div className={`${quick ? "aspect-square max-h-[300px]" : "aspect-[4/5] max-h-[460px] sm:aspect-[16/11]"} w-full`}><LineagePhoto species={r.primary} alt={s.name} /></div>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-5 pt-16">
          <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.2em] text-white/80"><Sparkles className="h-4 w-4" />{quick ? "Your match" : r.hybrid ? "Your reading: a hybrid soul" : "Your reading"}</p>
          <h2 className="mt-1 text-[34px] font-black leading-none text-white md:text-[42px]">{!quick && r.hybrid && r.strands[1] ? `${s.name} × ${SPECIES[r.strands[1].key].name}` : s.name}</h2>
          <p className="mt-2 max-w-[46ch] text-[14px] leading-5 text-white/80">{quick ? LOOKS[r.primary] : s.description}</p>
        </div>
      </div>
      {quick ? null : <div className="mt-4 rounded-2xl border border-ab-line p-4">
        <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-ab-muted">Your blend</p>
        <ul className="mt-3 space-y-3">{r.strands.map((x) => (
          <li key={x.key} className="flex items-center gap-3">
            <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full"><LineagePhoto species={x.key} /></span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between"><Link href={`/atlas/${x.key}`} className="text-[15px] font-bold text-ab-text hover:underline">{SPECIES[x.key].name}</Link><span className="text-[14px] font-bold tabular-nums text-ab-text">{x.pct}%</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ab-line"><div className="h-full rounded-full" style={{ width: `${x.pct}%`, background: SPECIES[x.key].badgeColor }} /></div>
            </div>
          </li>
        ))}</ul>
        <p className="mt-3 text-[12px] leading-5 text-ab-muted">A reading reflects what you resonate with, drawn from the traditions in the Atlas. It isn’t a test of who you are, and you can change your lineage at any time.</p>
      </div>}
      <div className="mt-4 flex flex-col gap-2">{actions}</div>
      {onRestart ? <button onClick={onRestart} className="mx-auto mt-4 flex items-center gap-1.5 text-[14px] font-semibold text-ab-muted hover:text-ab-text"><RotateCcw className="h-4 w-4" />Take it again</button> : null}
    </section>
  );
}
