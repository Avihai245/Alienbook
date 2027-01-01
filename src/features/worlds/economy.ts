// Credits, karma, ships, jobs and homes. Pure data and rules, no three.js, so all of it can be tested.
// Credits exist only inside the game. The ones in this file are earned by playing. Bought credits live on the server
// (private.world_wallets) and never pay for a ship or an upgrade: see shop.ts.
import type { ShipKind, WorldKey } from "./data";
import { CRAFTS } from "./cases";

export type Ship = { key: ShipKind; name: string; line: string; price: number; /** Karma it asks for: a positive number to be good, a negative one to be feared. */ karma?: number; /** The Federation gives it to you at this rank, and it is never sold. */ rank?: number; color: string; /** 1 is normal. */ speed: number; turn: number; hull: number; pay: number };
export const SHIPS: Ship[] = [
  { key: "saucer", name: "Pebble", line: "The classic. Small, round, trusted since 1947.", price: 1500, color: "#a0d8ff", speed: 1, turn: 1.15, hull: 1, pay: 1 },
  { key: "delta", name: "Nightwing", line: "Dark, quiet and hard to look at.", price: 1500, color: "#6fdc6a", speed: 1.1, turn: 1, hull: 1.1, pay: 1 },
  { key: "arrow", name: "Halo", line: "White wings. It was never a bird.", price: 1500, color: "#ffd76a", speed: 1.15, turn: 1.05, hull: 0.95, pay: 1 },
  { key: "hauler", name: "Mule", line: "Slow and stubborn. Every job pays half as much again.", price: 4000, color: "#ffb060", speed: 0.85, turn: 0.75, hull: 1.8, pay: 1.5 },
  { key: "orb", name: "Mirror", line: "A perfect ball. It turns on nothing at all.", price: 7000, color: "#a0ffe0", speed: 1.1, turn: 2, hull: 1.1, pay: 1.1 },
  { key: "manta", name: "Manta", line: "Grown, not built. For those who were kind.", price: 10000, karma: 30, color: "#3ad0ff", speed: 1.3, turn: 1.4, hull: 1.3, pay: 1.15 },
  { key: "needle", name: "Needle", line: "The fastest thing in three galaxies. It only sells to the feared.", price: 14000, karma: -30, color: "#ff5a7a", speed: 1.75, turn: 0.95, hull: 0.8, pay: 1.1 },
  { key: "crown", name: "Crown", line: "A mothership of your own. Officers think twice.", price: 40000, color: "#d3f82b", speed: 1.2, turn: 0.8, hull: 3, pay: 1.4 },
  { key: "sentinel", name: "Sentinel", line: "What the Federation flies. Two blades, four engines, and nothing outruns it.", price: 0, rank: 3, color: "#6fc4ff", speed: 1.95, turn: 1.6, hull: 2.2, pay: 1.3 },
];
/** Ships nobody sells. */
export const LOANS: Ship[] = [{ key: "jet", name: "Night Heron", line: "The Federation built it to catch the others.", price: 0, color: "#ffb060", speed: 1.5, turn: 1.3, hull: 1.3, pay: 1 }];
export const shipOf = (k: ShipKind): Ship => SHIPS.find((s) => s.key === k) ?? LOANS.find((s) => s.key === k) ?? CRAFTS.find((s) => s.key === k) ?? SHIPS[0];

export type PerkKey = "heart" | "mind" | "twin" | "trail" | "spring" | "grace" | "dread";
export type Perk = { key: PerkKey; name: string; line: string; price: number; karma?: number };
export const PERKS: Perk[] = [
  { key: "spring", name: "Light feet", line: "Run a quarter faster and jump a third higher.", price: 2000 },
  { key: "heart", name: "Second heart", line: "Take twice as much before they catch you.", price: 2500 },
  { key: "twin", name: "Twin bolts", line: "Shoot twice as fast.", price: 3000 },
  { key: "trail", name: "Cold trail", line: "Officers forget you twice as fast.", price: 3500 },
  { key: "mind", name: "Quiet mind", line: "Your power comes back in half the time.", price: 4500 },
  { key: "grace", name: "Grace", line: "Your ship heals you, and people never run from you.", price: 6000, karma: 40 },
  { key: "dread", name: "Dread", line: "Every officer you knock down pays you 60 credits.", price: 6000, karma: -40 },
];

export type Home = { x: number; z: number; level: number };
/** What a home costs, level by level. */
export const HOMES = [{ price: 3000, name: "Dome", line: "A place of your own. You wake up here, and nobody follows you in." }, { price: 7000, name: "Garden", line: "Trees, light and a landing pad." }, { price: 18000, name: "Tower", line: "Seen from every hill. Your sign is on top." }];
/** Credits a home saves up for every minute you play, and the most it can hold. */
export const rent = (level: number) => [0, 40, 90, 200][level] ?? 0;
export const RENT_MAX = 2000;

