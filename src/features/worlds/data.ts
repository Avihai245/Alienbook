// Every World: who you can be, where you can go and what happens. Pure data, no three.js, so it can be tested and shown on
// a page before the game itself is loaded.
import { readMinds, readWord, type Minds, type Word } from "./minds";
import type { SpeciesKey } from "@/features/species/species";
import { STATIONS } from "./radio";
import { trackOf } from "./tracks";
import { rankOf, readPass, type DutyKind, type Pass } from "./federation";
import { CRAFTS, type CaseKey } from "./cases";
import { readLoot, readRaid, type LootKey, type Raid } from "./raids";
import { readFiles, readTold, type FileKey, type Told } from "./files";
import { freeCar, readCars, readRooms, readWork, type OwnCar, type RoomKey, type ShipWork } from "./estate";
import { freshToday, readToday, type Today } from "./live";
import { readKept, readWant } from "./collect";
import { readTrip, type Trip } from "./route";
import { HOMES, PERKS, RENT_MAX, SHIPS, clampKarma, type Home, type PerkKey } from "./economy";

export type BeingKey = SpeciesKey;
export type PowerKey = "slow" | "lift" | "shift" | "fly" | "leap" | "blink";
export type ShipKind = "saucer" | "delta" | "arrow" | "orb" | "manta" | "hauler" | "needle" | "crown" | "sentinel" | "jet" | CaseKey;
export type Being = {
  key: BeingKey; name: string; line: string; power: PowerKey; powerName: string; powerLine: string;
  /** Seconds the power lasts (0: at once) and seconds before it can be used again. */
  lasts: number; rest: number; run: number; jump: number; height: number; ship: ShipKind; color: string;
};
/** What a power does. Every people has its own name for the one it was born with. */
const POWERS: Record<PowerKey, { lasts: number; rest: number; line: string }> = {
  lift: { lasts: 12, rest: 3, line: "Lift the nearest car, cow or officer with your mind. Press again to throw it." },
  shift: { lasts: 20, rest: 25, line: "Look like somebody else for 20 seconds. Every officer loses you." },
  fly: { lasts: 14, rest: 10, line: "Fly with no ship at all for 14 seconds." },
  leap: { lasts: 0, rest: 4, line: "Jump over a building. The landing knocks everything back." },
  blink: { lasts: 0, rest: 1.6, line: "Vanish and appear 30 meters ahead, through walls too." },
  slow: { lasts: 7, rest: 12, line: "Slow the whole world down for 7 seconds. Not you." },
};
const one = (key: BeingKey, name: string, line: string, power: PowerKey, powerName: string, [run, jump, height]: [number, number, number]): Being => { const p = POWERS[power], c = CRAFTS.find((q) => q.people === key)!; return { key, name, line, power, powerName, powerLine: p.line, lasts: p.lasts, rest: p.rest, run, jump, height, ship: c.key, color: c.color }; };
export const BEINGS: Being[] = [
  one("grey", "Zeta Grey", "Small, quiet, and heavier things obey.", "lift", "Telekinesis", [9.5, 7, 1.5]),
  one("human", "Human", "No powers from the stars. Only nerve.", "slow", "Adrenaline", [10, 7, 1.84]),
  one("reptilian", "Reptilian", "Strong, fast, and never who you think.", "shift", "Shapeshift", [12, 9, 2.15]),
  one("nordic", "Nordic", "Tall, calm, and not bound to the ground.", "fly", "Lightbody", [10, 7.5, 2]),
  one("pleiadian", "Pleiadian", "Light on the feet, and lighter off them.", "fly", "Starlight", [10, 7.5, 1.89]),
  one("blue_avian", "Blue Avian", "Here, and then suddenly over there.", "blink", "Blink", [10.5, 9, 2.05]),
  one("mantis", "Mantis", "Ancient, patient, and it can leap a tower.", "leap", "Great leap", [11, 10, 2.2]),
  one("tall_white", "Tall White", "Says little. Moves cars without touching them.", "lift", "Silent hand", [9.8, 7, 2.28]),
  one("arcturian", "Arcturian", "Sees how things are built, and takes them apart.", "lift", "Architect's hand", [9.5, 7, 2.03]),
  one("sirian", "Sirian", "Patient as the sea, and as hard to stop.", "leap", "Tidal leap", [10.5, 9, 1.88]),
  one("andromedan", "Andromedan", "Never in one place for long.", "blink", "Drift", [10, 7.5, 1.99]),
  one("lyran", "Lyran", "First in, last out, and proud of it.", "leap", "Pounce", [12, 10, 2.03]),
  one("felinoid", "Felinoid", "Quick, curious, and always on its feet.", "leap", "Cat's leap", [12.2, 10.5, 1.83]),
  one("orion", "Orion", "Calm in the middle of anything.", "slow", "Battle calm", [11, 8, 2.02]),
  one("draconian", "Draconian", "Old blood, and wings that remember.", "fly", "Wings of Draco", [11.5, 9, 2.3]),
  one("insectoid", "Insectoid", "One body. Many minds behind it.", "lift", "Hive mind", [11, 9.5, 2.05]),
  one("yahyel", "Yahyel", "Could be your neighbour. Might be.", "shift", "Familiar face", [10, 7.5, 1.78]),
  one("essassani", "Essassani", "Takes nothing seriously except joy.", "fly", "Play", [10, 8, 1.76]),
  one("hybrid", "Hybrid", "Half from here. That half can hide.", "shift", "Human side", [10, 7.5, 1.75]),
  one("aquatic", "Aquatic", "Moves as if the air were water.", "slow", "Still water", [10, 8, 1.82]),
  one("time_traveler", "Time Traveler", "Has seen how today ends.", "slow", "Stop the clock", [10, 7, 1.83]),
  one("interdimensional", "Interdimensional", "Doors are only a suggestion.", "blink", "Fold", [10, 7.5, 1.93]),
  one("anunnaki", "Anunnaki", "Remembers the first city, and who built it.", "lift", "Heavy hand", [10.8, 8, 2.33]),
  one("hathor", "Hathor", "One note from her, and the world holds its breath.", "slow", "Long note", [10, 7.5, 1.92]),
  one("venusian", "Venusian", "Everybody looks. Nobody can say at whom.", "shift", "Dazzle", [10, 7.5, 1.86]),
  one("agarthan", "Agarthan", "Knows the ground from the other side.", "leap", "Crystal spring", [10.5, 9, 1.84]),
  one("lemurian", "Lemurian", "Gentle with everything, trucks too.", "lift", "Gentle hand", [9.8, 7.5, 1.84]),
  one("atlantean", "Atlantean", "Lost a continent. Kept the science.", "blink", "Crystal gate", [10.2, 7.5, 1.94]),
  one("starseed", "Starseed", "Still remembering. It is coming back fast.", "fly", "Remembering", [10, 7.5, 1.73]),
];
export const beingOf = (k: string | null | undefined): Being => BEINGS.find((b) => b.key === k) ?? BEINGS[0];

