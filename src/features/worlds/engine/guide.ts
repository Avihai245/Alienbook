// Finding your way: the street you are on, the quickest way there, the next turn, and the big map.
import type { CityMap } from "./citymap";
export type P2 = { x: number; z: number };
export type Turn = { way: "left" | "right" | "ahead" | "back" | "there"; street: string; dist: number };

/** Which way to go at the next corner of a path, seen from where you are on it. `name` gives the street at a point. */
export function nextTurn(path: P2[], i: number, me: P2, name: (p: P2) => string): Turn | null {
  if (path.length < 2 || i >= path.length - 1) return null; let far = Math.hypot(path[i + 1].x - me.x, path[i + 1].z - me.z); const on = name(me);
  /** The point `d` metres before or after corner k. */
  const at = (k: number, d: number): P2 => { let j = k; const s = d < 0 ? -1 : 1; let left = Math.abs(d); while (path[j + s]) { const a = path[j], b = path[j + s], l = Math.hypot(b.x - a.x, b.z - a.z); if (l >= left) return { x: a.x + ((b.x - a.x) * left) / l, z: a.z + ((b.z - a.z) * left) / l }; left -= l; j += s; } return path[j]; };
  for (let k = i + 1; k < path.length - 1; k++) {
    const p = path[k], a = at(k, -14), b = at(k, 14), ux = p.x - a.x, uz = p.z - a.z, vx = b.x - p.x, vz = b.z - p.z, turn = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz);
    if (Math.abs(turn) > 0.6) { const to = name(at(k, 26)); if (Math.abs(turn) > 1.05 || to !== on) return { way: Math.abs(turn) > 2.7 ? "back" : turn > 0 ? "right" : "left", street: to, dist: far }; } far += Math.hypot(path[k + 1].x - p.x, path[k + 1].z - p.z);
  }
  return { way: "there", street: "", dist: far };
}
export class Guide {
  path: P2[] = []; street = ""; turn: Turn | null = null; /** Metres left by road. */ left = 0; private i = 0; private to: P2 | null = null; private next = 0;
  private map: CityMap;
  constructor(map: CityMap) { this.map = map; }
  name(p: P2) { return this.map.nearest(p.x, p.z, (e) => !!e.name && e.kind < 7, 34)?.name ?? ""; }
  clear() { this.path = []; this.to = null; this.turn = null; this.left = 0; }
  update(t: number, me: P2, to: P2 | null, car: boolean) {
    this.street = this.name(me) || (this.map.nearest(me.x, me.z, (e) => !!e.name, 60)?.name ?? ""); if (!to || Math.hypot(to.x - me.x, to.z - me.z) < 30) { this.clear(); return; }
    let d = 1e9, best = this.i; const p = this.path; for (let k = Math.max(0, this.i - 3); k < Math.min(p.length - 1, this.i + 40); k++) { const a = p[k], b = p[k + 1], ex = b.x - a.x, ez = b.z - a.z, u = Math.max(0, Math.min(1, ((me.x - a.x) * ex + (me.z - a.z) * ez) / (ex * ex + ez * ez || 1))), q = Math.hypot(me.x - a.x - ex * u, me.z - a.z - ez * u); if (q < d) { d = q; best = k; } } this.i = best;
    const moved = !this.to || Math.hypot(this.to.x - to.x, this.to.z - to.z) > 15; if ((moved || d > 42) && t > this.next) { this.next = t + 1.5; this.to = { x: to.x, z: to.z }; this.path = this.map.route(me.x, me.z, to.x, to.z, car) ?? []; this.i = 0; }
    if (this.path.length < 2) { this.turn = null; this.left = 0; return; } this.turn = nextTurn(this.path, this.i, me, (q) => this.name(q)); let l = Math.hypot(this.path[this.i + 1].x - me.x, this.path[this.i + 1].z - me.z); for (let k = this.i + 1; k < this.path.length - 1; k++) l += Math.hypot(this.path[k + 1].x - this.path[k].x, this.path[k + 1].z - this.path[k].z); this.left = l;
  }
  /** The same for a car: the line along the street from the point next to you on. From a parking lot it leads back to the street first. */
  lane(me: P2): P2[] {
    const p = this.path; if (p.length < 2) return []; let d = 1e9, i = this.i, at: P2 = me, n = 1, u = 0;
    for (let k = Math.max(0, this.i - 2); k < Math.min(p.length - 1, this.i + 8); k++) { const a = p[k], ex = p[k + 1].x - a.x, ez = p[k + 1].z - a.z, v = Math.max(0, Math.min(1, ((me.x - a.x) * ex + (me.z - a.z) * ez) / (ex * ex + ez * ez || 1))), q = Math.hypot(a.x + ex * v - me.x, a.z + ez * v - me.z); if (q < d - 0.01) { d = q; i = k; u = v; n = Math.hypot(ex, ez) || 1; at = { x: a.x + ex * v, z: a.z + ez * v }; } }
    this.i = i; const rest = p.slice(i + 1); if (d < 7) return [at, ...rest]; const a = p[i], b = p[i + 1], v = Math.min(1, u + (d * 0.5) / n); return v < 1 ? [{ x: me.x, z: me.z }, { x: a.x + (b.x - a.x) * v, z: a.z + (b.z - a.z) * v }, ...rest] : [{ x: me.x, z: me.z }, ...rest];
  }
  /** What is still ahead of you. */
  ahead(me: P2) { return this.path.length > 1 ? [{ x: me.x, z: me.z }, ...this.path.slice(this.i + 1)] : []; }
}

