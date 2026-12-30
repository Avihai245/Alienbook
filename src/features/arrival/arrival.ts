// The arrival file: what the sky and the Record were doing on the day someone was born. Everything is computed from the
// date alone, on the device or while rendering; nothing is stored. Pure, so it can be tested.
import { TIMELINE } from "@/features/atlas/timeline";
import type { TimelineEvent } from "@/features/atlas/types";
import { moonPhase, type MoonPhase } from "@/features/sky/sky";

const DAY = 86_400_000, YEAR = 365.25;
/** Stars you can see without a telescope and their distance in light-years (Hipparcos-era values, rounded as published). */
export const STARS: [string, number][] = [
  ["Sirius", 8.6], ["Procyon", 11.5], ["Altair", 16.7], ["Achird", 19.4], ["Xi Boötis", 22], ["Vega", 25], ["Chara", 27.4], ["Beta Comae Berenices", 29.8],
  ["Pollux", 33.7], ["Arcturus", 36.7], ["Porrima", 38.6], ["Capella", 42.5], ["Errai", 45], ["Alderamin", 48.8], ["Castor", 51], ["Caph", 54.5],
  ["Menkent", 59], ["Aldebaran", 65], ["Aljanah", 72], ["Alphecca", 75], ["Regulus", 79], ["Alioth", 83], ["Gacrux", 89], ["Algol", 93], ["Alpheratz", 97], ["Alhena", 105],
];

/** A real calendar date from 1900 up to today, as YYYY-MM-DD; anything else is null. */
export function readArrival(v: string | null | undefined, today = new Date()): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v ?? "");
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
  return +m[1] >= 1900 && d.getTime() - DAY / 2 <= today.getTime() ? d : null;
}

const eventTime = (e: TimelineEvent) => { const [y, m, d] = e.date.split("-").map(Number); return Date.UTC(y, m ? m - 1 : 6, d || (m ? 15 : 1), 12); };

export type Arrival = {
  date: string; long: string; moon: MoonPhase; lit: number;
  star: { name: string; ly: number; line: string };
  event: TimelineEvent; eventLine: string;
  /** Record entries dated after the arrival. */
  since: number;
};

export function arrivalFile(at: Date, today = new Date()): Arrival {
  const age = (today.getTime() - at.getTime()) / DAY / YEAR;
  const [name, ly] = STARS.reduce((a, b) => (Math.abs(b[1] - age) < Math.abs(a[1] - age) ? b : a));
  const gap = Math.round(Math.abs(ly - age)), years = (n: number) => `${n} ${n === 1 ? "year" : "years"}`;
  const line = Math.abs(ly - age) < 2.5 ? "around the time you were born" : ly > age ? `about ${years(gap)} before you were born` : `when you were about ${years(gap)} old`;
  const event = TIMELINE.reduce((a, b) => (Math.abs(eventTime(b) - at.getTime()) < Math.abs(eventTime(a) - at.getTime()) ? b : a));
  const days = Math.round((eventTime(event) - at.getTime()) / DAY), exact = event.date.length === 10, n = Math.abs(days);
  const when = n < 60 ? `${n} ${n === 1 ? "day" : "days"}` : n < 700 ? `${Math.round(n / 30.44)} months` : years(Math.round(n / YEAR));
  const eventLine = days === 0 && exact ? "The same day" : `${exact ? "" : "About "}${when} ${days < 0 ? "before" : "after"} you arrived`;
  const sky = moonPhase(at), lit = Math.round(sky.illumination * 100), way = sky.waxing ? "Waxing" : "Waning";
  // Named by the share that is lit, so the name always agrees with the picture and the number.
  const phase = lit <= 1 ? "New" : lit >= 99 ? "Full" : lit >= 45 && lit <= 55 ? (sky.waxing ? "First Quarter" : "Last Quarter") : `${way} ${lit < 45 ? "Crescent" : "Gibbous"}`;
  const moon = { ...sky, name: `${phase} Moon` };
  return {
    date: at.toISOString().slice(0, 10), long: at.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
    moon, lit, star: { name, ly, line }, event, eventLine,
    since: TIMELINE.filter((e) => eventTime(e) > at.getTime()).length,
  };
}

/** The lit part of the Moon as an SVG path on a disc of radius r around 0,0 (as seen from the northern hemisphere). */
export function moonPath(p: Pick<MoonPhase, "illumination" | "waxing">, r: number): string {
  const rx = Math.abs(1 - 2 * p.illumination) * r, right = p.waxing ? 1 : 0;
  const back = p.illumination < 0.5 ? 1 - right : right;
  return `M0 ${-r} A${r} ${r} 0 0 ${right} 0 ${r} A${rx.toFixed(2)} ${r} 0 0 ${back} 0 ${-r} Z`;
}
export const shareText = (a: Arrival) => `I arrived under a ${a.moon.name}, ${a.lit}% lit. When did you arrive?`;
