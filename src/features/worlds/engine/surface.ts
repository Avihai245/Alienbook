// The ground of a world: its shape, what stands on it, what you bump into, and where things are.
import * as THREE from "three";
import type { Library } from "./library";
import { SIGNALS_PER_WORLD, WORLDS, planetOf, type World, type WorldKey } from "../data";
import { blades, blossomLeaves, blossomTrunk, facades, palmGeometry, worn } from "./city";
import { CityMap, cityReady, type CityKey } from "./citymap";
import { Metro } from "./metro";
import { canvasTex, neon } from "./signs";
import { faceOnMars, giza, inRoom, roswell, stands, stepAt } from "./sites";
import { TOWNS } from "./towns";
import { depot, type Hold } from "./base";
import { antarctica } from "./ice";
import { makeLiquid, makeSky, type Liquid } from "./shaders";
import { Shape, box, clamp, cone, cyl, fbm, freeScene, glow, lerp, noise, points, rng, smooth, sph, type Mats } from "./util";

/** Something solid: a box on the axes, or a cylinder when `round`. */
export type Solid = { x: number; z: number; hx: number; hz: number; y0: number; y1: number; round?: boolean; /** Turned around the upright axis, in radians. */ turn?: number; /** A pyramid with this many steps. */ steps?: number; /** A room inside it: west, east, bottom, top, north, south. */ room?: [number, number, number, number, number, number] };
export type Tier = "high" | "low";
export const EDGE = 1130, CEILING = 820;
/** The worlds that are a real city, and the map each one is drawn from. */
export const CITY: Partial<Record<WorldKey, CityKey>> = { earth: "vegas", newyork: "nyc", california: "sf" };
/** Moves and turns what is built inside a frame: where its middle goes, its size, and how many quarter turns. */
type Frame = { ox: number; oz: number; x: number; y: number; z: number; k: number; c: number; s: number };
/** The sky over a city by the height of the sun, from noon to midnight. */
const SKY = [
  { e: 0.42, zen: "#1f5ba8", hor: "#b2cee4", sun: "#fff0da", power: 3.9, soft: "#c8d3de", lift: 0.78 }, { e: 0.2, zen: "#3568a8", hor: "#d9d3c8", sun: "#ffe2ba", power: 3.9, soft: "#c6cacf", lift: 0.8 },
  { e: 0.06, zen: "#45648f", hor: "#efbd94", sun: "#ffb87a", power: 3.6, soft: "#bdb8ba", lift: 0.84 }, { e: -0.07, zen: "#22315a", hor: "#bd7a6a", sun: "#ff946a", power: 1, soft: "#9496aa", lift: 0.95 },
  { e: -0.22, zen: "#0a1230", hor: "#322f4c", sun: "#a2b4e0", power: 1, soft: "#848cb0", lift: 1.05 }, { e: -0.5, zen: "#050a1a", hor: "#1e2038", sun: "#a2b4e0", power: 1.1, soft: "#7e88b0", lift: 1.05 },
];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const CELL = 40, DEEP = new THREE.Color("#3aa8c0"), DARK = new THREE.Color("#06303c");

export class Surface {
  scene = new THREE.Scene(); world: World; solids: Solid[] = []; places: Record<string, THREE.Vector3> = {}; signals: THREE.Vector3[] = [];
  spawn = V(0, 0, 0); face = 0; sunDir: THREE.Vector3; sun: THREE.DirectionalLight; sky: THREE.Mesh; env: THREE.WebGLRenderTarget | null = null;
  /** Below this there is no ground to stand on: water, lava or nothing. */
  liquid: { y: number; kind: Liquid; mesh: THREE.Mesh } | null = null;
  /** The house in Las Vegas where you can read. */ library: Library | null = null;
  /** Which way the evidence faces, and the doors you go through. */ turns: Record<string, number> = {}; doors: { at: THREE.Vector3; to: THREE.Vector3; yaw: number; label: string }[] = [];
  /** Has a day and a night: every place on Earth. */ earthly = false; /** How deep under the ice a point is, 0 to 1, and how deep you are now. */ deep: ((p: THREE.Vector3) => number) | null = null; under = 0; private fill!: THREE.DirectionalLight; city = false; map: CityMap | null = null; metro: Metro | null = null; /** How far you can go, when it is not a circle: west, north, east, south. */ box: [number, number, number, number] | null = null; pads: THREE.Vector3[] = []; tour: { key: string; label: string; top: number }[] = []; cards: { key: string; label: string }[] = []; night = 0; wet = 0; /** Something very loud, and where it is. */ rumble: { at: THREE.Vector3; power: number } | null = null;
  cows: THREE.Vector3[] = []; crowd: THREE.Vector3[] = []; parked: { at: THREE.Vector3; yaw: number; look: "coupe" | "pickup" | "sedan" | "rover" | "one" | "hyper" }[] = []; guarded: { x: number; z: number; hx: number; hz: number } | null = null; /** Bases you can break into. */ holds: Hold[] = [];
  private grid = new Map<number, Solid[]>(); N: number; private size = 2500; private tx = 0; private tz = 0; private T: Frame | null = null; private hs!: Float32Array; ticks: ((t: number, dt: number) => void)[] = []; r: () => number; private fogBase: THREE.FogExp2; private soft: THREE.HemisphereLight;

  constructor(key: WorldKey, public m: Mats, public tier: Tier, private gl: THREE.WebGLRenderer) {
    const w = (this.world = WORLDS[key]); this.r = rng(w.seed * 977 + 3); this.N = tier === "high" ? 250 : 150;
    const dir: Record<WorldKey, [number, number, number]> = { earth: [-1, 0.42, 0.6], newyork: [-0.8, 0.5, 0.5], california: [-0.9, 0.5, 0.3], giza: [-0.8, 0.5, 0.4], roswell: [-0.8, 0.4, 0.5], antarctica: [-0.8, 0.3, 0.5], moon: [0.7, 0.5, 0.4], mars: [-0.6, 0.24, -0.7], veya: [0.4, 0.5, -0.6], nimbus: [-0.8, 0.3, 0.5], draxis: [0.5, 0.16, -0.8] };
    this.sunDir = V(...dir[key]).normalize();
    this.sky = makeSky(w, this.sunDir); this.scene.add(this.sky);
    this.scene.fog = this.fogBase = new THREE.FogExp2(new THREE.Color(w.horizon).lerp(new THREE.Color(w.zenith), CITY[key] ? 0.22 : 0.3), w.fog);
    this.soft = new THREE.HemisphereLight(w.soft, new THREE.Color(w.ground[0]).lerp(new THREE.Color(w.horizon), 0.35), w.softPower); this.scene.add(this.soft);
    this.sun = new THREE.DirectionalLight(w.sun, w.sunPower); this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(tier === "high" ? 4096 : 1536);
    const c = this.sun.shadow.camera, s = tier === "high" ? 95 : 60; c.left = -s; c.right = s; c.top = s; c.bottom = -s; c.near = 1; c.far = 620; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.35;
    this.scene.add(this.sun, this.sun.target);
    const fill = new THREE.DirectionalLight(new THREE.Color(w.soft).lerp(new THREE.Color(w.nebula[1]), 0.35), key === "moon" ? 0.15 : CITY[key] ? 0.45 : 1.15); fill.position.copy(this.sunDir).multiplyScalar(-100).setY(70); this.scene.add(fill); this.fill = fill;
    this.env = this.reflect();
    this.lamp.copy(this.sunDir);
    this.scene.environment = this.env.texture; this.scene.environmentIntensity = key === "moon" ? 0.25 : 0.75;
    this.earthly = planetOf(key) === "earth"; const ck = CITY[key]; if (ck) { const raw = cityReady(ck); if (!raw) throw new Error("The map of this city is not loaded"); this.city = true; this.map = new CityMap(raw); TOWNS[ck](this); this.standClear(); } else (this as unknown as Record<string, () => void>)[key]();
    stands(this); this.findSignals();
  }

  /** Where you stop to look at a famous place is never inside a wall. */
  private standClear() { for (const c of this.cards) { const p = this.places[c.key], free = (x: number, z: number) => { const q = V(x, this.floor(x, z, p.y + 2) + 0.2, z), o = q.clone(); return Math.abs(q.y - p.y) < 3 && (!this.push(q, 0.8, 1.6) || q.distanceTo(o) < 0.3); }; if (free(p.x, p.z)) continue; find: for (let r = 6; r < 90; r += 5) for (let a = 0; a < 6.28; a += 0.4) { const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (free(x, z)) { p.set(x, this.floor(x, z, p.y + 2), z); break find; } } } }

