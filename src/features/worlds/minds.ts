// The people who live in Every World: who they are, and what they remember about you. The same street always has the same
// people. What they say is written by us in `talk.ts`; nobody here is a real person, and nothing you do leaves the game.
import type { WorldKey } from "./data";

export const TRAITS = ["joker", "knower", "gossip", "grump", "dreamer", "sweet"] as const;
export type Trait = (typeof TRAITS)[number];
/** What somebody saw you do, or what you did to them. The order is part of the save. */
export const DID = ["met", "hit", "lifted", "car", "blast", "saw", "kind", "helped", "waited", "sorry"] as const;
export type Did = (typeof DID)[number];
/** What it does to how much they like you, from -100 to 100. */
const LIKE: Record<Did, number> = { met: 2, hit: -45, lifted: -35, car: -50, blast: -40, saw: -15, kind: 8, helped: 30, waited: 6, sorry: 14 };
export const isBad = (d: Did) => LIKE[d] < 0;
export type Soul = { id: string; name: string; job: string; trait: Trait; /** One of the peoples, or a human. */ alien: boolean };
/** How much they like you, how often you met, the last thing that matters, and the day. */
export type Mind = { like: number; met: number; did: Did; day: number };
export type Minds = Record<string, [number, number, number, number]>;
/** What the street says about you: the last thing that was seen in each world. */
export type Word = Partial<Record<WorldKey, [number, number]>>;

const NAMES = ["Alex", "Sam", "Riley", "Jordan", "Casey", "Robin", "Morgan", "Quinn", "Frankie", "Charlie", "Jamie", "Avery", "Dana", "Jules", "Kit", "Lou", "Max", "Nico", "Pat", "Remy", "Sasha", "Toni", "Val", "Billie", "Ari", "Cam", "Drew", "Eli", "Gray", "Harper", "Indy", "Jess", "Kai", "Lee", "Mika", "Noa", "Ollie", "Parker", "Reese", "Sky"];
const LAST = ["Abara", "Bell", "Castillo", "Doyle", "Eng", "Flores", "Goldman", "Haddad", "Ivers", "Jensen", "Kim", "Lopez", "Moss", "Novak", "Okafor", "Park", "Quist", "Rossi", "Singh", "Tran", "Usman", "Vance", "Wolfe", "Young", "Zhou"];
const FAR = ["Ooli", "Zeth", "Maruun", "Ixa", "Thessaly", "Vomm", "Ekki", "Suraya", "Pell", "Nnid", "Orro", "Lumen", "Kesh", "Yavi", "Tiik", "Bruma", "Saeth", "Wenn", "Ulo", "Ashka", "Dovi", "Rill", "Mophet", "Quill"];
const JOBS = ["bus driver", "nurse", "line cook", "accountant", "street musician", "dog walker", "locksmith", "night guard", "librarian", "plumber", "florist", "delivery rider", "history teacher", "sound engineer", "barber", "baker", "elevator mechanic", "crossword writer", "wedding singer", "roofer", "weather reporter", "tour guide", "retired pilot", "pharmacist", "window cleaner", "stand-up comedian"];
const VISITS = ["tourist, first time here", "exchange student", "retired star pilot", "field researcher", "honeymooner", "antenna salesperson", "language teacher", "food critic", "cloud architect", "diplomat on a day off", "sock collector", "long-distance cousin"];

/** A number out of a text. Always the same for the same text. */
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return h >>> 0; };
const pick = <T,>(l: readonly T[], h: number, salt: number) => l[(Math.imul(h ^ Math.imul(salt, 2654435761), 1597334677) >>> 0) % l.length];
/** How wide the block is that somebody lives on, in metres. */
export const BLOCK = 170;
/** Who lives here, with this face. `n` tells apart people who look alike on one block. */
export function soulOf(w: WorldKey, x: number, z: number, face: string, n = 0): Soul {
  const id = `${w}:${Math.floor(x / BLOCK)}:${Math.floor(z / BLOCK)}:${face}${n || ""}`, h = hash(id), alien = !/^p\d/.test(face);
  return { id, alien, name: alien ? pick(FAR, h, 1) : `${pick(NAMES, h, 1)} ${pick(LAST, h, 2)}`, job: pick(alien ? VISITS : JOBS, h, 3), trait: pick(TRAITS, h, 4) };
}