// ——— karma: from -100 to 100 ———
export const DEEDS = { mission: 3, person: -5, car: -2, take: -2, ship: -3, hit: -3, signal: 1, cow: 0, thief: -1 } as const;
export const clampKarma = (n: number) => Math.max(-100, Math.min(100, Math.round(n)));
export function karmaName(n: number) { return n >= 70 ? "Luminous" : n >= 30 ? "Kind" : n > -30 ? "Unknown" : n > -70 ? "Shady" : "Feared"; }
/** The kind pay less. */
export const priceFor = (price: number, karma: number) => Math.round((price * (karma >= 70 ? 0.75 : karma >= 30 ? 0.88 : 1)) / 10) * 10;
/** Being known makes trouble come faster, being kind makes it come slower. */
export const heatFor = (karma: number) => (karma <= -30 ? 1.35 : karma >= 30 ? 0.75 : 1);
export const karmaOk = (need: number | undefined, karma: number) => need === undefined || (need >= 0 ? karma >= need : karma <= need);

// ——— jobs: a row of places to reach, in order ———
export type JobKind = "chapel" | "getaway" | "delivery" | "flight" | "postcards" | "taxi" | "courier" | "rings" | "streets" | "rescue" | "smuggle";
export type Step = { world: WorldKey; x: number; y: number; z: number; r: number; label: string; by: "car" | "ship" | "foot" | "any"; /** Must stand still there. */ stop?: boolean; /** A ring to fly or drive through. */ ring?: boolean };
export type Job = { kind: JobKind; name: string; line: string; pay: number; karma: number; within?: number; heat?: number; steps: Step[] };
type P = { x: number; y: number; z: number };
export type Site = { world: WorldKey; from: P; city: boolean; /** The highest thing under a point, roofs too, for things that hang in the air. */ spot: (near: P, min: number, max: number) => P; ground: (x: number, z: number) => number; /** A place on a street, `min` to `max` metres from a point. */ street: (near?: P, min?: number, max?: number) => P; places: Record<string, P>; /** Famous places: how high above each one its ring hangs. */ tour: { key: string; label: string; top: number }[]; /** Good spots for a picture. */ cards: { key: string; label: string }[] };
/** Where parcels go on each world. */
export const DROPS: Record<WorldKey, { place: string; label: string }> = { earth: { place: "diner", label: "Eclipse Diner, Las Vegas" }, newyork: { place: "square", label: "Times Square, New York" }, california: { place: "ferry", label: "The Ferry Building, San Francisco" }, giza: { place: "sphinx", label: "The Great Sphinx, Giza" }, roswell: { place: "hangar", label: "Hangar 84, Roswell" }, antarctica: { place: "station", label: "Aurora Station, Antarctica" }, moon: { place: "monolith", label: "The monolith, the Moon" }, mars: { place: "colony", label: "New Halo, Mars" }, veya: { place: "circle", label: "The circle of lights, Veya" }, nimbus: { place: "crown", label: "The highest island, Nimbus" }, draxis: { place: "throne", label: "The throne, Draxis" } };
const far: Record<WorldKey, number> = { earth: 0, newyork: 0, california: 0, giza: 0, roswell: 0, antarctica: 0, moon: 0, mars: 0, veya: 1, nimbus: 1, draxis: 2 };
const flat = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z), ten = (n: number) => Math.round(n / 10) * 10;

