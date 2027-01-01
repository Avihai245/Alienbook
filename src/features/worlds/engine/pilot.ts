// The autopilot: what to do with the wheel and the stick so that you get there by yourself. Rules only, no three.js, so they
// can be tested. It uses the same controls as you do, and lets go as soon as you touch them.
export type P3 = { x: number; y: number; z: number };
export type Stick = { x: number; y: number; run: boolean; up: boolean; down: boolean };
const hold: Stick = { x: 0, y: 0, run: false, up: false, down: false }, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** The shortest way from one heading to another, from -PI to PI. */
export const bend = (from: number, to: number) => { const d = (to - from) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };

/** In the air over a world. `high` is the highest thing on the way in the next seconds, `under` the floor below the goal. */
export function flyTo(me: P3, to: P3, v: number, high: number, under: number): { stick: Stick; yaw: number | null; pitch: number; there: boolean } {
  const dx = to.x - me.x, dz = to.z - me.z, d = Math.hypot(dx, dz), hover = Math.max(under, to.y) + 13;
  if (d < 11) { const off = me.y - hover; return { stick: { ...hold, down: off > 2, up: off < -3 }, yaw: null, pitch: 0, there: Math.abs(off) < 5 && v < 14 }; }
  const want = Math.max(high + 24, d < 90 ? hover + d * 0.25 : hover + 24), ahead = clamp(v * 1.3, 60, 220), pitch = clamp(Math.atan2(want - me.y, ahead), -0.75, 1.2);
  return { stick: { ...hold, y: d < 60 ? clamp(d / 75, 0.16, 1) : 1, run: d > 420 }, yaw: Math.atan2(dx, dz), pitch: d < 60 ? clamp(pitch, -0.4, 0.5) : pitch, there: false };
}
/** Goes round what is in the way: a point beside the first round thing that the straight line would hit. */
export function around(me: P3, to: P3, blocks: { c: P3; r: number }[]): P3 {
  const dx = to.x - me.x, dy = to.y - me.y, dz = to.z - me.z, l = Math.hypot(dx, dy, dz) || 1, u = { x: dx / l, y: dy / l, z: dz / l }; let best: P3 | null = null, first = 1e9;
  for (const b of blocks) {
    const cx = b.c.x - me.x, cy = b.c.y - me.y, cz = b.c.z - me.z, along = cx * u.x + cy * u.y + cz * u.z; if (along <= 0 || along >= l || along > first) continue;
    let ox = me.x + u.x * along - b.c.x, oy = me.y + u.y * along - b.c.y, oz = me.z + u.z * along - b.c.z; const o = Math.hypot(ox, oy, oz); if (o >= b.r * 1.2) continue; if (o < 1e-3) { ox = -u.z; oy = 0.2; oz = u.x; } const n = Math.hypot(ox, oy, oz), k = (b.r * 1.55) / n; first = along; best = { x: b.c.x + ox * k, y: b.c.y + oy * k, z: b.c.z + oz * k };
  }
  return best ?? to;
}
/** Where to point for the middle of a ring, coming in straight from its open side. `l` is where you are, seen from the ring, which lies flat on z = 0; `open` says on which side of it there is room. */
export function through(l: P3, open: 1 | -1): { to: P3; /** Lined up: straight on now. */ lined: boolean } { const r = Math.hypot(l.x, l.y), far = l.z * open, lined = far > -8 && r < (Math.max(0, far) + 30) / 2.6; return { to: { x: 0, y: 0, z: lined ? -open * 30 : open * clamp(far, 95, 190) }, lined }; }

/** Driving by yourself. `path` starts at the car and follows the middle of the streets; `near` are cars and people, as they move along your way. */
export function driveOn(me: { x: number; z: number; yaw: number; v: number }, path: { x: number; z: number }[], near: { x: number; z: number; v: number; r: number }[], keepRight: number, /** How far it still is. */ left = 1e9, /** Metres to a line where the law stops you. */ line: number | null = null): { stick: Stick; /** Something stands in front. */ behind: boolean; want: number } {
  /** The point this many meters along the path, on your side of the road. */
  const at = (d: number, side: number) => { for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 1e-6) continue; if (d <= l || i === path.length - 1) { const u = Math.min(1, d / l), x = (b.x - a.x) / l, z = (b.z - a.z) / l; return { x: a.x + (b.x - a.x) * u - z * side, z: a.z + (b.z - a.z) * u + x * side, a: Math.atan2(x, z) }; } d -= l; } return { x: me.x, z: me.z, a: me.yaw }; };
  const look = at(clamp(5 + me.v * 0.62, 7, 24), keepRight), d = bend(me.yaw, Math.atan2(look.x - me.x, look.z - me.z)); let want = Math.min(21, 2.5 + Math.max(0, left - 8) * 0.45);
  for (const q of [9, 16, 25, 36]) { const t = Math.abs(bend(at(Math.max(1, q - 7), 0).a, at(q, 0).a)); if (t > 0.3) want = Math.min(want, 5.5 + Math.max(0, q - 9) * 0.42 + Math.max(0, 1.5 - t) * 4); } if (Math.abs(d) > 0.5) want = Math.min(want, 5.5); if (line !== null) want = line < 0.8 ? 0 : Math.min(want, line * 0.5);
  const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw); let behind = false; for (const o of near) { const x = o.x - me.x, z = o.z - me.z, along = x * fx + z * fz, side = Math.abs(x * fz - z * fx); if (along < 0.5 || along > 9 + me.v * 1.15 || side > 1.15 + o.r) continue; const gap = along - 3.4 - o.r, w = clamp(o.v, 0, 30) + (gap - 2.5) * 0.7; if (w < want) { want = Math.max(0, w); behind = true; } }
  const e = want - me.v; return { stick: { ...hold, x: clamp(-d * 2.1, -1, 1), y: e > 0 ? clamp(e * 0.3, 0.12, 0.85) : me.v > 0.7 ? clamp(e * 0.28, -1, 0) : 0, up: want < 0.3 && me.v < 1.5 }, behind, want };
}
