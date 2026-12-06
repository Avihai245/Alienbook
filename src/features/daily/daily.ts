// The Daily Signal: one small reason to come back each day. Everything is derived from the date and real content
// (a lineage dossier, its question, the event in the record nearest to today's anniversary), plus a visit streak
// kept on the device. Pure helpers, unit tested.
import { DOSSIERS } from "@/features/atlas/dossiers";
import { TIMELINE } from "@/features/atlas/timeline";
import type { Dossier, TimelineEvent } from "@/features/atlas/types";

const DAY = 86_400_000;
export const dayIndex = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** A different lineage each day, cycling through all of them. */
export const lineageOfDay = (d: Date): Dossier => DOSSIERS[((dayIndex(d) % DOSSIERS.length) + DOSSIERS.length) % DOSSIERS.length];

/** The fully-dated event whose anniversary is closest to today (within the year, wrapping). */
export function onThisDay(d: Date): { event: TimelineEvent; days: number; years: number } {
  const dated = TIMELINE.filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date));
  let best = dated[0], bestGap = 999;
  for (const e of dated) {
    const [, m, day] = e.date.split("-").map(Number);
    const ann = Date.UTC(d.getFullYear(), m - 1, day);
    const today = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    const gap = Math.min(Math.abs(ann - today), 365 * DAY - Math.abs(ann - today)) / DAY;
    if (gap < bestGap) { best = e; bestGap = gap; }
  }
  return { event: best, days: Math.round(bestGap), years: d.getFullYear() - best.year };
}

export type Streak = { last: string; count: number; best: number };
/** Next streak state for a visit on `today`: same day keeps it, yesterday extends it, anything else restarts at 1. */
export function nextStreak(prev: Streak | null, today: Date): Streak {
  const key = dayKey(today);
  if (!prev) return { last: key, count: 1, best: 1 };
  if (prev.last === key) return prev;
  const y = new Date(today); y.setDate(y.getDate() - 1);
  const count = prev.last === dayKey(y) ? prev.count + 1 : 1;
  return { last: key, count, best: Math.max(prev.best, count) };
}
