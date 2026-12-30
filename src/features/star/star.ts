// "Find your star": light takes years to cross space, so for almost any day there is a star whose light, seen tonight,
// set out around then. When no star fits, the day's own light is still travelling out, and we say which star it reaches
// next. Everything is computed from the date and measured distances; nothing is stored. Pure, so it can be tested.
import { readArrival } from "@/features/arrival/arrival";
import { NEAR, type NearStar } from "./stars";

const DAY = 86_400_000, YEAR = 365.25;
export const KINDS = [
  { key: "born", chip: "I was born", when: "you were born", yours: "Your star is", card: "The day I was born" },
  { key: "met", chip: "We met", when: "you met", yours: "Your star together is", card: "The day we met" },
  { key: "child", chip: "My child was born", when: "your child was born", yours: "Your child's star is", card: "The day my child was born" },
  { key: "day", chip: "A day I keep", when: "of that day", yours: "The star of that day is", card: "A day I keep" },
] as const;
export type Kind = (typeof KINDS)[number];
export type Star = { name: string; ly: number; ra: number; dec: number; mag: number; con: string };
const star = ([name, ly, ra, dec, mag, con]: NearStar): Star => ({ name, ly, ra, dec, mag, con });

export type Found = {
  kind: Kind; date: string; long: string; year: number; age: number; star: Star;
  /** in: this star's light left around that day. out: that day's light has not reached this star yet. */
  way: "in" | "out"; passed: string | null; arrives: number;
};

export function readStar(slug: string | null | undefined, today = new Date()): { kind: Kind; at: Date } | null {
  const m = /^([a-z]+)-(\d{4}-\d{2}-\d{2})$/.exec(slug ?? ""), kind = KINDS.find((k) => k.key === m?.[1]), at = readArrival(m?.[2], today);
  return kind && at ? { kind, at } : null;
}
export const starSlug = (f: Pick<Found, "kind" | "date">) => `${f.kind.key}-${f.date}`;

export function findStar(kind: Kind, at: Date, today = new Date()): Found {
  const age = Math.max(0, (today.getTime() - at.getTime()) / DAY / YEAR);
  const close = Math.max(0.6, age * 0.012);                                   // as near as the distances are worth
  const cost = (s: NearStar) => Math.abs(s[1] - age) / close + (s[6] ? 0 : 0.5) + Math.max(0, s[4]) * 0.08;
  const fits = NEAR.filter((s) => Math.abs(s[1] - age) <= close).sort((a, b) => cost(a) - cost(b))[0];
  const next = NEAR.find((s) => s[1] > age) ?? NEAR[NEAR.length - 1], passed = NEAR.filter((s) => s[1] <= age).pop();
  const pick = star(fits ?? next);
  return {
    kind, age, star: pick, way: fits ? "in" : "out", passed: passed?.[0] ?? null, year: at.getUTCFullYear(),
    date: at.toISOString().slice(0, 10), long: at.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
    arrives: new Date(at.getTime() + pick.ly * YEAR * DAY).getUTCFullYear(),
  };
}

/** What the light has been doing, in one or two sentences. `yours` speaks to the person who entered the day. */
export function lightLine(f: Found, yours = true): string {
  const ly = f.star.ly.toFixed(1), when = yours && f.kind.key !== "day" ? `around the time ${f.kind.when}` : "around that day";
  if (f.way === "in") return `It is ${ly} light-years away. The light it sends you tonight set out ${when}, and it has been on its way to your eyes ever since.`;
  const far = f.age < 1 ? `${Math.max(1, Math.round(f.age * 12))} light-months` : `${f.age.toFixed(1)} light-years`;
  return `The light of that day left Earth and never stopped. It is ${far} out${f.passed ? `, already past ${f.passed}` : ""}, and it reaches ${f.star.name} around ${f.arrives}.`;
}
export const starTitle = (f: Found, yours = true) => (f.way === "out" ? `On its way to ${f.star.name}` : `${yours ? f.kind.yours : "The star of that day is"} ${f.star.name}`);
export const starShare = (f: Found) => (f.way === "in" ? `${f.kind.card}: tonight's light from ${f.star.name} set out around then. Which star is yours?` : `${f.kind.card}: its light is travelling through space and reaches ${f.star.name} around ${f.arrives}. Which star is yours?`);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** The month a star stands highest at nine in the evening. */
export function bestMonth(ra: number): string {
  const sun = (((ra / 15 - 9) % 24) + 24) % 24;                               // where the Sun is then, in hours from the March equinox
  return MONTHS[new Date(Date.UTC(2025, 2, 20) + (sun / 24) * YEAR * DAY).getUTCMonth()];
}
export function lookFor(s: Star): string {
  const where = s.dec > 45 ? " from the Northern Hemisphere" : s.dec < -45 ? " from the Southern Hemisphere" : "";
  const sky = s.mag <= 2 ? "It is bright enough to see from a city." : s.mag <= 3.6 ? "You can see it with your own eyes, away from street lights." : "You can see it with your own eyes under a dark sky.";
  return `Find it in ${s.con}, highest on ${bestMonth(s.ra)} evenings${where}. ${sky}`;
}
