// What happens in the sky over every city, once an hour, for everybody at the same moment. It follows from the clock alone,
// so no server has to start it. Each one is a real case, played out again. Pure data, so it can be tested.
import type { CaseKey } from "./cases";

export type LiveKey = "lights" | "fall" | "mother" | "chase" | "stones";
export type Live = {
  key: LiveKey; name: string; /** What you do. */ goal: string; say: string; ship: CaseKey;
  /** Stay close to something that moves, for `n` seconds, or bring in `n` pieces. */ how: "stay" | "gather"; n: number; /** How near is near enough, in metres. */ r: number; pay: number; /** What one piece is called. */ piece?: string;
};
export const LIVES: Live[] = [
  { key: "lights", name: "Lights over the city", goal: "Stay under the lights", say: "Look up. Seven lights, and something dark between them. Stay under it and remember every detail.", ship: "vee", how: "stay", n: 45, r: 150, pay: 900 },
  { key: "fall", name: "Something came down", goal: "Bring in the pieces", say: "One of ours hit the ground. Find the pieces before somebody puts them in a hangar.", ship: "acorn", how: "gather", n: 8, r: 5, pay: 1000, piece: "Piece" },
  { key: "mother", name: "The mothership", goal: "Catch what it sends down", say: "Do not be afraid of the size. It brings gifts. Be there when they land.", ship: "mother", how: "gather", n: 10, r: 6, pay: 1200, piece: "Gift" },
  { key: "chase", name: "Faster than anything", goal: "Stay close to the Tic Tac", say: "It wants to play. Get in your ship and stay on it. Navy pilots could not.", ship: "tictac", how: "stay", n: 30, r: 140, pay: 1400 },
  { key: "stones", name: "Falling stars", goal: "Pick up the stones while they glow", say: "The sky is coming down in small pieces. They are still warm. Collect them.", ship: "acorn", how: "gather", n: 10, r: 5, pay: 1000, piece: "Stone" },
];
const HOUR = 3_600_000;
/** How long one lasts. */
export const LIVE_MS = 25 * 60_000;
export type Now = { /** Counts the hours, so each one is a different evening. */ id: number; live: Live; on: boolean; /** Milliseconds until it ends, or until it starts. */ left: number; starts: number };
const at = (id: number): Live => LIVES[((id % LIVES.length) + LIVES.length) % LIVES.length];
/** What is on now, or what comes next. */
export function liveNow(ms: number): Now { const id = Math.floor(ms / HOUR), into = ms - id * HOUR, on = into < LIVE_MS, n = on ? id : id + 1; return { id: n, live: at(n), on, left: on ? LIVE_MS - into : n * HOUR - ms, starts: n * HOUR }; }
/** The next few, this one included. */
export const liveList = (ms: number, n: number): Now[] => { const f = liveNow(ms); return Array.from({ length: n }, (_, i) => (i ? { id: f.id + i, live: at(f.id + i), on: false, left: (f.id + i) * HOUR - ms, starts: (f.id + i) * HOUR } : f)); };
/** Where the thing in the sky is, seen from the middle of it all. Everybody sees it in the same place. */
export function pathOf(key: LiveKey, id: number, s: number): [number, number, number] {
  const a = id * 2.399;
  if (key === "chase") { const t = s * 0.075 + Math.sin(s * 0.31) * 0.24; return [Math.sin(t + a) * 620 + Math.sin(t * 2.7) * 130, 150 + Math.sin(t * 1.9) * 70 + Math.sin(s * 0.9) * 8, Math.cos(t * 0.8 + a) * 560 + Math.cos(t * 3.1) * 110]; }
  if (key === "lights") { const t = s * 0.011 + a; return [Math.sin(t) * 420, 190, Math.cos(t) * 420]; }
  return [Math.sin(a) * 190, key === "mother" ? 300 : 0, Math.cos(a) * 190];
}