/** The picture of a face, made from the same model that walks in the game. */
export const faceOf = (k: BeingKey, woman = false) => `/games/worlds/faces/${k === "human" && woman ? "human_f" : k}.webp`;

export type WorldKey = "earth" | "newyork" | "california" | "giza" | "roswell" | "antarctica" | "moon" | "mars" | "veya" | "nimbus" | "draxis";
export type World = {
  key: WorldKey; name: string; say: string; gravity: number; seed: number;
  zenith: string; horizon: string; ground: [string, string, string]; fog: number;
  /** Light from the sky's own star: colour and strength, and the soft light around. */
  sun: string; sunPower: number; soft: string; softPower: number;
  /** 0: no stars seen by day, 1: always a night sky. */
  stars: number; nebula: [string, string]; air: boolean;
};
export const WORLDS: Record<WorldKey, World> = {
  earth: { key: "earth", name: "Las Vegas", say: "The whole city, the desert and Area 51", gravity: 20, seed: 47, zenith: "#2a3f86", horizon: "#f2b48a", ground: ["#94714f", "#b8946a", "#6d503c"], fog: 0.00017, sun: "#ffc48a", sunPower: 4, soft: "#b9b8d8", softPower: 0.95, stars: 0, nebula: ["#2a2f7a", "#7a2a6a"], air: true },
  newyork: { key: "newyork", name: "New York", say: "Manhattan, street by street", gravity: 20, seed: 52, zenith: "#2c4a94", horizon: "#e8c0a0", ground: ["#6f7a58", "#87906a", "#6a6458"], fog: 0.0002, sun: "#ffd2a0", sunPower: 3.8, soft: "#b8c0dc", softPower: 1, stars: 0, nebula: ["#2a2f7a", "#7a2a6a"], air: true },
  california: { key: "california", name: "San Francisco", say: "California: the hills, the bay and the bridge", gravity: 20, seed: 73, zenith: "#2f5fae", horizon: "#f0cba8", ground: ["#8a8250", "#a69a62", "#7a6a50"], fog: 0.00021, sun: "#ffd8a8", sunPower: 3.9, soft: "#bcc6e0", softPower: 1, stars: 0, nebula: ["#2a2f7a", "#7a2a6a"], air: true },
  giza: { key: "giza", name: "Giza", say: "The pyramids, the Sphinx and what was found in Egypt", gravity: 20, seed: 29, zenith: "#2f66b4", horizon: "#ecd0a4", ground: ["#c2a06c", "#d4b684", "#a08258"], fog: 0.00034, sun: "#ffe0b0", sunPower: 4, soft: "#c4c4d4", softPower: 1, stars: 0, nebula: ["#2a2f7a", "#7a2a6a"], air: true },
  roswell: { key: "roswell", name: "Roswell, 1947", say: "The ranch, the air field and the front page", gravity: 20, seed: 47, zenith: "#2f5ca8", horizon: "#eec8a0", ground: ["#a08a5c", "#b39c6a", "#8a6f50"], fog: 0.00032, sun: "#ffd8a4", sunPower: 3.9, soft: "#bcc2da", softPower: 1, stars: 0, nebula: ["#2a2f7a", "#7a2a6a"], air: true },
  antarctica: { key: "antarctica", name: "Antarctica", say: "The last place on Earth with secrets, and what lies under the ice", gravity: 20, seed: 211, zenith: "#1f4f9a", horizon: "#e6dcec", ground: ["#aebccb", "#c3cfdb", "#7fa6c8"], fog: 0.00042, sun: "#ffe2c0", sunPower: 3.4, soft: "#b4c8ea", softPower: 1.15, stars: 0.35, nebula: ["#1a7a6a", "#3a3a9a"], air: true },
  moon: { key: "moon", name: "The Moon", say: "One sixth of the weight", gravity: 4.2, seed: 11, zenith: "#000003", horizon: "#04050a", ground: ["#6d6d72", "#97979c", "#47474d"], fog: 0.00012, sun: "#fff4e2", sunPower: 3.6, soft: "#4a5a80", softPower: 0.5, stars: 1, nebula: ["#1a2050", "#30204a"], air: false },
  mars: { key: "mars", name: "Mars", say: "Red dust and a small colony", gravity: 9, seed: 23, zenith: "#2b1218", horizon: "#e08a58", ground: ["#a4492a", "#cf6f42", "#6b2b1d"], fog: 0.0013, sun: "#ffd9b0", sunPower: 2.6, soft: "#c07860", softPower: 1, stars: 0.45, nebula: ["#40203a", "#5a2a20"], air: true },
  veya: { key: "veya", name: "Veya", say: "The forest that glows", gravity: 14, seed: 88, zenith: "#0b0633", horizon: "#127a78", ground: ["#23403a", "#3a6a4c", "#3a3350"], fog: 0.0015, sun: "#bfe4ff", sunPower: 2, soft: "#9fc0b8", softPower: 1.2, stars: 1, nebula: ["#0a8a8a", "#a02ac0"], air: true },
  nimbus: { key: "nimbus", name: "Nimbus", say: "Islands with nothing under them", gravity: 11, seed: 61, zenith: "#241a6e", horizon: "#ffb0c8", ground: ["#5c9f4e", "#86c860", "#7a6a8e"], fog: 0.0009, sun: "#ffe0c0", sunPower: 2.5, soft: "#b0a0ff", softPower: 1.4, stars: 0.6, nebula: ["#5a3ac0", "#ff6a9a"], air: true },
  draxis: { key: "draxis", name: "Draxis", say: "Fire, glass and a throne", gravity: 22, seed: 5, zenith: "#120206", horizon: "#b8441e", ground: ["#4a3a3a", "#6a5048", "#2c2426"], fog: 0.0013, sun: "#ffb080", sunPower: 3, soft: "#b88078", softPower: 1.5, stars: 0.5, nebula: ["#6a1010", "#c05a10"], air: true },
};
export const WORLD_KEYS = Object.keys(WORLDS) as WorldKey[];
/** The cities and sites you can visit on Earth, and where each one is on its globe (degrees north and east). */
export const CITIES: { key: WorldKey; at: [number, number] }[] = [{ key: "earth", at: [36.1, -115.2] }, { key: "newyork", at: [40.8, -74] }, { key: "california", at: [37.8, -122.4] }, { key: "roswell", at: [33.4, -104.5] }, { key: "giza", at: [30, 31.1] }, { key: "antarctica", at: [-77.5, 106] }];
/** The planet a world is on. */
export const planetOf = (w: WorldKey): WorldKey => (CITIES.some((c) => c.key === w) ? "earth" : w);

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
export const galaxyWith = (w: WorldKey): Galaxy => GALAXIES.find((g) => g.bodies.some((b) => b.land === planetOf(w))) ?? GALAXIES[0];

