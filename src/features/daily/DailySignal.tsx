"use client";
// Daily Signal card at the top of the feed: lineage of the day, the question to answer, this day in the record,
// tonight's moon, and the being's visit streak.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Flame, PenLine } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose } from "@/components/shell/compose-store";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import { SPECIES } from "@/features/species/species";
import { moonPhase } from "@/features/sky/sky";
import { lineageOfDay, nextStreak, onThisDay, type Streak } from "./daily";

const KEY = "alienbook_streak";

export function DailySignal() {
  const { user } = useAuth();
  const router = useRouter();
  const [now, setNow] = useState<Date | null>(null);
  const [streak, setStreak] = useState<Streak | null>(null);
  useEffect(() => {
    const d = new Date(); setNow(d);
    try { const s = nextStreak(JSON.parse(localStorage.getItem(KEY) ?? "null"), d); localStorage.setItem(KEY, JSON.stringify(s)); setStreak(s); } catch { /* storage unavailable */ }
  }, []);
  if (!now) return <div className="h-[168px] border-b border-ab-line" />;
  const d = lineageOfDay(now), s = SPECIES[d.key], otd = onThisDay(now), moon = moonPhase(now);
  return (
    <section aria-label="Daily Signal" className="border-b border-ab-line p-3">
      <div className="relative overflow-hidden rounded-2xl border border-ab-line">
        <div aria-hidden className="absolute inset-y-0 right-0 w-2/5 opacity-70 [mask-image:linear-gradient(to_left,black,transparent)]"><LineagePhoto species={d.key} /></div>
        <div className="relative p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-ab-ink">Daily Signal</p>
            {streak ? <span title={`Best: ${streak.best} days`} className="flex items-center gap-1 rounded-full bg-ab-accent/15 px-2 py-0.5 text-[12px] font-bold text-ab-ink"><Flame className="h-3.5 w-3.5" />{streak.count} day{streak.count > 1 ? "s" : ""}</span> : null}
          </div>
          <p className="mt-2 max-w-[30ch] text-[18px] font-extrabold leading-6 text-ab-text">{d.question}</p>
          <p className="mt-1 text-[13px] text-ab-muted">Today’s lineage: <Link href={`/atlas/${d.key}`} className="font-bold hover:underline" style={{ color: s.badgeColor }}>{s.name}</Link> · {moon.name}, {Math.round(moon.illumination * 100)}% lit</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => (user ? compose.open({ text: `${d.question}\n\n` }) : router.push("/auth?next=/feed"))} className="flex h-9 items-center gap-1.5 rounded-full bg-ab-accent px-4 text-[13px] font-bold text-ab-onaccent"><PenLine className="h-4 w-4" />Answer today</button>
            <Link href="/atlas/timeline" className="flex h-9 max-w-full items-center rounded-full border border-ab-line2 bg-ab-bg/70 px-3 text-[12px] font-semibold text-ab-text backdrop-blur"><span className="truncate">{otd.days === 0 ? `${otd.years} years ago today` : otd.days <= 7 ? `This week in ${otd.event.year}` : `From the record, ${otd.event.year}`}: {otd.event.title}</span></Link>
          </div>
        </div>
      </div>
    </section>
  );
}
