// Breaking into a base: what stands there, what it pays, and what you have to show for it. Pure data and rules, no three.js.
// Weapons are only ever found here, in military bases and in the Federation's own stores. They work inside the fence and
// nowhere else, they knock people over for a while, and nobody is ever hurt for good.
import type { WorldKey } from "./data";

export type ArmKey = "pulse" | "frost" | "gravity" | "storm";
export type LootKey = ArmKey | "tank" | "jet";
export type Arm = { key: ArmKey; name: string; line: string; color: string; /** Seconds between shots. */ gap: number; /** How wide and how hard it lands. */ wide: number; push: number; /** Bolts in one shot. */ shots: number; /** Seconds that people stay down. */ still?: number };
export const ARMS: Arm[] = [
  { key: "pulse", name: "Pulse rifle", line: "Fast and light.", color: "#ff5a3a", gap: 0.1, wide: 2.6, push: 12, shots: 1 },
  { key: "frost", name: "Frost lance", line: "Whoever it touches stands down for ten seconds.", color: "#9ae8ff", gap: 0.45, wide: 6, push: 3, shots: 1, still: 10 },
  { key: "gravity", name: "Gravity cannon", line: "One slow shot that throws a truck.", color: "#b07aff", gap: 1, wide: 10, push: 25, shots: 1 },
  { key: "storm", name: "Storm launcher", line: "Five at a time, and no idea where.", color: "#ffd24a", gap: 0.7, wide: 4, push: 15, shots: 5 },
];
export const CANNON: Omit<Arm, "key"> = { name: "Tank cannon", line: "", color: "#ffb040", gap: 1.1, wide: 11, push: 26, shots: 1 };
export const armOf = (k: ArmKey) => ARMS.find((a) => a.key === k)!;
/** What getting each thing out through the fence pays, once a day. */
export const LOOT: { key: LootKey; name: string; pay: number }[] = [
  { key: "pulse", name: "Pulse rifle", pay: 600 }, { key: "frost", name: "Frost lance", pay: 800 }, { key: "gravity", name: "Gravity cannon", pay: 1200 }, { key: "storm", name: "Storm launcher", pay: 1500 }, { key: "tank", name: "The tank", pay: 2000 }, { key: "jet", name: "The jet", pay: 2500 },
];
/** Paid once, when you have had all six. */
export const LOOT_ALL = 6000;
/** The bases, where each one is, and what you can take there. */
export type BaseInfo = { w: WorldKey; at: string; name: string; fed: boolean; has: LootKey[] };
export const BASES: BaseInfo[] = [
  { w: "earth", at: "gate", name: "Area 51", fed: false, has: ["pulse", "frost", "tank", "jet"] },
  { w: "antarctica", at: "depot", name: "Federation store 9", fed: true, has: ["pulse", "storm", "tank", "jet"] },
  { w: "moon", at: "depot", name: "Federation store 4", fed: true, has: ["frost", "gravity", "tank"] },
  { w: "mars", at: "depot", name: "Federation store 7", fed: true, has: ["gravity", "storm", "tank"] },
];
export const baseOf = (w: WorldKey) => BASES.find((b) => b.w === w) ?? null;
/** What you got out today, and everything you ever got out. */
export type Raid = { day: string; got: LootKey[] };
export const readLoot = (v: unknown): LootKey[] => (Array.isArray(v) ? LOOT.map((l) => l.key).filter((k) => v.includes(k)) : []);
export function readRaid(v: unknown): Raid { const r = v as Partial<Raid> | null | undefined; return r && typeof r.day === "string" && /^\d{4}-\d\d-\d\d$/.test(r.day) ? { day: r.day, got: readLoot(r.got) } : { day: "", got: [] }; }
/** You got it out. What it pays, and what is written down. */
export function takeOut(k: LootKey, loot: readonly LootKey[], raid: Raid, day: string): { pay: number; first: boolean; all: boolean; loot: LootKey[]; raid: Raid } {
  const today = raid.day === day ? raid.got : [], first = !loot.includes(k), next = first ? readLoot([...loot, k]) : [...loot];
  return { pay: today.includes(k) ? 0 : LOOT.find((l) => l.key === k)!.pay, first, all: first && next.length === LOOT.length, loot: next, raid: { day, got: readLoot([...today, k]) } };
}
