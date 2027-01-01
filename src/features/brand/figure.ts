// The maths of a tone's figure: where a vibrating plate is still, and how grains of sand travel there. No drawing here.
export type Figure = { petals: number; rings: number; twist: number };
export type Grain = { x: number; y: number };

/** How strongly the plate moves at a point of the unit disc (0 = still, where grains gather). */
export function sway(f: Figure, x: number, y: number) {
  const r = Math.hypot(x, y), a = Math.atan2(y, x);
  return Math.cos(f.petals * a) * Math.sin(f.rings * Math.PI * r) + 0.75 * Math.cos(f.twist * Math.PI * r);
}

export const scatter = (n: number): Grain[] => Array.from({ length: n }, (_, i) => { const a = i * 2.39996, r = 0.22 + 0.77 * Math.sqrt(Math.random()); return { x: Math.cos(a) * r, y: Math.sin(a) * r }; });
/** One step of the grains towards the still lines of the plate. */
export function drift(figure: Figure, grains: Grain[], loud: number) {
  const e = 0.004;
  for (const g of grains) {
    const v = sway(figure, g.x, g.y), gx = (sway(figure, g.x + e, g.y) - v) / e, gy = (sway(figure, g.x, g.y + e) - v) / e;
    const pull = (0.12 * v) / (gx * gx + gy * gy + 6), jump = 0.013 + Math.abs(v) * 0.03 * loud;
    g.x -= gx * pull; g.y -= gy * pull;
    g.x += (Math.random() - 0.5) * jump; g.y += (Math.random() - 0.5) * jump;
    const r = Math.hypot(g.x, g.y);
    if (r > 1 || r < 0.2) { const a = Math.random() * Math.PI * 2, n = 0.24 + Math.random() * 0.74; g.x = Math.cos(a) * n; g.y = Math.sin(a) * n; }
  }
}
