// Where each person who joined with your link stands in your constellation. The oldest comes first, and the same order always gives the same
// figure, so it grows and never reshuffles. Pure, so it can be tested.
export type Spot = { x: number; y: number; from: number };   // -1..1 around you; from: the spot it is joined to (-1 is you)
export const MAX_STARS = 50;
const TURN = Math.PI * (3 - Math.sqrt(5));
export function spots(n: number): Spot[] {
  const out: Spot[] = [];
  for (let i = 0; i < n; i++) {
    const r = 0.36 + 0.6 * Math.sqrt(i / MAX_STARS), a = i * TURN - 0.9, x = Math.cos(a) * r, y = Math.sin(a) * r;
    let from = -1, best = Math.hypot(x, y) * 0.92;
    out.forEach((s, j) => { const d = Math.hypot(s.x - x, s.y - y); if (d < best) { best = d; from = j; } });
    out.push({ x, y, from });
  }
  return out;
}
