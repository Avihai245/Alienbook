// The collection in your house: three pieces from every world, sold only there, and what you are saving for. Pure data and
// rules, no three.js. Everything is paid for with credits earned by playing, and nothing in it is left to luck.
import { WORLD_KEYS, type Save, type WorldKey } from "./data";
import { SHIPS, karmaOk, priceFor } from "./economy";
import { EDITIONS, ROOMS, editionNow } from "./estate";

export type PieceKey = string;
export type Piece = { key: PieceKey; world: WorldKey; name: string; line: string; price: number };
const set = (world: WorldKey, ...l: [string, string, string, number][]): Piece[] => l.map(([k, name, line, price]) => ({ key: `${world}-${k}`, world, name, line, price }));
export const PIECES: Piece[] = [
  ...set("earth", ["dice", "Two lost dice", "They fell out of a window on the Strip. Both show a six.", 400], ["neon", "A neon cactus", "It hung over a motel for forty years, and it still hums.", 900], ["sign", "The little sign", "The old sign at the edge of town, small enough for a shelf.", 1800]),
  ...set("newyork", ["cab", "The yellow cab", "Die cast, one careful owner, and the meter still runs.", 500], ["hydrant", "A street hydrant", "Red, heavy, and every dog in town knows it.", 1000], ["tower", "The tall one, in brass", "102 floors, 40 centimeters high.", 2200]),
  ...set("california", ["tram", "The cable car", "It climbs the shelf by itself when nobody looks.", 500], ["bell", "A fog bell", "Cast bronze from a pier on the bay. Ring it softly.", 1100], ["bridge", "The orange bridge", "Two towers, two cables, and no fog in the way.", 2400]),
  ...set("giza", ["scarab", "A blue scarab", "Glazed stone, made the way it was made on the Nile.", 600], ["cat", "The cat with the ring", "A bronze cat that sits very straight and sees everything.", 1400], ["pyramid", "A golden capstone", "Every pyramid once ended in one. Most of them are lost.", 3000]),
  ...set("roswell", ["foil", "A sheet of foil", "A prop from the town. Press it flat and it folds itself back, on a very small motor.", 600], ["radio", "The newsroom radio", "1947, walnut, and still warm.", 1300], ["disc", "The disc on a stand", "The way everybody has drawn it since.", 2800]),
  ...set("antarctica", ["core", "A core of old ice", "Every stripe is a winter. The brown one is a volcano.", 700], ["penguin", "The penguin who stayed", "It came in from the cold and will not say why.", 1500], ["peak", "The mountain, by hand", "It is a mountain. People look at it twice anyway.", 3200]),
  ...set("moon", ["rock", "A piece of the Moon", "Grey, sharp, and a little older than the sea.", 800], ["helmet", "An old helmet", "The gold visor keeps the last thing it saw.", 1900], ["mono", "A small monolith", "One to four to nine. It is never where you left it.", 4000]),
  ...set("mars", ["sand", "An hour of red sand", "It runs more slowly here than it does on Mars.", 900], ["rover", "The first rover", "Six wheels and one long memory.", 2100], ["face", "The face, in stone", "From one side it looks at you. From the other it is a hill.", 4200]),
  ...set("veya", ["bulb", "A glowing bulb", "Plant it and the whole room turns green at night.", 1300], ["jelly", "A lantern that swims", "It needs no water, only company.", 2900], ["tree", "A tree of light", "A cutting from the circle. It hums when friends visit.", 6000]),
  ...set("nimbus", ["cloud", "A cloud in a jar", "It rains at six. Nobody knows which six.", 1400], ["isle", "An island of your own", "Ten centimeters of it, and nothing underneath.", 3200], ["whale", "A sky whale, in glass", "They sing when the wind is from the east.", 6500]),
  ...set("draxis", ["glass", "Glass from a volcano", "It was fire on Monday.", 1800], ["dragon", "The dragon's egg", "Keep it warm. Do not keep it too warm.", 4200], ["crown", "The empty crown", "No king has sat there for a thousand years. It fits you.", 9000]),
];
export const pieceOf = (k: string | null | undefined) => PIECES.find((p) => p.key === k) ?? null;
export const piecesOf = (w: WorldKey) => PIECES.filter((p) => p.world === w);
/** Credits a minute your house saves up for every world whose three pieces stand in it: people come to look. */
export const SET_RENT = 20, /** Paid once, when the three stand together. */ SET_PAY = 1000;
export const fullSets = (kept: readonly string[]) => WORLD_KEYS.filter((w) => piecesOf(w).every((p) => kept.includes(p.key)));
export const readKept = (v: unknown): PieceKey[] => (Array.isArray(v) ? PIECES.map((p) => p.key).filter((k) => v.includes(k)) : []);

/** One thing you can save for, and where you get it. `stand` things are bought in their own world, the others from the menu. */
export type Wish = { id: string; name: string; line: string; price: number; img: string; where: { w: WorldKey; stand: true } | { tab: "home" | "ships" | "cars" } };
type Has = Pick<Save, "kept" | "rooms" | "cars" | "ships" | "karma" | "duty">;
/** Everything you do not have yet and could buy, the cheapest first. */
export function wishes(s: Has, now: Date, owns: (ship: string) => boolean): Wish[] {
  const ed = editionNow(now), out: Wish[] = PIECES.filter((p) => !s.kept.includes(p.key)).map((p) => ({ id: p.key, name: p.name, line: p.line, price: p.price, img: `/games/worlds/pieces/${p.key}.webp`, where: { w: p.world, stand: true } }));
  out.push(...ROOMS.filter((r) => !s.rooms.includes(r.key)).map((r): Wish => ({ id: "room-" + r.key, name: r.name, line: r.line, price: r.price, img: "", where: { tab: "home" } })));
  out.push(...SHIPS.filter((x) => x.rank === undefined && !owns(x.key) && karmaOk(x.karma, s.karma)).map((x): Wish => ({ id: "ship-" + x.key, name: x.name, line: x.line, price: x.price, img: `/games/worlds/ships/${x.key}.webp`, where: { tab: "ships" } })));
  if (!s.cars.some((c) => c.edition === ed.key)) out.push({ id: "car-" + ed.key, name: `The ${ed.name} edition`, line: ed.line, price: ed.price, img: "", where: { tab: "cars" } });
  return out.map((w) => ({ ...w, price: priceFor(w.price, s.karma) })).sort((a, b) => a.price - b.price);
}
/** What you are saving for: what you chose, or the next piece in your reach, from this world when it has one. */
export function aim(s: Has & { want: string | null }, now: Date, owns: (ship: string) => boolean, here: WorldKey | null): Wish | null {
  const l = wishes(s, now, owns), chosen = l.find((w) => w.id === s.want); if (chosen) return chosen; const p = l.filter((w) => "stand" in w.where); return p.find((w) => "w" in w.where && w.where.w === here) ?? p[0] ?? l[0] ?? null;
}
export const readWant = (v: unknown): string | null => (typeof v === "string" && (PIECES.some((p) => p.key === v) || ROOMS.some((r) => "room-" + r.key === v) || SHIPS.some((x) => "ship-" + x.key === v) || EDITIONS.some((e) => "car-" + e.key === v)) ? v : null);
