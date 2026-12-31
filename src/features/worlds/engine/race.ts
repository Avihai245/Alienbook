// A race: the line round the track, five others who want to win it, the clock and the result.
import * as THREE from "three";
import { RACERS, RIVALS, type Track } from "../tracks";
import { makeCar, makeShip, type CarMesh, type ShipMesh } from "./craft";
import type { Surface } from "./surface";
import { clamp, damp, lerp, smooth, turn, type Mats } from "./util";
import type { ShipKind } from "../data";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type RaceHud = { phase: "count" | "go" | "done"; count: number; place: number; of: number; lap: number; laps: number; time: number; boost: number; kind: "car" | "ship"; note: string; board: { name: string; you: boolean; gap: number }[] };
export type RaceResult = { key: string; place: number; time: number; missed: number };
type Rival = { name: string; car: CarMesh | null; ship: ShipMesh | null; root: THREE.Object3D; s: number; v: number; side: number; want: number; skill: number; yaw: number; pos: THREE.Vector3; push: THREE.Vector3; finish: number; spin: number; roll: number };
const STEP = 4;

/** Evenly spaced points along a line. */
export function even(p: THREE.Vector3[], step: number, loop: boolean): THREE.Vector3[] {
  const q = loop ? [...p, p[0]] : p, out: THREE.Vector3[] = [q[0].clone()]; let left = step; for (let i = 1; i < q.length; i++) { let a = q[i - 1].clone(); const b = q[i]; let l = a.distanceTo(b); while (l >= left) { a = a.lerp(b, left / l); out.push(a.clone()); l = a.distanceTo(b); left = step; } left -= l; } if (loop && out.length > 2 && out[out.length - 1].distanceTo(out[0]) < step * 0.5) out.pop(); return out;
}
/** Rounds the corners a little, the way a driver would. */
export function soften(p: THREE.Vector3[], loop: boolean, times: number): THREE.Vector3[] { let q = p; const n = p.length; for (let k = 0; k < times; k++) q = q.map((v, i) => { if (!loop && (i === 0 || i === n - 1)) return v.clone(); const a = q[(i - 1 + n) % n], b = q[(i + 1) % n]; return V((a.x + v.x * 2 + b.x) / 4, (a.y + v.y * 2 + b.y) / 4, (a.z + v.z * 2 + b.z) / 4); }); return q; }
/** How fast every point can be taken: slow for corners, and slowing down in time for them. */
export function pace(p: THREE.Vector3[], loop: boolean, top: number, hold: number, brake: number, pull: number): Float32Array {
  const n = p.length, v = new Float32Array(n).fill(top), g = 3; for (let i = 0; i < n; i++) { if (!loop && (i < g || i > n - g - 1)) continue; const a = p[(i - g + n) % n], b = p[i], c = p[(i + g) % n], A = b.distanceTo(a), B = c.distanceTo(b), C = c.distanceTo(a), s = V().subVectors(b, a).cross(V().subVectors(c, b)).length() / 2, R = s < 1e-3 ? 1e6 : (A * B * C) / (4 * s); v[i] = clamp(Math.sqrt(hold * R), 9, top); }
  const at = (i: number) => p[(i + n) % n]; for (let k = 0; k < (loop ? 2 : 1); k++) { for (let i = n - 1; i >= 0; i--) { const j = i + 1; if (j >= n && !loop) continue; v[i] = Math.min(v[i], Math.sqrt(v[j % n] ** 2 + 2 * brake * at(i).distanceTo(at(j)))); } for (let i = 0; i < n; i++) { if (!i && !loop) continue; const j = (i - 1 + n) % n; v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * pull * p[j].distanceTo(p[i])) + 1); } } return v;
}