// ——— today ———
export type TaskKey = "drive" | "run" | "jobs" | "signals" | "stunts" | "escape" | "cows" | "snap" | "live" | "race" | "world" | "sight" | "slow" | "drift" | "air";
type Task = { key: TaskKey; n: number; text: string; unit?: string; pay: number; hard: 0 | 1 | 2 };
/** Three of these every day: one you do on the way, one that takes some work, one that takes you somewhere. */
export const TASKS: Task[] = [
  { key: "drive", n: 3000, text: "Drive 3 kilometers", unit: "m", pay: 250, hard: 0 }, { key: "run", n: 800, text: "Go 800 meters on foot", unit: "m", pay: 200, hard: 0 }, { key: "slow", n: 3, text: "Use slow motion 3 times", pay: 200, hard: 0 }, { key: "drift", n: 300, text: "Slide a car for 300 meters", unit: "m", pay: 250, hard: 0 }, { key: "air", n: 8000, text: "Fly 8 kilometers over a city", unit: "m", pay: 250, hard: 0 },
  { key: "jobs", n: 2, text: "Finish 2 jobs", pay: 500, hard: 1 }, { key: "stunts", n: 6, text: "Do 6 stunts in your ship", pay: 400, hard: 1 }, { key: "signals", n: 3, text: "Find 3 signals", pay: 450, hard: 1 }, { key: "cows", n: 4, text: "Beam up 4 cows", pay: 450, hard: 1 }, { key: "escape", n: 1, text: "Lose the Federation", pay: 450, hard: 1 },
  { key: "live", n: 1, text: "Take part in what happens on the hour", pay: 600, hard: 2 }, { key: "race", n: 1, text: "Finish a race", pay: 500, hard: 2 }, { key: "world", n: 1, text: "Land on another world", pay: 600, hard: 2 }, { key: "sight", n: 2, text: "Stand in front of 2 famous places", pay: 500, hard: 2 }, { key: "snap", n: 1, text: "Film a clip of 15 seconds", pay: 400, hard: 2 },
];
export const TODAY_ALL = 1000;
export type Today = { day: string; got: Partial<Record<TaskKey, number>>; /** Every one of today's three was done and paid. */ all: boolean };
export const freshToday = (day = ""): Today => ({ day, got: {}, all: false });
/** Today's three. Days are counted in UTC, as for the gift. */
export function tasksOf(day: string): Task[] { const d = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000) || 0; return ([0, 1, 2] as const).map((h) => { const l = TASKS.filter((t) => t.hard === h); return l[(d * (h + 1) + h * 2 + Math.floor(d / 5) * (h + 2)) % l.length]; }); }
/** Counts something you did. Gives back the task it finished, and whether that was the last of the three. */
export function tally(t: Today, key: TaskKey, n: number): { task: Task; all: boolean } | null {
  const mine = tasksOf(t.day), q = mine.find((x) => x.key === key); if (!q) return null; const was = t.got[key] ?? 0; if (was >= q.n) return null; t.got[key] = Math.min(q.n, was + n); if (t.got[key]! < q.n) return null;
  const all = !t.all && mine.every((x) => (t.got[x.key] ?? 0) >= x.n); if (all) t.all = true; return { task: q, all };
}
export function readToday(raw: unknown): Today {
  const v = raw as Partial<Today> | null; if (!v || typeof v !== "object" || typeof v.day !== "string" || !/^\d{4}-\d\d-\d\d$/.test(v.day) || !Number.isFinite(Date.parse(`${v.day}T00:00:00Z`))) return freshToday();
  const got: Today["got"] = {}, had = v.got && typeof v.got === "object" ? v.got : {}; for (const t of tasksOf(v.day)) { const n = Object.hasOwn(had, t.key) ? had[t.key] : undefined; if (typeof n === "number" && Number.isFinite(n) && n > 0) got[t.key] = Math.min(t.n, n); } return { day: v.day, got, all: v.all === true };
}
/** Minutes and seconds, or hours and minutes. */
export const inWords = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m}:${String(s % 60).padStart(2, "0")}`; };
