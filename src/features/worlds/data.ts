// Every World: who you can be, where you can go and what happens. Pure data, no three.js, so it can be tested and shown on
// a page before the game itself is loaded.
import type { SpeciesKey } from "@/features/species/species";
import { HOMES, PERKS, RENT_MAX, SHIPS, clampKarma, type Home, type PerkKey } from "./economy";

export type BeingKey = Extract<SpeciesKey, "human" | "grey" | "reptilian" | "nordic" | "mantis" | "blue_avian">;
export type PowerKey = "slow" | "lift" | "shift" | "fly" | "leap" | "blink";
export type ShipKind = "saucer" | "delta" | "arrow" | "orb" | "manta" | "hauler" | "needle" | "crown";
export type Being = {
  key: BeingKey; name: string; line: string; power: PowerKey; powerName: string; powerLine: string;
  /** Seconds the power lasts (0: at once) and seconds before it can be used again. */
  lasts: number; rest: number; run: number; jump: number; height: number; ship: ShipKind; color: string;
};
export const BEINGS: Being[] = [
  { key: "grey", name: "Zeta Grey", line: "Small, quiet, and heavier things obey.", power: "lift", powerName: "Telekinesis", powerLine: "Lift the nearest car, cow or agent with your mind. Press again to throw it.", lasts: 12, rest: 3, run: 9.5, jump: 7, height: 1.4, ship: "saucer", color: "#a0d8ff" },
  { key: "reptilian", name: "Reptilian", line: "Strong, fast, and never who you think.", power: "shift", powerName: "Shapeshift", powerLine: "Look human for 20 seconds. Every agent loses you.", lasts: 20, rest: 25, run: 12, jump: 9, height: 2.1, ship: "delta", color: "#6fdc6a" },
  { key: "nordic", name: "Nordic", line: "Tall, calm, and not bound to the ground.", power: "fly", powerName: "Lightbody", powerLine: "Fly with no ship at all for 14 seconds.", lasts: 14, rest: 10, run: 10, jump: 7.5, height: 1.98, ship: "arrow", color: "#ffd76a" },
  { key: "mantis", name: "Mantis", line: "Ancient, patient, and it can leap a tower.", power: "leap", powerName: "Great leap", powerLine: "Jump over a building. The landing knocks everything back.", lasts: 0, rest: 4, run: 11, jump: 10, height: 2.25, ship: "saucer", color: "#d3f82b" },
  { key: "blue_avian", name: "Blue Avian", line: "Here, and then suddenly over there.", power: "blink", powerName: "Blink", powerLine: "Vanish and appear 30 metres ahead, through walls too.", lasts: 0, rest: 1.6, run: 10.5, jump: 9, height: 2.05, ship: "arrow", color: "#5aa8ff" },
  { key: "human", name: "Human", line: "No powers from the stars. Only nerve.", power: "slow", powerName: "Adrenaline", powerLine: "Slow the whole world down for 7 seconds. Not you.", lasts: 7, rest: 12, run: 10, jump: 7, height: 1.8, ship: "delta", color: "#ff9a5a" },
];
export const beingOf = (k: string | null | undefined): Being => BEINGS.find((b) => b.key === k) ?? BEINGS[0];

