// A real city, read from its map: streets with their names, buildings, parks and shores. No three.js in here, so all of it
// can be tested. The files are made by scripts/worlds/cities.py from open data (OpenStreetMap contributors, Overture Maps).
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export type CityKey = "vegas" | "nyc" | "sf";
export type Raw = { city: CityKey; x0: number; z0: number; nx: number; nz: number; cell: number; names: string[]; a: Record<string, Int16Array | Uint16Array | Int32Array | Uint32Array | Uint8Array> };
/** Reads the file: a length, a description as JSON, then plain arrays of numbers. */
export function readCity(buf: ArrayBuffer): Raw {
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Omit<Raw, "a"> & { at: Record<string, [number, number, string]> }, a: Raw["a"] = {}, K = { u1: Uint8Array, i2: Int16Array, u2: Uint16Array, i4: Int32Array, u4: Uint32Array } as const;
  for (const [k, [o, s, t]] of Object.entries(h.at)) { const T = K[t as keyof typeof K]; a[k] = new T(buf.slice(4 + n + o, 4 + n + o + s * T.BYTES_PER_ELEMENT)); }
  return { city: h.city, x0: h.x0, z0: h.z0, nx: h.nx, nz: h.nz, cell: h.cell, names: h.names, a };
}
const got = new Map<CityKey, Promise<Raw>>(), done = new Map<CityKey, Raw>();
export function loadCity(key: CityKey): Promise<Raw> {
  let p = got.get(key); if (p) return p;
  p = (async () => {
    const r = await fetch(`/games/worlds/cities/${key}.bin`); if (!r.ok || !r.body) throw new Error(`The map of ${key} did not load (${r.status})`);
    const raw = readCity(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()); done.set(key, raw); return raw;
  })(); got.set(key, p); p.catch(() => got.delete(key)); return p;
}
export const cityReady = (key: CityKey) => done.get(key);

/** One street between two crossings. `kind`: 0 motorway, 1 trunk, 2 primary, 3 secondary, 4 tertiary, 5 residential, 6 small, 7 service. */
export type Edge = { i: number; a: number; b: number; kind: number; link: boolean; oneway: boolean; high: boolean; w: number; name: string; /** x, z of every point. */ p: Float32Array; /** How far every point is above the ground. */ up: Float32Array; /** Metres from the start. */ s: Float32Array; len: number; /** Where the crossing ends, for the left and the right side at each end. */ cut: [number, number, number, number] };
export type Spot = { x: number; y: number; z: number; dx: number; dz: number };
/** How far the street lies over the ground, and the pavement over the street. */
export const KERB = 0.15, FOOT = 3.2;
const G = 50, ONE = [[1, 1]] as const, STEP2 = [[0.72, 1], [1, 0.72]] as const, STEP3 = [[0.55, 1], [0.82, 0.8], [1, 0.56]] as const;

/** Buildings whose roof stays empty, because people live there and have a terrace on it. Filled before a city is built. */
export const terraces = new Map<CityKey, Set<number>>();

export class CityMap {
  key: CityKey; x0: number; z0: number; x1: number; z1: number; edges: Edge[] = []; nx: Float32Array; nz: Float32Array; /** The streets that meet at every crossing. */ at: number[][] = [];
  /** Buildings: middle, height, kind, and where the outline starts. */
  n: number; bx: Float32Array; bz: Float32Array; bh: Float32Array; by: Float32Array; bk: Uint8Array; bo: Uint32Array; bp: Float32Array; box: Float32Array; gone: Uint8Array;
  readonly lie: number; private gw: number; private gh: number; private bs: Uint32Array; private bl: Uint32Array; private es: Uint32Array; private el: Uint32Array; private H: Int16Array | null; private mask: Uint8Array; private shore = new Map<number, Float32Array[]>();
  /** Crossings with traffic lights: which of the two directions every street belongs to. */
  lights = new Map<number, Map<number, 0 | 1>>();

