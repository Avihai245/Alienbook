// Who can see you. An eye has a reach, a width and a light to see by. Walls are checked by whoever asks, because that costs more.
export type Eye = "officer" | "car" | "heli" | "person";
/** Metres by day, metres by night, half the width of the view in radians, and how near somebody notices you from behind. */
const EYES: Record<Eye, readonly [number, number, number, number]> = { officer: [60, 32, 1.2, 6], car: [82, 50, 1.15, 13], heli: [125, 84, 9, 0], person: [44, 25, 1.35, 5] };
/** From this much heat the Federation itself comes, with better eyes: the dark does not stop them, and they see further. */
export const FED = 3;
export const reach = (k: Eye, night: number, fed: boolean) => { const [d, n] = EYES[k]; return fed && k !== "person" ? d * 1.3 : d + (n - d) * Math.max(0, Math.min(1, night)); };
/** Could this eye see you, if no wall stood between you? `off` is how far you are from where it looks, `blend` how much you stand out. */
export function sees(k: Eye, dist: number, off: number, night: number, blend: number, fed = false) {
  const [, , wide, near] = EYES[k], a = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))); return dist < reach(k, night, fed) * blend && (a < (fed && k !== "person" ? wide * 1.3 : wide) || dist < near * Math.min(1, blend * 1.2));
}
/** How much you stand out: 1 is somebody who walks by. `known` means that they look for exactly this: you on foot, or this very car. */
export function blend(q: { mode: "foot" | "car" | "ship"; speed: number; known: boolean }) {
  if (q.mode === "ship") return 1.5; if (q.mode === "car") return q.speed < 0.7 ? (q.known ? 0.6 : 0.22) : q.speed > 25 ? 1.25 : q.known ? 1.1 : 0.5; return q.speed > 6.5 ? 1.2 : q.speed > 0.6 ? 0.9 : 0.6;
}
/** A patrol ship of the Federation scans through walls: how often, how far, and how long one sweep takes. */
export const SCAN = { every: 7, reach: 58, sweep: 1.1 } as const;
/** Where to look next, when nobody knows where you are: further and further out from the last place. */
export function search(last: { x: number; z: number }, quiet: number, who: number, t: number) { const k = Math.floor(t / 6 + who * 0.37), a = ((Math.imul(k * 31 + who * 17 + 7, 2654435761) >>> 0) / 4294967296) * Math.PI * 2, r = Math.min(95, 8 + quiet * 5) * (0.45 + ((k * 7 + who * 3) % 6) / 9); return { x: last.x + Math.cos(a) * r, z: last.z + Math.sin(a) * r }; }
