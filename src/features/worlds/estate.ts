// Your house on the Strip, the cars and ships you keep there, and what you can do to them. Pure data and rules, no three.js.
// Everything here is paid for with credits earned by playing. Races use the same car and ship for everybody, so none of it helps there.
import type { CarLook } from "./garage";

// ——— the house ———
export const ROOM_KEYS = ["pool", "bays", "deck", "floor", "dome"] as const;
export type RoomKey = (typeof ROOM_KEYS)[number];
export type Room = { key: RoomKey; name: string; line: string; price: number };
export const ROOMS: Room[] = [
  { key: "pool", name: "Pool and terrace", line: "A long pool over the Strip, with palms, sunbeds and light under the water.", price: 4000 },
  { key: "bays", name: "Big garage", line: "Room for 12 cars instead of 6, under one long roof.", price: 6000 },
  { key: "deck", name: "Ship deck", line: "Nine places for your ships instead of three, each with its name on the floor.", price: 9000 },
  { key: "floor", name: "Upstairs", line: "A second floor of glass and a roof terrace with the whole Strip below it.", price: 14000 },
  { key: "dome", name: "Observatory", line: "A dome on the roof that opens at night, with a light you can see from the air.", price: 30000 },
];
/** Credits every room saves up for each minute you play. */
export const ROOM_RENT = 25;
/** Where the house stands in Las Vegas: the middle, and half its width and depth. */
export const PLOT = { x: -80, z: -440, hx: 42, hz: 34 };
export const baysOf = (rooms: readonly RoomKey[]) => (rooms.includes("bays") ? 12 : 6);
export const padsOf = (rooms: readonly RoomKey[]) => (rooms.includes("deck") ? 9 : 3);

// ——— cars ———
export const RIMS = { aero: "Aero", sport: "Sport", five: "Five spoke", off: "Off road" } as const;
export type Rim = keyof typeof RIMS;
export const WINGS = { lip: "Lip", wing: "Wing", tall: "Race wing" } as const;
export type Wing = keyof typeof WINGS;
export const PAINTS: [string, string][] = [["#d3f82b", "Lime"], ["#f4f4f2", "White"], ["#101114", "Black"], ["#8a8f96", "Silver"], ["#c8102e", "Red"], ["#ff7a1a", "Orange"], ["#f2c31a", "Yellow"], ["#0f7a5a", "Green"], ["#0f3bd6", "Blue"], ["#5a2ad0", "Violet"], ["#e85a9a", "Pink"], ["#7a4a2a", "Bronze"]];
export const LIGHTS: [string, string][] = [["#d3f82b", "Lime"], ["#6ad8ff", "Ice"], ["#ff3ad0", "Magenta"], ["#ff7a2a", "Ember"], ["#9a5aff", "Violet"]];
/** A car of your own. `motor` and `tyres` go from 0 to 3. */
export type OwnCar = { look: CarLook; paint: string; rims?: Rim; wing?: Wing; light?: string; motor: number; tyres: number; edition?: EditionKey };
export const MAX_CARS = 12, STEPS = 3;
/** Cars that fit in the garage. A bus does not. */
export const KEEPABLE: CarLook[] = ["one", "hyper", "coupe", "sedan", "suv", "pickup", "mini", "taxi", "limo", "agent", "pursuit"];
/** Cars whose colours belong to somebody else. */
export const FIXED: CarLook[] = ["agent", "pursuit", "taxi"];
/** Cars that were born with a wing. */
export const WINGED: CarLook[] = ["hyper", "pursuit"];
export const MOTOR = [2500, 6000, 14000], TYRES = [1500, 4000, 9000], RIM_PRICE = 1200, WING_PRICE: Record<Wing, number> = { lip: 900, wing: 1800, tall: 3200 }, LIGHT_PRICE = 1500, PAINT_PRICE = 300;
export const freeCar = (): OwnCar => ({ look: "one", paint: "#d3f82b", motor: 0, tyres: 0 });
/** What the work on it does: every step of the engine is 6% more speed and 10% more pull, every set of tyres 8% more grip. */
export const tuned = <T extends { top: number; pull: number; grip: number }>(s: T, c: Pick<OwnCar, "motor" | "tyres"> | null | undefined): T => (c ? { ...s, top: s.top * (1 + c.motor * 0.06), pull: s.pull * (1 + c.motor * 0.1), grip: s.grip * (1 + c.tyres * 0.08) } : s);

