// The shop: everything that changes how you look and what you drive. Pure data and rules, no three.js.
// Prices are decided by the database (private.world_items); the ones here are only shown until it answers. Nothing in the shop
// makes anybody faster or stronger, nothing is a surprise, and what you buy stays yours.
import type { CarLook } from "./garage";

export type Kind = "suit" | "head" | "back" | "glow" | "car" | "finish";
export type Item = { key: string; kind: Kind; name: string; line: string; price: number; /** For light: its colour. */ color?: string; /** For cars. */ look?: CarLook };
const it = (kind: Kind, key: string, name: string, price: number, line: string, o: Partial<Item> = {}): Item => ({ key: `${kind}_${key}`, kind, name, price, line, ...o });
export const ITEMS: Item[] = [
  it("suit", "dust", "Desert patrol", 4000, "Sand and olive. From a base that is not there."),
  it("suit", "night", "Night shift", 6000, "Black, with one thin line of light down each side."),
  it("suit", "racer", "Kestrel works suit", 8000, "Racing red with a white stripe. Smells of tyres."),
  it("suit", "white", "White room", 9000, "The suit you wear to walk out to the rocket."),
  it("suit", "grid", "The Grid", 14000, "Lines of light that never stop moving."),
  it("suit", "chrome", "Liquid chrome", 20000, "The whole city, reflected."),
  it("suit", "deep", "Deep field", 26000, "A piece of the sky, cut to your size."),
  it("suit", "gold", "Solid gold", 45000, "They will see you from orbit."),
  it("head", "antenna", "Two antennas", 1500, "For better reception."),
  it("head", "cap", "Alienbook cap", 2000, "Black, with the lime brim."),
  it("head", "shades", "Third Eye shades", 2500, "Dark glass. For eyes of any size."),
  it("head", "cowboy", "Iron Mesa hat", 4500, "The desert is bright, and so is Mars."),
  it("head", "phones", "Pulsar headphones", 5000, "On every frequency."),
  it("head", "visor", "Pilot visor", 7000, "One band of light, side to side."),
  it("head", "halo", "Halo", 18000, "It follows you, and it hums a little."),
  it("head", "crown", "Crown of the throne", 40000, "The chair on Draxis was empty. The crown was not lost."),
  it("back", "pack", "Field pack", 3000, "Rope, water and a tent for two suns."),
  it("back", "cape", "Long cape", 9000, "It moves when you do."),
  it("back", "jet", "Twin jets", 12000, "They burn when you leave the ground. For the look of it."),
  it("back", "wings", "Wings of light", 32000, "They open when you jump."),
  it("glow", "magenta", "Magenta light", 3000, "Under your car and behind your ship.", { color: "#ff3ad0" }),
  it("glow", "ice", "Ice light", 3000, "Under your car and behind your ship.", { color: "#6ad8ff" }),
  it("glow", "ember", "Ember light", 3000, "Under your car and behind your ship.", { color: "#ff7a2a" }),
  it("glow", "violet", "Violet light", 3000, "Under your car and behind your ship.", { color: "#9a5aff" }),
  it("glow", "spectrum", "All of them", 15000, "Every colour there is, one after another.", { color: "#ffffff" }),
  it("car", "mini", "QUARK Q1", 9000, "Small, electric and never in the way.", { look: "mini" }),
  it("car", "pickup", "IRON MESA Rancher", 12000, "Takes the desert and everything in it.", { look: "pickup" }),
  it("car", "coupe", "KESTREL Merlin", 16000, "A long bonnet and a short temper.", { look: "coupe" }),
  it("car", "one", "ALIENBOOK ONE", 24000, "The car that drives by thought.", { look: "one" }),
  it("car", "hyper", "KESTREL Talon", 36000, "Lower than your knees.", { look: "hyper" }),
  it("finish", "matte", "Matte", 8000, "Your colour, without the shine. For your car and your ship."),
  it("finish", "chrome", "Chrome", 18000, "A mirror with an engine. For your car and your ship."),
  it("finish", "aurora", "Aurora", 28000, "The colour depends on where you stand. For your car and your ship."),
  it("finish", "gold", "Gold", 40000, "All of it. For your car and your ship."),
];
export const itemOf = (k: string | null | undefined): Item | undefined => ITEMS.find((i) => i.key === k);
export const KINDS: { key: Kind; name: string }[] = [{ key: "suit", name: "Suits" }, { key: "head", name: "Head" }, { key: "back", name: "Back" }, { key: "car", name: "Cars" }, { key: "finish", name: "Finishes" }, { key: "glow", name: "Light" }];
/** Free colours for a car of your own. */
export const PAINTS: [string, string][] = [["#c8102e", "Red"], ["#0f3bd6", "Blue"], ["#d3f82b", "Lime"], ["#f4f4f2", "White"], ["#101114", "Black"], ["#ff7a1a", "Orange"], ["#5a2ad0", "Violet"], ["#0f7a5a", "Green"]];

/** What you have on. `car` is the car that comes when you call it, `paint` its colour. */
export type Wear = Partial<Record<Kind, string>> & { paint?: string };
/** Reads what the server, or somebody else, says is worn. Anything unknown is dropped. */
export function readWear(v: unknown): Wear {
  const w: Wear = {}; if (!v || typeof v !== "object") return w; const o = v as Record<string, unknown>;
  for (const { key } of KINDS) if (itemOf(o[key] as string)?.kind === key) w[key] = o[key] as string;
  if (typeof o.paint === "string" && /^#[0-9a-f]{6}$/.test(o.paint)) w.paint = o.paint; return w;
}
/** Puts an item on, or takes it off when you have it on. */
export function toggle(w: Wear, i: Item): Wear { const n = { ...w }; if (n[i.kind] === i.key) delete n[i.kind]; else n[i.kind] = i.key; return n; }
export const glowOf = (w: Wear): string | null => itemOf(w.glow)?.color ?? null;

export type Pack = { key: string; name: string; credits: number; cents: number; currency: string };
export type Shop = { open: boolean; /** Credits can be bought with money. */ sales: boolean; items: Record<string, number>; packs: Pack[] | null; mine: string[]; wear: Wear; /** Credits you paid for, kept apart from the ones you earned. */ bought: number; month: { credits: number; ready: boolean } | null };
export const money = (cents: number, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
/** What a price in credits is in real money, counted by the pack with the fewest credits for the money, so it is never made to look cheaper. */
export function inMoney(price: number, packs: Pack[] | null): string | null { if (!packs?.length) return null; const p = packs.reduce((a, b) => (b.cents / b.credits > a.cents / a.credits ? b : a)); return money(Math.ceil((price * p.cents) / p.credits), p.currency); }
/** The smallest pack that covers what is missing, or the largest there is. */
export const packFor = (missing: number, packs: Pack[] | null): Pack | null => { const l = [...(packs ?? [])].sort((a, b) => a.credits - b.credits); return l.find((p) => p.credits >= missing) ?? l.at(-1) ?? null; };
