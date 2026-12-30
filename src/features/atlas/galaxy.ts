// The Record drawn as a galaxy: every entry is a light on one spiral, the oldest at the core and this month at the rim.
// Pure geometry, so it can be tested.
import type { Ledger } from "./types";

/** Ledger colours on the dark sky (documented is Alienbook lime, as on the badges). */
export const LIGHT: Record<Ledger, string> = { documented: "#d3f82b", testimony: "#5cc8ff", tradition: "#ffb84d", channelled: "#b79bff", hypothesis: "#ff7d9c" };

const TURNS = 2.35;
/** Where a point u (0 = oldest, 1 = newest) lies on the unit spiral, turned by `spin` radians. */
export function spiral(u: number, spin = 0): { x: number; y: number; r: number } {
  const r = 0.2 + 0.8 * Math.pow(u, 0.85), a = u * TURNS * Math.PI * 2 + spin;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, r };
}
/** The unit spiral on a w × h box, seen at a tilt. */
export function project(p: { x: number; y: number }, w: number, h: number) {
  const s = Math.min(w * 0.46, h * 0.82), tilt = 0.52, lean = -0.16;
  const x = p.x * s, y = p.y * s * tilt;
  return { x: w / 2 + x * Math.cos(lean) - y * Math.sin(lean), y: h / 2 + x * Math.sin(lean) + y * Math.cos(lean), scale: 0.75 + 0.35 * (p.y + 1) / 2 };
}