export type WorldKey = "earth" | "moon" | "mars" | "veya" | "nimbus" | "draxis";
export type World = {
  key: WorldKey; name: string; say: string; gravity: number; seed: number;
  zenith: string; horizon: string; ground: [string, string, string]; fog: number;
  /** Light from the sky's own star: colour and strength, and the soft light around. */
  sun: string; sunPower: number; soft: string; softPower: number;
  /** 0: no stars seen by day, 1: always a night sky. */
  stars: number; nebula: [string, string]; air: boolean;
};
export const WORLDS: Record<WorldKey, World> = {
  earth: { key: "earth", name: "Earth", say: "Halo City, coast and desert", gravity: 20, seed: 47, zenith: "#2b5f9f", horizon: "#efd8bd", ground: ["#94714f", "#b8946a", "#6d503c"], fog: 0.0009, sun: "#ffd9ae", sunPower: 4.4, soft: "#c6cfd8", softPower: 1.05, stars: 0, nebula: ["#2a2f7a", "#7a2a6a"], air: true },
  moon: { key: "moon", name: "The Moon", say: "One sixth of the weight", gravity: 4.2, seed: 11, zenith: "#000003", horizon: "#04050a", ground: ["#6d6d72", "#97979c", "#47474d"], fog: 0.00012, sun: "#fff4e2", sunPower: 3.6, soft: "#4a5a80", softPower: 0.5, stars: 1, nebula: ["#1a2050", "#30204a"], air: false },
  mars: { key: "mars", name: "Mars", say: "Red dust and a small colony", gravity: 9, seed: 23, zenith: "#2b1218", horizon: "#e08a58", ground: ["#a4492a", "#cf6f42", "#6b2b1d"], fog: 0.0013, sun: "#ffd9b0", sunPower: 2.6, soft: "#c07860", softPower: 1, stars: 0.45, nebula: ["#40203a", "#5a2a20"], air: true },
  veya: { key: "veya", name: "Veya", say: "The forest that glows", gravity: 14, seed: 88, zenith: "#0b0633", horizon: "#127a78", ground: ["#17324a", "#1f5a58", "#24204f"], fog: 0.0015, sun: "#9fd8ff", sunPower: 1.5, soft: "#5b6cff", softPower: 1.5, stars: 1, nebula: ["#0a8a8a", "#a02ac0"], air: true },
  nimbus: { key: "nimbus", name: "Nimbus", say: "Islands with nothing under them", gravity: 11, seed: 61, zenith: "#241a6e", horizon: "#ffb0c8", ground: ["#5c9f4e", "#86c860", "#7a6a8e"], fog: 0.0009, sun: "#ffe0c0", sunPower: 2.5, soft: "#b0a0ff", softPower: 1.4, stars: 0.6, nebula: ["#5a3ac0", "#ff6a9a"], air: true },
  draxis: { key: "draxis", name: "Draxis", say: "Fire, glass and a throne", gravity: 22, seed: 5, zenith: "#120206", horizon: "#b8441e", ground: ["#241a1e", "#3a2a2c", "#120d10"], fog: 0.0016, sun: "#ff8a5a", sunPower: 1.6, soft: "#a03a3a", softPower: 1.2, stars: 0.5, nebula: ["#6a1010", "#c05a10"], air: true },
};
export const WORLD_KEYS = Object.keys(WORLDS) as WorldKey[];

export type GalaxyKey = "milkyway" | "andromeda" | "pinwheel";
export type Body = { key: string; name: string; r: number; at: [number, number, number]; look: "earth" | "rock" | "red" | "gas" | "ringed" | "forest" | "cloud" | "lava"; colors: [string, string, string]; land?: WorldKey };
export type Galaxy = { key: GalaxyKey; name: string; say: string; star: { color: string; r: number; at: [number, number, number] }; nebula: [string, string]; hole: [number, number, number]; bodies: Body[] };
/** The black hole of each galaxy leads to the next one in this list, and the last leads home. */
export const GALAXIES: Galaxy[] = [
  { key: "milkyway", name: "Milky Way", say: "Home, for some of you", star: { color: "#ffe2a8", r: 260, at: [-3400, 300, 900] }, nebula: ["#2036a0", "#8a2a7a"], hole: [900, 500, -5200], bodies: [
    { key: "earth", name: "Earth", r: 90, at: [0, 0, 0], look: "earth", colors: ["#12406e", "#4a8a4a", "#d8c090"], land: "earth" },
    { key: "moon", name: "The Moon", r: 26, at: [330, 60, -210], look: "rock", colors: ["#6a6a70", "#a8a8ae", "#3c3c42"], land: "moon" },
    { key: "mars", name: "Mars", r: 56, at: [-900, -80, -1100], look: "red", colors: ["#8a3a20", "#d07a48", "#5a2214"], land: "mars" },
    { key: "saturn", name: "Saturn", r: 170, at: [1700, 160, -2100], look: "ringed", colors: ["#c8a878", "#ead8b0", "#8a6a4a"] },
  ] },
  { key: "andromeda", name: "Andromeda", say: "2.5 million light years from Earth", star: { color: "#a8d8ff", r: 220, at: [2800, 500, 1200] }, nebula: ["#0a9a9a", "#a030d0"], hole: [-1400, -300, -4800], bodies: [
    { key: "veya", name: "Veya", r: 84, at: [0, 0, 0], look: "forest", colors: ["#0a2a4a", "#14a08a", "#8a3ad0"], land: "veya" },
    { key: "nimbus", name: "Nimbus", r: 96, at: [1100, 140, -1300], look: "cloud", colors: ["#e8a0c0", "#fff0e8", "#7a5ad0"], land: "nimbus" },
    { key: "tides", name: "Tidefall", r: 190, at: [-1500, 260, -1900], look: "gas", colors: ["#1a4a8a", "#5ab0d8", "#0a204a"] },
  ] },
  { key: "pinwheel", name: "Pinwheel", say: "21 million light years from Earth", star: { color: "#ff7a4a", r: 380, at: [-2600, -200, -1500] }, nebula: ["#a01a10", "#e07a1a"], hole: [1500, 700, -4600], bodies: [
    { key: "draxis", name: "Draxis", r: 100, at: [0, 0, 0], look: "lava", colors: ["#1a0e10", "#ff5a1a", "#3a2024"], land: "draxis" },
    { key: "ember", name: "Ember", r: 180, at: [1500, -100, -1700], look: "gas", colors: ["#8a2a1a", "#e08a4a", "#3a1010"] },
  ] },
];
export const galaxyOf = (k: string | null | undefined): Galaxy => GALAXIES.find((g) => g.key === k) ?? GALAXIES[0];
export const nextGalaxy = (k: GalaxyKey): Galaxy => GALAXIES[(GALAXIES.findIndex((g) => g.key === k) + 1) % GALAXIES.length];
export const galaxyWith = (w: WorldKey): Galaxy => GALAXIES.find((g) => g.bodies.some((b) => b.land === w)) ?? GALAXIES[0];

