"use client";
// The question of the day on Home: something easy to say, the same for everyone today, with the people who answered.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { compose } from "@/components/shell/compose-store";
import { useAuth } from "@/features/auth/AuthProvider";
import { onPostCreated } from "@/features/posts/events";
import { getFeed } from "@/lib/api";
import type { Post } from "@/lib/types";
import { answersHref, questionOf } from "./questions";

export function DailyQuestion() {
  const { user } = useAuth();
  const [day, setDay] = useState<ReturnType<typeof questionOf> | null>(null);
  const [answers, setAnswers] = useState<Post[]>([]);
  useEffect(() => { setDay(questionOf()); }, []);
  const tag = day?.tag;
  useEffect(() => {
    if (!tag) return;
    let on = true;
    const load = () => getFeed("hashtag", null, { tag: tag.toLowerCase(), limit: 30 }).then((r) => on && setAnswers(r.items.filter((p) => !p.author?.is_demo))).catch(() => undefined);
    void load();
    const off = onPostCreated(({ parentId }) => { if (!parentId) void load(); });
    return () => { on = false; off(); };
  }, [tag]);
  const people = useMemo(() => [...new Map(answers.filter((p) => p.author).map((p) => [p.author!.id, p.author!])).values()], [answers]);
  if (!user || !day) return null;
  const since = Math.floor(Date.now() / 86_400_000) * 86_400_000;
  const mine = answers.some((p) => p.author_id === user.id && +new Date(p.created_at) >= since);
  const others = people.filter((p) => p.id !== user.id);
  return (
    <section aria-label="Question of the day" className="ab-card">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-ab-muted">{mine ? "You answered today's question" : "Today's question, for everyone"}</p>
          <p className="mt-0.5 text-[19px] font-extrabold leading-[25px] tracking-[-0.01em] text-ab-text [text-wrap:pretty]">{day.q}</p>
        </div>
        {mine ? null : <button onClick={() => compose.open({ prompt: day })} className="h-11 shrink-0 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Answer</button>}
      </div>
      {others.length ? (
        <Link href={answersHref(day)} className="mt-3 flex items-center gap-2.5 text-[14px] font-semibold text-ab-text2 hover:text-ab-text">
          <span aria-hidden className="flex">{others.slice(0, 4).map((p, i) => <span key={p.id} className={`h-7 w-7 overflow-hidden rounded-full bg-ab-surf2 ring-2 ring-[var(--ab-card)] ${i ? "-ml-2" : ""}`}><BeingAvatar being={p} /></span>)}</span>
          <span className="min-w-0 truncate">{others[0].display_name}{others.length > 1 ? ` and ${others.length - 1} ${others.length === 2 ? "other" : "others"}` : ""} answered</span>
          <span className="ml-auto shrink-0 text-ab-ink">Read</span>
        </Link>
      ) : mine ? <Link href={answersHref(day)} className="mt-2 inline-block text-[14px] font-semibold text-ab-ink">See your answer</Link> : null}
    </section>
  );
}