/** The jobs on offer now. The same dice give the same jobs. */
export function makeJobs(s: Site, r: () => number): Job[] {
  const at = (p: P, o: Omit<Step, "world" | "x" | "y" | "z">): Step => ({ world: s.world, x: p.x, y: p.y, z: p.z, ...o }), out: Job[] = [];
  if (s.city) {
    const k = s.places, near = (p: P, r: number, label: string, by: Step["by"], o: Partial<Step> = {}) => at(p, { r, label, by, ...o });
    const a = s.street(s.from, 60, 420), b = s.street(a, 450, 1700), d = flat(a, b) * 1.25;
    out.push({ kind: "taxi", name: "Taxi", line: "Somebody needs to be across town. They tip well for speed.", pay: ten(180 + d * 1.1), karma: 2, within: Math.round(28 + flat(s.from, a) / 9 + d / 12), steps: [at(a, { r: 7, label: "Pick them up", by: "car", stop: true }), at(b, { r: 8, label: "Drop them off", by: "car", stop: true })] });
    const way: Step[] = []; let q = s.street(s.from, 40, 260); for (let i = 0; i < 9; i++) { if (i) q = s.street(q, 160, 420); way.push(at(q, { r: 9, label: `Gate ${i + 1} of 9`, by: "car", ring: true })); }
    out.push({ kind: "streets", name: "Street race", line: "Nine gates through the city. No rules, one clock.", pay: 850, karma: 0, within: Math.round(way.reduce((t, w, i) => t + (i ? flat(way[i - 1], w) : flat(s.from, w)) / 11, 26)), steps: way });
    if (s.places.pier && s.places.gate) out.push({ kind: "smuggle", name: "No questions", line: "Take the box from the pier to the gate of Area 51. Someone will notice.", pay: 1500, karma: -6, heat: 3, steps: [at(s.places.pier, { r: 9, label: "Get the box", by: "any" }), at(s.places.gate, { r: 12, label: "Area 51, the gate", by: "any" })] });
    if (k.chapel) { const h = s.street(k.chapel, 400, 1500); out.push({ kind: "chapel", name: "Get them to the chapel", line: "Two people who met an hour ago. The chapel closes soon. Do not ask.", pay: ten(420 + flat(h, k.chapel) * 0.6), karma: 3, within: Math.round(30 + flat(s.from, h) / 9 + flat(h, k.chapel) / 12), steps: [near(h, 8, "Pick up the couple", "car", { stop: true }), near({ ...k.chapel, x: k.chapel.x + 9 }, 12, "The chapel", "car", { stop: true })] }); }
    if (k.lucky && k.port) out.push({ kind: "getaway", name: "Getaway driver", line: "Somebody comes out of the Lucky Star in a hurry. Get them to a ship at the port.", pay: 1300, karma: -4, heat: 2.5, steps: [near(k.lucky, 9, "Outside the Lucky Star", "car", { stop: true }), near(k.port, 26, "The port", "car", { stop: true })] });
    { const way: Step[] = []; let p = s.from, d2 = 0; for (let i = 0; i < 4; i++) { const n = s.street(p, 140, 560); d2 += flat(p, n); p = n; way.push(near(n, 8, i ? `Door ${i} of 3` : "Pick up the noodles", "car", { stop: true })); } out.push({ kind: "delivery", name: "Hot noodles", line: "Three doors, one bag, and it is getting cold.", pay: ten(260 + d2 * 0.8), karma: 1, within: Math.round(34 + d2 / 10), steps: way }); }
    if (s.tour.length > 3) { const far = s.tour.reduce((t, q, i) => t + (k[q.key] ? flat(i ? k[s.tour[i - 1].key] : s.from, k[q.key]) : 0), 0); out.push({ kind: "flight", name: `${s.tour.length === 5 ? "The five sights" : "The sights"} by air`, line: "Tourists from Saturn. They paid for all of it, and they paid well.", pay: ten(700 + far * 0.05), karma: 2, within: Math.round(50 + far / 60), steps: s.tour.map((q) => near({ x: k[q.key].x, y: k[q.key].y + q.top, z: k[q.key].z }, 22, q.label, "ship", { ring: true })) }); }
    if (s.cards.length > 1) out.push({ kind: "postcards", name: "Wish you were here", line: "Someone back home collects pictures of this city. Stand still in front of these places.", pay: 480 + s.cards.length * 60, karma: 2, steps: s.cards.map((q) => near(k[q.key], 8, q.label, "foot", { stop: true })) });
  } else {
    const p = s.spot(s.from, 220, 520); out.push({ kind: "rescue", name: "Lost signal", line: "An explorer went quiet out there. Go and stand next to them.", pay: 800, karma: 8, steps: [at(p, { r: 5, label: "Find the explorer", by: "foot" }), at(s.from, { r: 14, label: "Bring them back", by: "any" })] });
  }
  const n = 10, o = r() * 6.283, rings: Step[] = []; for (let i = 0; i < n; i++) { const a = o + i * 0.62, q = 170 + 120 * Math.sin(i * 1.3 + o), c = s.city ? 1 : 0.4, x = s.from.x * c + Math.cos(a) * q, z = s.from.z * c + Math.sin(a) * q; rings.push(at({ x, y: Math.max(Math.max(s.ground(x, z), 0) + 28, s.city ? 82 + 26 * Math.sin(i * 1.9) : 0), z }, { r: 13, label: `Ring ${i + 1} of ${n}`, by: "ship", ring: true })); }
  out.push({ kind: "rings", name: "Sky rings", line: "Ten rings in the sky. Fly through them before the light goes out.", pay: 900, karma: 0, within: 75, steps: rings });
  const to = (Object.keys(DROPS) as WorldKey[]).filter((w) => w !== s.world), w = to[Math.floor(r() * to.length)], hop = Math.abs(far[w] - far[s.world]);
  out.push({ kind: "courier", name: "Parcel to " + DROPS[w].label.split(", ")[1], line: `Fly it to ${DROPS[w].label}. It hums a little. That is normal.`, pay: 700 + hop * 900, karma: 2, steps: [{ world: w, x: 0, y: 0, z: 0, r: 12, label: DROPS[w].label, by: "any" }] });
  return out;
}
/** What a finished job pays: more with the right ship, and a tip for the time left. */
export const jobPay = (j: Job, left: number | null, shipPay: number, streak = 0) => ten((j.pay * shipPay + (j.within && left ? j.pay * 0.5 * Math.min(1, left / j.within) : 0)) * streakPay(streak));
/** Every job in a row pays a tenth more, up to double. Failing or dropping one starts the row again. */
export const streakPay = (streak: number) => 1 + Math.min(10, Math.max(0, streak)) / 10;
