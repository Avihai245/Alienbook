"use client";
// Training paths on /games: the two cards with today's three games, and the page of one path.
import Link from "next/link";
import { ArrowUpRight, Check, ChevronLeft, Flame, Headphones, Play } from "lucide-react";
import type { Bests } from "./api";
import { GAME_BY_KEY, type GameEntry } from "./catalog";
import { GameArt, GameCard } from "./GameCard";
import { HOW } from "./howto";
import { GOALS, dayKey, sessionFor, streak, type Goal, type GoalKey, type TrainingLog } from "./training";

const list = (keys: string[]) => keys.map((k) => GAME_BY_KEY.get(k)).filter((g): g is GameEntry => !!g);

export function GoalCards({ log, onGoal }: { log: TrainingLog; onGoal: (k: GoalKey) => void }) {
  const run = streak(log);
  return (
    <section className="px-4 pt-8" aria-labelledby="train-h">
      <div className="flex items-end justify-between gap-3">
        <div><h2 id="train-h" className="text-[23px] font-extrabold leading-7 tracking-[-0.02em] text-ab-text">Daily training</h2><p className="text-[14px] text-ab-muted">Three games, a few minutes. A new mix every day.</p></div>
        {run ? <p className="flex shrink-0 items-center gap-1 text-[14px] font-bold text-ab-text"><Flame className="h-5 w-5 text-orange-500" strokeWidth={2} />{run} {run === 1 ? "day" : "days"}<span className="sr-only"> in a row</span></p> : null}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {GOALS.map((g) => {
          const done = log[dayKey()]?.[g.key] ?? [];
          return (
            <button key={g.key} onClick={() => onGoal(g.key)} className="ab-in group flex flex-col rounded-3xl border border-ab-line bg-ab-surf p-4 text-left transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-ab-line2 active:scale-[0.99]">
              <span className="grid grid-cols-3 gap-2">
                {list(sessionFor(g)).map((x) => (
                  <span key={x.key} className="relative aspect-square overflow-hidden rounded-xl"><GameArt game={x.key} cat={x.cat} className="transition-transform duration-500 group-hover:scale-105" />
                    {done.includes(x.key) ? <span className="absolute inset-0 flex items-center justify-center bg-black/55"><Check className="h-8 w-8 text-[#d3f82b]" strokeWidth={3.5} /></span> : null}</span>
                ))}
              </span>
              <span className="mt-3.5 block text-[22px] font-extrabold leading-6 tracking-[-0.02em] text-ab-text">{g.title}</span>
              <span className="mt-1 block text-[14px] leading-5 text-ab-muted">{g.sub}</span>
              <span className="mt-3.5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-ab-text text-[15px] font-extrabold text-ab-bg">{done.length >= 3 ? <><Check className="h-4 w-4" strokeWidth={3} />Done for today</> : <><Play className="h-4 w-4" fill="currentColor" strokeWidth={0} />{done.length ? `Continue, ${done.length} of 3 done` : "Start today's 3"}</>}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function GoalPanel({ goal, log, bests, onPlay, onBack }: { goal: Goal; log: TrainingLog; bests: Bests; onPlay: (k: string) => void; onBack: () => void }) {
  const today = sessionFor(goal), done = log[dayKey()]?.[goal.key] ?? [], run = streak(log), up = today.find((k) => !done.includes(k));
  return (
    <div className="px-4 pb-12 pt-4">
      <button onClick={onBack} className="-ml-2 flex h-11 items-center gap-1 rounded-full px-2 text-[15px] font-bold text-ab-text2 hover:bg-ab-text/[0.06]"><ChevronLeft className="h-5 w-5" strokeWidth={2} />All games</button>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-[34px] font-extrabold leading-9 tracking-[-0.03em] text-ab-text">{goal.title}</h2><p className="mt-1 text-[16px] text-ab-muted">{goal.sub}</p></div>
        <Link href={goal.sound} className="flex h-11 items-center gap-2 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Headphones className="h-4 w-4" strokeWidth={2} />Music for this</Link>
      </div>
      <section className="mt-5 rounded-3xl border border-ab-line bg-ab-surf p-4 sm:p-5" aria-labelledby="today-h">
        <div className="flex items-center justify-between gap-3"><h3 id="today-h" className="text-[19px] font-extrabold text-ab-text">Today&apos;s three games</h3><p className="text-[14px] font-bold text-ab-text2">{done.length} of 3</p></div>
        <div aria-hidden className="mt-2.5 grid grid-cols-3 gap-1.5">{today.map((k) => <span key={k} className={`h-1.5 rounded-full transition-colors ${done.includes(k) ? "bg-ab-accent" : "bg-ab-line2"}`} />)}</div>
        <ol className="mt-4 grid gap-2">
          {list(today).map((g, i) => {
            const ok = done.includes(g.key), now = g.key === up;
            return (
              <li key={g.key} className="ab-in" style={{ animationDelay: `${i * 70}ms` }}>
                <button onClick={() => onPlay(g.key)} className={`group flex w-full items-center gap-3.5 rounded-2xl p-2 text-left transition-colors ${now ? "bg-ab-text/[0.08]" : "hover:bg-ab-text/[0.05]"}`}>
                  <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl sm:h-24 sm:w-24"><GameArt game={g.key} cat={g.cat} eager className="transition-transform duration-500 group-hover:scale-105" />{ok ? <span className="absolute inset-0 flex items-center justify-center bg-black/55"><Check className="h-9 w-9 text-[#d3f82b]" strokeWidth={3.5} /></span> : null}</span>
                  <span className="min-w-0 flex-1"><span className="block text-[13px] font-bold text-ab-muted">{ok ? "Done" : `Game ${i + 1}`} · {g.cat}</span><span className="block text-[18px] font-extrabold leading-[22px] text-ab-text">{g.name}</span><span className="block text-[14px] leading-[18px] text-ab-muted">{HOW[g.key]?.line}</span></span>
                  <span aria-hidden className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${now ? "bg-ab-accent text-ab-onaccent" : "bg-ab-text/[0.08] text-ab-text"}`}><Play className="ml-0.5 h-5 w-5" fill="currentColor" strokeWidth={0} /></span>
                </button>
              </li>
            );
          })}
        </ol>
        {done.length >= 3 ? <p className="mt-3 text-[14px] font-semibold text-ab-text2">Finished for today. {run} {run === 1 ? "day" : "days"} in a row. New games tomorrow.</p> : null}
      </section>
      <h3 className="mt-9 text-[23px] font-extrabold tracking-[-0.02em] text-ab-text">More games for this</h3>
      <ul className="mt-3 grid grid-cols-2 gap-x-3.5 gap-y-6 sm:grid-cols-3">{list(goal.games).map((g) => <li key={g.key}><GameCard g={g} best={bests[g.key]?.best} showSkill onPlay={onPlay} /></li>)}</ul>
      <div className="mt-9 rounded-2xl border border-ab-line p-4">
        <h3 className="text-[15px] font-bold text-ab-text">What the research says</h3>
        <p className="mt-1 max-w-[620px] text-[15px] leading-[22px] text-ab-text2">{goal.evidence}</p>
        <a href={goal.source.href} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-[14px] font-semibold text-ab-ink hover:underline">{goal.source.label}<ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} /></a>
      </div>
    </div>
  );
}
