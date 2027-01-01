// The week: every kind of being works for the neighborhoods it plays in, and all players together build one tower in Las Vegas.
// What you do counts where you do it. Nobody fights for it: jobs, races, stunts and finds count. Pure data and rules.
import { beingOf, type BeingKey, type WorldKey } from "./data";
import type { TaskKey } from "./live";

export type HoodKey = "strip" | "downtown" | "southend" | "spaceport" | "lakeside" | "desert" | "timessquare" | "midtown" | "lowertown" | "bridge" | "ferry" | "northbeach" | "lagoon" | "twinpeaks" | "goldengate" | "beyond";
export type Hood = { key: HoodKey; w: WorldKey | null; name: string; x: number; z: number };
/** You are in the one whose middle is nearest. Everything that is not in one of the three cities is "beyond". */
export const HOODS: Hood[] = [
  { key: "strip", w: "earth", name: "The Strip", x: -40, z: 150 }, { key: "downtown", w: "earth", name: "Downtown Las Vegas", x: 1400, z: -3300 }, { key: "southend", w: "earth", name: "The south end", x: 0, z: 3500 }, { key: "spaceport", w: "earth", name: "The spaceport", x: 1700, z: 2300 }, { key: "lakeside", w: "earth", name: "The lake", x: 4500, z: 46 }, { key: "desert", w: "earth", name: "The desert", x: -3900, z: 500 },
  { key: "timessquare", w: "newyork", name: "Times Square", x: 12, z: -40 }, { key: "midtown", w: "newyork", name: "Midtown", x: 450, z: 1100 }, { key: "lowertown", w: "newyork", name: "Downtown Manhattan", x: -2359, z: 4700 }, { key: "bridge", w: "newyork", name: "The Brooklyn Bridge", x: -700, z: 6000 },
  { key: "ferry", w: "california", name: "The waterfront", x: 2242, z: -1000 }, { key: "northbeach", w: "california", name: "North Beach", x: 1100, z: -2000 }, { key: "lagoon", w: "california", name: "The lagoon", x: -2551, z: -1995 }, { key: "twinpeaks", w: "california", name: "The hills", x: -2938, z: 3000 }, { key: "goldengate", w: "california", name: "The Golden Gate", x: -5199, z: -3850 },
  { key: "beyond", w: null, name: "Beyond the cities", x: 0, z: 0 },
];
export const hoodOf = (k: HoodKey) => HOODS.find((h) => h.key === k)!;
export function hoodAt(w: WorldKey | null, x: number, z: number): Hood {
  let b: Hood | null = null, d = Infinity; for (const h of HOODS) if (h.w && h.w === w) { const q = Math.hypot(h.x - x, h.z - z); if (q < d) { d = q; b = h; } } return b ?? hoodOf("beyond");
}
/** What counts, and how much. */
export const POINTS: Partial<Record<TaskKey, number>> = { live: 10, jobs: 6, race: 6, escape: 3, signals: 3, sight: 3, world: 2, cows: 1, stunts: 1 };
/** For a mission, and for getting something out of a base. */
export const BIG_POINTS = 8;
/** One player counts for at most this much in a day, so that no single person decides a week. The server holds to it. */
export const DAY_MAX = 150;
/** What everybody together needs for a floor of the tower. */
export const GOAL = 500;

export type Held = { being: BeingKey; points: number; /** Who comes next. */ next: BeingKey | null; behind: number };
export type Week = { week: string; total: number; /** What you did today. */ mine: number; hoods: Partial<Record<HoodKey, Held>>; /** The weeks that were won, oldest first. */ floors: { week: string; total: number }[] };
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0), day = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v);
export function readWeek(v: unknown): Week | null {
  const r = v as { week?: unknown; total?: unknown; mine?: unknown; hoods?: unknown; floors?: unknown } | null; if (!r || typeof r !== "object" || !day(r.week)) return null; const hoods: Week["hoods"] = {}, was = (r.hoods && typeof r.hoods === "object" ? r.hoods : {}) as Record<string, { being?: string; points?: unknown; next?: string | null; behind?: unknown } | undefined>;
  for (const h of HOODS) { const q = was[h.key]; if (q && num(q.points) && beingOf(q.being).key === q.being) hoods[h.key] = { being: q.being as BeingKey, points: num(q.points), next: q.next && beingOf(q.next).key === q.next ? (q.next as BeingKey) : null, behind: num(q.behind) }; }
  return { week: r.week, total: num(r.total), mine: num(r.mine), hoods, floors: (Array.isArray(r.floors) ? (r.floors as { week?: unknown; total?: unknown }[]) : []).flatMap((f) => (f && day(f.week) ? [{ week: f.week, total: num(f.total) }] : [])) };
}
/** One line about who holds a place. */
export function heldLine(w: Week, k: HoodKey, me: BeingKey): string {
  const h = w.hoods[k]; if (!h) return "Nobody holds it yet this week"; const n = beingOf(h.being).name; if (h.being === me) return h.next ? `Yours. ${beingOf(h.next).name} is ${h.behind} behind` : "Yours"; return `Held by ${n}, ${h.points} ${h.points === 1 ? "point" : "points"}`;
}
/** When this week ends, in milliseconds: the next Monday at midnight UTC. */
export const weekEnds = (week: string) => Date.parse(`${week}T00:00:00Z`) + 7 * 86_400_000;