/** What a mission asks for. `reach` is a place on a world; the others are things that happen in the game. */
export type Ask =
  | { do: "reach"; world: WorldKey; at: string; r: number }
  | { do: "drive" } | { do: "escape" } | { do: "board" } | { do: "beam"; n: number }
  | { do: "space" } | { do: "land"; world: WorldKey } | { do: "light" } | { do: "galaxy"; galaxy: GalaxyKey };
export type Mission = { key: string; name: string; goal: string; say: string; ask: Ask; pay: number; /** Agents come when it starts. */ heat?: number; /** Seconds to do it in. */ within?: number };
export const MISSIONS: Mission[] = [
  { key: "town", name: "New in town", goal: "Walk to the light at the Eclipse Diner", say: "You made it down. Good. Walk to the light, and act normal. Whatever that is here.", ask: { do: "reach", world: "earth", at: "diner", r: 7 }, pay: 100 },
  { key: "wheels", name: "Borrow some wheels", goal: "Get into any car", say: "They move around in metal boxes. Take one. We will give it back.", ask: { do: "drive" }, pay: 100 },
  { key: "pier", name: "Make it to the pier", goal: "Reach the pier before the time runs out", say: "Now see how fast it goes. West, to the water.", ask: { do: "reach", world: "earth", at: "pier", r: 12 }, pay: 200, within: 75 },
  { key: "noticed", name: "They noticed", goal: "Lose the agents: get far away, or out of sight", say: "Black cars behind you. Do not stop. They forget what they cannot see.", ask: { do: "escape" }, pay: 300, heat: 2 },
  { key: "call", name: "Call it with your mind", goal: "Call your ship, then get in", say: "Close your eyes. Think of your ship. It has been listening the whole time.", ask: { do: "board" }, pay: 200 },
  { key: "field", name: "Field study", goal: "Beam up 5 cows at the farm", say: "Nobody back home believes in cows. Bring five.", ask: { do: "beam", n: 5 }, pay: 400 },
  { key: "hangar", name: "The locked hangar", goal: "Get the star map out of Site 9", say: "They took something of ours in 1947. It is in the open hangar, in the desert. Go and get it.", ask: { do: "reach", world: "earth", at: "hangar", r: 7 }, pay: 600 },
  { key: "leave", name: "Leave Earth", goal: "Fly straight up until the sky turns black", say: "You have the map. Up. Keep going when the air stops.", ask: { do: "space" }, pay: 400, heat: 3 },
  { key: "step", name: "One small step", goal: "Land on the Moon and find the monolith", say: "It has been standing there longer than they have been walking. Touch it.", ask: { do: "reach", world: "moon", at: "monolith", r: 9 }, pay: 600 },
  { key: "light", name: "Faster than light", goal: "Go to light speed in open space", say: "Point at nothing, and let go.", ask: { do: "light" }, pay: 300 },
  { key: "hole", name: "The other side", goal: "Fly into the black hole", say: "Everyone says nothing comes out. We came out.", ask: { do: "galaxy", galaxy: "andromeda" }, pay: 1000 },
  { key: "home", name: "They were waiting", goal: "Land on Veya and walk into the circle of lights", say: "Down there. Every kind of being, in one place. They kept a place for you.", ask: { do: "reach", world: "veya", at: "circle", r: 10 }, pay: 1500 },
  { key: "islands", name: "Nothing underneath", goal: "Land on Nimbus and reach the highest island", say: "Do not look down. There is no down.", ask: { do: "reach", world: "nimbus", at: "crown", r: 10 }, pay: 1500 },
  { key: "throne", name: "The throne of glass", goal: "Cross the next black hole and climb the throne on Draxis", say: "One galaxy left. They say a king sits there. The chair is empty.", ask: { do: "reach", world: "draxis", at: "throne", r: 10 }, pay: 2500 },
];