  raw: Raw;
  constructor(raw: Raw) {
    this.raw = raw; const a = raw.a, C = raw.cell; this.key = raw.city; this.x0 = raw.x0; this.z0 = raw.z0; this.x1 = raw.x0 + raw.nx * C; this.z1 = raw.z0 + raw.nz * C; this.H = (a.h as Int16Array) ?? null; this.mask = a.mask as Uint8Array; this.lie = this.H ? 0.14 : 0.05;
    this.gw = Math.ceil((this.x1 - this.x0) / G); this.gh = Math.ceil((this.z1 - this.z0) / G);
    { let r = 0, q = 0; const { pc, pn, pr, pp } = a; for (let i = 0; i < pn.length; i++) for (let k = 0; k < pn[i]; k++) { const m = pr[r++], f = new Float32Array(m * 2); for (let j = 0; j < m * 2; j++) f[j] = pp[q++] / 10; if (!k) { const c = pc[i], l = this.shore.get(c); if (l) l.push(f); else this.shore.set(c, [f]); } } }
    // Buildings.
    const N = (this.n = a.bn.length); this.bx = new Float32Array(N); this.bz = new Float32Array(N); this.bh = new Float32Array(N); this.by = new Float32Array(N); this.bk = a.bk as Uint8Array; this.bo = new Uint32Array(N + 1); this.bp = new Float32Array(a.bp.length); this.box = new Float32Array(N * 4); this.gone = new Uint8Array(N);
    for (let i = 0, o = 0; i < N; i++) {
      let x = a.bc[i * 2], z = a.bc[i * 2 + 1]; this.bx[i] = x / 10; this.bz[i] = z / 10; this.bh[i] = a.bh[i] / 10; this.bo[i] = o; let l = 1e9, t = 1e9, r = -1e9, b = -1e9;
      for (let k = 0; k < a.bn[i]; k++, o++) { x += a.bp[o * 2]; z += a.bp[o * 2 + 1]; const u = (this.bp[o * 2] = x / 10), v = (this.bp[o * 2 + 1] = z / 10); l = Math.min(l, u); r = Math.max(r, u); t = Math.min(t, v); b = Math.max(b, v); }
      // Every outline goes the same way round, so that walls look outwards.
      { const f = this.bo[i], n = o - f, q = this.bp; let area = 0; for (let k = 0; k < n; k++) { const A = (f + k) * 2, B = (f + ((k + 1) % n)) * 2; area += (q[A] - x / 10) * (q[B + 1] - z / 10) - (q[B] - x / 10) * (q[A + 1] - z / 10); } if (area > 0) for (let u = f, v = o - 1; u < v; u++, v--) for (const c of [0, 1]) { const t = q[u * 2 + c]; q[u * 2 + c] = q[v * 2 + c]; q[v * 2 + c] = t; } }
      this.bo[i + 1] = o; this.box.set([l, t, r, b], i * 4); this.by[i] = this.ground(this.bx[i], this.bz[i]);
    }
    [this.bs, this.bl] = this.index(N, (i) => [this.box[i * 4], this.box[i * 4 + 1], this.box[i * 4 + 2], this.box[i * 4 + 3]]);
    // Streets.
    const nn = a.no.length / 2; this.nx = new Float32Array(nn); this.nz = new Float32Array(nn); for (let i = 0; i < nn; i++) { this.nx[i] = a.no[i * 2] / 10; this.nz[i] = a.no[i * 2 + 1] / 10; this.at.push([]); }
    for (let i = 0, o = 0; i < a.en.length; i++) {
      const m = a.en[i], c = a.ec[i], p = new Float32Array(m * 2), up = new Float32Array(m), s = new Float32Array(m), A = a.ea[i * 2], B = a.ea[i * 2 + 1]; let x = a.no[A * 2], z = a.no[A * 2 + 1], L = 0;
      for (let k = 0; k < m; k++, o++) { x += a.ep[o * 2]; z += a.ep[o * 2 + 1]; p[k * 2] = x / 10; p[k * 2 + 1] = z / 10; up[k] = a.ey[o] / 100; if (k) L += Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]); s[k] = L; }
      this.edges.push({ i, a: A, b: B, kind: c & 7, link: !!(c & 8), oneway: !!(c & 16), high: !!(c & 32), w: a.ew[i] / 10, name: raw.names[a.el[i]], p, up, s, len: L, cut: [0, 0, 0, 0] }); this.at[A].push(i); if (B !== A) this.at[B].push(i);
    }
    [this.es, this.el] = this.index(this.edges.length, (i) => { const p = this.edges[i].p, m = this.edges[i].w / 2 + FOOT; let l = 1e9, t = 1e9, r = -1e9, b = -1e9; for (let k = 0; k < p.length; k += 2) { l = Math.min(l, p[k]); r = Math.max(r, p[k]); t = Math.min(t, p[k + 1]); b = Math.max(b, p[k + 1]); } return [l - m, t - m, r + m, b + m]; });
    this.level(); this.free(); this.corners();
  }
  /** Streets that run through a big building, a station or a terminal. No car goes there. */
  shut = new Set<number>();
  /** Takes the small buildings off the streets: houses over a tunnel, and the towers of a bridge, which we build ourselves. */
  private free() {
    const q = { x: 0, y: 0, z: 0, dx: 0, dz: 0 }; for (const e of this.edges) { if (e.kind > 6 || e.link) continue; const n = new Map<number, number>(); for (let s = 4; s < e.len - 3; s += 6) { this.point(e, s, 0, q); for (const o of [-2, 0, 2]) { const i = this.building(q.x - q.dz * o, q.z + q.dx * o); if (i >= 0 && this.top(i) > q.y + 0.6) n.set(i, (n.get(i) ?? 0) + 1); } }
      for (const [i, k] of n) { if (k < 2) continue; const o = i * 4, b = this.box; if ((b[o + 2] - b[o]) * (b[o + 3] - b[o + 1]) < 3000 || /Bridge/.test(e.name)) this.gone[i] = 1; else this.shut.add(e.i); } }
  }
  /** The two sides of a raised road or a bridge lie at one height, so that nobody drives over a step in the middle. One lies a little higher, so that they do not flicker. */
  private level() {
    const twin = (e: Edge, x: number, z: number, y: number) => { let b: { y: number; i: number } | null = null, d = 1e9; this.streetsNear(x, z, (o) => { if (o === e || o.name !== e.name || o.kind > 6 || (o.a === e.a && o.b === e.b)) return; const q = this.on(o, x, z); if (q.d > 1 && q.d < (e.w + o.w) / 2 + 3 && q.d < d && Math.abs(q.y - y) < 2.6 && q.s > 0.5 && q.s < o.len - 0.5) { d = q.d; b = { y: q.y, i: o.i }; } }); return b as { y: number; i: number } | null; };
    const set = new Set<Edge>(); for (const e of this.edges) { if (!e.name || e.kind > 6 || e.link || e.len < 30 || !e.up.some((u) => u > 0.6)) continue; const p = { x: 0, y: 0, z: 0, dx: 0, dz: 0 }; if ([0.25, 0.5, 0.75].some((f) => { this.point(e, e.len * f, 0, p); return twin(e, p.x, p.z, this.on(e, p.x, p.z).y); })) set.add(e); }
    for (const e of set) { const P: number[] = [], U: number[] = [], S: number[] = []; for (let k = 0; k + 1 < e.s.length; k++) { const l = e.s[k + 1] - e.s[k], n = Math.max(1, Math.ceil(l / 14)); for (let j = 0; j < n + (k + 2 === e.s.length ? 1 : 0); j++) { const t = j / n, x = e.p[k * 2] + (e.p[k * 2 + 2] - e.p[k * 2]) * t, z = e.p[k * 2 + 1] + (e.p[k * 2 + 3] - e.p[k * 2 + 1]) * t; P.push(x, z); U.push(Math.max(0, this.deck(e, k, t, x, z) - this.lie - this.ground(x, z))); S.push(e.s[k] + l * t); } } e.p = new Float32Array(P); e.up = new Float32Array(U); e.s = new Float32Array(S); }
    const open = (e: Edge, n: number) => this.at[n].some((i) => this.edges[i] !== e && !set.has(this.edges[i]) && this.edges[i].name === e.name), to = [...set].map((e) => { const A = open(e, e.a), B = open(e, e.b); return e.up.map((u, k) => { const x = e.p[k * 2], z = e.p[k * 2 + 1], y = this.ground(x, z) + u + this.lie, q = twin(e, x, z, y); return q ? Math.max(0, u + ((q.y - y) / 2) * Math.min(1, A ? e.s[k] / 30 : 1, B ? (e.len - e.s[k]) / 30 : 1) + (e.i > q.i ? 0.05 : 0)) : u; }); }); let i = 0; for (const e of set) e.up = to[i++] as Float32Array<ArrayBuffer>;
  }
  /** Lists of things by square, packed into two arrays. */
  private index(n: number, box: (i: number) => [number, number, number, number]): [Uint32Array, Uint32Array] {
    const W = this.gw, H = this.gh, count = new Uint32Array(W * H + 1), b = new Int32Array(n * 4); let all = 0;
    for (let i = 0; i < n; i++) { const [l, t, r, d] = box(i); b[i * 4] = clamp(Math.floor((l - this.x0) / G), 0, W - 1); b[i * 4 + 1] = clamp(Math.floor((t - this.z0) / G), 0, H - 1); b[i * 4 + 2] = clamp(Math.floor((r - this.x0) / G), 0, W - 1); b[i * 4 + 3] = clamp(Math.floor((d - this.z0) / G), 0, H - 1); for (let y = b[i * 4 + 1]; y <= b[i * 4 + 3]; y++) for (let x = b[i * 4]; x <= b[i * 4 + 2]; x++) { count[y * W + x + 1]++; all++; } }
    for (let i = 0; i < W * H; i++) count[i + 1] += count[i]; const list = new Uint32Array(all), at = count.slice(); for (let i = 0; i < n; i++) for (let y = b[i * 4 + 1]; y <= b[i * 4 + 3]; y++) for (let x = b[i * 4]; x <= b[i * 4 + 2]; x++) list[at[y * W + x]++] = i; return [count, list];
  }
  private sq(x: number, z: number) { const i = Math.floor((x - this.x0) / G), j = Math.floor((z - this.z0) / G); return i < 0 || j < 0 || i >= this.gw || j >= this.gh ? -1 : j * this.gw + i; }
  inside(x: number, z: number, m = 0) { return x > this.x0 + m && x < this.x1 - m && z > this.z0 + m && z < this.z1 - m; }

  // ——— the ground ———
  /** Height of the bare ground, exactly as it is drawn. */
  ground(x: number, z: number) {
    if (!this.H) return 0; const C = this.raw.cell, nx = this.raw.nx, u = clamp((x - this.x0) / C, 0, nx - 0.001), v = clamp((z - this.z0) / C, 0, this.raw.nz - 0.001), i = u | 0, j = v | 0, f = u - i, g = v - j, w = nx + 1, h = this.H, a = h[j * w + i], b = h[(j + 1) * w + i], c = h[(j + 1) * w + i + 1], d = h[j * w + i + 1];
    return (f + g <= 1 ? a + (d - a) * f + (b - a) * g : c + (b - c) * (1 - f) + (d - c) * (1 - g)) / 10;
  }
  /** 0 land, 1 water, 2 a shore runs through this square. */
  cellAt(i: number, j: number) { return this.mask[j * this.raw.nx + i]; }
  land(i: number, j: number) { return this.shore.get(j * this.raw.nx + i) ?? []; }
  wet(x: number, z: number) { if (!this.inside(x, z)) return false; const i = Math.floor((x - this.x0) / this.raw.cell), j = Math.floor((z - this.z0) / this.raw.cell), m = this.cellAt(i, j); return m === 1 || (m === 2 && !this.land(i, j).some((p) => within(p, 0, p.length / 2, x, z))); }

  // ——— buildings ———
  /** Takes away the buildings in a circle, to make room for something of our own. */
  clear(x: number, z: number, r: number) { for (let i = 0; i < this.n; i++) { const o = i * 4, dx = Math.max(this.box[o] - x, 0, x - this.box[o + 2]), dz = Math.max(this.box[o + 1] - z, 0, z - this.box[o + 3]); if (dx * dx + dz * dz < r * r) this.gone[i] = 1; } }
  private each(x: number, z: number, f: (i: number) => void) { const q = this.sq(x, z); if (q < 0) return; for (let k = this.bs[q]; k < this.bs[q + 1]; k++) { const i = this.bl[k]; if (!this.gone[i]) f(i); } }
  over(i: number, x: number, z: number) { const o = i * 4, b = this.box; return x >= b[o] && x <= b[o + 2] && z >= b[o + 1] && z <= b[o + 3] && within(this.bp, this.bo[i], this.bo[i + 1] - this.bo[i], x, z); }
  top(i: number) { return this.by[i] + this.bh[i]; }
  /** Tall towers get narrower on their way up: how high each part ends (as a share of the height) and how wide it is. */
  tiers(i: number): readonly (readonly [number, number])[] { const h = this.bh[i], n = this.bo[i + 1] - this.bo[i]; if (h < 72 || n > 16 || this.key === "vegas") return ONE; const q = (this.bo[i] * 7919) % 100; return q < (this.key === "nyc" ? 62 : 30) ? (q % 2 ? STEP3 : STEP2) : ONE; }
  private part(i: number, y: number) { const t = this.tiers(i); if (t === ONE) return 1; const f = (y - this.by[i]) / this.bh[i]; for (const [u, k] of t) if (f < u - 1e-4) return k; return t[t.length - 1][1]; }
  private overAt(i: number, x: number, z: number, k: number) { return k === 1 ? this.over(i, x, z) : this.over(i, this.bx[i] + (x - this.bx[i]) / k, this.bz[i] + (z - this.bz[i]) / k); }
  /** The building at a point, or -1. */
  building(x: number, z: number) { let r = -1; this.each(x, z, (i) => { if (r < 0 && this.over(i, x, z)) r = i; }); return r; }
  roof(x: number, z: number, below: number, h: number) { this.each(x, z, (i) => { for (const [u, k] of this.tiers(i)) { const t = this.by[i] + this.bh[i] * u; if (t > h && t <= below && this.overAt(i, x, z, k)) h = t; } }); return h; }
  wall(x: number, y: number, z: number) { let hit = false; this.each(x, z, (i) => { if (!hit && y < this.top(i) && this.overAt(i, x, z, this.part(i, y))) hit = true; }); return hit; }
  private seen = new Set<number>();
  /** Keeps a round thing out of the walls. */
  push(p: { x: number; y: number; z: number }, rad: number, step: number) {
    let hit = false; const seen = this.seen; seen.clear();
    for (const [ox, oz] of [[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]]) this.each(p.x + ox, p.z + oz, (i) => {
      if (seen.has(i)) return; seen.add(i); if (p.y + step >= this.top(i)) return; const o = i * 4, b = this.box; if (p.x < b[o] - rad || p.x > b[o + 2] + rad || p.z < b[o + 1] - rad || p.z > b[o + 3] + rad) return;
      const w = this.part(i, p.y + step), mx = this.bx[i], mz = this.bz[i], px = mx + (p.x - mx) / w, pz = mz + (p.z - mz) / w, s = this.bo[i], n = this.bo[i + 1] - s, q = this.bp; let bd = 1e9, cx = 0, cz = 0; for (let k = 0; k < n; k++) { const A = (s + k) * 2, B = (s + ((k + 1) % n)) * 2, ax = q[A], az = q[A + 1], ex = q[B] - ax, ez = q[B + 1] - az, t = clamp(((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1), 0, 1), x = ax + ex * t, z = az + ez * t, d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; cx = x; cz = z; } }
      cx = mx + (cx - mx) * w; cz = mz + (cz - mz) * w; const d = Math.hypot(p.x - cx, p.z - cz) || 1e-4, ins = within(q, s, n, px, pz); if (!ins && d > rad) return; hit = true; const k = ins ? -(rad + 0.01) / d : rad / d; p.x = cx + (p.x - cx) * k; p.z = cz + (p.z - cz) * k;
    }); return hit;
  }

  // ——— streets ———
  streetsNear(x: number, z: number, f: (e: Edge) => void) { const q = this.sq(x, z); if (q >= 0) for (let k = this.es[q]; k < this.es[q + 1]; k++) f(this.edges[this.el[k]]); }
  /** The nearest point of a street: metres along it, metres to its right, and the height of its surface. */
  on(e: Edge, x: number, z: number): { s: number; off: number; d: number; y: number; k: number } {
    const p = e.p; let bd = 1e18, bk = 0, bt = 0; for (let k = 0; k + 1 < e.s.length; k++) { const ax = p[k * 2], az = p[k * 2 + 1], ex = p[k * 2 + 2] - ax, ez = p[k * 2 + 3] - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1), d = (x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2; if (d < bd) { bd = d; bk = k; bt = t; } }
    const ex = p[bk * 2 + 2] - p[bk * 2], ez = p[bk * 2 + 3] - p[bk * 2 + 1], cx = p[bk * 2] + ex * bt, cz = p[bk * 2 + 1] + ez * bt, side = (x - cx) * -ez + (z - cz) * ex, d = Math.sqrt(bd); return { s: e.s[bk] + (e.s[bk + 1] - e.s[bk]) * bt, off: side < 0 ? -d : d, d, y: this.deck(e, bk, bt, x, z), k: bk };
  }
  /** The height of a street's surface at a point of one of its pieces. */
  deck(e: Edge, k: number, t: number, x: number, z: number) {
    const g = this.ground(x, z), a = e.up[k], b = e.up[k + 1]; if (a < 0.05 && b < 0.05) return g + this.lie;
    const A = this.ground(e.p[k * 2], e.p[k * 2 + 1]) + a, B = this.ground(e.p[k * 2 + 2], e.p[k * 2 + 3]) + b; return Math.max(A + (B - A) * t, g) + this.lie;
  }
  hasFoot(e: Edge) { return e.kind > 0 && e.kind < 7 && !e.link && !e.high && (e.kind > 1 || e.w < 16); }
  /** What a street gives to stand on at a point: its surface, or the pavement beside it. -1e9 when there is none under `below`. */
  street(x: number, z: number, below: number): number {
    let road = -1e9, foot = -1e9; this.streetsNear(x, z, (e) => { const h = e.w / 2, q = this.on(e, x, z); if (q.d > h + FOOT || q.y > below) return; if (q.d <= h) road = Math.max(road, q.y); else if (e.up[q.k] < 0.3 && this.hasFoot(e)) foot = Math.max(foot, q.y + KERB); });
    if (road > -1e8 && foot > -1e8) return Math.abs(road - foot) < 1 ? road : Math.max(road, foot); return Math.max(road, foot);
  }
  /** On a bridge: keeps a car between the walls. */
  rails(p: { x: number; y: number; z: number }, rad: number) {
    let best: { over: number; e: Edge; off: number; k: number } | null = null, free = false; this.streetsNear(p.x, p.z, (e) => { if (free) return; const q = this.on(e, p.x, p.z), h = e.w / 2; if (Math.abs(q.y - p.y) > 1.6 || q.d > h + 1.5) return; if (q.d < h - rad) { free = true; return; } if (e.up[q.k] + e.up[q.k + 1] < 3 || q.s < 6 || q.s > e.len - 6) { if (q.d < h) free = true; return; } const over = q.d - (h - rad); if (!best || over < best.over) best = { over, e, off: q.off, k: q.k }; });
    if (free || !best) return false; const b = best as { over: number; e: Edge; off: number; k: number }, e = b.e, dx = e.p[b.k * 2 + 2] - e.p[b.k * 2], dz = e.p[b.k * 2 + 3] - e.p[b.k * 2 + 1], l = Math.hypot(dx, dz) || 1, s = b.off > 0 ? 1 : -1; p.x -= (-dz / l) * s * b.over; p.z -= (dx / l) * s * b.over; return true;
  }
  /** A point on a street: `s` metres from its start, `off` metres to the right of its middle. */
  point(e: Edge, s: number, off: number, out: Spot): Spot {
    s = clamp(s, 0, e.len); let k = 0; while (k + 2 < e.s.length && e.s[k + 1] < s) k++; const t = (s - e.s[k]) / (e.s[k + 1] - e.s[k] || 1), ax = e.p[k * 2], az = e.p[k * 2 + 1], ex = e.p[k * 2 + 2] - ax, ez = e.p[k * 2 + 3] - az, l = Math.hypot(ex, ez) || 1; out.dx = ex / l; out.dz = ez / l; out.x = ax + ex * t - out.dz * off; out.z = az + ez * t + out.dx * off; out.y = this.deck(e, k, t, out.x, out.z); return out;
  }
  /** The street under or next to a point. */
  nearest(x: number, z: number, ok: (e: Edge) => boolean = () => true, reach = 60) { let b: Edge | null = null, d = reach; const seen = new Set<number>(); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) this.streetsNear(x + i * G, z + j * G, (e) => { if (seen.has(e.i)) return; seen.add(e.i); if (!ok(e)) return; const q = this.on(e, x, z).d; if (q < d) { d = q; b = e; } }); return b as Edge | null; }
  /** The side of the lane a car keeps, metres to the right of the middle of the street. */
  lane(e: Edge, back: boolean, pick: number) { if (e.oneway) { const n = Math.max(1, Math.floor(e.w / 3.5)), w = e.w / n; return (Math.floor(pick * n) + 0.5) * w - e.w / 2; } const n = Math.max(1, Math.floor((e.w / 2 - 0.4) / 3.2)), w = e.w / 2 / n, o = (Math.floor(pick * n) + 0.5) * w; return back ? -o : o; }
  /** The streets a car can take on from a crossing, other than turning back. */
  exits(node: number, from: number, car = true) { const o = this.at[node].filter((i) => i !== from && (!car || !this.edges[i].oneway || this.edges[i].a === node) && this.edges[i].len > 1); return o.length ? o : this.at[node].filter((i) => !car || !this.edges[i].oneway || this.edges[i].a === node); }
  other(e: Edge, node: number) { return e.a === node ? e.b : e.a; }

  /** Finds where the corners of every crossing are, so that kerbs meet cleanly, and gives the big ones traffic lights. */
  private corners() {
    const dir = (e: Edge, n: number) => { const p = e.p, m = e.s.length; let k = e.a === n ? 1 : m - 2; const X = this.nx[n], Z = this.nz[n]; while (Math.hypot(p[k * 2] - X, p[k * 2 + 1] - Z) < 4 && k > 0 && k < m - 1) k += e.a === n ? 1 : -1; return Math.atan2(p[k * 2 + 1] - Z, p[k * 2] - X); };
    for (let n = 0; n < this.at.length; n++) {
      const l = this.at[n].map((i) => this.edges[i]).filter((e) => e.kind < 7 && e.a !== e.b).map((e) => ({ e, a: dir(e, n) })).sort((p, q) => p.a - q.a); if (l.length < 2) continue;
      for (let i = 0; i < l.length; i++) { const u = l[i], v = l[(i + 1) % l.length]; let t = v.a - u.a; if (t <= 0) t += Math.PI * 2; if (l.length === 2 && i === 1 && Math.abs(l[0].a - l[1].a) < 1e-4) continue;
        // `u` has the crossing's corner on its right (seen from the crossing), `v` on its left.
        const h1 = u.e.w / 2, h2 = v.e.w / 2, s = Math.sin(t); let du = 0, dv = 0; if (t < Math.PI - 0.12) { du = (h2 + h1 * Math.cos(t)) / s; dv = (h1 + h2 * Math.cos(t)) / s; } else if (t > Math.PI + 0.12) { du = Math.max(-h1, (h2 + h1 * Math.cos(t)) / s); dv = Math.max(-h2, (h1 + h2 * Math.cos(t)) / s); }
        const put = (e: Edge, d: number, right: boolean) => { const c = clamp(d, -8, Math.min(28, e.len * 0.45)); if (e.a === n) e.cut[right ? 1 : 0] = c; else e.cut[right ? 2 : 3] = c; }; put(u.e, du, true); put(v.e, dv, false); }
      const main = l.filter((q) => q.e.kind > 0 && q.e.kind < 5 && !q.e.link); if (l.length > 2 && main.length > 1 && l.some((q) => q.e.kind < 4)) { const m = new Map<number, 0 | 1>(), o = main[0].a; for (const q of l) m.set(q.e.i, Math.abs(Math.sin(q.a - o)) < 0.7 ? 0 : 1); if ([...m.values()].some((v) => v)) this.lights.set(n, m); }
    }
  }
  /** 0 go, 1 it is about to change, 2 stop. Crossings close to each other change together. */
  light(node: number, edge: number, t: number): 0 | 1 | 2 { const m = this.lights.get(node); if (!m) return 0; const o = Math.floor(this.nx[node] / 130) * 5 + Math.floor(this.nz[node] / 130) * 7, q = ((((t + o) % 30) + 30) % 30), g = m.get(edge) ? (q + 15) % 30 : q; return g < 11.5 ? 0 : g < 13.5 ? 1 : 2; }

  // ——— finding the way ———
  /** The quickest way by car, as crossings. Null when there is none. */
  route(fx: number, fz: number, tx: number, tz: number, car = true): { x: number; z: number }[] | null {
    const ok = (e: Edge) => e.kind < 7, A = this.nearest(fx, fz, ok, 160) ?? this.nearest(fx, fz, undefined, 160), B = this.nearest(tx, tz, ok, 160) ?? this.nearest(tx, tz, undefined, 160); if (!A || !B) return null; const a = this.on(A, fx, fz), b = this.on(B, tx, tz), out: { x: number; z: number }[] = [], q: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
    const seg = (e: Edge, s0: number, s1: number) => { const f = s1 >= s0; this.point(e, s0, 0, q); out.push({ x: q.x, z: q.z }); for (let k = f ? 0 : e.s.length - 1; f ? k < e.s.length : k >= 0; k += f ? 1 : -1) if (f ? e.s[k] > s0 && e.s[k] < s1 : e.s[k] < s0 && e.s[k] > s1) out.push({ x: e.p[k * 2], z: e.p[k * 2 + 1] }); this.point(e, s1, 0, q); out.push({ x: q.x, z: q.z }); };
    if (A === B && (!A.oneway || !car || b.s >= a.s)) { seg(A, a.s, b.s); return out; }
    const FAST = [30, 22, 18, 16, 14, 11, 10, 5], n = this.at.length, cost = new Float32Array(n).fill(Infinity), via = new Int32Array(n).fill(-1), shut = new Uint8Array(n), hq: number[] = [], hk: number[] = [], t = (e: Edge, l: number) => l / FAST[e.kind] + 1.2, est = (i: number) => Math.hypot(this.nx[i] - tx, this.nz[i] - tz) / 30;
    const add = (i: number, c: number, v: number) => { if (c >= cost[i]) return; cost[i] = c; via[i] = v; let k = hq.length, f = c + est(i); hq.push(i); hk.push(f); while (k) { const u = (k - 1) >> 1; if (hk[u] <= f) break; hq[k] = hq[u]; hk[k] = hk[u]; k = u; } hq[k] = i; hk[k] = f; f = 0; };
    const pop = () => { const r = hq[0], i = hq.pop()!, f = hk.pop()!; if (hq.length) { let k = 0; for (;;) { let c = k * 2 + 1; if (c >= hq.length) break; if (c + 1 < hq.length && hk[c + 1] < hk[c]) c++; if (hk[c] >= f) break; hq[k] = hq[c]; hk[k] = hk[c]; k = c; } hq[k] = i; hk[k] = f; } return r; };
    add(A.b, t(A, A.len - a.s), A.i); if (!A.oneway || !car) add(A.a, t(A, a.s), A.i); let end = -1, best = Infinity;
    while (hq.length) { if (hk[0] >= best) break; const i = pop(); if (shut[i]) continue; shut[i] = 1; if (i === B.a) { const c = cost[i] + t(B, b.s); if (c < best) { best = c; end = i; } } if (i === B.b && (!B.oneway || !car)) { const c = cost[i] + t(B, B.len - b.s); if (c < best) { best = c; end = i; } } for (const k of this.at[i]) { const e = this.edges[k]; if (this.shut.has(k) || (car && e.oneway && e.a !== i)) continue; add(this.other(e, i), cost[i] + t(e, e.len), k); } }
    if (end < 0) return car ? this.route(fx, fz, tx, tz, false) : null; const back: [Edge, number][] = []; let i = end; for (let g = 0; g < 5000; g++) { const e = this.edges[via[i]], from = this.other(e, i); if (e === A && cost[i] <= t(A, Math.max(a.s, A.len - a.s)) + 1e-3 && (g === 0 || true) && (cost[from] === Infinity || cost[from] >= cost[i])) break; back.push([e, from]); i = from; }
    seg(A, a.s, i === A.b ? A.len : 0); for (const [e, from] of back.reverse()) seg(e, e.a === from ? 0 : e.len, e.a === from ? e.len : 0); seg(B, end === B.a ? 0 : B.len, b.s); return out.filter((p, k) => !k || Math.hypot(p.x - out[k - 1].x, p.z - out[k - 1].z) > 0.5);
  }
  /** A place on a street, not too near and not too far. */
  spot(r: () => number, near: { x: number; z: number }, min: number, max: number, ok: (e: Edge) => boolean, out: Spot & { e?: Edge; s?: number }): (Spot & { e?: Edge; s?: number }) | null {
    for (let i = 0; i < 40; i++) { const a = r() * 6.2832, d = min + Math.sqrt(r()) * (max - min), q = this.sq(near.x + Math.cos(a) * d, near.z + Math.sin(a) * d); if (q < 0) continue; const n = this.es[q + 1] - this.es[q]; if (!n) continue; const e = this.edges[this.el[this.es[q] + Math.floor(r() * n)]]; if (!ok(e) || this.shut.has(e.i)) continue; const s = r() * e.len; this.point(e, s, 0, out); const l = Math.hypot(out.x - near.x, out.z - near.z); if (l < min * 0.9 || l > max * 1.1) continue; out.e = e; out.s = s; return out; } return null;
  }
}
/** Is a point inside an outline? `s` and `n` count points, two numbers each. */
export function within(p: ArrayLike<number>, s: number, n: number, x: number, z: number) { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const a = p[(s + i) * 2], b = p[(s + i) * 2 + 1], d = p[(s + j) * 2], e = p[(s + j) * 2 + 1]; if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c; } return c; }
