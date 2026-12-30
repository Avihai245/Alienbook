"use client";
// Training paths on /games: the two category cards at the top, and the path page with today's three-game session.
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowUpRight, Check, ChevronLeft, Flame, Headphones, Play } from "lucide-react";
import { GAME_BY_KEY } from "./catalog";
import { GOALS, dayKey, sessionFor, streak, type Goal, type GoalKey, type TrainingLog } from "./training";

const DemoGame = dynamic(() => import("./AbGame").then((m) => m.AbGame), { ssr: false, loading: () => <div aria-hidden className="aspect-square w-full bg-black" /> });

export function GoalCards({ log, onGoal }: { log: TrainingLog; onGoal: (k: GoalKey) => void }) {
  const run = streak(log);
  return (
    <section className="px-4 pt-5" aria-labelledby="train-h">
      <div className="mb-3 flex items-end justify-between gap-3 px-1">
        <h2 id="train-h" className="text-[22px] font-extrabold leading-7 text-ab-text">Choose your training</h2>
        {run ? <p className="flex shrink-0 items-center gap-1 text-[13px] font-bold text-ab-text"><Flame className="h-4 w-4 text-ab-ink" strokeWidth={2} />{run} {run === 1 ? "day" : "days"} in a row</p> : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {GOALS.map((g) => {
          const n = log[dayKey()]?.[g.key]?.length ?? 0;
          return (
            <button key={g.key} onClick={() => onGoal(g.key)} className="group relative flex min-h-[190px] flex-col justify-end overflow-hidden rounded-3xl border border-ab-line bg-black p-5 text-left transition-transform hover:-translate-y-0.5 active:scale-[0.99] sm:min-h-[250px]">
              <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 aspect-square opacity-80 transition-transform duration-700 group-hover:scale-105"><DemoGame game={g.demo} demo /></span>
              <span aria-hidden className="absolute inset-0" style={{ background: `linear-gradient(90deg, #000 18%, rgba(0,0,0,.55) 55%, transparent), linear-gradient(0deg, rgba(0,0,0,.85), transparent 60%), radial-gradient(circle at 0% 100%, ${g.color}44, transparent 60%)` }} />
              <span className="relative max-w-[260px]">
                <span className="block text-[28px] font-extrabold leading-8 tracking-[-0.03em] text-white">{g.title}</span>
                <span className="mt-1 block text-[14px] leading-5 text-white/75">{g.sub}</span>
                <span className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[14px] font-bold text-black" style={{ background: g.color }}>{n >= 3 ? <><Check className="h-4 w-4" strokeWidth={2.5} />Done today</> : <><Play className="h-4 w-4" strokeWidth={2.5} />{n ? `${n} of 3 done today` : "Today's 3 games"}</>}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function GoalPanel({ goal, log, onPlay, onBack }: { goal: Goal; log: TrainingLog; onPlay: (k: string) => void; onBack: () => void }) {
  const done = log[dayKey()]?.[goal.key] ?? [];
  const run = streak(log);
  return (
    <section className="border-b border-ab-line px-4 pb-6 pt-4" aria-labelledby="goal-h">
      <button onClick={onBack} className="-ml-2 flex h-10 items-center gap-1 rounded-full px-2 text-[14px] font-semibold text-ab-text2 hover:bg-ab-text/[0.06]"><ChevronLeft className="h-5 w-5" strokeWidth={2} />All games</button>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <div><h2 id="goal-h" className="text-[32px] font-extrabold leading-9 tracking-[-0.03em] text-ab-text">{goal.title}</h2><p className="mt-1 text-[15px] text-ab-muted">{goal.sub}</p></div>
        <Link href={goal.sound} className="flex h-10 items-center gap-2 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Headphones className="h-4 w-4" strokeWidth={2} />Music for this</Link>
      </div>
      <h3 className="mt-5 text-[17px] font-extrabold text-ab-text">Today&apos;s session</h3>
      <p className="text-[13px] text-ab-muted">{done.length >= 3 ? `Finished for today. ${run} ${run === 1 ? "day" : "days"} in a row. New games tomorrow.` : "Three games, a few minutes. The mix changes every day."}</p>
      <ol className="mt-3 grid grid-cols-3 gap-2.5">
        {sessionFor(goal).map((k, i) => {
          const g = GAME_BY_KEY.get(k); if (!g) return null;
          const ok = done.includes(k);
          return (
            <li key={k} className="min-w-0">
              <button onClick={() => onPlay(k)} aria-label={`${ok ? "Done. Play again" : "Play"} ${g.name}`} className="relative block w-full overflow-hidden rounded-2xl border bg-black text-left active:scale-[0.98]" style={{ borderColor: ok ? goal.color : "var(--ab-line)" }}>
                <span aria-hidden className="block aspect-square"><DemoGame game={k} demo /></span>
                <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
                <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-extrabold text-black" style={{ background: goal.color }}>{ok ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}</span>
                <span className="absolute inset-x-2 bottom-2 line-clamp-2 text-[13px] font-extrabold leading-4 text-white sm:text-[15px] sm:leading-5">{g.name}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-5 border-l-2 pl-4" style={{ borderColor: goal.color }}>
        <h3 className="text-[14px] font-bold text-ab-text">What the research says</h3>
        <p className="mt-1 max-w-[620px] text-[14px] leading-5 text-ab-text2">{goal.evidence}</p>
        <a href={goal.source.href} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-semibold text-ab-ink hover:underline">{goal.source.label}<ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} /></a>
      </div>
    </section>
  );
}