export class Race {
  line: THREE.Vector3[]; len: number; private speed: Float32Array; rivals: Rival[] = []; t = -4.2; phase: RaceHud["phase"] = "count"; private n: number; private step: number; private car: boolean; /** Where you are: the nearest point, laps done, metres in all. */ i = 0; lap = 0; done = 0; place = RIVALS + 1; boost = 0.5; private rings: { at: THREE.Vector3; i: number }[] = []; ring = 0; missed = 0; note = ""; private noteT = 0; private lost = 0; private mark = 0; private still = 0; private strip: THREE.Mesh | null = null; private arrows: THREE.Group = new THREE.Group(); time = 0; private wrong = 0; private startI = 0; private last = 4;
  constructor(private s: Surface, private m: Mats, public track: Track, mine: { look: string; ship: ShipKind }) {
    this.car = track.kind === "car"; const loop = track.loop; this.step = this.car ? STEP : 9;
    if (this.car) {
      const M = s.map!, raw: THREE.Vector3[] = [], via = loop ? [...track.via, track.via[0]] : track.via; for (let i = 1; i < via.length; i++) for (const q of M.route(via[i - 1][0], via[i - 1][1], via[i][0], via[i][1], false) ?? []) raw.push(V(q.x, 0, q.z)); if (raw.length < 2) throw new Error(`no way for ${track.key}`);
      let pts = even(raw, STEP, loop); if (!loop) { const [x, z] = track.via[1]; let far = 0; for (let i = 1; i < 60 && i < pts.length; i++) if (Math.hypot(pts[i].x - x, pts[i].z - z) > Math.hypot(pts[far].x - x, pts[far].z - z)) far = i; pts = pts.slice(far); } // never starts with a turn back
      this.line = soften(pts, loop, 9); let y = 1e9; for (const p of this.line) { const k = M.street(p.x, p.z, y); y = p.y = (k > -1e8 ? k : s.floor(p.x, p.z, y > 1e8 ? 400 : y)) + 0.02; y += 2.5; } this.line = soften(this.line, loop, 1); for (let k = 0; k < 6 && this.clear(1.9, 1.4, 0.1); k++) this.line = soften(this.line, loop, 1);
    } else {
      const pts = track.via.map(([x, z, h]) => V(x, Math.max(s.height(x, z), s.liquid?.y ?? -999, s.map ? 0 : -999) + h!, z)), c = new THREE.CatmullRomCurve3(pts, loop, "centripetal"); this.line = even(c.getPoints(pts.length * 60).slice(0, loop ? -1 : undefined), this.step, loop); if (!s.map) for (let k = 0; k < 12; k++) { for (const p of this.line) p.y = Math.max(p.y, s.height(p.x, p.z) + 13); this.line = soften(this.line, loop, 3); } else this.line = soften(this.line, loop, 4); for (let k = 0; k < 40 && this.clear(12, 5, -2.5, k > 10 ? 9 : 0); k++) this.line = soften(this.line, loop, 2); this.line = even(this.line, this.step, loop);
      const n = this.line.length, every = Math.max(1, Math.round(210 / this.step)); for (let i = every; i < n - (loop ? every / 2 : 0); i += every) this.rings.push({ at: this.line[i].clone(), i }); this.rings.push({ at: this.line[loop ? 0 : n - 1].clone(), i: loop ? n : n - 1 });
    }
    this.n = this.line.length; this.len = this.n * this.step; this.speed = this.car ? pace(this.line, loop, 58, 13, 13, 9) : pace(this.line, loop, 174, 110, 50, 46);
    this.startI = loop ? 0 : 3; const kinds: ShipKind[] = ["arrow", "delta", "manta", "needle", "saucer", "orb"], cols = ["#7ad0ff", "#ff5a6a", "#ffd76a", "#c08aff", "#6fdc6a", "#ff9a4a"], others = this.car ? [...RACERS].sort((a, b) => Number(a.look === mine.look) - Number(b.look === mine.look)).slice(0, RIVALS) : RACERS.slice(0, RIVALS);
    others.forEach((r, k) => { const car = this.car ? makeCar(r.look, r.color, m) : null, ship = this.car ? null : makeShip(kinds.filter((q) => q !== mine.ship)[k % 5], cols[k], m), root = (car ?? ship!).root, sd = this.car ? (k % 2 ? 1 : -1) * 1.9 : (k % 2 ? 1 : -1) * 9; s.scene.add(root); this.rivals.push({ name: r.rival, car, ship, root, s: this.startI * this.step + (RIVALS - k) * (this.car ? 7.5 : 16) + (this.car ? 8 : 16), v: 0, side: sd, want: sd, skill: 0.985 - k * 0.026, yaw: 0, pos: V(), push: V(), finish: 0, spin: 0, roll: 0 }); });
    this.paint(); this.move(0, V(0, -999, 0), V()); for (const r of this.rivals) r.yaw = Math.atan2(this.dir(r.s).x, this.dir(r.s).z);
  }
  /** Moves the line away from walls. True while something was in the way. */
  private clear(rad: number, tall: number, off: number, lift = 0) { let any = false; for (const p of this.line) { const q = V(p.x, p.y + off, p.z); if (this.s.push(q, rad, tall, this.car ? undefined : 0)) { p.x += (q.x - p.x) * 1.2; p.z += (q.z - p.z) * 1.2; p.y += lift; any = true; } } return any; }
  at(s: number, out = V()) { const f = s / this.step, i = Math.floor(f), g = f - i, w = (k: number) => (this.track.loop ? ((k % this.n) + this.n) % this.n : clamp(k, 0, this.n - 1)); return out.copy(this.line[w(i)]).lerp(this.line[w(i + 1)], g); }
  dir(s: number, d = 6) { return this.at(s + d).sub(this.at(s - 1)).normalize(); }
  /** Where the player starts, at the back of the grid. */
  grid() { const s = this.startI * this.step + (this.car ? 6 : 10), p = this.at(s), d = this.dir(s), k = this.car ? -1.9 : 0; this.i = Math.round(s / this.step); this.done = s; return { pos: V(p.x - d.z * k, p.y + (this.car ? 0 : 0), p.z + d.x * k), yaw: Math.atan2(d.x, d.z) }; }
  /** The line on the road, or the rings in the air. */
  private paint() {
    const g = this.arrows; this.s.scene.add(g); if (this.car) {
      const n = this.n, m = this.track.loop ? n + 1 : n, pos = new Float32Array(m * 6), uv = new Float32Array(m * 4), sl = new Float32Array(m * 2), ix: number[] = []; for (let k = 0; k < m; k++) { const i = k % n, a = this.line[this.track.loop ? (i - 1 + n) % n : Math.max(0, i - 1)], b = this.line[this.track.loop ? (i + 1) % n : Math.min(n - 1, i + 1)], p = this.line[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, x = (-(b.z - a.z) / l) * 0.8, z = ((b.x - a.x) / l) * 0.8, next = this.speed[this.track.loop ? (i + 9) % n : Math.min(n - 1, i + 9)]; pos.set([p.x - x, p.y + 0.07, p.z - z, p.x + x, p.y + 0.07, p.z + z], k * 6); uv.set([0, k * STEP, 1, k * STEP], k * 4); sl.fill(1 - smooth(20, 40, next), k * 2, k * 2 + 2); if (k < m - 1) ix.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 2, k * 2 + 1, k * 2 + 3); }
      const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.BufferAttribute(pos, 3)); q.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); q.setAttribute("aB", new THREE.BufferAttribute(sl, 1)); q.setIndex(ix);
      this.strip = new THREE.Mesh(q, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -18, uniforms: { t: { value: 0 }, me: { value: 0 }, L: { value: this.len } }, vertexShader: "attribute float aB; varying vec2 u; varying float b,d; void main(){ u=uv; b=aB; vec4 v=modelViewMatrix*vec4(position,1.); d=-v.z; gl_Position=projectionMatrix*v; }", fragmentShader: "varying vec2 u; varying float b,d; uniform float t,me,L; void main(){ float f=fract((u.y+abs(u.x-.5)*2.6)/7.-t*1.2); float a=smoothstep(.0,.08,f)*smoothstep(.42,.34,f); float ahead=mod(u.y-me+L,L); a*=smoothstep(170.,60.,ahead)*smoothstep(2.,14.,ahead); gl_FragColor=vec4(mix(vec3(.72,.95,.1),vec3(1.,.16,.12),b)*1.25,a*.72); }" })); this.strip.frustumCulled = false; this.strip.renderOrder = 3; g.add(this.strip);
      const e = this.at(this.finishAt()), d = this.dir(this.finishAt() - 4), yaw = Math.atan2(d.x, d.z), sign = this.banner(); sign.position.copy(e); sign.rotation.y = yaw; g.add(sign);
    } else for (const r of this.rings) { const o = new THREE.Mesh(new THREE.TorusGeometry(21, 0.6, 10, 64), new THREE.MeshBasicMaterial({ color: "#d3f82b", toneMapped: false, transparent: true, opacity: 0.35 })), k = Math.min(r.i, this.n - 1), d = this.dir(k * this.step); o.position.copy(r.at); o.rotation.set(0, Math.atan2(d.x, d.z), 0); g.add(o); }
  }
  private finishAt() { return this.track.loop ? 0 : (this.n - 2) * this.step; }
  /** The arch you finish under. */
  private banner() {
    const g = new THREE.Group(), c = document.createElement("canvas"); c.width = 1024; c.height = 128; const x = c.getContext("2d")!; x.fillStyle = "#0b0e0a"; x.fillRect(0, 0, 1024, 128); for (let i = 0; i < 64; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) { x.fillStyle = "#fff"; x.fillRect(i * 16, j * 12, 16, 12); x.fillRect(i * 16, 104 + j * 12, 16, 12); } x.fillStyle = "#d3f82b"; x.font = "800 62px Figtree, Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("ALIENBOOK GRAND PRIX", 512, 66, 940); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const dark = new THREE.MeshStandardMaterial({ color: "#1a1d22", metalness: 0.6, roughness: 0.4 }), W = 26; for (const k of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 9, 0.7), dark); p.position.set((k * W) / 2, 4.5, 0); p.castShadow = true; g.add(p); } const b = new THREE.Mesh(new THREE.BoxGeometry(W + 0.7, 3.2, 0.5), dark); b.position.y = 8.4; g.add(b); for (const k of [0, Math.PI]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.6, 2.9), new THREE.MeshBasicMaterial({ map: t, toneMapped: false, color: "#dcdcdc" })); q.position.set(0, 8.4, k ? -0.27 : 0.27); q.rotation.y = k; g.add(q); } return g;
  }
  say(t: string) { this.note = t; this.noteT = 1.8; }
  get total() { return this.track.loop ? this.len * this.track.laps : (this.n - 2) * this.step; }

  /** The others drive on. */
  private move(dt: number, me: THREE.Vector3, vel: THREE.Vector3) {
    const go = this.t > 0; for (const r of this.rivals) {
      const n = this.n, i = Math.floor(r.s / this.step), lim = this.speed[this.track.loop ? ((i % n) + n) % n : clamp(i + 1, 0, n - 1)], gap = r.s - this.done, tie = this.phase === "done" ? 1 : gap > 70 ? lerp(1, 0.9, smooth(70, 260, gap)) : gap < -40 ? lerp(1, 1.13, smooth(40, 260, -gap)) : 1, to = !go ? 0 : r.finish ? lim * 0.55 : lim * r.skill * tie; r.v += clamp(to - r.v, -(this.car ? 16 : 60) * dt, (this.car ? 11.5 : 125) * dt); r.s += r.v * dt * (r.spin > 0 ? 0.35 : 1); r.spin = Math.max(0, r.spin - dt);
      if (!this.track.loop && r.s > this.total + 30) { r.v = 0; r.s = Math.min(r.s, (n - 1) * this.step); } if (!r.finish && r.s >= this.total) r.finish = this.time || 0.01;
      // Keep apart from each other, and go round the player.
      for (const o of [...this.rivals.filter((q) => q !== r).map((q) => ({ s: q.s, side: q.side })), { s: this.done, side: this.mySide(me) }]) { const d = o.s - r.s, wide = this.car ? 2.5 : 11; if (d > 0 && d < (this.car ? 16 : 42) && Math.abs(o.side - r.want) < wide) r.want = clamp(o.side + (o.side > 0 ? -1 : 1) * wide * 1.15, this.car ? -3.6 : -15, this.car ? 3.6 : 15); } if (Math.sin(this.t * 0.3 + r.skill * 99) > 0.97) r.want *= 0.98; r.side = damp(r.side, r.want, this.car ? 1.5 : 1, dt || 0.016);
      const p = this.at(r.s), d = this.dir(r.s, this.car ? 7 : 16), up = this.car ? 0 : Math.sin(this.t * 0.7 + r.skill * 70) * 5; r.push.multiplyScalar(Math.exp(-2.2 * dt)); r.pos.set(p.x - d.z * r.side + r.push.x, p.y + up, p.z + d.x * r.side + r.push.z); if (this.car) { const y = this.s.floor(r.pos.x, r.pos.z, p.y + 1.2); if (Math.abs(y - p.y) < 0.45) r.pos.y = y; } const yaw = Math.atan2(d.x, d.z), was = r.yaw; r.yaw = turn(r.yaw, yaw, 7, dt || 0.016); const o = r.root; o.position.copy(r.pos);
      if (r.car) { o.rotation.order = "YXZ"; o.rotation.y = r.yaw + (r.spin > 0 ? r.spin * 5 : 0); o.rotation.x = -Math.asin(clamp(d.y, -0.6, 0.6)); r.car.far(r.pos.distanceTo(me)); if (dt) r.car.feel(dt, r.v, r.yaw); r.car.brake(go && to < r.v - 1.5); for (const w of r.car.wheels) w.children[0].rotation.x += (r.v * dt) / r.car.r; }
      else if (r.ship) { const w = Math.atan2(Math.sin(r.yaw - was), Math.cos(r.yaw - was)); r.roll = damp(r.roll, clamp((-w / (dt || 0.016)) * 0.9, -1, 1), 4, dt || 0.016); o.rotation.set(-Math.asin(clamp(d.y, -0.9, 0.9)), r.yaw, r.roll, "YXZ"); r.ship.tick(this.t, go ? 0.85 : 0.1); }
      // Touching the player.
      const dx = r.pos.x - me.x, dy = r.pos.y - me.y, dz = r.pos.z - me.z, l = Math.hypot(dx, dy, dz), R = this.car ? 2.6 : 7; if (l < R && l > 0.01) { const k = (R - l) / l; r.push.x += dx * k * 0.6; r.push.z += dz * k * 0.6; me.x -= dx * k * 0.5; me.z -= dz * k * 0.5; const c = (vel.x * dx + vel.z * dz) / l - r.v * ((d.x * dx + d.z * dz) / l); if (c > 0) { vel.x -= (dx / l) * c * 0.6; vel.z -= (dz / l) * c * 0.6; r.v += c * 0.35; if (c > 7) { this.hit = c; if (c > 17 && this.car) r.spin = 0.9; } } }
    }
  }
  /** Set for one frame when you touch somebody hard. */
  hit = 0;
  private mySide(me: THREE.Vector3) { const p = this.line[this.i % this.n], d = this.dir(this.i * this.step); return (me.x - p.x) * -d.z + (me.z - p.z) * d.x; }
  /** One step. `me` and `vel` can be moved by a touch. Gives back what just happened. */
  tick(dt: number, me: THREE.Vector3, vel: THREE.Vector3, slide: number): "count" | "go" | "lap" | "ring" | "miss" | "finish" | "reset" | null {
    this.t += dt; this.hit = 0; this.noteT -= dt; if (this.noteT < 0) this.note = ""; if (this.t > 0 && this.phase !== "done") this.time = this.t; let out: ReturnType<Race["tick"]> = null; this.move(dt, me, vel);
    if (this.strip) { const u = (this.strip.material as THREE.ShaderMaterial).uniforms; u.t.value = this.t; u.me.value = this.i * this.step; } if (this.t < 0) { const c = Math.ceil(-this.t); if (c !== this.last && c < 4) { this.last = c; return "count"; } return null; } if (this.phase === "count") { this.phase = "go"; return "go"; } if (this.phase === "done") return null;
    // Where along the line you are. Only near where you were, so nobody jumps ahead.
    const n = this.n, W = 14, loop = this.track.loop; let best = this.i, d = 1e18; for (let k = -W; k <= W; k++) { const j = loop ? (this.i + k + n * 9) % n : clamp(this.i + k, 0, n - 1), q = this.line[j].distanceToSquared(me); if (q < d) { d = q; best = j; } } let mv = best - this.i; if (loop) { if (mv > n / 2) mv -= n; if (mv < -n / 2) mv += n; } this.i = best; this.done += mv * this.step; const f = this.dir(best * this.step), v = Math.hypot(vel.x, vel.y, vel.z), along = vel.x * f.x + vel.y * f.y + vel.z * f.z; d = Math.sqrt(d);
    if (loop) { const lap = Math.floor((this.done + 0.1) / this.len); if (lap > this.lap && this.done < this.total) { this.lap = lap; this.say(lap === this.track.laps - 1 ? "Last lap" : `Lap ${lap + 1}`); out = "lap"; } }
    if (!this.car) { const r = this.rings[this.ring % this.rings.length], round = Math.floor(this.ring / this.rings.length), at = (round * n + r.i) * this.step, close = r.at.distanceTo(me); this.arrows.children.forEach((o, k) => { const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial, on = k === this.ring % this.rings.length; m.opacity = on ? 1 : 0.28; o.scale.setScalar(on ? 1 + Math.sin(this.t * 6) * 0.03 : 1); }); if (close < 25) { this.ring++; this.boost = Math.min(1, this.boost + 0.12); out = out ?? "ring"; } else if (this.done > at + 34) { this.ring++; this.missed++; this.say("Missed a ring, 2 seconds"); out = "miss"; } }
    // Boost comes back from sliding and from flying in somebody's wake.
    if (slide > 3.2 && v > 14) this.boost = Math.min(1, this.boost + dt * 0.2); for (const r of this.rivals) { const g = r.s - this.done; if (g > 3 && g < (this.car ? 20 : 60) && Math.abs(r.side - this.mySide(me)) < (this.car ? 1.9 : 9) && v > 20) { this.boost = Math.min(1, this.boost + dt * 0.16); break; } }
    this.wrong = v > 8 && along < -v * 0.4 ? this.wrong + dt : 0; if (this.wrong > 1.2) this.say("Wrong way"); this.lost = d > (this.car ? 34 : 130) ? this.lost + dt : 0; if (Math.abs(this.done - this.mark) > 10) { this.mark = this.done; this.still = 0; } else this.still += dt; if (this.lost > 2.6 || this.still > 5) { this.lost = this.still = 0; return "reset"; }
    this.place = 1 + this.rivals.filter((r) => (r.finish ? true : r.s > this.done)).length; if (this.done >= this.total) { this.phase = "done"; this.time += this.missed * 2; this.place = 1 + this.rivals.filter((r) => r.finish && r.finish < this.time).length; return "finish"; } return out;
  }
  /** Back on the line, standing still. */
  back() { const s = this.i * this.step, p = this.at(s), d = this.dir(s); return { pos: p.clone(), yaw: Math.atan2(d.x, d.z) }; }
  free() { this.arrows.removeFromParent(); this.arrows.traverse((o) => { const q = o as THREE.Mesh; if (!q.isMesh) return; q.geometry.dispose(); const m = q.material as THREE.MeshBasicMaterial; if (m.map) m.map.dispose(); m.dispose(); }); for (const r of this.rivals) r.root.removeFromParent(); this.rivals = []; }
  ahead(n = 60) { const out: { x: number; z: number }[] = []; for (let k = 0; k < n; k++) { const j = this.i + k; if (!this.track.loop && j >= this.n) break; const p = this.line[j % this.n]; out.push({ x: p.x, z: p.z }); } return out; }
  /** Where to fly to: a little way along the line. */
  aim(metres: number) { return this.car ? null : this.at(this.i * this.step + metres); }
  next() { return this.car ? null : this.rings[this.ring % this.rings.length]?.at ?? null; }
  hud(): RaceHud { const all = [...this.rivals.map((r) => ({ name: r.name, you: false, s: r.finish ? 1e7 - r.finish : r.s })), { name: "You", you: true, s: this.phase === "done" ? 1e7 - this.time : this.done }].sort((a, b) => b.s - a.s); return { phase: this.phase, count: Math.ceil(-this.t), place: this.place, of: RIVALS + 1, lap: Math.min(this.lap + 1, this.track.laps), laps: this.track.laps, time: this.time, boost: this.boost, kind: this.track.kind, note: this.note, board: all.map((a) => ({ name: a.name, you: a.you, gap: Math.round(a.s - this.done) })) }; }
}
