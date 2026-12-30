"use client";
// Today, on Home: five small things to know, hear and train, one tap each. No questions, no surveys. It folds to a
// single line once the day is done.
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, Flame, Pause, Play } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { play, usePlayer } from "@/features/creative/player";
import { trackById } from "@/features/creative/sound-engine";
import { hrefFor } from "./learning";
import { questDone, useTodayQuest } from "./today";

export function TodayCard() {
  const { user } = useAuth();
  const { quest, done, loading, learning } = useTodayQuest();
  const player = usePlayer();
  const [picked, setPicked] = useState<string | null>(null);
  if (loading) return <div aria-hidden className="border-b border-ab-line p-3"><div className="ab-skeleton h-[196px] rounded-2xl" /></div>;
  if (!quest.length) return null;
  const streak = learning.streak > 0 ? <span className="flex items-center gap-1 text-[14px] font-bold text-ab-text"><Flame className="h-4 w-4 text-orange-500" aria-hidden />{learning.streak}<span className="sr-only"> day streak</span></span> : null;

  if (done === quest.length && !picked) return (
    <section aria-label="Today" className="border-b border-ab-line p-3">
      <Link href="/learn" className="flex min-h-14 items-center gap-3 rounded-2xl border border-ab-line px-4 hover:bg-ab-text/[0.03]">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><Check className="h-5 w-5" strokeWidth={3} /></span>
        <span className="min-w-0 flex-1 text-[15px] font-bold text-ab-text">Today is complete <span className="font-normal text-ab-muted">· new picks tomorrow</span></span>{streak}
      </Link>
    </section>
  );

  const item = quest.find((q) => q.ref === picked) ?? quest.find((q) => !questDone(learning, q)) ?? quest[0];
  const track = item.track ? trackById(item.track) : null;
  const on = !!track && player.cur?.id === track.id && player.playing;
  const cta = "mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover";
  return (
    <section aria-label="Today" className="border-b border-ab-line p-3">
      <div className="rounded-2xl border border-ab-line bg-gradient-to-br from-ab-accent/[0.08] via-transparent to-transparent p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[17px] font-extrabold text-ab-text">Today <span className="text-[14px] font-semibold text-ab-muted">{done} of {quest.length}</span></h2>
          {streak}
        </div>
        <div role="group" aria-label="Today's five" className="mt-2.5 flex gap-2">
          {quest.map((q) => {
            const ok = questDone(learning, q), sel = q.ref === item.ref, I = q.icon;
            return (
              <button key={q.ref} onClick={() => setPicked(q.ref)} aria-pressed={sel} aria-label={`${q.label}${ok ? ", done" : ""}`} title={q.label}
                className={`flex h-11 flex-1 items-center justify-center rounded-xl border transition-colors ${sel ? "border-ab-accent bg-ab-accent/10 text-ab-text" : "border-ab-line text-ab-muted hover:bg-ab-text/[0.04]"}`}>
                {ok ? <Check className="h-5 w-5 text-ab-ink" strokeWidth={3} /> : <I className="h-5 w-5" strokeWidth={1.9} />}
              </button>
            );
          })}
        </div>
        <div className="mt-3 min-h-[118px]">
          <p className="text-[13px] font-semibold text-ab-muted">{item.label}</p>
          <p className="mt-0.5 line-clamp-2 text-[18px] font-extrabold leading-6 text-ab-text">{item.title}</p>
          {item.summary ? <p className="mt-1 line-clamp-2 text-[15px] leading-[21px] text-ab-text2">{item.summary}</p> : null}
          {track
            ? <button onClick={() => play(track)} className={cta}>{on ? <Pause className="h-4 w-4" strokeWidth={2.5} /> : <Play className="h-4 w-4" strokeWidth={2.5} />}{on ? "Pause" : "Listen while you scroll"}</button>
            : <Link href={item.href ?? hrefFor(item.ref)} className={cta}>{item.practice === "play" ? <Play className="h-4 w-4" strokeWidth={2.5} /> : null}{item.practice === "play" ? "Play a round" : "Read it"}{item.practice === "play" ? null : <ArrowRight className="h-4 w-4" />}</Link>}
          {!user ? null : questDone(learning, item) ? <span className="ml-3 text-[13px] font-semibold text-ab-muted">Done today</span> : <span className="ml-3 text-[13px] font-semibold text-ab-muted">+3 karma</span>}
        </div>
      </div>
    </section>
  );
}
