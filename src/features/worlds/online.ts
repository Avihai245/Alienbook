// Playing with your account: who you are, who else is here, and the homes in real buildings. Pure rules, no network and no three.js.
import { joinMinds } from "./minds";
import { BEINGS, freshSave, type BeingKey, type Save, type ShipKind } from "./data";
import { CRAFTS } from "./cases";
import { LOANS, SHIPS } from "./economy";
import { readLoot } from "./raids";
import { readFiles } from "./files";
import { GARAGE, type CarLook } from "./garage";
import { trackOf } from "./tracks";

/** Everybody on Alienbook has a lineage. This is the body it walks in here. */
const BODY: Record<string, BeingKey> = { grey: "grey", arcturian: "grey", yahyel: "grey", essassani: "grey", hybrid: "grey", time_traveler: "grey", interdimensional: "grey", reptilian: "reptilian", draconian: "reptilian", nordic: "nordic", pleiadian: "nordic", anunnaki: "nordic", venusian: "nordic", andromedan: "nordic", tall_white: "nordic", orion: "nordic", lyran: "nordic", felinoid: "nordic", agarthan: "nordic", hathor: "nordic", starseed: "nordic", mantis: "mantis", insectoid: "mantis", blue_avian: "blue_avian", sirian: "blue_avian", aquatic: "blue_avian", atlantean: "blue_avian", lemurian: "blue_avian", human: "human" };
export const bodyOf = (species: string | null | undefined): BeingKey | null => (species && Object.hasOwn(BODY, species) ? BODY[species] : null);

export type Person = { tag: string; being: string; handle: string; name: string; avatar: string | null; friend: boolean; met: boolean; /** What they wear, as the server says. */ wear?: unknown };
export type Room = { topic: string; tag: string; people: Person[] };
/** One building with homes in it. */
export type Lot = { id: number; b: number; x: number; z: number; dx: number; dz: number; r: number; floors: number; price: number; name: string; taken: number; mine: number | null; top: string | null };
export type LotRow = [number, number, number, number, number, number, number, number, number, string, number, number | null, string | null];
export const lotOf = ([id, b, x, z, dx, dz, r, floors, price, name, taken, mine, top]: LotRow): Lot => ({ id, b, x, z, dx, dz, r, floors, price, name, taken, mine, top });
export type LotView = { id: number; name: string; floors: number; price: number; rent: number; back: number; taken: number; mine: number | null; people: { floor: number; handle: string; name: string; avatar: string | null }[] };
export type Owned = { lot: number; world: string; name: string; floor: number; floors: number; price: number; rent: number; waiting: number; x: number; z: number };
export type Life = { save: unknown; homes: Owned[]; met: number };
export const HOMES_MAX = 5;