  // ——— the shape of the ground ———
  /** A wider ground, with its middle somewhere else. */
  wide(size: number, x: number, z: number, n: number) { this.size = size; this.tx = x; this.tz = z; this.N = n; }
  terrain(h: (x: number, z: number) => number, tint?: (x: number, z: number, y: number, slope: number, c: THREE.Color) => void, rough = 0.96, vein?: string) {
    const n = this.N, S = this.size, step = S / n, hs = (this.hs = new Float32Array((n + 1) * (n + 1)));
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) hs[j * (n + 1) + i] = h(i * step - S / 2 + this.tx, j * step - S / 2 + this.tz);
    const g = new THREE.PlaneGeometry(S, S, n, n); g.rotateX(-Math.PI / 2); g.translate(this.tx, 0, this.tz);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), a = this.world.ground.map((c) => new THREE.Color(c)), c = new THREE.Color();
    for (let k = 0; k < p.count; k++) p.setY(k, hs[k]);
    g.computeVertexNormals(); const nn = g.attributes.normal;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), z = p.getZ(k), y = p.getY(k), sl = 1 - nn.getY(k), f = fbm(x * 0.012, z * 0.012, 4);
      c.copy(a[0]).lerp(a[1], smooth(0.35, 0.65, f)).lerp(a[2], smooth(0.08, 0.4, sl)); tint?.(x, z, y, sl, c); col.set([c.r, c.g, c.b], k * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, p.getX(k) / 4.3, p.getZ(k) / 4.3);
    const grain = canvasTex(256, 256, (x) => { const d = x.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const u = i % 256, v = (i / 256) | 0; const q = 178 + noise(u * 0.11, v * 0.11) * 40 + noise(u * 0.4, v * 0.4) * 26 + this.r() * 26; d.data.set([q, q, q, 255], i * 4); } x.putImageData(d, 0, 0); }, true);
    const mesh = new THREE.Mesh(g, worn(new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: rough, metalness: 0 }), 1, 0, vein));
    mesh.receiveShadow = true; this.scene.add(mesh);
  }
  /** Height of the bare ground, exactly as it is drawn. */
  height(x: number, z: number): number {
    if (this.T) { const f = this.T, [a, b] = this.at(x, z); this.T = null; const h = this.height(a, b); this.T = f; return (h - f.y) / f.k; }
    if (this.map?.inside(x, z)) return this.map.wet(x, z) ? -9 : this.map.ground(x, z);
    if (!this.hs) return -9999;
    const n = this.N, st = this.size / n, u = clamp((x - this.tx + this.size / 2) / st, 0, n - 0.001), v = clamp((z - this.tz + this.size / 2) / st, 0, n - 0.001), i = u | 0, j = v | 0, f = u - i, g = v - j, w = n + 1, hs = this.hs;
    const a = hs[j * w + i], b = hs[(j + 1) * w + i], c = hs[(j + 1) * w + i + 1], d = hs[j * w + i + 1];
    return f + g <= 1 ? a + (d - a) * f + (b - a) * g : c + (b - c) * (1 - f) + (d - c) * (1 - g);
  }
  /** Where a point of the frame we are building in ends up. */
  private at(x: number, z: number): [number, number] { const f = this.T; if (!f) return [x, z]; const a = (x - f.ox) * f.k, b = (z - f.oz) * f.k; return [f.x + a * f.c + b * f.s, f.z - a * f.s + b * f.c]; }
  /** Builds something around its own middle (ox, oz), and puts it at (x, z), `k` times as big, turned by quarter turns. */
  frame(ox: number, oz: number, x: number, z: number, k: number, turns: number, f: () => void) {
    const y = this.height(x, z) + 0.02, g = new THREE.Group(), i = new THREE.Group(), was = this.scene, a = (turns * Math.PI) / 2, n = { c: this.cows.length, p: this.crowd.length, q: this.parked.length }, had = { ...this.places };
    g.position.set(x, y, z); g.rotation.y = a; g.scale.setScalar(k); i.position.set(-ox, 0, -oz); g.add(i); was.add(g); this.scene = i as unknown as THREE.Scene; this.T = { ox, oz, x, y, z, k, c: Math.round(Math.cos(a)), s: Math.round(Math.sin(a)) };
    f(); const to = (p: THREE.Vector3) => { const [X, Z] = this.at(p.x, p.z); p.set(X, y + p.y * k, Z); }; this.cows.slice(n.c).forEach(to); this.crowd.slice(n.p).forEach(to); this.parked.slice(n.q).forEach((q) => { to(q.at); q.yaw += a; }); for (const [key, p] of Object.entries(this.places)) if (had[key] !== p) to(p);
    this.scene = was; this.T = null;
  }
  private k = (i: number, j: number) => (i + 500) * 1000 + j + 500;
  solid(s: Solid) {
    const f = this.T; if (f) { const [x, z] = this.at(s.x, s.z), t = f.c === 0; s = { x, z, hx: (t ? s.hz : s.hx) * f.k, hz: (t ? s.hx : s.hz) * f.k, y0: f.y + s.y0 * f.k, y1: f.y + s.y1 * f.k, round: s.round, turn: s.turn }; }
    this.solids.push(s); const C = s.turn ? Math.abs(Math.cos(s.turn)) : 1, S = s.turn ? Math.abs(Math.sin(s.turn)) : 0, hx = s.hx * C + s.hz * S, hz = s.hx * S + s.hz * C;
    for (let i = Math.floor((s.x - hx) / CELL); i <= Math.floor((s.x + hx) / CELL); i++) for (let j = Math.floor((s.z - hz) / CELL); j <= Math.floor((s.z + hz) / CELL); j++) { const k = this.k(i, j), l = this.grid.get(k); if (l) l.push(s); else this.grid.set(k, [s]); }
  }
  private near(x: number, z: number) { return this.grid.get(this.k(Math.floor(x / CELL), Math.floor(z / CELL))); }
  /** The highest thing to stand on at a point, for feet at height y. */
  floor(x: number, z: number, y: number, step = 0.65) {
    let h = this.height(x, z); const M = this.map; if (M?.inside(x, z)) { const q = M.street(x, z, y + Math.max(step, 0.9)); if (q > h) h = q; h = M.roof(x, z, y + step, h); }
    for (const s of this.near(x, z) ?? []) { if (s.steps) { const t = stepAt(s, x, z); if (t > h && t <= y + step && !inRoom(s, x, y + 0.2, z)) h = t; } else if (s.y1 > h && s.y1 <= y + step && inside(s, x, z, 0)) h = s.y1; }
    return h;
  }
  /** Keeps a round thing out of walls. True if it touched one. */
  push(p: THREE.Vector3, rad: number, tall: number, step = 0.65) {
    let hit = false; const M = this.map; if (M?.inside(p.x, p.z)) { hit = M.push(p, rad, step); const c = this.metro?.cars; if (c && p.y < M.ground(p.x, p.z) + 1.3) for (let i = 0; i < c.length; i += 2) { const ex = Math.max(Math.abs(p.x - c[i]) - 0.95, 0), ez = Math.max(Math.abs(p.z - c[i + 1]) - 2.35, 0), d = Math.hypot(ex, ez); if (d >= rad) continue; hit = true; const dx = p.x - c[i], dz = p.z - c[i + 1]; if (Math.abs(dx) / 0.95 > Math.abs(dz) / 2.35) p.x = c[i] + Math.sign(dx || 1) * (0.95 + rad); else p.z = c[i + 1] + Math.sign(dz || 1) * (2.35 + rad); } if (tall < 2.6 && M.rails(p, rad)) hit = true; }
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const cx = Math.floor(p.x / CELL) + i, cz = Math.floor(p.z / CELL) + j;
      for (const s of this.grid.get(this.k(cx, cz)) ?? []) {
        if (p.y + step >= s.y1 || p.y + tall <= s.y0) continue;
        if (s.steps) { const wide = rad > 1 ? rad : 0; if (inRoom(s, p.x, p.y + 0.2, p.z) || (stepAt(s, p.x, p.z) <= p.y + step && !wide)) continue; const n = s.steps, k = 1 - Math.max(0, Math.floor(((p.y + step - s.y0) / (s.y1 - s.y0)) * n + 1e-6)) / n, a = s.hx * k + wide + 0.01, b = s.hz * k + wide + 0.01, dx = p.x - s.x, dz = p.z - s.z; if (Math.abs(dx) >= a || Math.abs(dz) >= b) continue; hit = true; if (a - Math.abs(dx) < b - Math.abs(dz)) p.x = s.x + Math.sign(dx || 1) * a; else p.z = s.z + Math.sign(dz || 1) * b; continue; }
        if (s.round) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || 1, q = s.hx + rad - d; if (q > 0) { p.x += (dx / d) * q; p.z += (dz / d) * q; hit = true; } continue; }
        if (s.turn) { const c = Math.cos(s.turn), n = Math.sin(s.turn), dx = p.x - s.x, dz = p.z - s.z; let u = dx * c - dz * n, v = dx * n + dz * c; const a = clamp(u, -s.hx, s.hx), b = clamp(v, -s.hz, s.hz), d = Math.hypot(u - a, v - b); if (d > rad) continue; hit = true; if (d > 1e-5) { u = a + ((u - a) / d) * rad; v = b + ((v - b) / d) * rad; } else if (s.hx - Math.abs(u) < s.hz - Math.abs(v)) u = Math.sign(u || 1) * (s.hx + rad); else v = Math.sign(v || 1) * (s.hz + rad); p.x = s.x + u * c + v * n; p.z = s.z - u * n + v * c; continue; }
        const nx = clamp(p.x, s.x - s.hx, s.x + s.hx), nz = clamp(p.z, s.z - s.hz, s.z + s.hz), dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
        if (d > rad) continue; hit = true;
        if (d > 1e-5) { p.x = nx + (dx / d) * rad; p.z = nz + (dz / d) * rad; continue; }
        const ox = s.hx + rad - Math.abs(p.x - s.x), oz = s.hz + rad - Math.abs(p.z - s.z);
        if (ox < oz) p.x += Math.sign(p.x - s.x || 1) * ox; else p.z += Math.sign(p.z - s.z || 1) * oz;
      }
    }
    return hit;
  }
  /** Is there a wall or a hill between two points? */
  blocked(a: THREE.Vector3, b: THREE.Vector3, from = 0) {
    const d = a.distanceTo(b), n = Math.min(60, Math.ceil(d / 1.2));
    for (let i = Math.max(1, Math.ceil(from * n)); i < n; i++) { const t = i / n, x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t), z = lerp(a.z, b.z, t); if (y < this.height(x, z) || this.map?.wall(x, y, z)) return t; for (const s of this.near(x, z) ?? []) if (s.steps ? y > s.y0 && y < stepAt(s, x, z) - 0.7 && !inRoom(s, x, y, z) : y > s.y0 && y < s.y1 && inside(s, x, z, 0.1)) return t; }
    return 0;
  }

  private last = { e: 9, g: 9 }; private hue = { zen: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), soft: new THREE.Color(), b: new THREE.Color() }; hour = 12;
  /** Sets the time of day (0 to 24) and how grey and wet it is (0 to 1), in a city. */
  clock(h: number, rain: number) {
    if (!this.earthly) return; this.hour = h; const a = ((h - 6) / 12) * Math.PI, e = Math.sin(a), q = this.hue, u = (this.sky.material as THREE.ShaderMaterial).uniforms, n = SKY.findIndex((k) => e >= k.e), i = n < 0 ? SKY.length - 1 : n, A = SKY[Math.max(0, i - 1)], B = SKY[i], t = n <= 0 ? (n < 0 ? 1 : 0) : (e - A.e) / (B.e - A.e), mix = (c: THREE.Color, x: string, y: string) => c.set(x).lerp(q.b.set(y), t);
    mix(q.zen, A.zen, B.zen); mix(q.hor, A.hor, B.hor); mix(q.sun, A.sun, B.sun); mix(q.soft, A.soft, B.soft); const grey = rain * 0.85, day = smooth(-0.15, 0.3, e), g = 0.1 + day * 0.5; q.zen.lerp(q.b.setRGB(g * 0.42, g * 0.46, g * 0.52), grey); q.hor.lerp(q.b.setRGB(g * 0.8, g * 0.84, g * 0.9), grey);
    this.night = smooth(0.13, -0.07, e); this.wet = rain; if (this.metro) { this.metro.night.value = Math.max(this.night, rain * 0.45); this.metro.wet.value = smooth(0.1, 0.5, rain); }
    const down = e < -0.07; this.sunDir.set(Math.cos(a), e, 0.55).normalize(); u.uMoon.value.set(-Math.cos(a), -e, 0.55).normalize(); u.uZen.value.copy(q.zen); u.uHor.value.copy(q.hor); u.uSunC.value.copy(q.sun).multiplyScalar(down ? 0 : 1); u.uStars.value = smooth(0.02, -0.25, e); u.uGrey.value = grey; u.uGlow.value = this.night * 0.9;
    this.lamp.copy(down ? u.uMoon.value : this.sunDir); this.lamp.y = Math.max(this.deep ? this.lamp.y * 0.42 : this.lamp.y, 0.13); this.lamp.normalize(); this.sun.color.copy(q.sun); this.sun.intensity = lerp(A.power, B.power, t) * (down ? smooth(-0.07, -0.2, e) : smooth(-0.07, 0.04, e) * 0.98 + 0.02) * (1 - grey * 0.85); this.soft.color.copy(q.soft); this.soft.groundColor.set(this.world.ground[0]).lerp(q.hor, 0.4); this.soft.intensity = lerp(A.lift, B.lift, t) * (1 - grey * 0.25); this.fogBase.color.copy(q.hor).lerp(q.zen, 0.22); this.thick = 1 + rain * 3.2;
    if (this.liquid) { const l = (this.liquid.mesh.material as THREE.ShaderMaterial).uniforms; l.uHor.value.copy(q.hor); l.uZen.value.copy(q.zen); l.uSunC.value.copy(u.uSunC.value).multiplyScalar(1 - grey); }
    if (Math.abs(e - this.last.e) > 0.035 || Math.abs(rain - this.last.g) > 0.12) { this.last = { e, g: rain }; const old = this.env; this.env = this.reflect(); this.scene.environment = this.env.texture; old?.dispose(); } this.scene.environmentIntensity = 0.55 + 0.3 * day;
  }
  private fill0 = -1; private rain: THREE.LineSegments | null = null; private lamp = V(0, 1, 0); private thick = 1;
  /** What shiny things reflect: this world's own sky. */
  private pm: THREE.PMREMGenerator | null = null;
  private reflect() { const pm = (this.pm ??= new THREE.PMREMGenerator(this.gl)), es = new THREE.Scene(), q = this.sky.clone(); es.add(q); return pm.fromScene(es, 0.02, 0.1, 10); }
  tick(t: number, dt: number, eye: THREE.Vector3, focus: THREE.Vector3) {
    const up = smooth(CEILING * 0.42, CEILING * 0.98, focus.y), u = (this.sky.material as THREE.ShaderMaterial).uniforms; u.uT.value = t; u.uUp.value = up;
    this.fogBase.density = this.world.fog * this.thick * (1 - up * 0.75);
    this.sun.position.copy(focus).addScaledVector(this.lamp, 300); this.sun.target.position.copy(focus);
    if (this.liquid) { const m = this.liquid.mesh; (m.material as THREE.ShaderMaterial).uniforms.uT.value = t; (m.material as THREE.ShaderMaterial).uniforms.uFog.value = this.fogBase.density; (m.material as THREE.ShaderMaterial).uniforms.uFogC.value = this.fogBase.color; m.position.x = Math.round(eye.x / 50) * 50; m.position.z = Math.round(eye.z / 50) * 50; }
    this.metro?.tick(t, focus); this.metro?.closeUp(focus, dt); if (this.city) { const w = this.wet > 0.25; if (w && !this.rain) this.scene.add((this.rain = makeRain(this.tier === "high" ? 2600 : 1100))); if (this.rain) { this.rain.visible = w; const q = (this.rain.material as THREE.ShaderMaterial).uniforms; q.t.value = t; q.eye.value.copy(eye); q.a.value = smooth(0.25, 0.8, this.wet) * (0.16 + 0.2 * (1 - this.night)); } }
    if (this.deep) { const k = (this.under = this.deep(focus)); if (this.fill0 < 0) this.fill0 = this.fill.intensity; this.fill.intensity = this.fill0 * (1 - k * 0.9); if (k) { this.soft.intensity *= 1 - k * 0.72; this.soft.color.lerp(DEEP, k * 0.8); this.sun.intensity *= 1 - k * 0.9; this.scene.environmentIntensity *= 1 - k * 0.8; this.fogBase.color.lerp(DARK, k); this.fogBase.density = lerp(this.fogBase.density, 0.0042, k); if (this.liquid) { const l = (this.liquid.mesh.material as THREE.ShaderMaterial).uniforms; l.uHor.value.lerp(DEEP, k * 0.9); l.uZen.value.lerp(DARK, k * 0.9); l.uSunC.value.multiplyScalar(1 - k); l.uFog.value = this.fogBase.density; } } }
    for (const f of this.ticks) f(t, dt);
  }
  free(keep: Set<THREE.Material>) { this.pm?.dispose(); this.env?.dispose(); freeScene(this.scene, keep); }

  sea(kind: Liquid, y: number) { const mesh = makeLiquid(kind, this.world, this.sunDir, 16000); mesh.position.y = y; mesh.renderOrder = 1; this.scene.add(mesh); this.liquid = { y, kind, mesh }; }
  add(o: THREE.Object3D, shadow = true) { o.traverse((x) => { if ((x as THREE.Mesh).isMesh) { x.castShadow = shadow; x.receiveShadow = true; } }); this.scene.add(o); return o; }
  /** Many copies of one thing. */
  many(g: THREE.BufferGeometry, mat: THREE.Material, at: { p: THREE.Vector3; s?: number | THREE.Vector3; ry?: number; rx?: number; c?: THREE.ColorRepresentation }[], shadow = true) {
    if (!at.length) return null;
    const im = new THREE.InstancedMesh(g, mat, at.length), o = new THREE.Object3D(), c = new THREE.Color();
    at.forEach((a, i) => { o.position.copy(a.p); o.rotation.set(a.rx ?? 0, a.ry ?? 0, 0); if (a.s instanceof THREE.Vector3) o.scale.copy(a.s); else o.scale.setScalar(a.s ?? 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (a.c !== undefined) im.setColorAt(i, c.set(a.c)); });
    im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; this.scene.add(im); return im;
  }
  /** Both sides of a blade or petal take the same light. */
  leafy(rough = 0.9) { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal=normalize(vNormal);"); }; return m; }
  /** Random free spots on the ground. */
  scatter(n: number, ok: (x: number, z: number, y: number) => boolean, rad = 1080) {
    const out: THREE.Vector3[] = []; let tries = n * 14;
    while (out.length < n && tries-- > 0) { const x = (this.r() * 2 - 1) * rad, z = (this.r() * 2 - 1) * rad, y = this.height(x, z); if (Math.hypot(x, z) > rad || !ok(x, z, y)) continue; const [a, b] = this.at(x, z); if (!(this.near(a, b) ?? []).some((s) => inside(s, a, b, 3))) out.push(V(x, y, z)); }
    return out;
  }
  rocks(n: number, color: [string, string], ok: (x: number, z: number, y: number) => boolean, max = 5) {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.72 + noise(p.getX(i) * 2.3 + 9, p.getY(i) * 2.3 + p.getZ(i) * 1.7 + 5) * 0.6; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k); } g.computeVertexNormals();
    const c = new THREE.Color();
    this.many(g, new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), this.scatter(n, ok).map((q) => { const s = 0.4 + Math.pow(this.r(), 4) * max; if (s > 1.4) this.solid({ x: q.x, z: q.z, hx: s * 0.8, hz: s * 0.8, y0: q.y - 3, y1: q.y + s * 0.7, round: true }); return { p: q, s, ry: this.r() * 6, c: c.set(color[0]).lerp(new THREE.Color(color[1]), this.r()).getHex() }; }));
  }
  crystals(at: THREE.Vector3[], colors: string[], size = 1) {
    const g = new Shape(); for (const [x, z, h, a, b] of [[0, 0, 5, 0, 0], [0.9, 0.3, 3.2, 0.1, -0.4], [-0.8, 0.5, 3.6, 0.25, 0.42], [0.2, -0.9, 2.8, -0.45, 0.05]]) g.add(new THREE.CylinderGeometry(0.0, 0.5, h * 0.35, 6), "#fff", [x + Math.sin(-b) * h, h * 0.84, z + Math.sin(a) * h * 0.8], 1, [a, 0, b]).add(new THREE.CylinderGeometry(0.5, 0.36, h * 0.7, 6), "#fff", [x + Math.sin(-b) * h * 0.4, h * 0.34, z + Math.sin(a) * h * 0.4], 1, [a, 0, b]);
    const geo = g.geometry(); geo.deleteAttribute("color");
    colors.forEach((c, i) => { const mine = at.filter((_, k) => k % colors.length === i); this.many(geo.clone(), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.85, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.9, flatShading: true }), mine.map((p) => ({ p, s: size * (0.6 + this.r() * 1.5), ry: this.r() * 6 }))); });
    geo.dispose(); this.scene.add(points(at.map((p) => p.clone().add(V(0, 3 * size, 0))), colors, 16 * size, 0.5));
  }
  /** Where the glowing signals hide: far apart, on open ground or on roofs. */
  private findSignals() {
    const roofs = this.solids.filter((s) => s.y1 > 14 && s.hx > 5 && s.hz > 5), out: THREE.Vector3[] = [], M = this.map, gap = M ? 420 : 90, far = (p: THREE.Vector3) => out.every((q) => q.distanceTo(p) > gap);
    let guard = 4000; const q = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
    while (out.length < SIGNALS_PER_WORLD && guard-- > 0) {
      let p: THREE.Vector3;
      if (M && out.length % 3 === 2) { const i = Math.floor(this.r() * M.n); if (M.gone[i] || M.bh[i] < 18 || Math.hypot(M.bx[i] - this.spawn.x, M.bz[i] - this.spawn.z) > 2600) continue; const y = M.roof(M.bx[i], M.bz[i], 9999, -99); if (y < 0) continue; p = V(M.bx[i], y + 1.6, M.bz[i]); }
      else if (M) { if (!M.spot(this.r, this.spawn, 90, 2300, (e) => M.hasFoot(e), q)) continue; const e = M.nearest(q.x, q.z)!, o = e.w / 2 + 1.7; p = V(q.x - q.dz * o, q.y + 1.7, q.z + q.dx * o); if (M.building(p.x, p.z) >= 0) continue; }
      else if (roofs.length && (out.length % 3 === 2 || !this.hs)) { const s = roofs[Math.floor(this.r() * roofs.length)]; p = V(s.x, s.y1 + 1.6, s.z); }
      else { const x = (this.r() * 2 - 1) * 900, z = (this.r() * 2 - 1) * 900, y = this.height(x, z); if ((this.liquid && y < this.liquid.y + 0.5) || y < -100 || (this.near(x, z) ?? []).some((s) => inside(s, x, z, 2))) continue; p = V(x, y + 1.6, z); }
      if (guard < 600 || far(p)) out.push(p);
    }
    this.signals = out;
  }
  /** Keeps whoever moves on the map. */
  keep(p: THREE.Vector3, v: THREE.Vector3) {
    const b = this.box; if (b) { if (p.x < b[0]) { p.x = b[0]; v.x = Math.max(0, v.x); } if (p.x > b[2]) { p.x = b[2]; v.x = Math.min(0, v.x); } if (p.z < b[1]) { p.z = b[1]; v.z = Math.max(0, v.z); } if (p.z > b[3]) { p.z = b[3]; v.z = Math.min(0, v.z); } return; }
    const d = Math.hypot(p.x, p.z); if (d > EDGE) { const k = EDGE / d; p.x *= k; p.z *= k; const n = V(p.x / EDGE, 0, p.z / EDGE), o = v.dot(n); if (o > 0) v.addScaledVector(n, -o * 1.4); }
  }
  floodlight(at: THREE.Vector3, color = "#dfe8ff") {
    const g = new THREE.ConeGeometry(16, 170, 28, 1, true); g.translate(0, -85, 0); g.rotateX(Math.PI);
    const c = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })); c.position.copy(at); this.scene.add(c);
    const o = this.r() * 6; this.ticks.push((t) => c.rotation.set(Math.sin(t * 0.31 + o) * 0.6, 0, Math.cos(t * 0.23 + o) * 0.6));
  }
  planetInSky(dir: THREE.Vector3, size: number, a: string, b: string, ring?: string) {
    const d = dir.clone().normalize().multiplyScalar(2600), g = new THREE.Group();
    const tex = canvasTex(512, 256, (x) => { for (let j = 0; j < 256; j++) { const k = fbm(3, j * 0.05, 3); x.fillStyle = "#" + new THREE.Color(a).lerp(new THREE.Color(b), smooth(0.25, 0.7, k)).getHexString(); x.fillRect(0, j, 512, 1); } for (let i = 0; i < 260; i++) { x.globalAlpha = 0.12; x.fillStyle = this.r() < 0.5 ? a : b; x.beginPath(); x.ellipse(this.r() * 512, this.r() * 256, 10 + this.r() * 60, 2 + this.r() * 5, 0, 0, 7); x.fill(); } });
    const m = new THREE.Mesh(sph(size, 48, 32), new THREE.MeshLambertMaterial({ map: tex, fog: false, emissive: a, emissiveIntensity: 0.06 })); g.add(m);
    if (ring) { const rg = new THREE.RingGeometry(size * 1.35, size * 2.2, 96); const t = canvasTex(256, 1, (x) => { for (let i = 0; i < 256; i++) { x.fillStyle = `rgba(255,255,255,${(0.15 + 0.75 * noise(i * 0.12, 4)) * smooth(0, 14, i) * smooth(256, 236, i)})`; x.fillRect(i, 0, 1, 1); } }); const p = rg.attributes.position, uv = rg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) / size - 1.35) / 0.85, 0.5); const q = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: t, color: ring, transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false })); q.rotation.set(1.25, 0.25, 0); g.add(q); }
    this.scene.add(g); this.ticks.push(() => g.position.copy(this.sun.target.position).multiply(V(1, 0, 1)).add(d)); g.rotation.z = 0.3;
  }

  // ——— Pieces of the cities. Where they stand is decided in towns.ts ———
  /** What you pass on the way to the place that does not exist. */
  highway(road: (x: number, z: number) => number) {
    const plate = (x: number, z: number, w: number, h: number, ry: number, y: number, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void) => { const W = 512, H = Math.round((512 * h) / w), t = canvasTex(W, H, (c) => draw(c, W, H)), g = new THREE.Group(), f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.3, roughness: 0.5 })); f.position.set(0, y, 0.09); g.add(f, new Shape().add(box(w, h, 0.1), "#8a8e94", [0, y, 0]).add(cyl(0.09, 0.09, y + h / 2, 6), "#7a7e84", [-w * 0.32, (y + h / 2) / 2, -0.12]).add(cyl(0.09, 0.09, y + h / 2, 6), "#7a7e84", [w * 0.32, (y + h / 2) / 2, -0.12]).mesh(this.m.rough)); g.position.set(x, this.height(x, z), z); g.rotation.y = ry; this.add(g); };
    const words = (c: CanvasRenderingContext2D, W: number, y: number, s: number, t: string, ink: string) => { c.fillStyle = ink; c.textAlign = "center"; c.textBaseline = "middle"; let f = s; do { c.font = `800 ${f}px Figtree, Arial, sans-serif`; f -= 2; } while (c.measureText(t).width > W - 56); c.fillText(t, W / 2, y); };
    const green = (a: string, b: string) => (c: CanvasRenderingContext2D, W: number, H: number) => { c.fillStyle = "#0a5a3a"; c.fillRect(0, 0, W, H); c.strokeStyle = "#f2f2ea"; c.lineWidth = 8; c.beginPath(); c.roundRect(10, 10, W - 20, H - 20, 24); c.stroke(); words(c, W, H * 0.36, 84, a, "#f2f2ea"); words(c, W, H * 0.7, 60, b, "#f2f2ea"); };
    const west = -Math.PI / 2; plate(286, 12.5, 9, 4.4, west, 4.6, green("EXTRATERRESTRIAL", "HIGHWAY, NEVADA 375")); plate(500, 11.5, 7, 3.6, west, 4, green("AREA 51", "EXIT ONLY, THEN LEFT")); plate(685, 12, 6, 3.2, west, 3.8, green("AREA 51  ←", "NOTHING  →"));
    const warn = (c: CanvasRenderingContext2D, W: number, H: number) => { c.fillStyle = "#f4f2ea"; c.fillRect(0, 0, W, H); c.fillStyle = "#c81e2a"; c.fillRect(0, 0, W, H * 0.24); words(c, W, H * 0.125, 88, "WARNING", "#ffffff"); words(c, W, H * 0.36, 60, "RESTRICTED AREA", "#15151a"); words(c, W, H * 0.52, 40, "No photography", "#15151a"); words(c, W, H * 0.65, 40, "No landing, no beaming", "#15151a"); words(c, W, H * 0.84, 46, "We already saw you", "#c81e2a"); };
    for (const [x, z] of [[688, -250], [712, -250], [686, -312], [714, -312]]) plate(x, z, 3.2, 3.4, 0, 2.6, warn);
    for (const x of [430, 640, 900]) plate(x, -11.5, 3, 3, Math.PI / 2, 3, (c, W, H) => { c.fillStyle = "#f2b61a"; c.fillRect(0, 0, W, H); c.strokeStyle = c.fillStyle = "#15130c"; c.lineWidth = 12; c.strokeRect(16, 16, W - 32, H - 32); c.beginPath(); c.ellipse(W / 2, 190, 150, 34, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(W / 2, 168, 66, 50, 0, 0, 7); c.fill(); c.globalAlpha = 0.35; c.beginPath(); c.moveTo(W / 2 - 40, 215); c.lineTo(W / 2 + 40, 215); c.lineTo(W / 2 + 105, 400); c.lineTo(W / 2 - 105, 400); c.fill(); c.globalAlpha = 1; words(c, W, 446, 54, "LOW FLYING", "#15130c"); });
    // The last petrol before a long nothing. Somebody missed the landing.
    const x = 545, z = 30, y = this.height(x, z) + 0.02, g = new THREE.Group(); g.position.set(x, y, z); const sh = new Shape().add(box(46, 0.3, 30), "#5a5550", [0, -0.05, 0]).add(box(16, 5, 9), "#e8dcc4", [6, 2.5, 8]).add(box(16.6, 0.5, 9.6), "#c8382c", [6, 5.1, 8]).add(box(17, 0.6, 8), "#e8e0d0", [-7, 5.4, -6]).add(box(17.2, 0.24, 8.2), "#c8382c", [-7, 5.15, -6]); for (const o of [-13.5, -0.5]) sh.add(cyl(0.22, 0.22, 5.2, 8), "#d8d0c4", [o, 2.6, -6]); for (const o of [-10, -4]) sh.add(box(1, 1.9, 0.7), "#c8382c", [o, 1.1, -6]).add(box(0.7, 0.5, 0.74), "#f4f0e6", [o, 1.55, -6]); sh.add(box(2.4, 3, 2), "#8a4a2a", [17, 1.5, 9]); g.add(sh.mesh(this.m.rough));
    const l = new Shape(); for (let i = 0; i < 4; i++) l.add(box(2.6, 2, 0.08), "#ffce8a", [0.6 + i * 3.4, 2.4, 3.46]); l.add(box(15, 0.08, 6), "#fff0d0", [-7, 5.05, -6]); g.add(l.mesh(this.m.glow)); const sc = new THREE.Group(); sc.add(new Shape().add(sph(6.4, 40, 16), "#b8bec8", [0, 0, 0], [1, 0.2, 1]).add(sph(2.7, 24, 14), "#7ad0f0", [0, 0.9, 0], [1, 0.85, 1]).mesh(this.m.hull), new Shape().add(new THREE.TorusGeometry(6.4, 0.12, 8, 56), "#d3f82b", [0, 0, 0], 1, [Math.PI / 2, 0, 0]).mesh(this.m.glow)); sc.position.set(9, 6.8, 9); sc.rotation.set(0.24, 0, -0.42); g.add(sc);
    const n = neon("LAST CHANCE", "#ff6a3a", { h: 2.6 }); n.position.set(6, 6.8, 3.2); n.rotation.y = Math.PI; g.add(n); const e = neon("EAT HERE. GET GAS. GET TAKEN.", "#8ad8ff", { h: 1.2 }); e.position.set(-7, 5.4, -10.1); e.rotation.y = Math.PI; g.add(e); this.add(g);
    this.solid({ x: x + 6, z: z + 8, hx: 8, hz: 4.5, y0: y - 1, y1: y + 5.3 }); for (const o of [-10, -4]) this.solid({ x: x + o, z: z - 6, hx: 0.6, hz: 0.5, y0: y - 1, y1: y + 2 }); this.solid({ x: x - 7, z: z - 6, hx: 8.5, hz: 4, y0: y + 5, y1: y + 5.8 }); this.solid({ x: x + 9, z: z + 9, hx: 4.4, hz: 4.4, y0: y + 5.3, y1: y + 7.6, round: true }); this.places.gas = V(x - 7, y, z - 13); this.parked.push({ at: V(x - 7, y, z - 9), yaw: Math.PI / 2, look: "pickup" });
    // Joshua trees.
    const jt = new Shape(), arm = (a: THREE.Vector3, d: THREE.Vector3, len: number, n: number) => { const b = a.clone().addScaledVector(d, len), q = new THREE.CylinderGeometry(0.1, 0.16, len, 5); q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)); jt.add(q, "#6a5a44", a.clone().add(b).multiplyScalar(0.5).toArray()); if (n) for (let i = 0; i < 2; i++) arm(b, d.clone().add(V((this.r() - 0.5) * 1.8, 0.25, (this.r() - 0.5) * 1.8)).normalize(), len * 0.66, n - 1); else for (let i = 0; i < 9; i++) { const u = V(Math.sin(i * 2.4), 0.15 + (i % 3) * 0.5, Math.cos(i * 2.4)).normalize(), c = cone(0.07, 0.75, 3); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), u)); jt.add(c, "#6f7f4a", b.clone().addScaledVector(u, 0.36).toArray()); } }; arm(V(0, -0.2, 0), V(0, 1, 0), 1.9, 3);
    const half = 259; this.many(jt.geometry(), this.m.rough, this.scatter(this.tier === "high" ? 170 : 70, (a, b, h) => h > 0.2 && h < 34 && road(a, b) > 14 && a > half + 20 && Math.hypot(a - 190, b - 560) > 160 && Math.hypot(a - x, b - z) > 34 && !(Math.abs(a - 358) < 56 && Math.abs(b + 44) < 26) && Math.hypot((a - 700) * 0.8, b + 440) > 200).map((p) => ({ p, s: 0.9 + this.r() * 0.8, ry: this.r() * 6 })), this.tier === "high");
  }
  billboard(p: THREE.Vector3, text: string, color: string) {
    const g = new THREE.Group(), n = neon(text, color, { h: 5 }), w = Math.max(16, (n.geometry as THREE.PlaneGeometry).parameters.width + 1);
    g.add(new Shape().add(box(w + 0.6, 6.6, 0.4), "#15161b", [0, 9, 0]).add(cyl(0.3, 0.36, 7), "#2a2b30", [-w / 3, 3.2, 0]).add(cyl(0.3, 0.36, 7), "#2a2b30", [w / 3, 3.2, 0]).mesh(this.m.rough));
    n.position.set(0, 9, 0.35); const b = n.clone(); b.position.z = -0.35; b.rotation.y = Math.PI; g.add(n, b); g.position.copy(p); g.rotation.y = Math.PI / 2; this.add(g); this.solid({ x: p.x, z: p.z, hx: 0.5, hz: w / 3 + 0.4, y0: p.y, y1: p.y + 5.6 });
  }
  /** The shop signs, forty metres of them. */
  /** Walls put together in a frame, as one mesh. */
  walls(g: THREE.BufferGeometry[]) { const m = new THREE.Mesh(mergeAll(g), facades(this.shopSigns(), this.metro!.night)); m.castShadow = m.receiveShadow = true; this.scene.add(m); }
  shopSigns() {
    const W = 2048, sign = ["#ff5a96", "#5ad0ff", "#e4f27a", "#ff9a4a", "#b48aff", "#ff6a5a", "#6affc0", "#ffdf6a"], names = ["COFFEE", "BOOKS", "PIZZA", "TAROT", "VINYL", "FLOWERS", "RAMEN", "TATTOO"];
    return canvasTex(W, 256, (x) => { x.fillStyle = "#000"; x.fillRect(0, 0, W, 256); for (let i = 0; i < 8; i++) { x.font = "800 40px Figtree, Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.shadowColor = sign[i]; x.shadowBlur = 10; x.fillStyle = sign[i]; x.fillText(names[i], i * 256 + 128, 34); } }, true);
  }
  palms(at: { p: THREE.Vector3; ry: number; s: number }[]) {
    const g = palmGeometry(this.tier === "high");
    const pm = this.m.rough.clone(); pm.side = THREE.DoubleSide; this.many(g, pm, at);
  }
  /** The eclipse in the square: the mark of this place. */
  plaza(x: number, z: number) {
    const grass = new THREE.Mesh(new THREE.CircleGeometry(24, 48), worn(new THREE.MeshStandardMaterial({ color: "#5d6b3c", roughness: 1 }), 1)); grass.rotation.x = -Math.PI / 2; grass.position.set(x, 0.04, z); grass.receiveShadow = true; this.scene.add(grass);
    const g = new THREE.Group(); g.position.set(x, 0, z);
    g.add(new Shape().add(cyl(6, 6.6, 0.5, 48), "#5a5862", [0, 0.25, 0]).add(cyl(4.6, 5, 0.5, 48), "#6a6872", [0, 0.75, 0]).mesh(this.m.rough), new Shape().add(sph(3.4, 40, 28), "#020203", [0, 6.2, 0]).mesh(this.m.gloss));
    const ring = new Shape().add(new THREE.TorusGeometry(4.0, 0.16, 14, 90), "#d3f82b", [0, 6.2, 0]).mesh(this.m.glow); g.add(ring); const gl = glow("#d3f82b", 26, 0.5); gl.position.y = 6.2; g.add(gl);
    for (const s of [-1, 1]) { const e = new Shape().add(sph(0.8, 18, 12), "#f4ffd0", [s * 1.15, 6.6, 3.02], [0.85, 1.35, 0.2], [0, s * 0.34, s * 0.4]).mesh(this.m.glow); g.add(e); }
    this.add(g); this.ticks.push((t) => { ring.rotation.y = 0; gl.material.opacity = 0.42 + Math.sin(t * 1.2) * 0.1; });
    this.solid({ x, z, hx: 6, hz: 6, y0: 0, y1: 0.5, round: true }); this.solid({ x, z, hx: 4.8, hz: 4.8, y0: 0, y1: 1, round: true }); this.solid({ x, z, hx: 3.4, hz: 3.4, y0: 1, y1: 9.6, round: true });
    const p: { p: THREE.Vector3; ry: number; s: number }[] = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; if (i > 5 && i < 9) continue; /* a ship stands there */ p.push({ p: V(x + Math.cos(a) * 19, 0, z + Math.sin(a) * 19), ry: a, s: 1 + this.r() * 0.4 }); } this.palms(p);
  }
  diner(x: number, z: number) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    g.add(new Shape().add(box(30, 4.4, 13), "#b8c0cc", [0, 2.2, 6]).add(box(31, 0.5, 14), "#d8dde6", [0, 4.6, 6]).add(box(31.4, 0.35, 14.4), "#e03a4a", [0, 3.9, 6]).mesh(this.m.paint));
    { const w = new Shape(), lit = new Shape(); for (let i = 0; i < 9; i++) { const y = 0.25 + i * 0.13; w.add(box(30.12, 0.05, 13.12), i % 2 ? "#e8ecf2" : "#8f98a6", [0, y, 6]); } w.add(box(30.2, 0.2, 13.2), "#c22c3c", [0, 1.5, 6]).add(box(30.3, 0.22, 13.3), "#3a3d45", [0, 0.11, 6]);
      for (const o of [-1, 1]) for (let i = 0; i < 3; i++) { lit.add(box(0.06, 1.5, 3.1), i === 1 ? "#ffcf8c" : "#f2b878", [o * 15.02, 2.5, 2 + i * 3.9]); for (const q of [-1.6, 0, 1.6]) w.add(box(0.12, 1.7, 0.12), "#8a909a", [o * 15.06, 2.5, 2 + i * 3.9 + q]); }
      for (const o of [-10, -5.5, 6, 10.5]) { lit.add(box(2.4, 0.9, 0.06), "#e8b070", [o, 2.75, 12.52]); w.add(box(2.6, 0.12, 0.2), "#8a909a", [o, 2.25, 12.56]).add(box(0.1, 0.9, 0.12), "#8a909a", [o, 2.75, 12.56]); }
      w.add(box(1.3, 2.3, 0.12), "#5a626e", [0, 1.15, 12.56]).add(box(1.9, 0.12, 1.1), "#c22c3c", [0, 2.55, 13]).add(box(1.7, 1.1, 0.8), "#a9aeb6", [3, 0.6, 13]).add(box(2.4, 1.2, 1.4), "#3f5a4a", [-3.4, 0.62, 13.4]);
      for (const [x1, z1, h1] of [[-9, 8, 0.9], [-5, 5, 0.7], [7, 9, 1]]) w.add(box(2.2, h1, 1.8), "#9aa0a8", [x1, 4.85 + h1 / 2, z1]).add(cyl(0.55, 0.55, 0.1, 16), "#3a3d44", [x1, 4.9 + h1, z1]); w.add(cyl(0.22, 0.22, 1.8, 10), "#b0b6be", [2, 5.7, 10]);
      g.add(w.mesh(this.m.paint), lit.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, color: "#c8c0b4" }))); }
    g.add(new Shape().add(box(27, 1.7, 0.1), "#ffd9a0", [0, 2.35, -0.56]).add(box(31.2, 0.12, 14.2), "#ff3a6a", [0, 4.95, 6]).add(box(31.2, 0.12, 14.2), "#3ad0ff", [0, 3.55, 6]).mesh(this.m.glow));
    const f = new Shape(); for (let i = 0; i < 10; i++) f.add(box(0.14, 1.9, 0.2), "#8a909a", [-13.5 + i * 3, 2.35, -0.6]); f.add(cyl(0.3, 0.3, 15, 8), "#3a3a42", [-17, 7.5, -4]); g.add(f.mesh(this.m.paint));
    const s = neon("ECLIPSE DINER", "#ff3a6a", { h: 4.6, box: true }); s.position.set(0, 7.9, -0.4); s.rotation.y = Math.PI; g.add(s); const s2 = neon("EAT", "#3ad0ff", { h: 4.4 }); s2.position.set(-17, 12.5, -4.4); s2.rotation.y = Math.PI; g.add(s2);
    const gl = glow("#ff5a7a", 44, 0.22); gl.position.set(0, 6, -3); g.add(gl); this.add(g);
    this.solid({ x, z: z + 6, hx: 15, hz: 6.6, y0: 0, y1: 4.9 }); this.places.diner = V(x, 0, z - 14);
    for (const o of [-11, -5.5, 5.5]) this.parked.push({ at: V(x + o, 0, z - 20), yaw: 0, look: o > 0 ? "coupe" : "sedan" });
  }
  pier(x: number) {
    const s = new Shape(); const L = 150, cx = x - L / 2; s.add(box(L, 0.5, 15), "#6b523c", [cx, 0.0, 0]); for (let i = 0; i < 30; i++) s.add(box(0.12, 0.06, 15), "#4a3828", [x - i * 5, 0.27, 0]);
    for (let i = 0; i < 12; i++) for (const o of [-6.6, 6.6]) s.add(cyl(0.3, 0.3, 26, 8), "#3c2e22", [x - i * 13, -12.8, o]); for (const o of [-7.3, 7.3]) { s.add(box(L, 0.1, 0.1), "#d8d0c0", [cx, 1.3, o]); for (let i = 0; i < 50; i++) s.add(box(0.08, 1.1, 0.08), "#d8d0c0", [x - i * 3, 0.75, o]); }
    this.add(s.mesh(this.m.rough)); this.solid({ x: cx, z: 0, hx: L / 2, hz: 7.5, y0: -1, y1: 0.25 }); for (const o of [-7.4, 7.4]) this.solid({ x: cx, z: o, hx: L / 2, hz: 0.1, y0: 0, y1: 1.5 });
    this.places.pier = V(x - L + 26, 0.25, 0);
    // The wheel.
    const w = new THREE.Group(), wx = x - L + 18, spokes = new Shape(), li: THREE.Vector3[] = []; w.position.set(wx, 21, -24);
    for (const o of [-1.4, 1.4]) spokes.add(new THREE.TorusGeometry(17, 0.16, 8, 72), "#c8ccd6", [0, 0, o]); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; spokes.add(box(0.12, 17, 0.12), "#c8ccd6", [Math.cos(a) * 8.5, Math.sin(a) * 8.5, 0], 1, [0, 0, a - Math.PI / 2]); for (let q = 1; q < 6; q++) li.push(V(Math.cos(a) * q * 3.4, Math.sin(a) * q * 3.4, 1.5)); }
    w.add(spokes.mesh(this.m.paint)); const lp = points(li, ["#ff3ad0", "#3ad0ff", "#d3f82b"], 3.4); w.add(lp); const cab = new Shape(); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; cab.add(sph(1.2, 12, 8), i % 2 ? "#ff4a7a" : "#3ac8ff", [Math.cos(a) * 17, Math.sin(a) * 17, 0]); } w.add(cab.mesh(this.m.paint)); this.add(w); this.ticks.push((t) => (w.rotation.z = t * 0.09));
    this.add(new Shape().add(box(44, 0.6, 18), "#6b523c", [wx, 0, -17]).add(cyl(0.3, 0.5, 24, 8), "#8a8f9a", [wx - 6, 10, -21.4], 1, [0, 0, -0.27]).add(cyl(0.3, 0.5, 24, 8), "#8a8f9a", [wx + 6, 10, -21.4], 1, [0, 0, 0.27]).mesh(this.m.rough)); this.solid({ x: wx, z: -17, hx: 22, hz: 9, y0: -1, y1: 0.3 });
    const n = neon("LAKE MEAD, PIER 47", "#3ad0ff", { h: 5 }); n.position.set(x + 2, 9, 0); n.rotation.y = Math.PI / 2; this.scene.add(n); this.add(new Shape().add(cyl(0.25, 0.25, 11, 8), "#3a3a42", [x + 2, 5.5, -8]).add(cyl(0.25, 0.25, 11, 8), "#3a3a42", [x + 2, 5.5, 8]).mesh(this.m.rough));
  }
  farm(x: number, z: number) {
    const r = this.r, g = new THREE.Group(); g.position.set(x, 0, z);
    const roof = new THREE.Shape(); roof.moveTo(-8, 7); roof.lineTo(-6, 11); roof.lineTo(0, 14); roof.lineTo(6, 11); roof.lineTo(8, 7); roof.closePath(); const rg = new THREE.ExtrudeGeometry(roof, { depth: 24, bevelEnabled: false }); rg.translate(0, 0, -12);
    g.add(new Shape().add(box(15, 7.2, 23), "#8a2a22", [52, 3.6, 18]).add(rg, "#8a2a22", [52, 0, 18]).add(box(5, 5, 0.3), "#e8e0d0", [52, 2.5, 6.4]).add(box(4.3, 4.4, 0.4), "#5a1c18", [52, 2.3, 6.35]).add(cyl(4, 4, 17, 24), "#a8adb6", [70, 8.5, 20]).add(sph(4, 24, 12), "#c4c9d2", [70, 17, 20], [1, 0.7, 1]).add(box(10, 5, 9), "#d8d0c0", [30, 2.5, 48]).add(cone(8.6, 4, 4), "#4a3a34", [30, 7, 48], 1, [0, Math.PI / 4, 0]).mesh(this.m.rough));
    g.add(new Shape().add(box(1.4, 1.4, 0.1), "#ffcf80", [28, 2.8, 43.45]).add(box(1.4, 1.4, 0.1), "#ffcf80", [32.5, 2.8, 43.45]).add(box(1.6, 1.6, 0.1), "#ffb860", [52, 9.4, 5.9]).mesh(this.m.glow)); this.add(g);
    this.solid({ x: x + 52, z: z + 18, hx: 7.6, hz: 11.6, y0: 0, y1: 12 }); this.solid({ x: x + 70, z: z + 20, hx: 4, hz: 4, y0: 0, y1: 18, round: true }); this.solid({ x: x + 30, z: z + 48, hx: 5, hz: 4.5, y0: 0, y1: 7 });
    // Wheat, with a message in it.
    const field = canvasTex(1024, 1024, (c) => {
      c.fillStyle = "#b8963f"; c.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 26000; i++) { c.fillStyle = r() < 0.5 ? "rgba(226,190,104,.5)" : "rgba(112,86,30,.45)"; c.fillRect(r() * 1024, r() * 1024, 2, 7); }
      c.strokeStyle = c.fillStyle = "rgba(92,72,28,.92)"; c.lineWidth = 26; const o = (a: number, b: number, q: number, f = false) => { c.beginPath(); c.arc(a, b, q, 0, 7); if (f) c.fill(); else c.stroke(); };
      o(512, 512, 330); o(512, 512, 210); o(512, 512, 90, true); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; o(512 + Math.cos(a) * 330, 512 + Math.sin(a) * 330, 24 + (i % 3) * 16, true); c.beginPath(); c.moveTo(512 + Math.cos(a) * 90, 512 + Math.sin(a) * 90); c.lineTo(512 + Math.cos(a + 0.5) * 210, 512 + Math.sin(a + 0.5) * 210); c.stroke(); }
    });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(96, 96), new THREE.MeshStandardMaterial({ map: field, roughness: 1 })); f.rotation.x = -Math.PI / 2; f.position.set(x - 62, 0.06, z + 10); f.receiveShadow = true; this.scene.add(f);
    const fence = new Shape(); for (let i = 0; i <= 20; i++) for (const s of [-1, 1]) fence.add(box(0.14, 1.3, 0.14), "#6b523c", [x - 5 + i * 4 - 40 + 40, 0.65, z - 32 + s * 18]); for (const s of [-1, 1]) for (const y of [0.5, 1.05]) fence.add(box(80, 0.1, 0.06), "#6b523c", [x + 35, y, z - 32 + s * 18]); this.add(fence.mesh(this.m.rough));
    for (let i = 0; i < 12; i++) this.cows.push(V(x + 4 + r() * 64, 0, z - 46 + r() * 28)); this.places.farm = V(x + 20, 0, z - 30);
  }
  area51(x: number, z: number) {
    const s = new Shape(), g = new Shape(), W = 125, D = 100;
    s.add(box(W * 2, 0.1, D * 2), "#4c4a4c", [x, 0.0, z]).add(box(30, 0.12, D * 2 - 10), "#2a2a2e", [x + 80, 0.02, z]); for (let i = 0; i < 12; i++) g.add(box(0.7, 0.05, 6), "#c8c8d0", [x + 80, 0.1, z - 85 + i * 15]);
    const wall = (cx: number, cz: number, hx: number, hz: number) => { s.add(box(hx * 2 + 0.3, 5, hz * 2 + 0.3), "#6a6864", [cx, 2.5, cz]); this.solid({ x: cx, z: cz, hx: hx + 0.2, hz: hz + 0.2, y0: 0, y1: 5 }); };
    wall(x, z - D, W, 0.3); wall(x - W, z, 0.3, D); wall(x + W, z, 0.3, D); wall(x - W / 2 - 5, z + D, W / 2 - 5, 0.3); wall(x + W / 2 + 5, z + D, W / 2 - 5, 0.3);
    for (const [a, b] of [[-W, -D], [W, -D], [-W, D], [W, D]]) { s.add(box(4, 1, 4), "#4a4a50", [x + a * 0.96, 11, z + b * 0.95]).add(box(3.4, 3, 3.4), "#33343a", [x + a * 0.96, 13, z + b * 0.95]); for (const [c, d] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) s.add(cyl(0.16, 0.16, 11, 6), "#4a4a50", [x + a * 0.96 + c * 1.7, 5.5, z + b * 0.95 + d * 1.7]); this.floodlight(V(x + a * 0.96, 14, z + b * 0.95)); }
    const hangar = (cx: number, cz: number, open: boolean) => {
      const sh = new THREE.CylinderGeometry(15, 15, 42, 28, 1, true, 0, Math.PI); sh.rotateX(Math.PI / 2); sh.rotateZ(Math.PI / 2); const m = new THREE.Mesh(sh, new THREE.MeshStandardMaterial({ color: "#7a7f86", roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide })); m.position.set(cx, 0, cz); this.add(m);
      s.add(box(29, 11, 0.4), "#5a5e66", [cx, 5.5, cz - 20.8]); if (!open) s.add(box(29, 11, 0.4), "#4c5058", [cx, 5.5, cz + 20.8]);
      this.solid({ x: cx - 14.2, z: cz, hx: 1, hz: 21, y0: 0, y1: 8 }); this.solid({ x: cx + 14.2, z: cz, hx: 1, hz: 21, y0: 0, y1: 8 }); this.solid({ x: cx, z: cz - 20.8, hx: 14, hz: 0.4, y0: 0, y1: 13 }); if (!open) this.solid({ x: cx, z: cz + 20.8, hx: 14, hz: 0.4, y0: 0, y1: 13 });
      for (let i = 0; i < 4; i++) g.add(box(9, 0.12, 0.3), open ? "#cfe8ff" : "#ffb860", [cx, 12.4, cz - 15 + i * 10]);
    };
    hangar(x - 80, z - 50, true); hangar(x - 42, z - 50, false); hangar(x - 4, z - 50, false); this.places.hangar = V(x - 80, 0.1, z - 58);
    const holo = new THREE.Group(); holo.position.set(x - 80, 0, z - 58); holo.add(new Shape().add(cyl(1.4, 1.7, 1, 24), "#22252c", [0, 0.5, 0]).mesh(this.m.hull)); const st: THREE.Vector3[] = []; for (let i = 0; i < 260; i++) { const a = i * 0.21, q = 0.1 + i * 0.0062; st.push(V(Math.cos(a) * q, (this.r() - 0.5) * 0.16, Math.sin(a) * q)); } const gx = points(st, ["#8ad0ff", "#d3f82b", "#ffffff"], 0.22); gx.position.y = 2; holo.add(gx); const hg = glow("#5ab8ff", 9, 0.5); hg.position.y = 2; holo.add(hg); this.scene.add(holo); this.ticks.push((t) => { gx.rotation.y = t * 0.5; gx.rotation.x = 0.3; });
    s.add(box(26, 9, 16), "#5e5c58", [x + 25, 4.5, z + 40]).add(box(14, 5, 10), "#6e6c68", [x + 25, 11.5, z + 40]); this.solid({ x: x + 25, z: z + 40, hx: 13, hz: 8, y0: 0, y1: 9 }); this.solid({ x: x + 25, z: z + 40, hx: 7, hz: 5, y0: 9, y1: 14 }); for (let i = 0; i < 7; i++) g.add(box(2, 1, 0.1), "#ffdca0", [x + 15 + i * 3.4, 6, z + 31.9]);
    for (let i = 0; i < 16; i++) { const cx = x - 100 + (i % 8) * 7.4, cz = z + 30 + Math.floor(i / 8) * 26, h = 2.6 * (1 + (i % 3 === 0 ? 1 : 0)); s.add(box(6.2, h, 2.6), ["#7a4a2a", "#3a5a4a", "#4a4a6a"][i % 3], [cx, h / 2, cz]); this.solid({ x: cx, z: cz, hx: 3.1, hz: 1.3, y0: 0, y1: h }); }
    const dish = new THREE.Group(), dg = new THREE.SphereGeometry(10, 32, 12, 0, 6.283, 0, 0.95); dg.rotateX(-Math.PI / 2 - 0.5); dg.translate(0, 4, 9); const dm = new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ color: "#d8dce4", side: THREE.DoubleSide, roughness: 0.5 })); dish.add(dm, new Shape().add(cyl(1, 2, 13, 14), "#8a8f98", [0, -6, 0]).mesh(this.m.rough)); dish.position.set(x + 40, 13, z - 70); this.add(dish); this.ticks.push((t) => (dish.rotation.y = t * 0.16)); this.solid({ x: x + 40, z: z - 70, hx: 2, hz: 2, y0: 0, y1: 13, round: true });
    this.add(s.mesh(this.m.rough)); this.scene.add(g.mesh(this.m.glow)); const n = neon("AREA 51", "#ff3a4a", { h: 3.4, box: true }); n.position.set(x + 18, 6.8, z + D + 0.8); this.scene.add(n);
    this.guarded = { x, z, hx: W, hz: D }; this.places.gate = V(x, 0, z + D + 14); this.places["ev-groom"] = V(x + 11, 0, z + D + 9); this.places["ev-lazar"] = V(x - 74, 0.1, z - 47); this.turns["ev-groom"] = this.turns["ev-lazar"] = Math.PI;
  }

  /** The places on Earth our articles are about. */
  private giza() { giza(this); }
  private roswell() { roswell(this); }
  private antarctica() { antarctica(this); }
  /** The room inside a pyramid you are in. */
  /** Somewhere you need a door for: a room in a pyramid, or under the ice. */
  inside(p: THREE.Vector3) { return this.indoors(p) || (this.deep?.(p) ?? 0) > 0.5; }
  indoors(p: THREE.Vector3) { return this.solids.some((s) => inRoom(s, p.x, p.y + 0.2, p.z)); }
  // ——— The Moon ———
  private moon() {
    const r = this.r, cr = Array.from({ length: 90 }, () => { const s = 9 + Math.pow(r(), 3) * 130; return { x: (r() * 2 - 1) * 1150, z: (r() * 2 - 1) * 1150, s }; }).filter((c) => Math.hypot(c.x, c.z) > c.s * 1.5 + 60);
    this.terrain((x, z) => { let h = fbm(x * 0.004, z * 0.004, 4) * 36 - 12; for (const c of cr) { const d = Math.hypot(x - c.x, z - c.z) / c.s; if (d < 1.9) h += c.s * 0.2 * (d < 1 ? (d * d - 1) * 1.1 + 0.32 : 0.32 * Math.exp(-(d - 1) * 4)); } h = lerp(h, 4, smooth(80, 30, Math.hypot(x, z))); h = lerp(h, 6, smooth(120, 80, Math.hypot(x + 330, z - 270))); return h + smooth(980, 1230, Math.hypot(x, z)) * 130; }, undefined, 1);
    depot(this, -330, 270, 4, ["frost", "gravity"], false); this.rocks(this.tier === "high" ? 700 : 300, ["#5a5a5e", "#8d8d92"], (x, z) => Math.hypot(x + 330, z - 270) > 84, 5);
    this.planetInSky(V(-0.5, 0.42, -0.8), 260, "#1a4a8a", "#dfeaf4");
    const ld = new Shape().add(cyl(2.1, 2.1, 1.6, 8), "#c8a24a", [0, 2.6, 0]).add(cyl(1.5, 1.8, 1.7, 8), "#b8bcc4", [0, 4.2, 0]).add(box(1, 1, 0.6), "#24262c", [0, 4.2, 1.5]); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; ld.add(cyl(0.09, 0.09, 4, 6), "#c8a24a", [Math.cos(a) * 2.7, 1.6, Math.sin(a) * 2.7], 1, [Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55 * -1]).add(cyl(0.5, 0.5, 0.12, 12), "#c8a24a", [Math.cos(a) * 3.6, 0.1, Math.sin(a) * 3.6]); }
    const lm = ld.mesh(this.m.hull); lm.position.set(26, this.height(26, -18), -18); this.add(lm); this.solid({ x: 26, z: -18, hx: 2.4, hz: 2.4, y0: 0, y1: this.height(26, -18) + 5, round: true });
    const mx = 330, mz = -260, y = this.height(mx, mz), mono = new Shape().add(box(4, 18, 2), "#020203", [0, 9, 0]).mesh(this.m.gloss); mono.position.set(mx, y - 0.6, mz); mono.rotation.y = 0.5; this.add(mono); const gl = glow("#8ab8ff", 40, 0.35); gl.position.set(mx, y + 9, mz); this.scene.add(gl); this.solid({ x: mx, z: mz, hx: 1.9, hz: 1.9, y0: y - 2, y1: y + 17.4 }); this.places.monolith = V(mx, y, mz);
    this.parked.push({ at: V(-14, 4, 12), yaw: 0.7, look: "rover" }); this.spawn.set(0, 4, 0);
  }
  // ——— Mars ———
  private mars() {
    const r = this.r;
    this.terrain((x, z) => { const d = Math.hypot(x, z); let h = fbm(x * 0.005 + 9, z * 0.005, 4) * 40 - 14 + Math.sin(x * 0.03 + fbm(x * 0.008, z * 0.008, 2) * 9) * 1.4; const m = smooth(0.55, 0.62, fbm(x * 0.0035 + 5, z * 0.0035 + 60, 3)) * smooth(200, 330, d); h += m * (60 + noise(x * 0.01, z * 0.01) * 26); h = lerp(h, 2, smooth(190, 110, d)); h = lerp(h, 4, smooth(130, 82, Math.hypot(x - 380, z + 330))); return h + smooth(960, 1220, d) * 170; });
    depot(this, 380, -330, 7, ["gravity", "storm"], false); this.rocks(this.tier === "high" ? 800 : 320, ["#7a3a26", "#b5613c"], (x, z) => Math.hypot(x, z) > 120 && Math.hypot(x - 380, z + 330) > 84, 7);
    const glass = new THREE.MeshStandardMaterial({ color: "#a8e0ff", transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }), s = new Shape(), g = new Shape();
    ([[-50, -20, 26], [14, -58, 18], [48, 10, 21], [-18, 52, 15]] as const).forEach(([x, z, q], i) => { const d = new THREE.Mesh(new THREE.SphereGeometry(q, 32, 16, 0, 6.283, 0, Math.PI / 2), glass); d.position.set(x, 2, z); this.scene.add(d); const wf = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(q, 3)), new THREE.LineBasicMaterial({ color: "#e8f0f8", transparent: true, opacity: 0.35 })); wf.position.copy(d.position); this.scene.add(wf); s.add(cyl(q + 0.6, q + 1, 1.2, 48), "#c8ccd4", [x, 2.3, z]); g.add(new THREE.TorusGeometry(q + 0.4, 0.09, 8, 72), "#8ae8ff", [x, 3, z], 1, [Math.PI / 2, 0, 0]); for (let k = 0; k < 9; k++) { const a = k * 0.7, o = q * 0.55; s.add(sph(1.6 + r(), 10, 8), "#3f7a42", [x + Math.cos(a) * o, 3.8, z + Math.sin(a) * o]).add(box(4, 3 + (k % 3) * 3, 4), "#d0c8c0", [x + Math.cos(a + 1) * o * 0.4, 3.5, z + Math.sin(a + 1) * o * 0.4]); } const gl = glow("#8ae8ff", q * 3.2, 0.16); gl.position.set(x, 8, z); this.scene.add(gl); this.solid({ x, z, hx: q + 0.5, hz: q + 0.5, y0: -5, y1: 3, round: true }); this.solid({ x, z, hx: q * 0.86, hz: q * 0.86, y0: 3, y1: 2 + q * 0.7, round: true }); if (i) s.add(cyl(2, 2, 40, 14), "#b8bcc6", [x * 0.45 - 12, 3.2, z * 0.45], 1, [Math.PI / 2, Math.atan2(x + 12, z), 0]); });
    this.add(s.mesh(this.m.rough)); this.scene.add(g.mesh(this.m.glow)); for (let i = 0; i < 12; i++) this.crowd.push(V((r() - 0.5) * 60, 2, 84 + (r() - 0.5) * 30));
    const n = neon("NEW HALO, POP. 212", "#ff8a4a", { h: 5 }); n.position.set(0, 10, 78); this.scene.add(n);
    this.parked.push({ at: V(24, 2, 88), yaw: 1, look: "rover" }, { at: V(-28, 2, 92), yaw: -0.6, look: "rover" }); this.spawn.set(0, 2, 104); this.face = Math.PI; this.places.colony = V(0, 2, 96); faceOnMars(this, 118, 196); this.dust("#e0a070", 500);
  }
  dust(color: string, n: number, size = 0.5, up = false) {
    const p = points(Array.from({ length: this.tier === "high" ? n : n / 2 }, () => V((this.r() - 0.5) * 120, this.r() * 50, (this.r() - 0.5) * 120)), [color], size, 0.75), a = p.geometry.attributes.position as THREE.BufferAttribute; this.scene.add(p);
    this.ticks.push((t, dt) => { const f = this.sun.target.position; p.position.set(f.x, Math.max(0, f.y - 12), f.z); for (let i = 0; i < a.count; i++) { let x = a.getX(i) + dt * (up ? Math.sin(t + i) * 1.4 : 7), y = a.getY(i) + dt * (up ? 2.4 : Math.sin(t * 0.7 + i) * 0.7); if (x > 60) x -= 120; if (y > 50) y -= 50; if (y < 0) y += 50; a.setXY(i, x, y); } a.needsUpdate = true; });
  }
  // ——— Veya, the forest that glows ———
  private veya() {
    const r = this.r;
    this.terrain((x, z) => { const d = Math.hypot(x, z); const h = fbm(x * 0.005 + 70, z * 0.005 + 4, 4) * 74 - 26; return lerp(h, 5, smooth(130, 50, d)) + smooth(980, 1230, d) * 190; }, (x, z, y, _s, c) => { if (y < 4) c.lerp(new THREE.Color("#0f6a6a"), 0.6); c.lerp(new THREE.Color("#5a2a9a"), smooth(0.55, 0.75, noise(x * 0.014, z * 0.014)) * 0.35); }, 0.9, "#1ad8b0");
    this.sea("glow", 0); const ok = (x: number, z: number, y: number) => y > 1.5 && y < 60 && Math.hypot(x, z) > 40, hi = this.tier === "high";
    // Giant mushrooms.
    for (const [cap, gill] of [["#7a3ae0", "#d08aff"], ["#0f9a8c", "#5affe0"], ["#c02a8a", "#ff8ad0"]] as const) {
      const stem = new Shape().add(new THREE.LatheGeometry([[0.9, 0], [0.55, 1.4], [0.42, 5], [0.5, 9], [0.7, 10]].map(([a, b]) => new THREE.Vector2(a, b)), 14), "#b8b0d8").add(new THREE.LatheGeometry([[0, 13], [1.6, 12.8], [3.6, 11.8], [4.8, 10.3], [5.1, 9.5], [4.9, 9.4]].map(([a, b]) => new THREE.Vector2(a, b)).reverse(), 28), cap).geometry();
      const under = new Shape().add(new THREE.LatheGeometry([[0.7, 10], [2.5, 9.8], [4.9, 9.4]].map(([a, b]) => new THREE.Vector2(a, b)), 28), gill); for (let i = 0; i < 12; i++) { const a = r() * 6.28, q = 1.4 + r() * 2.6; under.add(sph(0.16 + r() * 0.2, 7, 4), gill, [Math.cos(a) * q, 12.95 - q * q * 0.105, Math.sin(a) * q]); }
      const at = [...this.scatter(hi ? 130 : 45, ok), ...this.scatter(hi ? 95 : 40, ok, 420)].map((p) => { const s = 0.5 + Math.pow(r(), 2) * 2.4; this.solid({ x: p.x, z: p.z, hx: 0.75 * s, hz: 0.75 * s, y0: p.y - 2, y1: p.y + 9 * s, round: true }); this.solid({ x: p.x, z: p.z, hx: 4 * s, hz: 4 * s, y0: p.y + 9.6 * s, y1: p.y + 12 * s, round: true }); return { p: p.clone().add(V(0, -0.4, 0)), s, ry: r() * 6 }; });
      const sk = this.m.skin.clone(); sk.side = THREE.DoubleSide; this.many(stem, sk, at); const gm = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(1.1, 1.1, 1.1) }); this.many(under.geometry(), gm, at, false);
      this.scene.add(points(at.map((a) => a.p.clone().add(V(0, 8 * a.s, 0))), [gill], 42, 0.3));
    }
    // Trees like lanterns.
    const tr = new Shape(), tl = new Shape(); tr.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.2, -0.5, 0), V(-0.15, 2.4, 0.15), V(0.3, 5, -0.1), V(-0.05, 7.6, 0.1), V(0, 11, 0)]), 16, 0.17, 7), "#4a3a72");
    for (let i = 0; i < 26; i++) { const a = i * 2.4, q = 0.7 + (i % 5) * 0.55, y = 7 + (i % 7) * 0.75; tr.add(cyl(0.02, 0.04, q * 1.3, 4), "#4a3a72", [Math.cos(a) * q * 0.5, y - 0.4, Math.sin(a) * q * 0.5], 1, [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1]); tl.add(sph(0.13, 6, 4), i % 3 ? "#5affd0" : "#ff8af0", [Math.cos(a) * q, y - (i % 3) * 0.7, Math.sin(a) * q], [0.7, 1.7, 0.7]); }
    const ta = [...this.scatter(hi ? 220 : 80, ok), ...this.scatter(hi ? 130 : 50, ok, 380)].map((p) => ({ p, s: 0.7 + r() * 1.1, ry: r() * 6 })); this.many(tr.geometry(), this.m.rough, ta); this.many(tl.geometry(), this.m.glow, ta, false);
    this.many(blades(9, 1, ["#1a8a7a", "#22c0a0"], 0.07), new THREE.MeshBasicMaterial({ vertexColors: true, color: "#8a9a98", side: THREE.DoubleSide }), this.scatter(hi ? 9000 : 2200, ok, 420).map((p) => ({ p, s: 0.7 + r() * 1.1, ry: r() * 6 })), false);
    this.crystals(this.scatter(hi ? 70 : 34, ok), ["#5ad8ff", "#c06aff"], 1.1);
    // The circle: every kind of being, around a light.
    const c = new Shape(), cg = new Shape(); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, x = Math.cos(a) * 23, z = Math.sin(a) * 23; c.add(new THREE.CylinderGeometry(0.5, 1.4, 13, 5), "#241a44", [x, 11, z], 1, [0, a, 0]); cg.add(box(0.24, 9, 0.24), "#d3f82b", [Math.cos(a) * 21.9, 11, Math.sin(a) * 21.9]); this.solid({ x, z, hx: 1.3, hz: 1.3, y0: 0, y1: 17, round: true }); }
    c.add(cyl(26, 28, 0.6, 64), "#2c2458", [0, 5, 0]); cg.add(new THREE.TorusGeometry(24.8, 0.1, 8, 96), "#d3f82b", [0, 5.34, 0], 1, [Math.PI / 2, 0, 0]).add(new THREE.TorusGeometry(8, 0.1, 8, 72), "#5affe0", [0, 5.34, 0], 1, [Math.PI / 2, 0, 0]); this.solid({ x: 0, z: 0, hx: 26, hz: 26, y0: 0, y1: 5.3, round: true });
    this.add(c.mesh(this.m.rough)); this.scene.add(cg.mesh(this.m.glow)); const orb = new Shape().add(sph(2.2, 32, 24), "#f2ffc0").mesh(this.m.glow), og = glow("#d3f82b", 46, 0.55); this.scene.add(orb, og); this.ticks.push((t) => { orb.position.set(0, 13 + Math.sin(t * 0.8) * 0.8, 0); og.position.copy(orb.position); });
    this.places.circle = V(0, 5.3, 0); for (let i = 0; i < 24; i++) { const a = r() * 6.28, q = 11 + r() * 9; this.crowd.push(V(Math.cos(a) * q, 5.3, Math.sin(a) * q)); }
    this.planetInSky(V(0.7, 0.36, 0.55), 330, "#3a6ac8", "#a8d8f0", "#bfe8ff"); this.dust("#7affd8", 700, 0.55, true); this.spawn.set(0, 5.3, 80); this.spawn.y = this.height(0, 80); this.face = Math.PI;
  }
  // ——— Nimbus, islands with nothing under them ———
  private nimbus() {
    const r = this.r, hi = this.tier === "high"; this.sea("cloud", -40);
    const isl: { x: number; z: number; q: number; y: number }[] = [{ x: 0, z: 0, q: 74, y: 60 }, { x: 130, z: -150, q: 40, y: 250 }];
    for (let i = 0; i < 400 && isl.length < 46; i++) { const a = r() * 6.28, d = 90 + r() * 860, q = 16 + r() * r() * 56, c = { x: Math.cos(a) * d, z: Math.sin(a) * d, q, y: 10 + r() * 170 }; if (isl.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > o.q + q + 14)) isl.push(c); }
    const top = new Shape(), tuft: { p: THREE.Vector3; s: number; ry: number }[] = [], bloom: typeof tuft = [], stone: typeof tuft = [], rock = new Shape(), trees: { p: THREE.Vector3; s: number; ry: number }[] = [], cry: THREE.Vector3[] = [], C = new THREE.Color();
    for (const o of isl) {
      top.add(cyl(o.q, o.q * 0.985, 1.4, 40), C.set("#5fae4a").lerp(new THREE.Color("#a6d05a"), r()).getHex(), [o.x, o.y - 0.7, o.z]);
      const g = new THREE.CylinderGeometry(o.q * 0.985, 0.6, o.q * 1.25, 22, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i) / (o.q * 1.25), k = 1 - t * t * 0.1 + (noise(p.getX(i) * 0.13 + o.x, p.getY(i) * 0.1 + p.getZ(i) * 0.13) - 0.5) * 0.62 * smooth(0, 0.16, t); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals();
      rock.add(g, C.set("#7a6a8e").lerp(new THREE.Color("#a88a90"), r()).getHex(), [o.x, o.y - 1.3 - o.q * 0.625, o.z]);
      this.solid({ x: o.x, z: o.z, hx: o.q * 0.97, hz: o.q * 0.97, y0: o.y - o.q * 0.5, y1: o.y, round: true });
      for (let i = 0; i < o.q * (hi ? 0.5 : 0.25); i++) { const a = r() * 6.28, d = Math.sqrt(r()) * o.q * 0.88; if (o.q > 60 && d < 26) continue; trees.push({ p: V(o.x + Math.cos(a) * d, o.y, o.z + Math.sin(a) * d), s: 0.8 + r() * 1.2, ry: r() * 6 }); }
      const put = (n: number) => { const a = r() * 6.28, d = Math.sqrt(r()) * o.q * 0.95; return { p: V(o.x + Math.cos(a) * d, o.y - 0.02, o.z + Math.sin(a) * d), s: n * (0.6 + r() * 0.9), ry: r() * 6 }; }, dense = (o.q / 74) ** 2 * (hi ? 1 : 0.3) * (o.q > 60 ? 1 : 0.6);
      for (let i = 0; i < 5200 * dense; i++) tuft.push(put(1)); for (let i = 0; i < 900 * dense; i++) bloom.push(put(0.9)); for (let i = 0; i < 60 * dense; i++) stone.push(put(0.35));
      if (r() < 0.6) cry.push(V(o.x + o.q * 0.5, o.y - 0.3, o.z + o.q * 0.2));
      if (o.q > 28) { const h = 130, w = new THREE.Mesh(new THREE.PlaneGeometry(5, h, 1, 12), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 } }, vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x*(1.+(1.-uv.y)*.8),position.yz,1.); }", fragmentShader: "varying vec2 u; uniform float uT; float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(0.,1.,57.,58.)+i.x+i.y*57.)*43758.5); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); } void main(){ float a=n(vec2(u.x*16.,u.y*22.+uT*5.))*.6+n(vec2(u.x*34.,u.y*50.+uT*9.))*.4; a*=smoothstep(0.,.2,u.x)*smoothstep(1.,.8,u.x)*smoothstep(0.,.5,u.y); gl_FragColor=vec4(vec3(.95,.97,1.),a*.85); }" })), a = r() * 6.28; w.position.set(o.x + Math.cos(a) * (o.q + 0.3), o.y - h / 2, o.z + Math.sin(a) * (o.q + 0.3)); w.rotation.y = -a + Math.PI / 2; this.scene.add(w); this.ticks.push((t) => ((w.material as THREE.ShaderMaterial).uniforms.uT.value = t)); }
    }
    this.add(top.mesh(worn(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 1))); this.add(rock.mesh(worn(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), 1)));
    this.many(blades(11, 0.42, ["#4f8a3a", "#7db04a", "#69a048"]), this.leafy(), tuft, false);
    const fl = new Shape(); for (let i = 0; i < 5; i++) { const x = Math.sin(i * 2.4) * 0.09 * i, z = Math.cos(i * 2.4) * 0.09 * i; fl.add(cyl(0.008, 0.01, 0.34, 3), "#4f8a3a", [x, 0.17, z]).add(new THREE.OctahedronGeometry(0.055), i % 2 ? "#ffd0e4" : "#fff2c8", [x, 0.36, z], [1, 0.6, 1]); } this.many(fl.geometry(), this.m.rough, bloom, false);
    this.many(new THREE.IcosahedronGeometry(1.4, 1), new THREE.MeshStandardMaterial({ color: "#9a8ea0", roughness: 0.95, flatShading: true }), stone);
    this.many(blossomTrunk(), this.m.rough, trees); this.many(blossomLeaves(hi ? 900 : 260), this.leafy(0.85), trees); this.crystals(cry, ["#8affea", "#ffd08a"], 1.5);
    const c = isl[1], t = new Shape(), tg = new Shape(); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; t.add(cyl(0.8, 1, 12, 14), "#f0e8f4", [c.x + Math.cos(a) * 14, c.y + 6, c.z + Math.sin(a) * 14]); this.solid({ x: c.x + Math.cos(a) * 14, z: c.z + Math.sin(a) * 14, hx: 1, hz: 1, y0: c.y, y1: c.y + 12, round: true }); } t.add(new THREE.TorusGeometry(14, 1, 10, 48), "#f0e8f4", [c.x, c.y + 12.4, c.z], 1, [Math.PI / 2, 0, 0]); tg.add(new THREE.TorusGeometry(14, 0.16, 8, 64), "#d3f82b", [c.x, c.y + 13.6, c.z], 1, [Math.PI / 2, 0, 0]); this.add(t.mesh(this.m.rough)); this.scene.add(tg.mesh(this.m.glow));
    this.places.crown = V(c.x, c.y, c.z); this.planetInSky(V(0.75, 0.2, -0.6), 420, "#e8a0b8", "#ffe8d8", "#ffd8e8"); for (let i = 0; i < 14; i++) this.crowd.push(V((r() - 0.5) * 44, 60, (r() - 0.5) * 44)); this.spawn.set(0, 60, 34); this.face = Math.PI; this.dust("#ffe0f0", 300, 0.5, true);
  }
  // ——— Draxis, fire and glass ———
  private draxis() {
    const r = this.r;
    this.terrain((x, z) => { const d = Math.hypot(x, z); let h = fbm(x * 0.0065 + 20, z * 0.0065 + 50, 4) * 58 - 23; h = Math.abs(h) < 40 ? h : h; const s = smooth(0.6, 0.68, fbm(x * 0.012 + 3, z * 0.012, 3)); h += s * 34; h = lerp(h, 6, smooth(150, 80, d)); return h + smooth(960, 1220, d) * 220; }, (_x, _z, y, _s, c) => { if (y < 3.2) c.lerp(new THREE.Color("#a02a08"), smooth(3.2, 0.2, y) * 0.8); }, 0.72, "#ff4a10");
    this.sea("lava", 0); const ok = (x: number, z: number, y: number) => y > 2.5 && Math.hypot(x, z) > 95;
    const sp = new Shape(); for (const [x, z, h, a, b] of [[0, 0, 24, 0.05, 0.1], [2.4, 1, 15, 0.16, -0.22], [-2, 1.6, 17, -0.1, 0.24], [0.6, -2.4, 11, -0.3, 0]]) sp.add(new THREE.ConeGeometry(1.7, h, 5), "#1a1418", [x, h * 0.44, z], 1, [a, 0, b]); const spg = sp.geometry(); this.many(spg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.5, flatShading: true }), this.scatter(this.tier === "high" ? 230 : 110, ok).map((p) => { const s = 0.5 + r() * r() * 2.4; this.solid({ x: p.x, z: p.z, hx: 2 * s, hz: 2 * s, y0: p.y - 3, y1: p.y + 12 * s, round: true }); return { p, s, ry: r() * 6 }; }));
    this.rocks(400, ["#1a1416", "#3a2a2a"], ok, 5); this.crystals(this.scatter(46, ok), ["#ff4a1a", "#ffb03a"], 1.2);
    const s = new Shape(), g = new Shape(), n = 32; for (let i = 0; i < n; i++) { const w = 46 - i * 1.15, y = 6 + i * 0.55; s.add(box(w * 2, 0.55, w * 2), i % 4 ? "#241c22" : "#3a2c34", [0, y + 0.27, 0]); this.solid({ x: 0, z: 0, hx: w, hz: w, y0: 0, y1: y + 0.55 }); if (i % 8 === 7) g.add(box(w * 2 + 0.1, 0.08, 0.12), "#ff5a1a", [0, y + 0.56, w]).add(box(w * 2 + 0.1, 0.08, 0.12), "#ff5a1a", [0, y + 0.56, -w]).add(box(0.12, 0.08, w * 2), "#ff5a1a", [w, y + 0.56, 0]).add(box(0.12, 0.08, w * 2), "#ff5a1a", [-w, y + 0.56, 0]); }
    const ty = 6 + n * 0.55; s.add(box(5, 1.4, 4), "#120c10", [0, ty + 0.7, -4]).add(box(5, 9, 1), "#120c10", [0, ty + 4.5, -6]); for (const x of [-1, 1]) { s.add(box(0.9, 3, 4), "#120c10", [x * 2.6, ty + 1.5, -4]).add(cone(0.7, 7, 5), "#120c10", [x * 2.6, ty + 11, -6]); for (const z of [-1, 1]) { s.add(new THREE.ConeGeometry(3.4, 40, 5), "#1a1216", [x * 40, 24, z * 40]); this.solid({ x: x * 40, z: z * 40, hx: 2.6, hz: 2.6, y0: 0, y1: 40, round: true }); g.add(sph(0.7, 12, 8), "#ffb03a", [x * 40, 44.6, z * 40]); } } g.add(box(3.2, 6, 0.1), "#ff5a1a", [0, ty + 5, -5.45]);
    this.solid({ x: 0, z: -5, hx: 3, hz: 1.8, y0: ty, y1: ty + 9 }); this.add(s.mesh(this.m.gloss)); this.scene.add(g.mesh(this.m.glow)); const gl = glow("#ff5a1a", 60, 0.4); gl.position.set(0, ty + 6, -5); this.scene.add(gl); this.places.throne = V(0, ty, 0);
    for (let i = 0; i < 14; i++) { const a = r() * 6.28; this.crowd.push(V(Math.cos(a) * (58 + r() * 14), 6, Math.sin(a) * (58 + r() * 14))); } this.planetInSky(V(-0.6, 0.35, -0.7), 300, "#5a1a14", "#d8743a"); this.dust("#ff8a3a", 700, 0.5, true); this.spawn.set(0, 6, 74); this.face = Math.PI;
  }
}
const inside = (s: Solid, x: number, z: number, pad: number) => (s.round ? Math.hypot(x - s.x, z - s.z) < s.hx + pad : s.turn ? Math.abs((x - s.x) * Math.cos(s.turn) - (z - s.z) * Math.sin(s.turn)) < s.hx + pad && Math.abs((x - s.x) * Math.sin(s.turn) + (z - s.z) * Math.cos(s.turn)) < s.hz + pad : Math.abs(x - s.x) < s.hx + pad && Math.abs(z - s.z) < s.hz + pad);
function mergeAll(g: THREE.BufferGeometry[]) {
  let n = 0, k = 0; for (const x of g) { n += x.attributes.position.count; k += x.index!.count; }
  const out = new THREE.BufferGeometry(), a = { position: 3, normal: 3, uv: 2, aB: 4 } as const, ix = new Uint32Array(k); let o = 0, q = 0;
  for (const [name, s] of Object.entries(a)) { const d = new Float32Array(n * s); let i = 0; for (const x of g) { d.set(x.attributes[name].array as Float32Array, i); i += x.attributes[name].count * s; } out.setAttribute(name, new THREE.BufferAttribute(d, s)); }
  for (const x of g) { const s = x.index!; for (let i = 0; i < s.count; i++) ix[q++] = s.getX(i) + o; o += x.attributes.position.count; x.dispose(); }
  out.setIndex(new THREE.BufferAttribute(ix, 1)); return out;
}
/** Rain that falls around whoever is looking. */
function makeRain(n: number) {
  const p = new Float32Array(n * 6); for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); p.set([x, y, z, x, y, z + 2], i * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, eye: { value: new THREE.Vector3() }, a: { value: 0.3 } },
    vertexShader: "uniform float t; uniform vec3 eye; varying float k; void main(){ float up=step(1.5,position.z); vec3 b=vec3(position.xy,position.z-up*2.), S=vec3(46.,30.,46.); vec3 q=b*S; q.y-=t*(21.+b.x*7.); q.xz+=t*vec2(2.2,1.1); q=mod(q-eye+S*.5,S)-S*.5+eye; q.y+=up*.85; q.xz-=up*vec2(.085,.045); k=smoothstep(23.,8.,length(q.xz-eye.xz)); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }", fragmentShader: "uniform float a; varying float k; void main(){ gl_FragColor=vec4(.8,.86,.95,a*k); }" })); m.frustumCulled = false; m.renderOrder = 6; return m;
}