/** What a mission asks for. `reach` is a place on a world; the others are things that happen in the game. */
export type Ask =
  | { do: "reach"; world: WorldKey; at: string; r: number }
  | { do: "drive" } | { do: "escape" } | { do: "board" } | { do: "beam"; n: number }
  | { do: "take" } | { do: "job" } | { do: "own" } | { do: "nest" }
  | { do: "space" } | { do: "land"; world: WorldKey } | { do: "light" } | { do: "galaxy"; galaxy: GalaxyKey }
  /** Be let through the gate of Earth, or finish work for the Federation in space. */
  | { do: "pass" } | { do: "duty"; kind?: DutyKind }
  /** Get a file out of a base, and decide what happens to all four. */
  | { do: "file"; file: FileKey } | { do: "choose" };
export type Mission = { key: string; name: string; goal: string; say: string; ask: Ask; pay: number; /** Officers come when it starts. */ heat?: number; /** Seconds to do it in. */ within?: number };
export const MISSIONS: Mission[] = [
  { key: "town", name: "New in town", goal: "Walk to the light at the Eclipse Diner", say: "You made it down. Good. Walk to the light, and act normal. Whatever that is here.", ask: { do: "reach", world: "earth", at: "diner", r: 7 }, pay: 150 },
  { key: "wheels", name: "Borrow some wheels", goal: "Get into any car", say: "They move around in metal boxes. Take one. We will give it back.", ask: { do: "drive" }, pay: 150 },
  { key: "pier", name: "Make it to the pier", goal: "Reach the lake pier before the time runs out", say: "Now see how fast it goes. East on Flamingo Road, all the way out of town, to the water.", ask: { do: "reach", world: "earth", at: "pier", r: 12 }, pay: 300, within: 260 },
  { key: "noticed", name: "They noticed", goal: "Lose the Federation: get far away, or out of sight", say: "White cars, red and blue light. That is the Galactic Federation, and you came in without asking. Do not stop. They forget what they cannot see.", ask: { do: "escape" }, pay: 300, heat: 2 },
  { key: "call", name: "Call it with your mind", goal: "Call your ship, then get in", say: "Close your eyes. Think of your ship. It has been listening the whole time.", ask: { do: "board" }, pay: 300 },
  { key: "needle", name: "Park on the Spindle", goal: "Land on top of the Spindle tower and step out", say: "See the tall one with the round head? They charge people to go up there. Park on it.", ask: { do: "reach", world: "earth", at: "needle", r: 13 }, pay: 500 },
  { key: "field", name: "Field study", goal: "Beam up 5 cows at the farm", say: "Nobody back home believes in cows. Bring five.", ask: { do: "beam", n: 5 }, pay: 600 },
  { key: "work", name: "An honest living", goal: "Finish any job", say: "Ships cost money here. Somebody always needs something. Take a job and see it through.", ask: { do: "job" }, pay: 500 },
  { key: "take", name: "They leave them out", goal: "Walk up to a parked ship and take it", say: "Next to the diner, and at the spaceport by the Strip, they park ships in the open. Walk up to one you like and get in.", ask: { do: "take" }, pay: 500 },
  { key: "hangar", name: "The locked hangar", goal: "Get the star map out of Area 51", say: "They took something of ours in 1947. It is in the open hangar, in the desert west of town. Go and get it.", ask: { do: "reach", world: "earth", at: "hangar", r: 7 }, pay: 600 },
  { key: "leave", name: "Leave Earth", goal: "Fly straight up until the sky turns black", say: "You have the map. Up. Keep going when the air stops.", ask: { do: "space" }, pay: 400, heat: 3 },
  { key: "gate", name: "Papers, please", goal: "Fly into the ring above Earth and get your Federation tag", say: "Enough running. Every ship that wants Earth stops at that ring. Go in and let them look at you. Nobody chases those who do not hide.", ask: { do: "pass" }, pay: 800 },
  { key: "step", name: "One small step", goal: "Land on the Moon and find the monolith", say: "It has been standing there longer than they have been walking. Touch it.", ask: { do: "reach", world: "moon", at: "monolith", r: 9 }, pay: 600 },
  { key: "light", name: "Faster than light", goal: "Go to light speed in open space", say: "Point at nothing, and let go.", ask: { do: "light" }, pay: 300 },
  { key: "hole", name: "The other side", goal: "Fly into the black hole", say: "Everyone says nothing comes out. We came out.", ask: { do: "galaxy", galaxy: "andromeda" }, pay: 1000 },
  { key: "home", name: "They were waiting", goal: "Land on Veya and walk into the circle of lights", say: "Down there. Every kind of being, in one place. They kept a place for you.", ask: { do: "reach", world: "veya", at: "circle", r: 10 }, pay: 1500 },
  { key: "islands", name: "Nothing underneath", goal: "Land on Nimbus and reach the highest island", say: "Do not look down. There is no down.", ask: { do: "reach", world: "nimbus", at: "crown", r: 10 }, pay: 1500 },
  { key: "throne", name: "The throne of glass", goal: "Cross the next black hole and climb the throne on Draxis", say: "One galaxy left. They say a king sits there. The chair is empty.", ask: { do: "reach", world: "draxis", at: "throne", r: 10 }, pay: 2500 },
  { key: "own", name: "Papers and all", goal: "Buy a ship of your own", say: "You have flown what you borrowed long enough. Buy one. The dealer is in your mind already.", ask: { do: "own" }, pay: 1500 },
  { key: "nest", name: "Somewhere to land", goal: "Build a home on another world, or a new room at your house", say: "Every traveller needs a door to come back to. Yours is in Las Vegas. Make it bigger, or build another one out here.", ask: { do: "nest" }, pay: 2000 },
  { key: "back", name: "Back where it started", goal: "Go back to Las Vegas and stand under the welcome sign", say: "You know three galaxies now. Go and read that sign again. It means something else this time.", ask: { do: "reach", world: "earth", at: "sign", r: 9 }, pay: 5000 },
  // Chapter two: the vote.
  { key: "deputy", name: "They asked for you", goal: "Finish any work for the Federation in space", say: "The ones who chased you have a question. They need a pilot who knows both sides. Fly up and take their work.", ask: { do: "duty" }, pay: 2500 },
  { key: "council", name: "Nobody decides alone", goal: "Land on Veya and stand in the circle of lights", say: "The council meets on Veya. They are voting on one thing: should the humans know? They want to hear it from someone who has lived there.", ask: { do: "reach", world: "veya", at: "circle", r: 10 }, pay: 3000 },
  { key: "seller", name: "The map seller", goal: "Chase the map seller in space", say: "Someone sells the way to Earth to anyone who pays. While that goes on, nobody will vote yes. Follow them home.", ask: { do: "duty", kind: "runner" }, pay: 4000 },
  { key: "voice", name: "Say it out loud", goal: "Stand in the middle of Times Square", say: "They voted. No more hiding. Somebody has to say it first, in the loudest place on Earth, and they chose you.", ask: { do: "reach", world: "newyork", at: "square", r: 12 }, pay: 8000 },
  // Chapter three: the files.
  { key: "doubt", name: "One more question", goal: "Walk into the Open Files, next to the Eclipse Diner in Las Vegas", say: "They voted yes. So why are their stores still locked? There is a house near the diner where people keep what they were not supposed to see. Start there.", ask: { do: "reach", world: "earth", at: "library", r: 7 }, pay: 2000 },
  { key: "receipt", name: "File 51", goal: "Get file 51 out of Area 51 and over the fence", say: "Four frames on the back wall, and nothing in them. Four files. The first one never left the desert. It is in the open hangar.", ask: { do: "file", file: "f51" }, pay: 3000 },
  { key: "count", name: "File 4", goal: "Get file 4 out of the Federation store on the Moon", say: "It is a receipt. Nothing was lost in that desert. It was delivered, and somebody signed for it. Their store on the Moon has the next one.", ask: { do: "file", file: "f4" }, pay: 4000 },
  { key: "photo", name: "File 7", goal: "Get file 7 out of the Federation store on Mars", say: "They asked ten times if the humans are ready. Ten times the answer was yes, and they hid it. File 7 is on Mars. They say it is only a photograph.", ask: { do: "file", file: "f7" }, pay: 5000 },
  { key: "ship", name: "File 9", goal: "Get file 9 out of the Federation store in Antarctica", say: "The first crew, in front of a river. And cows. Think about where there are cows. The last file is in the snow, in store 9.", ask: { do: "file", file: "f9" }, pay: 6000 },
  { key: "first", name: "It was leaving", goal: "Go down to the craft in the lake under the ice", say: "It was not coming here. It was leaving. Go down the hole, and look at it again.", ask: { do: "reach", world: "antarctica", at: "craft", r: 12 }, pay: 5000 },
  { key: "choose", name: "Your call", goal: "Go back to the Open Files and decide", say: "You have all four now. Hang them up for everybody, or give them back and keep the peace. Nobody else gets to decide this one.", ask: { do: "choose" }, pay: 12000 },
];
/** The story as it was in the first version, so that saves from then go on from the same place. */
const STORY_1 = ["town", "wheels", "pier", "noticed", "call", "field", "hangar", "leave", "step", "light", "hole", "home", "islands", "throne", "own"];

