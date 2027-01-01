// The Galactic Federation: who may enter Earth, the tag you carry, your rank, and the work it has for you in space.
import type { Galaxy } from "./data";

/** Where every ship stops before Earth: the middle of the gate, and the radius you fly through. */
export const GATE = { at: [70, 46, -236] as [number, number, number], r: 19 };
export const WHY = [{ key: "look", say: "I am only looking", tag: "Observer" }, { key: "family", say: "I have family there", tag: "Family" }, { key: "work", say: "I have work to do", tag: "Worker" }, { key: "truth", say: "I want the truth", tag: "Seeker" }] as const;
export type Why = (typeof WHY)[number]["key"];
/** The tag that lets you into Earth. `day` is when it was given. */
export type Pass = { no: string; day: string; why: Why };
const LETTERS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
export function newPass(why: Why, now: Date, r: () => number): Pass { const c = (n: number) => Array.from({ length: n }, () => LETTERS[Math.floor(r() * LETTERS.length)]).join(""); return { no: `GF-${c(4)}-${c(4)}`, day: now.toISOString().slice(0, 10), why }; }
export function readPass(v: unknown): Pass | null { const p = v as Partial<Pass> | null | undefined; return p && typeof p.no === "string" && /^GF-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(p.no) && typeof p.day === "string" && /^\d{4}-\d\d-\d\d$/.test(p.day) && WHY.some((w) => w.key === p.why) ? { no: p.no, day: p.day, why: p.why! } : null; }

/** Your rank goes up with the work you finish for the Federation in space. */
export const RANKS = [{ at: 0, name: "Visitor", line: "You may enter Earth after a check at the gate." }, { at: 2, name: "Friend", line: "A quick check at the gate." }, { at: 6, name: "Deputy", line: "Fly through the gate without stopping." }, { at: 14, name: "Marshal", line: "Officers forget you in half the time." }] as const;
export const rankOf = (duty: number) => RANKS.reduce((a, r, i) => (duty >= r.at ? i : a), 0);
/** Seconds the scan at the gate takes: the first time, then less with every rank, and nothing for a Deputy. */
export const scanTime = (pass: Pass | null, duty: number) => (!pass ? 3.4 : rankOf(duty) >= 2 ? 0 : rankOf(duty) === 1 ? 1.1 : 1.9);
/** What arriving with the Federation after you costs. */
export const fineFor = (heat: number, credits: number) => Math.min(Math.ceil(Math.max(0, heat)) * 60, Math.floor(credits * 0.1));

export type DutyKind = "beacons" | "salvage" | "runner" | "rescue";
export type Duty = { kind: DutyKind; name: string; line: string; pay: number; karma: number; within?: number };
export const DUTIES: Duty[] = [
  { kind: "beacons", name: "Light the way", line: "Seven beacons went dark. Fly through each one and it wakes up.", pay: 900, karma: 3, within: 110 },
  { kind: "salvage", name: "What was left behind", line: "A freighter lost its cargo. Fly into the eight crates before they drift away.", pay: 1000, karma: 3, within: 130 },
  { kind: "runner", name: "The map seller", line: "Somebody sells maps of Earth to anyone who pays. Stay close behind them until the tracer holds. Nobody gets hurt.", pay: 1500, karma: 4, within: 120 },
  { kind: "rescue", name: "Too close to the edge", line: "A pilot is stuck near the black hole with no engine. Stop next to them, then tow them out.", pay: 1800, karma: 8 },
];
/** The body a duty starts from: Earth's gate at home, the first world elsewhere. */
export const homeOf = (g: Galaxy): [number, number, number] => (g.key === "milkyway" ? GATE.at : [g.bodies[0].at[0], g.bodies[0].at[1] + g.bodies[0].r * 1.9, g.bodies[0].at[2]]);
