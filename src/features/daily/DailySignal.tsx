"use client";
// Daily Signal card at the top of the feed: the question of the day to answer, this day in the record,
// and tonight's moon. The streak lives on the server (the Today card), not here.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PenLine } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose } from "@/components/shell/compose-store";
import { lineageOfDay, onThisDay } from "./daily";

export function DailySignal() {
  const { user } = useAuth();
  const router = useRouter();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
  }, []);
  if (!now) return <div className="h-[168px] border-b border-ab-line" />;
  const d = lineageOfDay(now), otd = onThisDay(now);
  return (
    <section aria-label="Daily Signal" className="border-b border-ab-line p-3">
      <div className="relative overflow-hidden rounded-2xl border border-ab-line">
        <div className="relative p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-ab-ink">Daily Signal</p>
          </div>
          <p className="mt-2 max-w-[30ch] text-[18px] font-extrabold leading-6 text-ab-text">{d.question}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => (user ? compose.open({ text: `${d.question}\n\n` }) : router.push("/auth?next=/feed"))} className="flex h-9 items-center gap-1.5 rounded-full bg-ab-accent px-4 text-[13px] font-bold text-ab-onaccent"><PenLine className="h-4 w-4" />Answer today</button>
            <Link href="/atlas/timeline" className="flex h-9 max-w-full items-center rounded-full border border-ab-line2 bg-ab-bg/70 px-3 text-[12px] font-semibold text-ab-text backdrop-blur"><span className="truncate">{otd.days === 0 ? `${otd.years} years ago today` : otd.days <= 7 ? `This week in ${otd.event.year}` : `From the record, ${otd.event.year}`}: {otd.event.title}</span></Link>
          </div>
        </div>
      </div>
    </section>
  );
}