export type Pin = P2 & { label: string; color: string; big?: boolean };
export type View = { x: number; z: number; /** Pixels for one metre. */ k: number };
/** A map drawn once, then moved and scaled under your finger. */
export class Chart {
  protected names: { t: string; x: number; z: number; a: number; w: number }[] = []; protected box: { x0: number; x1: number; z0: number; z1: number }; protected c: HTMLCanvasElement;
  constructor(box: { x0: number; x1: number; z0: number; z1: number }, c: HTMLCanvasElement) { this.box = box; this.c = c; }
  fit(w: number, h: number): View { const M = this.box; return { x: (M.x0 + M.x1) / 2, z: (M.z0 + M.z1) / 2, k: Math.max(w / (M.x1 - M.x0), h / (M.z1 - M.z0)) }; }
  /** Keeps the view over the city. */
  hold(v: View, w: number, h: number): View { const M = this.box, k = Math.min(1.1, Math.max(this.fit(w, h).k, v.k)), a = w / 2 / k, b = h / 2 / k; return { k, x: Math.min(M.x1 - a, Math.max(M.x0 + a, v.x)), z: Math.min(M.z1 - b, Math.max(M.z0 + b, v.z)) }; }
  draw(x: CanvasRenderingContext2D, w: number, h: number, v: View, pins: Pin[], way: P2[], me: P2 & { yaw: number }) {
    const M = this.box, X = (p: number) => (p - v.x) * v.k + w / 2, Y = (p: number) => (p - v.z) * v.k + h / 2; x.fillStyle = "#0a0c12"; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = "high"; x.drawImage(this.c, X(M.x0), Y(M.z0), (M.x1 - M.x0) * v.k, (M.z1 - M.z0) * v.k); x.lineJoin = x.lineCap = "round";
    if (way.length > 1) { for (const [c, l] of [["#0b0e0a", 9], ["#d3f82b", 5]] as const) { x.strokeStyle = c; x.lineWidth = l; x.beginPath(); way.forEach((p, i) => (i ? x.lineTo(X(p.x), Y(p.z)) : x.moveTo(X(p.x), Y(p.z)))); x.stroke(); } }
    const used: [number, number, number][] = [], free = (a: number, b: number, r: number) => used.every(([p, q, s]) => Math.hypot(a - p, b - q) > r + s), put = (t: string, a: number, b: number, c: string) => { x.lineWidth = 4; x.strokeStyle = "rgba(6,8,12,.9)"; x.strokeText(t, a, b); x.fillStyle = c; x.fillText(t, a, b); }; x.textBaseline = "middle";
    for (const p of pins) used.push([X(p.x), Y(p.z), 30]); x.textAlign = "center"; x.font = "700 12px Figtree, Arial, sans-serif"; let n = 0; for (const q of this.names) { const a = X(q.x), b = Y(q.z); if (a < 30 || b < 20 || a > w - 30 || b > h - 20 || n > 26) continue; const l = q.t.length * 3.4; if (!free(a, b, l + 14)) continue; used.push([a, b, l]); n++; x.save(); x.translate(a, b); x.rotate(q.a); put(q.t, 0, 0, "rgba(255,255,255,.86)"); x.restore(); }
    x.font = "800 14px Figtree, Arial, sans-serif"; const said: [number, number, number][] = []; for (const p of [...pins].sort((a, b) => Number(!!b.big) - Number(!!a.big))) { const a = X(p.x), b = Y(p.z), r = p.big ? 9 : 6; if (a < -20 || b < -20 || a > w + 20 || b > h + 20) continue; x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = p.color; x.fill(); x.lineWidth = 3; x.strokeStyle = "#0b0e0a"; x.stroke(); const right = a < w * 0.62, half = x.measureText(p.label).width / 2, mid = a + (right ? 1 : -1) * (r + 6 + half); if (said.some(([q, t, s]) => Math.abs(b - t) < 16 && Math.abs(mid - q) < s + half + 4)) continue; said.push([mid, b, half]); x.textAlign = right ? "left" : "right"; put(p.label, a + (right ? r + 6 : -r - 6), b, "#fff"); }
    x.save(); x.translate(X(me.x), Y(me.z)); x.rotate(Math.PI - me.yaw); x.beginPath(); x.moveTo(0, -13); x.lineTo(9, 10); x.lineTo(0, 5); x.lineTo(-9, 10); x.closePath(); x.lineWidth = 4; x.strokeStyle = "#0b0e0a"; x.stroke(); x.fillStyle = "#fff"; x.fill(); x.restore();
  }
  /** What you touched on the map. */
  at(px: number, py: number, w: number, h: number, v: View): P2 { return { x: (px - w / 2) / v.k + v.x, z: (py - h / 2) / v.k + v.z }; }
}
/** The whole city on one sheet: drawn once, then moved and scaled under your finger. */
export class Sheet extends Chart {
  constructor(M: CityMap, zone: HTMLCanvasElement | null, dry: boolean, size: number) {
    super(M, document.createElement("canvas"));
    const W = M.x1 - M.x0, H = M.z1 - M.z0, k = size / Math.max(W, H), c = this.c; c.width = Math.round(W * k); c.height = Math.round(H * k); const x = c.getContext("2d")!; x.fillStyle = dry ? "#2c2620" : "#0d2733"; x.fillRect(0, 0, c.width, c.height); if (zone) { x.globalAlpha = 0.4; x.drawImage(zone, 0, 0, c.width, c.height); x.globalAlpha = 1; } x.setTransform(k, 0, 0, k, -M.x0 * k, -M.z0 * k); x.lineCap = x.lineJoin = "round";
    const long = new Map<string, { l: number; e: (typeof M.edges)[number] }>();
    for (const [lo, hi, col, w] of [[5, 7, "rgba(190,196,210,.42)", 5], [3, 5, "rgba(214,218,228,.75)", 11], [0, 3, "#e3cd98", 19]] as const) { x.strokeStyle = col; x.lineWidth = Math.max(w, 0.8 / k); x.beginPath(); for (const e of M.edges) { if (e.kind < lo || e.kind >= hi) continue; for (let i = 0; i < e.p.length; i += 2) if (i) x.lineTo(e.p[i], e.p[i + 1]); else x.moveTo(e.p[0], e.p[1]); if (e.name && e.kind < 6 && !e.link) { const g = `${e.name}|${Math.floor(e.p[0] / 2600)}|${Math.floor(e.p[1] / 2600)}`, q = long.get(g); if (!q || e.len > q.l) long.set(g, { l: e.len, e }); } } x.stroke(); }
    for (const { e } of long.values()) { const n = e.p.length, q = M.point(e, e.len / 2, 0, { x: 0, y: 0, z: 0, dx: 0, dz: 0 }); let a = Math.atan2(e.p[n - 1] - e.p[1], e.p[n - 2] - e.p[0]); if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; this.names.push({ t: e.name, x: q.x, z: q.z, a, w: 10 - e.kind + e.len / 1000 }); } this.names.sort((p, q) => q.w - p.w);
  }
}