// ——— where somebody is, small enough to send often ———
export type How = "foot" | "car" | "ship";
export type Where = { how: How; x: number; y: number; z: number; yaw: number; vx: number; vy: number; vz: number; /** The body, the car or the ship. */ look: string; color: string; /** In the air. */ air: boolean; fly: boolean; /** A human with the second body. */ woman?: boolean };
const HOW: How[] = ["foot", "car", "ship"], one = (n: number) => Math.round(n * 10) / 10, two = (n: number) => Math.round(n * 100) / 100;
export const pack = (w: Where): unknown[] => [HOW.indexOf(w.how), one(w.x), one(w.y), one(w.z), two(w.yaw), one(w.vx), one(w.vy), one(w.vz), w.look, w.color, (w.air ? 1 : 0) + (w.fly ? 2 : 0) + (w.woman ? 4 : 0)];
/** Reads what somebody sent. Anything that does not fit is dropped, never trusted. */
export function unpack(v: unknown): Where | null {
  if (!Array.isArray(v) || v.length !== 11) return null; const how = HOW[v[0] as number], n = v.slice(1, 8) as unknown[], look = v[8], color = v[9], f = v[10];
  if (!how || !n.every((q): q is number => typeof q === "number" && Number.isFinite(q) && Math.abs(q) < 20000) || typeof look !== "string" || typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color) || typeof f !== "number") return null;
  if (how === "foot" ? !BEINGS.some((b) => b.key === look) : how === "car" ? !Object.hasOwn(GARAGE, look) : ![...SHIPS, ...LOANS, ...CRAFTS].some((s) => s.key === look)) return null;
  const [x, y, z, yaw, vx, vy, vz] = n; if (Math.hypot(vx, vy, vz) > 400) return null; return { how, x, y, z, yaw, vx, vy, vz, look, color, air: !!(f & 1), fly: !!(f & 2), ...(f & 4 ? { woman: true } : {}) };
}
export type Look = { being: BeingKey } | { car: CarLook } | { ship: ShipKind };
/** Where they must be by now, if they went on the same way. After a second and a half we stop guessing. */
export const guess = (w: Where, age: number) => { const t = Math.min(1.5, Math.max(0, age)); return { x: w.x + w.vx * t, y: w.y + (w.how === "ship" || w.fly ? w.vy * t : 0), z: w.z + w.vz * t }; };
/** Whether the others need to hear where you are: often when somebody is close and you do something new, hardly ever otherwise. */
export function due(last: Where | null, age: number, now: Where, near: number): boolean {
  if (!last || last.how !== now.how || last.look !== now.look) return true; if (age > 12) return true; const least = near < 160 ? 0.3 : near < 700 ? 1.2 : 4; if (age < least) return false;
  const g = guess(last, age), off = Math.hypot(g.x - now.x, g.y - now.y, g.z - now.z), turned = Math.abs(((now.yaw - last.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI); return off > (near < 160 ? 0.5 : near < 700 ? 4 : 15) || (near < 160 && turned > 0.35);
}

// ——— gestures: the only way to talk ———
export const GESTURES = [{ key: "wave", name: "Wave" }, { key: "bow", name: "Bow" }, { key: "cheer", name: "Cheer" }, { key: "dance", name: "Dance" }] as const;
export type Gesture = (typeof GESTURES)[number]["key"];
export const gestureOf = (v: unknown): Gesture | null => GESTURES.find((g) => g.key === v)?.key ?? null;
/** Credits for greeting somebody new. */
export const MEET_PAY = 150;
/** Asking somebody to race, saying yes, and how it ended. */
export type RaceWord = { do: "ask" | "yes" | "done"; to: string; track: string; time: number };
export function raceWord(v: unknown): RaceWord | null { if (!Array.isArray(v)) return null; const [d, to, track, time] = v as unknown[]; return (d === "ask" || d === "yes" || d === "done") && typeof to === "string" && to.length < 20 && typeof track === "string" && trackOf(track) && typeof time === "number" && time >= 0 && time < 3600 ? { do: d, to, track, time } : null; }

/** One game out of two: the one on this device and the one kept with your account. The one that got further wins; a game that belongs to somebody else never does. */
export function joinSaves(here: Save, kept: Save | null, mine: boolean): Save {
  if (!mine) return kept ?? freshSave(); if (!kept) return here; const won = here.dust >= kept.dust ? here : kept, other = won === here ? kept : here;
  return { ...won, kept: [...new Set([...won.kept, ...other.kept])], loot: readLoot([...won.loot, ...other.loot]), files: readFiles([...won.files, ...other.files]), told: won.told ?? other.told, raid: won.raid.day >= other.raid.day ? won.raid : other.raid, found: [...new Set([...won.found, ...other.found])].slice(0, 200), minds: joinMinds(won.minds, other.minds), word: { ...other.word, ...won.word }, races: Object.fromEntries([...new Set([...Object.keys(won.races), ...Object.keys(other.races)])].map((k) => [k, Math.min(won.races[k] ?? 1e9, other.races[k] ?? 1e9)])) };
}