// ——— limited editions: one Alienbook car for every month, painted for something that happened in it ———
export const EDITION_KEYS = ["stephenville", "searchlight", "phoenix", "socorro", "mcminnville", "arnold", "roswell", "hopkinsville", "exeter", "pascagoula", "nimitz", "rendlesham"] as const;
export type EditionKey = (typeof EDITION_KEYS)[number];
/** `art` says which pattern lies over the paint: 1 stripes, 2 two colours, 3 a V of lights, 4 beams, 5 facets, 6 waves. */
export type Edition = { key: EditionKey; /** 0 is January. */ month: number; name: string; when: string; line: string; paint: string; second: string; art: number; rims: Rim; wing?: Wing; light: string; price: number };
const ed = (month: number, key: EditionKey, name: string, when: string, paint: string, second: string, art: number, rims: Rim, wing: Wing | undefined, light: string, price: number, line: string): Edition => ({ month, key, name, when, paint, second, art, rims, wing, light, price, line });
export const EDITIONS: Edition[] = [
  ed(0, "stephenville", "Stephenville", "January 8, 2008", "#1a2440", "#ffd27a", 4, "sport", "lip", "#ffb060", 18000, "People in a Texas town said that lights as bright as burning magnesium went over them, without a sound."),
  ed(1, "searchlight", "Searchlight", "February 25, 1942", "#23262b", "#f4f0dc", 4, "five", "wing", "#fff0c0", 18000, "Guns fired over Los Angeles for an hour at a raid nobody could find. Searchlights met in the sky, and the papers printed the picture."),
  ed(2, "phoenix", "Phoenix", "March 13, 1997", "#0b0c10", "#ffc45a", 3, "aero", "wing", "#ffb040", 22000, "Thousands of people in Arizona looked up at a wide V of lights. The Air Force said that some of them were flares."),
  ed(3, "socorro", "Socorro", "April 24, 1964", "#eceae4", "#c8202a", 2, "five", undefined, "#ff5a3a", 18000, "A police officer in New Mexico stopped a chase for a white egg on legs, with a red sign on its side."),
  ed(4, "mcminnville", "McMinnville", "May 11, 1950", "#b9bcc0", "#3a3d42", 2, "aero", "lip", "#dfe9ff", 18000, "A farmer in Oregon took two pictures of a metal disc over his yard. People still argue about them."),
  ed(5, "arnold", "Arnold", "June 24, 1947", "#dfe6ee", "#3a8ad8", 6, "sport", undefined, "#9fd8ff", 20000, "Nine shining objects by Mount Rainier. One pilot saw them, and the words flying saucer were in the papers that same week."),
  ed(6, "roswell", "Roswell", "July 8, 1947", "#c9ced6", "#7a4ad0", 5, "aero", "wing", "#b07aff", 25000, "An Army airfield said that it had a flying disc. A day later it said that it had a balloon."),
  ed(7, "hopkinsville", "Hopkinsville", "August 21, 1955", "#1f3a2a", "#c8d23a", 1, "off", undefined, "#c8ff3a", 18000, "A family in Kentucky said that small silver people with long arms came to their farmhouse, all night."),
  ed(8, "exeter", "Exeter", "September 3, 1965", "#8a1220", "#14161a", 1, "five", "lip", "#ff2a3a", 18000, "Two police officers and a teenager in New Hampshire watched five red lights go over a field, one after another."),
  ed(9, "pascagoula", "Pascagoula", "October 11, 1973", "#274a5a", "#8fdcff", 6, "aero", "lip", "#6ad8ff", 18000, "Two men were fishing in Mississippi when, they said, something with a blue light took them on board."),
  ed(10, "nimitz", "Nimitz", "November 14, 2004", "#f2f3f5", "#9aa4b2", 2, "sport", "tall", "#ffffff", 28000, "Navy pilots met a smooth white shape over the Pacific that moved like nothing they knew. They called it a Tic Tac."),
  ed(11, "rendlesham", "Rendlesham", "December 26, 1980", "#101511", "#e0443a", 5, "off", "wing", "#5aff8a", 22000, "Airmen from an American base went into an English forest after lights, and wrote about it in an official memo."),
];
export const editionOf = (k: string | undefined) => EDITIONS.find((e) => e.key === k);
/** The one you can buy this month. Months are counted in UTC, the same for everybody. */
export const editionNow = (d: Date) => EDITIONS[d.getUTCMonth()];
/** Whole days until the next one takes its place. */
export const editionDays = (d: Date) => Math.max(1, Math.ceil((Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - d.getTime()) / 86_400_000));
export const editionCar = (e: Edition): OwnCar => ({ look: "one", paint: e.paint, rims: e.rims, ...(e.wing ? { wing: e.wing } : {}), light: e.light, motor: 1, tyres: 1, edition: e.key });

// ——— ships ———
/** What you did to a ship: `drive` and `hull` go from 0 to 3. */
export type ShipWork = { drive: number; hull: number; light?: string };
export const DRIVE = [3000, 8000, 18000], HULL = [2500, 6000, 14000], SHIP_LIGHT = 1000;
/** Every drive is 8% faster and turns 8% quicker, every hull takes 20% more. */
export const worked = <T extends { speed: number; turn: number; hull: number }>(s: T, w: ShipWork | undefined): T => (w ? { ...s, speed: s.speed * (1 + w.drive * 0.08), turn: s.turn * (1 + w.drive * 0.08), hull: s.hull * (1 + w.hull * 0.2) } : s);

// ——— reading a save: anything that does not fit is dropped ———
const step = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(STEPS, Math.floor(v))) : 0), hex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v), has = <K extends string>(o: Record<K, unknown>, k: unknown): k is K => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);
export function readCars(v: unknown): OwnCar[] {
  const out: OwnCar[] = []; for (const q of Array.isArray(v) ? v : []) { const c = q as Partial<OwnCar> | null; if (!c || !KEEPABLE.includes(c.look as CarLook)) continue; out.push({ look: c.look as CarLook, paint: hex(c.paint) ? c.paint : "#8a8f96", motor: step(c.motor), tyres: step(c.tyres), ...(has(RIMS, c.rims) ? { rims: c.rims } : {}), ...(has(WINGS, c.wing) ? { wing: c.wing } : {}), ...(hex(c.light) ? { light: c.light } : {}), ...(editionOf(c.edition) ? { edition: c.edition } : {}) }); }
  return out.length ? out.slice(0, MAX_CARS) : [freeCar()];
}
export const readRooms = (v: unknown): RoomKey[] => (Array.isArray(v) ? ROOM_KEYS.filter((k) => v.includes(k)) : []);
export function readWork<K extends string>(v: unknown, kinds: readonly K[]): Partial<Record<K, ShipWork>> {
  const out: Partial<Record<K, ShipWork>> = {}; if (!v || typeof v !== "object") return out; for (const k of kinds) { const w = (v as Record<string, Partial<ShipWork> | undefined>)[k]; if (w && typeof w === "object") out[k] = { drive: step(w.drive), hull: step(w.hull), ...(hex(w.light) ? { light: w.light } : {}) }; } return out;
}