/** Glowing signals to find on each world. */
export const SIGNALS_PER_WORLD = 12;
export const PAY = { signal: 50, cow: 40, car: 60, person: 30, escape: 75, ring: 25, world: 250 };

/** `dust` is everything ever earned and goes on the leaderboard. `credits` is what is left to spend. */
export type Save = {
  being: BeingKey; dust: number; credits: number; karma: number; mission: number; signals: Partial<Record<WorldKey, number[]>>; seen: WorldKey[]; world: WorldKey; beamed: number; jobs: number;
  ships: ShipKind[]; ship: ShipKind | null; perks: PerkKey[]; homes: Partial<Record<WorldKey, Home>>; safe: number;
};
export const freshSave = (being: BeingKey = "grey"): Save => ({ being, dust: 0, credits: 0, karma: 0, mission: 0, signals: {}, seen: [], world: "earth", beamed: 0, jobs: 0, ships: [], ship: null, perks: [], homes: {}, safe: 0 });
/** Reads a save made by any version of the game. Anything that does not fit is dropped, never trusted. */
export function readSave(raw: string | null): Save {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<Save> | null;
    if (!v || typeof v !== "object") return freshSave();
    const num = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n), int = (n: unknown, max: number) => (num(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0);
    const signals: Save["signals"] = {}, homes: Save["homes"] = {}, dust = int(v.dust, MAX_DUST), some = <T,>(all: T[], got: unknown) => (Array.isArray(got) ? all.filter((x) => got.includes(x)) : []);
    for (const w of WORLD_KEYS) {
      const s = v.signals?.[w]; if (Array.isArray(s)) signals[w] = [...new Set(s.filter((i) => Number.isInteger(i) && i >= 0 && i < SIGNALS_PER_WORLD))];
      const h = v.homes?.[w]; if (h && num(h.x) && num(h.z) && Math.hypot(h.x, h.z) < 1200 && num(h.level) && h.level >= 1) homes[w] = { x: h.x, z: h.z, level: Math.min(HOMES.length, Math.floor(h.level)) };
    }
    const ships = some(SHIPS.map((s) => s.key), v.ships), being = beingOf(v.being).key;
    return {
      being, dust, credits: v.credits === undefined ? dust : int(v.credits, MAX_DUST), karma: num(v.karma) ? clampKarma(v.karma) : 0, mission: int(v.mission, MISSIONS.length), signals, beamed: int(v.beamed, 1e6), jobs: int(v.jobs, 1e6),
      seen: some(WORLD_KEYS, v.seen), world: WORLD_KEYS.includes(v.world as WorldKey) ? v.world as WorldKey : "earth", ships, ship: ships.includes(v.ship as ShipKind) ? v.ship as ShipKind : null, perks: some(PERKS.map((p) => p.key), v.perks), homes, safe: int(v.safe, RENT_MAX),
    };
  } catch { return freshSave(); }
}
/** The most the leaderboard accepts (public.game_catalog, key every_world). */
export const MAX_DUST = 1_000_000;
