// The Daily Signal: five true events, put them in the order they happened, three tries. The same five for everyone, a new
// set at midnight UTC (like the karma day). Pure helpers, unit tested. Changing the pool changes the days to come.
import { EVENTS, type SignalEvent } from "./events";

const DAY = 86_400_000;
export const FIRST_DAY = Date.UTC(2027, 0, 1) / DAY;
export const TRIES = 3, SIZE = 5;
const GAP = 3;            // years between any two events of a day, so the order is never a coin toss
const REST = 5;           // days before an event may come back
export const today = (now = Date.now()) => Math.floor(now / DAY);
export const dayISO = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
export const numberOf = (day: number) => day - FIRST_DAY + 1;
export const msToNext = (now = Date.now()) => DAY - (now % DAY);

function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle<T>(list: T[], r: () => number): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const made: SignalEvent[][] = [];      // from FIRST_DAY on; each day looks back at the ones before it
function pick(i: number): SignalEvent[] {
  const r = rng(i + 1), used = new Set(made.slice(Math.max(0, i - REST), i).flat().map((e) => e.id)), out: SignalEvent[] = [];
  const take = (known: boolean, n: number) => {
    const pool = shuffle(EVENTS.filter((e) => e.known === known), r);
    for (const e of [...pool.filter((x) => !used.has(x.id)), ...pool.filter((x) => used.has(x.id))]) {
      if (!n) return;
      if (out.every((o) => Math.abs(o.year - e.year) >= GAP)) { out.push(e); n--; }
    }
  };
  take(true, 2); take(false, 3);
  return shuffle(out, r);
}
/** The five of a day, in the order they are shown. */
export function signalOf(day: number): SignalEvent[] {
  const i = Math.max(0, day - FIRST_DAY);
  while (made.length <= i) made.push(pick(made.length));
  return made[i];
}
/** The same five, oldest first. */
export const answerOf = (day: number) => signalOf(day).slice().sort((a, b) => a.year - b.year);

/** One try as five marks, oldest place first: "1" where the event is in its place. */
export const mark = (order: string[], answer: SignalEvent[]) => answer.map((e, i) => (order[i] === e.id ? "1" : "0")).join("");
export const isRows = (v: unknown): v is string => typeof v === "string" && /^[01]{5}(,[01]{5}){0,2}$/.test(v);
export const solved = (rows: string) => rows.endsWith("11111");
export const finished = (rows: string) => isRows(rows) && (solved(rows) || rows.split(",").length === TRIES);
export const grid = (rows: string) => rows.split(",").map((r) => r.replace(/1/g, "👽").replace(/0/g, "⚫")).join("\n");
export const shareText = (day: number, rows: string) => `Alienbook Daily Signal No. ${numberOf(day)}: ${solved(rows) ? rows.split(",").length : "X"}/${TRIES}\n${grid(rows)}`;
