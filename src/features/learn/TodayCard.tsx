"use client";
// The top of a member's Home: today's three pieces (the lead Wire story, one Record entry, the next lesson), the
// streak kept by the server, and a quiet "done for today" once all three are read.
import Link from "next/link";
import { Check, Flame } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { hrefFor, isDone } from "./learning";
import { useTodayQuest } from "./today";

export function TodayCard() {
  const { user } = useAuth();
  const { quest, done, loading, learning } = useTodayQuest();
  if (!user) return null;
  const date = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const finished = !loading && quest.length > 0 && done === quest.length;
  return (
    <section aria-label="Today" className="border-b border-ab-line px-4 py-4">
      <div className="flex items-center gap-3">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-ab-muted">Today · {date}</p>
        <span className="flex-1" />
        <span className="flex items-center gap-1 text-[13px] font-bold text-ab-text" title="Days in a row you finished something"><Flame className={`h-4 w-4 ${learning.streak ? "text-orange-500" : "text-ab-muted"}`} />{learning.streak}</span>
        <span className="text-[13px] font-bold text-ab-muted">{done}/{quest.length || 3}</span>
        <Link href="/wire/today" className="text-[13px] font-semibold text-ab-ink hover:underline">Today&apos;s edition</Link>
      </div>
      {finished ? (
        <p className="mt-2 text-[15px] text-ab-text">Done for today. A new edition comes tomorrow morning. <Link href="/wire/today" className="font-semibold text-ab-ink hover:underline">Today&apos;s edition</Link></p>
      ) : (
        <ol className="mt-3 grid gap-2 sm:grid-cols-3">
          {loading ? [0, 1, 2].map((k) => <li key={k} className="ab-skeleton h-[84px] rounded-2xl" />) : quest.map((q) => {
            const read = isDone(learning, q.ref);
            return (
              <li key={q.ref}>
                <Link href={hrefFor(q.ref)} className={`flex h-full flex-col rounded-2xl border p-3 transition-colors hover:bg-ab-text/[0.03] ${read ? "border-ab-accent/50" : "border-ab-line2"}`}>
                  <span className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-ab-muted">{read ? <Check className="h-3.5 w-3.5 text-ab-ink" /> : <q.icon className="h-3.5 w-3.5" />}{q.label}</span>
                  <span className="mt-1.5 line-clamp-3 text-[14px] font-bold leading-[19px] text-ab-text">{q.title}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
