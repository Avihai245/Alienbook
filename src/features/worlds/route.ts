// Finding your way to anywhere: every place you can set as your destination, and the steps that take you there, by street,
// over open ground, between worlds and through black holes. Pure data and rules, no three.js.
import { GALAXIES, WORLDS, WORLD_KEYS, galaxyWith, nextGalaxy, planetOf, type GalaxyKey, type WorldKey } from "./data";
import { exhibitsOf } from "./evidence";

/** Where you want to go: a world, one of its places, or a point you touched on its map. */
export type Trip = { w: WorldKey; at?: string; x?: number; z?: number; label: string };
export type Spot = { w: WorldKey; at: string; label: string; kind: "place" | "sight" | "evidence" | "home" | "shop" };

/** The places of each world, by the name the world itself gives them. */
const PLACES: Record<WorldKey, [string, string, Spot["kind"]?][]> = {
  earth: [["home", "Your house", "home"], ["port", "Spaceport"], ["diner", "Eclipse Diner"], ["library", "The Open Files"], ["tower", "The tower everybody builds", "sight"], ["lakeCard", "The dancing water", "sight"], ["parisCard", "Little Paris", "sight"], ["pyramidCard", "The pyramid", "sight"], ["signCard", "The old sign", "sight"], ["needle", "The needle"], ["sphere", "The ball of light"], ["wheel", "The big wheel"], ["chapel", "The chapel"], ["pier", "The lake pier"], ["farm", "The farm"], ["gate", "Area 51, the gate"]],
  newyork: [["squareCard", "Times Square", "sight"], ["empireCard", "The Empire State Building", "sight"], ["chryslerCard", "The Chrysler Building", "sight"], ["tradeCard", "One World Trade Center", "sight"], ["bridge", "The Brooklyn Bridge"], ["liberty", "The lady with the light"]],
  california: [["ferryCard", "The Ferry Building", "sight"], ["pyramidCard", "The pyramid", "sight"], ["coitCard", "The white tower", "sight"], ["palaceCard", "The dome by the lagoon", "sight"], ["gate", "The Golden Gate Bridge"], ["island", "The island prison"], ["sutro", "The tower over the city"]],
  giza: [["sphinx", "The Great Sphinx"]], roswell: [["hangar", "Hangar 84"], ["debris", "The ranch"]], antarctica: [["station", "Aurora Station"], ["pole", "The striped pole", "sight"], ["shaft", "The hole in the ice"], ["under", "The lake under the ice", "sight"], ["craft", "The craft in the lake", "sight"], ["birds", "The penguins", "sight"], ["falls", "Blood Falls", "sight"], ["peak", "The pyramid mountain", "sight"], ["camp", "Little America IV, 1947"], ["cove", "Deception Island, 1965"], ["balloon", "The listening balloon"], ["depot", "Federation store 9"]], moon: [["monolith", "The monolith"], ["depot", "Federation store 4"]], mars: [["colony", "New Halo"], ["depot", "Federation store 7"]], veya: [["circle", "The circle of lights"]], nimbus: [["crown", "The highest island"]], draxis: [["throne", "The throne"]],
};
/** Every place you can go to, world by world. The stand of each world sells its pieces. */
let all_: Spot[] | null = null;
export const spots = (): Spot[] => (all_ ??= WORLD_KEYS.flatMap((w) => [...PLACES[w].map(([at, label, kind]): Spot => ({ w, at, label, kind: kind ?? "place" })), { w, at: "stand", label: `The collector in ${WORLDS[w].name.replace(/^The /, "the ")}`, kind: "shop" as const }, ...exhibitsOf(w).map((e): Spot => ({ w, at: "ev-" + e.key, label: e.title, kind: "evidence" }))]));
export const spotsOf = (w: WorldKey) => spots().filter((s) => s.w === w);
export const tripTo = (w: WorldKey, at?: string): Trip => { const s = at ? spots().find((q) => q.w === w && q.at === at) : undefined; return s ? { w, at: s.at, label: s.label } : { w, label: WORLDS[w].name }; };
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "");
/** Finds places by any words in their name or in the name of their world. */
export function findSpots(q: string, max = 8): Spot[] {
  const words = plain(q).split(" ").filter(Boolean); if (!words.length) return [];
  const all: Spot[] = [...WORLD_KEYS.map((w): Spot => ({ w, at: "", label: WORLDS[w].name, kind: "place" })), ...spots()];
  return all.map((s) => { const a = plain(s.label), b = plain(`${s.label} ${WORLDS[s.w].name} ${planetOf(s.w)} ${s.kind} ${galaxyWith(s.w).name}`); return { s, n: words.every((w) => b.includes(w)) ? (a.startsWith(words.join(" ")) ? 3 : words.every((w) => a.includes(w)) ? 2 : 1) + (s.at ? 0 : 0.5) : 0 }; }).filter((x) => x.n).sort((x, y) => y.n - x.n).slice(0, max).map((x) => x.s);
}
/** How many black holes lie between two galaxies. They lead round in one direction. */
export function holes(from: GalaxyKey, to: GalaxyKey): number { let n = 0, g = from; while (g !== to && n < GALAXIES.length) { g = nextGalaxy(g).key; n++; } return n; }

/** Where you are now, for the way from here. */
export type Here = { mode: "foot" | "car" | "ship" | "space" | "tunnel"; world: WorldKey | null; galaxy: GalaxyKey; /** The gate of Earth has let you in. */ cleared: boolean; /** Your ship stands close by. */ ship: boolean };
/** The steps from here to there, the next one first. */
export function legs(h: Here, t: Trip): string[] {
  const out: string[] = [], there = h.world === t.w, name = WORLDS[t.w].name, earth = planetOf(t.w) === "earth";
  if (there) { if (t.at || t.x !== undefined) out.push(`Go to ${t.label.replace(/^The /, "the ")}`); return out; }
  if (h.world) {
    if (h.mode === "foot" || h.mode === "car") out.push(h.ship ? "Get in your ship" : h.mode === "car" ? "Get out and call your ship" : "Call your ship and get in");
    if (earth && planetOf(h.world) === "earth") { out.push(`Fly up, and over to ${name}`); if (t.at || t.x !== undefined) out.push(`Go to ${t.label.replace(/^The /, "the ")}`); return out; }
    out.push("Fly straight up to space");
  }
  let g = h.galaxy; const to = galaxyWith(t.w).key; for (let i = 0; g !== to && i < GALAXIES.length; i++) { g = nextGalaxy(g).key; out.push(`Fly into the black hole, to ${g === "pinwheel" ? "the " : g === "milkyway" ? "the " : ""}${GALAXIES.find((q) => q.key === g)!.name}`); }
  if (earth && !(h.cleared && h.galaxy === to)) out.push("Pass the gate of Earth"); out.push(`Land ${earth ? "in" : "on"} ${name.replace(/^The /, "the ")}`); if (t.at || t.x !== undefined) out.push(`Go to ${t.label.replace(/^The /, "the ")}`); return out;
}
/** Reads the trip in a save. Anything that does not fit is dropped. */
export function readTrip(v: unknown): Trip | null {
  const t = v as Partial<Trip> | null; if (!t || typeof t !== "object" || !WORLD_KEYS.includes(t.w as WorldKey)) return null; const w = t.w as WorldKey; if (typeof t.at === "string") return spots().some((s) => s.w === w && s.at === t.at) ? tripTo(w, t.at) : null;
  const ok = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 12000; return ok(t.x) && ok(t.z) ? { w, x: t.x, z: t.z, label: typeof t.label === "string" ? t.label.slice(0, 60) : "The place you chose" } : tripTo(w);
}