/** As many people as can remember you at once. After that, whoever cares least forgets. */
export const MINDS_MAX = 90;
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
export const mindOf = (m: Minds, id: string): Mind | null => { const q = Object.hasOwn(m, id) ? m[id] : null; return q ? { like: q[0], met: q[1], did: DID[q[2]], day: q[3] } : null; };
/** Somebody will remember this. Gives back how they feel now. */
export function remember(m: Minds, id: string, did: Did, today: number): Mind {
  const was = mindOf(m, id), again = !!was && was.did === did && was.day === today && !isBad(did), like = clamp((was?.like ?? 0) + (again ? 0 : LIKE[did]), -100, 100);
  // Small things do not push out big ones on the same day, and being sorry only heals so much.
  const keep = was && (did === "met" || did === "waited") && was.did !== "met" ? was.did : did, next: Mind = { like: did === "sorry" ? Math.min(like, 5) : like, met: Math.min(999, (was?.met ?? 0) + (did === "met" ? 1 : 0)), did: keep, day: today };
  delete m[id]; m[id] = [next.like, next.met, DID.indexOf(next.did), next.day];
  const all = Object.keys(m); if (all.length > MINDS_MAX) { let out = all[0], low = 1e9; for (const k of all) { if (k === id) continue; const v = m[k], c = Math.abs(v[0]) + v[1] * 2 - (today - v[3]) * 3; if (c < low) { low = c; out = k; } } delete m[out]; }
  return next;
}
/** What somebody thinks of you before you say a word: their own memory, or what the street says. */
export function opinion(m: Minds, word: Word, w: WorldKey, id: string, karma: number, today: number): { like: number; why: "self" | "heard" | "none"; did: Did | null; met: number; days: number } {
  const q = mindOf(m, id); if (q) return { like: q.like, why: "self", did: q.did, met: q.met, days: Math.max(0, today - q.day) };
  const s = word[w]; if (s && today - s[1] < 4 && hash(id) % 3 !== 0) { const d = DID[s[0]]; return { like: clamp(Math.round(LIKE[d] * 0.5 + karma * 0.2), -60, 60), why: "heard", did: d, met: 0, days: today - s[1] }; }
  return { like: Math.round(karma * 0.25), why: "none", did: null, met: 0, days: 0 };
}
export const feeling = (like: number) => (like >= 45 ? "Your friend" : like >= 15 ? "Likes you" : like > -15 ? "Does not know you well" : like > -45 ? "Wary of you" : "Angry with you");

/** Days since the start of 2026, where the player is. */
export const dayNumber = (d = new Date()) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 864e5);
const whole = (n: unknown, a: number, b: number): n is number => typeof n === "number" && Number.isInteger(n) && n >= a && n <= b;
/** Reads what was saved. Anything that does not fit is dropped. */
export function readMinds(v: unknown): Minds {
  const out: Minds = {}; if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [k, q] of Object.entries(v).slice(-MINDS_MAX)) if (/^[a-z]+:-?\d{1,4}:-?\d{1,4}:[a-z_0-9]{1,24}$/.test(k) && Array.isArray(q) && whole(q[0], -100, 100) && whole(q[1], 0, 999) && whole(q[2], 0, DID.length - 1) && whole(q[3], -400, 40000)) out[k] = [q[0], q[1], q[2], q[3]];
  return out;
}
export function readWord(v: unknown, worlds: readonly WorldKey[]): Word {
  const out: Word = {}; if (!v || typeof v !== "object") return out; for (const w of worlds) { const q = (v as Record<string, unknown>)[w]; if (Array.isArray(q) && whole(q[0], 0, DID.length - 1) && whole(q[1], -400, 40000)) out[w] = [q[0], q[1]]; } return out;
}
/** Two saves of one player, from two devices: whoever met you last is right. */
export function joinMinds(a: Minds, b: Minds): Minds { const out = { ...a }; for (const [k, q] of Object.entries(b)) if (!Object.hasOwn(out, k) || out[k][3] < q[3] || (out[k][3] === q[3] && out[k][1] < q[1])) out[k] = q; const l = Object.entries(out).sort((p, q) => p[1][3] - q[1][3]); return Object.fromEntries(l.slice(-MINDS_MAX)); }