/** Glowing signals to find on each world. */
export const SIGNALS_PER_WORLD = 12;
export const PAY = { signal: 75, cow: 60, car: 90, person: 30, escape: 150, close: 10, ring: 25, world: 250 };

/** `dust` is everything ever earned and goes on the leaderboard. `credits` is what is left to spend. */
export type Save = {
  being: BeingKey; dust: number; credits: number; karma: number; mission: number; signals: Partial<Record<WorldKey, number[]>>; seen: WorldKey[]; world: WorldKey; beamed: number; jobs: number;
  ships: ShipKind[]; ship: ShipKind | null; perks: PerkKey[]; homes: Partial<Record<WorldKey, Home>>; safe: number;
  /** Which version of the story `mission` counts in. */ v: number; /** Jobs finished in a row. */ streak: number; /** The last day played, and how many days in a row. */ day: string; days: number; /** Things the game has already explained. */ tips: TipKey[]; /** The radio station, or "off". */ radio: string; /** Famous places you have stood in front of, as world/place. */ found: string[]; /** Your best time on each race track, in seconds. */ races: Record<string, number>; /** You play without other people. */ alone: boolean; /** The building you wake up in: its number and its door. */ lives: { lot: number; world: WorldKey; x: number; z: number } | null; /** Your Federation tag, and the work you finished for them. */ pass: Pass | null; duty: number; /** A human player with the second body. */ woman: boolean; /** The player picked who to be. Until then it is the species on the profile. */ chosen: boolean;
  /** The house in Las Vegas: what was added to it, the cars in its garage, which one waits at the door, and the work done on ships. */ rooms: RoomKey[]; cars: OwnCar[]; car: number; work: Partial<Record<ShipKind, ShipWork>>; /** What you did for today's three, and the last hour you took part in. */ today: Today; live: number; /** The pieces that stand in your house, what you are saving for, and where you are going. */ kept: string[]; /** What you got out of the bases: ever, and today. */ loot: LootKey[]; raid: Raid; /** The files of the story that you have, and how it ended. */ files: FileKey[]; told: Told | null; want: string | null; trip: Trip | null; /** Who remembers you in the street, and what each city says about you. */ minds: Minds; word: Word; /** Where you stopped. */ at: { w: WorldKey; x: number; y: number; z: number; yaw: number } | null;
};
export const TIPS = ["take", "fly", "drive", "space", "offer", "people", "homes"] as const;
export type TipKey = (typeof TIPS)[number];
export const freshSave = (being: BeingKey = "grey"): Save => ({ being, dust: 0, credits: 0, karma: 0, mission: 0, signals: {}, seen: [], world: "earth", beamed: 0, jobs: 0, ships: [], ship: null, perks: [], homes: {}, safe: 0, v: 4, streak: 0, day: "", days: 0, tips: [], radio: "pulsar", found: [], races: {}, alone: false, lives: null, pass: null, duty: 0, woman: false, chosen: false, rooms: [], cars: [freeCar()], car: 0, work: {}, today: freshToday(), live: 0, kept: [], loot: [], raid: { day: "", got: [] }, files: [], told: null, want: null, trip: null, minds: {}, word: {}, at: null });
/** Who somebody is when the game starts: the species on the profile, until they pick another one here. */
export const bornAs = (s: Save, species: string | null | undefined): Save => { const b = BEINGS.find((x) => x.key === species); return b && !s.chosen ? { ...s, being: b.key } : s; };
/** Version 4 put the gate into the story, as its twelfth part. */
const afterGate = (m: number) => (m >= 11 ? m + 1 : m);
/** Las Vegas grew to its real size: a home that stood in the old desert stands in the same place in the new one. */
const moved = (x: number, z: number) => (x >= 285 ? { x: -3500 - (x - 265), z: -30 - z } : { x: -3560 - (285 - x) * 0.5, z: -30 - Math.max(120, Math.abs(z)) });
/** Reads a save made by any version of the game. Anything that does not fit is dropped, never trusted. */
export function readSave(raw: string | null): Save {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<Save> | null;
    if (!v || typeof v !== "object") return freshSave();
    const num = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n), int = (n: unknown, max: number) => (num(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0);
    const signals: Save["signals"] = {}, homes: Save["homes"] = {}, dust = int(v.dust, MAX_DUST), some = <T,>(all: T[], got: unknown) => (Array.isArray(got) ? all.filter((x) => got.includes(x)) : []);
    for (const w of WORLD_KEYS) {
      const s = v.signals?.[w]; if (Array.isArray(s)) signals[w] = [...new Set(s.filter((i) => Number.isInteger(i) && i >= 0 && i < SIGNALS_PER_WORLD))];
      const h = v.homes?.[w]; if (h && num(h.x) && num(h.z) && Math.hypot(h.x, h.z) < 11000 && num(h.level) && h.level >= 1) homes[w] = { ...(w === "earth" && (v.v ?? 1) < 3 ? moved(h.x, h.z) : { x: h.x, z: h.z }), level: Math.min(HOMES.length, Math.floor(h.level)) };
    }
    const ships = some([...SHIPS, ...CRAFTS].map((s) => s.key as ShipKind), v.ships), being = beingOf(v.being).key, cars = readCars(v.cars);
    return {
      being, dust, credits: v.credits === undefined ? dust : int(v.credits, MAX_DUST), karma: num(v.karma) ? clampKarma(v.karma) : 0, mission: (v.v ?? 1) >= 4 ? int(v.mission, MISSIONS.length) : (v.v ?? 1) >= 2 ? afterGate(int(v.mission, 20)) : MISSIONS.findIndex((m) => m.key === STORY_1[int(v.mission, STORY_1.length - 1)]), signals, beamed: int(v.beamed, 1e6), jobs: int(v.jobs, 1e6),
      seen: some(WORLD_KEYS, v.seen), world: WORLD_KEYS.includes(v.world as WorldKey) ? v.world as WorldKey : "earth", ships, alone: v.alone === true, lives: v.lives && num(v.lives.lot) && num(v.lives.x) && num(v.lives.z) && WORLD_KEYS.includes(v.lives.world) ? { lot: v.lives.lot, world: v.lives.world, x: v.lives.x, z: v.lives.z } : null, ship: ships.includes(v.ship as ShipKind) || SHIPS.some((s) => s.key === v.ship && s.rank !== undefined && rankOf(int(v.duty, 1e6)) >= s.rank) ? v.ship as ShipKind : null, perks: some(PERKS.map((p) => p.key), v.perks), homes, safe: int(v.safe, RENT_MAX), v: 4, pass: readPass(v.pass), today: readToday(v.today), live: int(v.live, 1e7), kept: readKept(v.kept), loot: readLoot(v.loot), raid: readRaid(v.raid), files: readFiles(v.files), told: readTold(v.told), want: readWant(v.want), trip: readTrip(v.trip), rooms: readRooms(v.rooms), cars, car: int(v.car, cars.length - 1), work: readWork(v.work, [...SHIPS, ...CRAFTS].map((q) => q.key as ShipKind)), at: v.at && WORLD_KEYS.includes(v.at.w) && [v.at.x, v.at.y, v.at.z, v.at.yaw].every((q) => num(q) && Math.abs(q) < 12000) ? { w: v.at.w, x: v.at.x, y: v.at.y, z: v.at.z, yaw: v.at.yaw } : null, minds: readMinds(v.minds), word: readWord(v.word, WORLD_KEYS), woman: v.woman === true, chosen: v.chosen === true || int(v.dust, 1) > 0 || int(v.mission, 1) > 0, duty: int(v.duty, 1e6), streak: int(v.streak, 1e6), day: typeof v.day === "string" && /^\d{4}-\d\d-\d\d$/.test(v.day) ? v.day : "", days: int(v.days, 1e5), tips: some([...TIPS], v.tips), radio: v.radio === "off" || STATIONS.some((q) => q.key === v.radio) ? v.radio! : "pulsar", found: Array.isArray(v.found) ? [...new Set(v.found.filter((q): q is string => typeof q === "string" && /^[a-z]{2,12}\/[A-Za-z-]{2,24}$/.test(q)))].slice(0, 200) : [], races: Object.fromEntries(Object.entries((v.races ?? {}) as Record<string, unknown>).filter((e): e is [string, number] => !!trackOf(e[0]) && typeof e[1] === "number" && e[1] > 5 && e[1] < 3600)),
    };
  } catch { return freshSave(); }
}
/** Credits for coming back: more for every day in a row, up to a week. Days are counted in UTC. */
export function dailyGift(s: { day: string; days: number }, now: Date): { day: string; days: number; pay: number } | null {
  const day = now.toISOString().slice(0, 10); if (s.day >= day) return null; const was = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10), days = s.day === was ? s.days + 1 : 1; return { day, days, pay: 200 * Math.min(7, days) };
}
/** The most the leaderboard accepts (public.game_catalog, key every_world). */
export const MAX_DUST = 1_000_000;
