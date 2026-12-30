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
import { mindGameOfDay } from "@/features/extras/games/catalog";
import { questDone, useTodayQuest, type QuestItem } from "./today";

export function TodayCard() {
  const { user } = useAuth();
  const { quest, done, loading, learning } = useTodayQuest();
  const player = usePlayer();
  const [picked, setPicked] = useState<string | null>(null);
  if (loading) return <div aria-hidden className="ab-card"><div className="ab-skeleton h-[236px] rounded-2xl" /></div>;
  if (!quest.length) return null;
  const streak = learning.streak > 0 ? <span className="flex items-center gap-1 text-[14px] font-bold text-ab-text"><Flame className="h-4 w-4 text-orange-500" aria-hidden />{learning.streak}<span className="sr-only"> day streak</span></span> : null;

  if (done === quest.length && !picked) return (
    <section aria-label="Today" className="ab-card !py-2">
      <Link href="/learn" className="flex min-h-14 items-center gap-3">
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
    <section aria-label="Today" className="ab-card">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-extrabold tracking-[-0.01em] text-ab-text">Today for you</h2>
          <span className="flex items-center gap-3">{streak}<span className="text-[14px] font-semibold text-ab-muted">{done} of {quest.length} done</span></span>
        </div>
        <div role="group" aria-label="Today's picks" className="mt-3 flex gap-2">
          {quest.map((q) => {
            const ok = questDone(learning, q), sel = q.ref === item.ref;
            return (
              <button key={q.ref} onClick={() => setPicked(q.ref)} aria-pressed={sel} aria-label={`${q.label}${ok ? ", done" : ""}`} className="group min-w-0 flex-1 text-center">
                <span className={`relative block aspect-square max-h-[128px] w-full overflow-hidden rounded-2xl transition-[box-shadow,opacity] duration-200 ${sel ? "ring-[3px] ring-ab-accent ring-offset-2 ring-offset-[var(--ab-card)]" : "opacity-75 group-hover:opacity-100"}`}>
                  <img src={artOf(q)} alt="" width={240} height={240} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  {ok ? <span className="absolute inset-0 flex items-center justify-center bg-black/45"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><Check className="h-5 w-5" strokeWidth={3.2} /></span></span> : null}
                </span>
                <span aria-hidden className={`mt-1.5 block truncate text-[13px] leading-4 ${sel ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`}>{SHORT(q)}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-4 min-h-[118px]">
          <p className="text-[13px] font-semibold text-ab-muted">{item.label}</p>
          <p className="mt-0.5 line-clamp-2 text-[18px] font-extrabold leading-6 text-ab-text">{item.title}</p>
          {item.summary ? <p className="mt-1 line-clamp-2 text-[15px] leading-[21px] text-ab-text2">{item.summary}</p> : null}
          {track
            ? <button onClick={() => play(track)} className={cta}>{on ? <Pause className="h-4 w-4" strokeWidth={2.5} /> : <Play className="h-4 w-4" strokeWidth={2.5} />}{on ? "Pause" : "Listen while you scroll"}</button>
            : <Link href={item.href ?? hrefFor(item.ref)} className={cta}>{item.practice === "play" ? <Play className="h-4 w-4" strokeWidth={2.5} /> : null}{item.practice === "play" ? "Play a round" : "Read it"}{item.practice === "play" ? null : <ArrowRight className="h-4 w-4" />}</Link>}
          {!user ? null : questDone(learning, item) ? <span className="ml-3 text-[13px] font-semibold text-ab-muted">Done today</span> : <span className="ml-3 text-[13px] font-semibold text-ab-muted">+3 karma</span>}
        </div>
    </section>
  );
}


const kindOfPick = (q: QuestItem) => (q.track ? "listen" : q.practice === "play" ? "play" : q.ref.startsWith("wire:") ? "wire" : q.ref.startsWith("lesson:") ? "learn" : "record");
const SHORT = (q: QuestItem) => ({ listen: "Listen", play: "Play", wire: "News", learn: "Learn", record: "Look back" })[kindOfPick(q)];
const artOf = (q: QuestItem) => {
  const k = kindOfPick(q);
  return k === "listen" ? `/sound/art/${q.track}.webp` : k === "play" ? `/games/${mindGameOfDay().key}.webp` : `/places/${k}.webp`;
};
