// Who else is out there: traffic, people, cows, and the officers of the Galactic Federation who come when you are noticed. Nobody is ever killed:
// whatever is hit or thrown lands, lies down for a moment and gets up again.
import type { Member } from "../neighbors";
import { nameTag } from "./others";
import * as THREE from "three";
import { BEINGS, type BeingKey } from "../data";
import { AGENT, makeBeing, stranger, type Figure } from "./beings";
import type { Hold } from "./base";
import { makeCar, makeCow, makeHeli, makePatrol, type CarLook, type CarMesh, type HeliMesh, type Trim } from "./craft";
import { Crowd } from "./crowd";
import type { Edge, Spot } from "./citymap";
import { soulOf, type Soul } from "../minds";
import type { Gesture } from "../online";
import { FED, SCAN, blend, search, sees, type Eye } from "./eyes";
import { Street, toLine, zebra } from "./street";
import { EDGE, Surface } from "./surface";
import { clamp, damp, glow, lerp, points, rng, turn, type Mats, under } from "./util";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Base = { pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; rad: number; tall: number; root: THREE.Object3D; /** In the air, or being carried. */ loose: boolean; held: boolean; spin: THREE.Vector3; gone: boolean };
export type Car = Base & { kind: "car"; mesh: CarMesh; look: CarLook; color: string; paint: string; /** Which of your own cars it is. */ own?: number; /** It is on its way to you. */ come?: boolean; /** It belongs to a base. */ base?: boolean; /** The nearest it has been on that way. */ best?: number; role: "traffic" | "parked" | "agent" | "yours"; /** The street it follows, which way, which lane, and the street after it. */ way: Way | null; /** Waits at a kerb until you come by. */ curb?: boolean; /** A patrol on its round. */ patrol?: boolean; go: number; steer: number; fire: number; out: boolean; stuck: number; airborne: boolean };
export type Person = Base & { kind: "person"; fig: Figure; agent: boolean; still: boolean; aim: THREE.Vector3; fear: number; down: number; fire: number; pace: number; home?: THREE.Vector3; nap?: number; walk?: Walk; /** Somebody from Alienbook: nobody can hurt them, and they never tell on you. */ member?: Member; tag?: THREE.Sprite; /** Which face this is, and who they are. */ face: string; soul?: Soul; /** Stands still for a moment, and looks at something. */ stop?: { t: number; at: THREE.Vector3; /** Walks up to it first. */ near?: number }; /** How fast they walk now. */ going?: number; /** Guards a base: where they walk, and how sure they are that they see somebody. */ post?: { at: THREE.Vector3[]; i: number; wait: number; sure: number; h: Hold }; /** What their hands do. */ act?: { k: Gesture; t: number } | null };
type Way = { e: number; back: boolean; pick: number; next: number };
/** Along which pavement somebody walks. */
type Walk = { e: number; side: number; back: boolean; s: number; /** Seconds at the kerb, waiting to walk over. */ wait?: number; /** Walking over now. */ over?: boolean; /** Came over just now, or round the corner. */ just?: "over" | "turn" | null };
export type Cow = Base & { kind: "cow"; turnT: number };
export type Heli = { mesh: HeliMesh; pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; fire: number; hp: number; falling: boolean; /** A patrol ship, not a helicopter. */ ship: boolean; /** Seconds to its next scan. */ scan: number; /** Where its light points. */ aim?: THREE.Vector3 };
export type Thing = Car | Person | Cow;
type Walker = { x: number; y: number; z: number; yaw: number; walked: number; kind: number; tint: THREE.Color; show: boolean; /** Not right in front of the camera. */ far?: boolean; pos: THREE.Vector3; aim: THREE.Vector3; side: number; pace: number; walk?: Walk; /** Stands at a kerb. */ still?: boolean };
type Hit = { wide: number; push: number; still?: number };
type Bolt = { hit?: Hit; m: THREE.Object3D; v: THREE.Vector3; life: number; yours: boolean };

export type Ctx = {
  /** Where the camera is. */ eye?: THREE.Vector3;
  /** Where the player is, and what they are in. */
  me: THREE.Vector3; meVel: THREE.Vector3; mode: "foot" | "car" | "ship"; car: Car | null; heat: number; hidden: boolean; /** People do not run from you. */ calm: boolean; /** How dark it is, and how long nobody has seen you. */ night: number; quiet: number;
  hurt: (n: number) => void; /** A guard saw you in their base, or felt you. */ breach?: (h: Hold) => void; /** You did something that is not allowed, perhaps to somebody. */ noticed: (n: number, victim?: Person | null) => void; boom: (at: THREE.Vector3, size: number, color: string) => void; sound: (k: "hit" | "zap" | "moo" | "thud", at: THREE.Vector3) => void;
};
let blobTex: THREE.Texture | null = null;
export function blob(w: number, l: number) {
  if (!blobTex) { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d")!, g = x.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, "rgba(0,0,0,.62)"); g.addColorStop(0.55, "rgba(0,0,0,.34)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); blobTex = new THREE.CanvasTexture(c); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -10 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.045; m.renderOrder = 2; return m;
}
const STREET: CarLook[] = ["taxi", "one", "sedan", "suv", "mini", "taxi", "coupe", "pickup", "one", "limo", "sedan", "bus", "hyper", "taxi", "suv", "mini"];
/** How fast the traffic goes on each kind of street. */
const PACE = [24, 17, 14.5, 13, 11.5, 9, 7, 5];
const COLORS = ["#c8203a", "#e8e0d0", "#2f6a8a", "#d8a22a", "#3a3f4a", "#7a3a9a", "#2a8a6a", "#d86a2a", "#9aa4b0"];

/** Who came to town this time: some of the 29 peoples, different ones on every visit. */
const visitors = (n: number, r: () => number): BeingKey[] => { const all = BEINGS.map((b) => b.key).filter((k) => k !== "human"), out: BeingKey[] = []; while (out.length < n) out.push(...all.splice(Math.floor(r() * all.length), 1)); return out; };
export class Life {
  cars: Car[] = []; people: Person[] = []; cows: Cow[] = []; helis: Heli[] = []; bolts: Bolt[] = []; seen = 0; walkers: Walker[] = []; private crowd: Crowd | null = null; /** Who goes first. */ rules: Street | null = null; /** People on a zebra now. */ private over: THREE.Vector3[] = []; onDown: (p: Person) => void = () => {}; private r = rng(7); private t = 0; private spawnT = 0; private hot = 0;
  constructor(private s: Surface, private m: Mats, private tier: "high" | "low", /** A race is on: no traffic and nobody parked at the kerb. */ race = false) {
    const hi = tier === "high", M = s.map; if (M) this.rules = new Street(M);
    this.calm_ = race; if (M) {
      for (let i = 0; i < (race ? 0 : hi ? 46 : 22); i++) { const look = STREET[i % STREET.length], c = this.car(look, look === "taxi" ? "#f2b61a" : look === "limo" ? ["#0c0c10", "#ece8e0", "#e85a9a"][i % 3] : COLORS[Math.floor(this.r() * COLORS.length)], "traffic"); this.again(c, s.spawn, 14, 240); }
      for (let i = 0; i < (race ? 0 : hi ? 22 : 9); i++) { const c = this.car((["one", "suv", "sedan", "mini", "coupe", "pickup", "hyper"] as const)[i % 7], COLORS[Math.floor(this.r() * COLORS.length)], "parked"); c.curb = true; if (!this.dock(c, s.spawn, 10)) c.pos.set(0, -500, 0); }
      const [a, b, c] = visitors(3, Math.random), kinds: (BeingKey | null)[] = [null, null, null, null, a, null, null, b, null, null, c];
      for (let i = 0; i < (hi ? 28 : 13); i++) { const p = this.person(kinds[i % kinds.length] ?? "human", kinds[i % kinds.length] ? {} : stranger(this.r)); this.place(p, s.spawn, 8, 90); }
      this.crowd = new Crowd(s.scene, m, hi ? 240 : 130, blob(1, 1)); for (let i = 0; i < (hi ? 240 : 130); i++) { const k = 0.72 + this.r() * 0.4, w: Walker = { x: 0, y: 0, z: 0, yaw: 0, walked: this.r() * 9, kind: Math.floor(this.r() * 8), tint: new THREE.Color(k * (0.9 + this.r() * 0.2), k, k * (0.88 + this.r() * 0.24)), show: true, pos: V(), aim: V(), side: 0.9 + this.r() * 1.9, pace: 1.1 + this.r() * 0.6 }; this.walkers.push(w); this.send(w, s.spawn, 26, 150); }
    }
    for (const p of s.parked) { const c = this.car(p.look, p.look === "rover" ? "#e8e4dc" : COLORS[Math.floor(this.r() * COLORS.length)], "parked"); c.pos.copy(p.at); c.pos.y = s.floor(p.at.x, p.at.z, s.city ? s.height(p.at.x, p.at.z) + 3 : 999, 0); c.yaw = p.yaw; }
    for (const q of s.cows) { const root = makeCow(m, this.r); root.add(blob(1.7, 2.8)); s.scene.add(root); this.cows.push({ kind: "cow", root, pos: q.clone(), vel: V(), yaw: this.r() * 6, rad: 0.9, tall: 1.7, loose: false, held: false, spin: V(), gone: false, turnT: this.r() * 5 }); }
    const all = visitors(6, Math.random);
    s.crowd.slice(0, hi ? 24 : s.city ? 5 : 10).forEach((q, i) => { const p = this.person(all[i % 6], {}); p.still = true; p.home = q.clone(); p.pos.copy(q); p.pos.y = s.floor(q.x, q.z, q.y + 1); const o = s.places.lake ?? s.places.circle ?? s.places.throne ?? s.spawn; p.yaw = Math.atan2(o.x - q.x, o.z - q.z); });
  }
  private base(root: THREE.Object3D, rad: number, tall: number): Base { this.s.scene.add(root); return { root, pos: V(), vel: V(), yaw: 0, rad, tall, loose: false, held: false, spin: V(), gone: false }; }
  private car(look: CarLook, color: string, role: Car["role"], trim?: Trim) { const mesh = makeCar(look, color, this.m, trim); mesh.root.add(under(mesh.wide, mesh.len)); const c: Car = { ...this.base(mesh.root, 1.9, 1.5), kind: "car", mesh, look, color, paint: color, role, way: null, go: 0, steer: 0, fire: 1 + this.r(), out: false, stuck: 0, airborne: false }; this.cars.push(c); return c; }
  private person(k: BeingKey, d: Parameters<typeof makeBeing>[2], agent = false) { const fig = makeBeing(k, this.m, d); fig.root.add(blob(1.1, 1.1)); if (this.tier === "low") fig.shadow(false); const p: Person = { ...this.base(fig.root, 0.42, fig.height), kind: "person", fig, agent, still: false, aim: V(), fear: 0, down: 0, fire: 1 + this.r(), pace: 1.25 + this.r() * 0.6, face: d?.model ?? k }; this.people.push(p); return p; }
  private q: Spot & { e?: Edge; s?: number } = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
  /** Puts somebody on a pavement, not too near and not too far. */
  private place(p: { pos: THREE.Vector3; aim: THREE.Vector3; side?: number; walk?: Walk }, near: THREE.Vector3, min: number, max: number) {
    const M = this.s.map; if (!M) return false; const busy = this.r() < 0.75;
    for (let i = 0; i < 5; i++) {
      const q = this.q, o = M.spot(this.r, near, min, max, (e) => M.hasFoot(e) && e.len > 12 && (!busy || i > 2 || e.kind < 5), q); if (!o) continue; const e = o.e!, side = this.r() < 0.5 ? 1 : -1, off = side * (e.w / 2 + (p.side ?? 1.6)); M.point(e, o.s!, off, q); if (M.building(q.x, q.z) >= 0) continue;
      p.walk = { e: e.i, side, back: this.r() < 0.5, s: o.s! }; (p as Partial<Person>).soul = (p as Partial<Person>).stop = undefined; p.pos.set(q.x, q.y + 0.15, q.z); this.corner(p); return true;
    }
    return false;
  }
  /** Walks on along the pavement. At the corner it goes round, or waits at the zebra and walks over. */
  private corner(p: { pos: THREE.Vector3; aim: THREE.Vector3; side?: number; walk?: Walk }) {
    const M = this.s.map, w = p.walk; if (!M || !w) { p.aim.set(p.pos.x + (this.r() - 0.5) * 20, 0, p.pos.z + (this.r() - 0.5) * 20); return; } const q = this.q, W = p.side ?? 1.6, go = (e: Edge) => { M.point(e, w.s, w.side * (e.w / 2 + W), q); p.aim.set(q.x, 0, q.z); };
    const e = M.edges[w.e], node = w.back ? e.a : e.b, end = zebra(e, node), left = Math.abs(end - w.s); if (w.over) { w.over = false; w.just = "over"; }
    if (left < 1.6) {
      const k = this.r(); if (w.just !== "over" && M.at[node].length > 1 && k < (w.just === "turn" ? 0.55 : 0.3)) { w.s = end + (this.r() - 0.5) * 1.6; w.wait = 0.01; w.side *= -1; go(e); w.side *= -1; return; }
      const n = w.just === "turn" ? null : this.round(e, node, p.pos, W); if (n) { w.e = n.e.i; w.side = n.side; w.back = n.e.a === node; w.s = zebra(n.e, node); w.just = "turn"; go(n.e); return; }
      w.back = !w.back; w.just = null;
    }
    const on = M.edges[w.e], to = zebra(on, w.back ? on.a : on.b), d = to - w.s; w.s += Math.sign(d) * Math.min(Math.abs(d), 14 + this.r() * 12); if (Math.abs(d) > 1.6) w.just = null; go(on);
  }
  /** The next street round the same corner, without stepping on the road. */
  private round(e: Edge, node: number, at: THREE.Vector3, W: number) {
    const M = this.s.map!, q = this.q; let best: { e: Edge; side: number } | null = null, bd = 30;
    for (const i of M.at[node]) { const n = M.edges[i]; if (n === e || !M.hasFoot(n) || n.len < 9 || n.a === n.b) continue; for (const side of [-1, 1]) { M.point(n, zebra(n, node), side * (n.w / 2 + W), q); const x = q.x, z = q.z, d = Math.hypot(x - at.x, z - at.z); if (d >= bd) continue; let road = false; for (const f of [0.25, 0.5, 0.75]) M.streetsNear(at.x + (x - at.x) * f, at.z + (z - at.z) * f, (o) => { if (!road && o.kind < 7 && !o.high && M.on(o, at.x + (x - at.x) * f, at.z + (z - at.z) * f).d < o.w / 2 - 0.3) road = true; }); if (!road) { bd = d; best = { e: n, side }; } } }
    return best;
  }
  /** Back to the nearest pavement after running about. */
  private rejoin(p: Person) { const M = this.s.map; if (!M) { this.corner(p); return; } const e = M.nearest(p.pos.x, p.pos.z, (x) => M.hasFoot(x) && x.len > 9, 60); if (!e) { this.corner(p); return; } const o = M.on(e, p.pos.x, p.pos.z), q = this.q; p.walk = { e: e.i, side: o.off < 0 ? -1 : 1, back: this.r() < 0.5, s: clamp(o.s, 2, e.len - 2) }; M.point(e, p.walk.s, p.walk.side * (e.w / 2 + 1.6), q); p.aim.set(q.x, 0, q.z); }
  /** Stands at the kerb until it is safe. True while it waits. */
  private kerb(w: Walk | undefined, pos: THREE.Vector3, dt: number) {
    const M = this.s.map; if (!M || !w || (w.wait === undefined && !w.over)) return false; const e = M.edges[w.e], node = w.back ? e.a : e.b; if (w.over) { this.rules!.walk(e, node); this.over.push(pos); return false; }
    w.wait! += dt; if (!this.rules!.mayWalk(e, node, w.wait!)) return true; w.wait = undefined; w.over = true; w.side *= -1; this.rules!.walk(e, node, 1); return false;
  }
  /** Puts somebody of the crowd down somewhere else. */
  private send(w: Walker, near: THREE.Vector3, min: number, max: number) { w.show = this.place(w, near, min, max); w.x = w.pos.x; w.z = w.pos.z; w.y = w.show ? w.pos.y : -500; w.yaw = Math.atan2(w.aim.x - w.x, w.aim.z - w.z); }
  /** The crowd walks on, and whoever gets close becomes a whole person. */
  private stroll(dt: number, c: Ctx) {
    if (!this.crowd) return; const me = c.me, low = me.y < this.s.height(me.x, me.z) + 95, spare = this.people.filter((p) => !p.agent && !p.member && !p.still && !p.loose && !p.held && p.down <= 0 && p.fear <= 0 && Math.hypot(p.pos.x - me.x, p.pos.z - me.z) > 44), v = Math.hypot(c.meVel.x, c.meVel.z), ax = me.x + c.meVel.x * 0.7, az = me.z + c.meVel.z * 0.7;
    const rush = this.s.wet > 0.4 ? 1.35 : 1; for (const w of this.walkers) {
      let dx = w.aim.x - w.x, dz = w.aim.z - w.z; if (Math.hypot(dx, dz) < 1.4) { this.corner(w); dx = w.aim.x - w.x; dz = w.aim.z - w.z; } w.yaw = turn(w.yaw, Math.atan2(dx, dz), 5, dt); w.pos.set(w.x, w.y, w.z); w.still = this.kerb(w.walk, w.pos, dt); if (!w.still) { const v = (w.walk?.over ? Math.max(1.55, w.pace) : w.pace) * rush; w.x += Math.sin(w.yaw) * v * dt; w.z += Math.cos(w.yaw) * v * dt; w.walked += v * dt; w.pos.set(w.x, w.y, w.z); } if (this.s.map!.key === "sf") w.y = this.s.map!.ground(w.x, w.z) + 0.29;
      const d = Math.hypot(w.x - me.x, w.z - me.z); if (d > 165 || !w.show) { this.send(w, me, 60, 150); continue; }
      if (low && spare.length && w.far !== false && Math.min(d, Math.hypot(w.x - ax, w.z - az)) < 27 + v * 0.3) { const p = spare.pop()!, q = V(p.pos.x, 0, p.pos.z); p.pos.set(w.x, w.y, w.z); p.yaw = w.yaw; p.aim.copy(w.aim); p.walk = w.walk && { ...w.walk }; p.pace = w.pace; p.soul = p.stop = undefined; w.x = q.x; w.z = q.z; this.send(w, me, 50, 150); }
    }
    const e = c.eye; const late = c.night > 0.8; this.walkers.forEach((w, i) => { w.far = !(late && i % 4 === 0) && (!e || Math.hypot(w.x - e.x, w.z - e.z) > 9); }); this.crowd.draw(this.walkers);
  }
  /** The street a car takes from a crossing: towards the goal, or mostly straight on. */
  private exit(node: number, from: number, goal?: THREE.Vector3): number {
    const M = this.s.map!, o = M.exits(node, from).filter((i) => M.edges[i].kind < 7 || goal), all = o.length ? o : M.exits(node, from); if (!all.length) return from; if (goal) return all.reduce((a, b) => { const d = (i: number) => { const n = M.other(M.edges[i], node); return Math.hypot(M.nx[n] - goal.x, M.nz[n] - goal.z); }; return d(b) < d(a) ? b : a; });
    if (all.length === 1) return all[0]; const f = M.edges[from]; let best = all[0], bk = -99; const ax = M.nx[node] - M.nx[M.other(f, node)], az = M.nz[node] - M.nz[M.other(f, node)], al = Math.hypot(ax, az) || 1; for (const i of all) { const n = M.other(M.edges[i], node), bx = M.nx[n] - M.nx[node], bz = M.nz[n] - M.nz[node], k = (ax * bx + az * bz) / al / (Math.hypot(bx, bz) || 1) + (M.edges[i].kind <= f.kind ? 0.3 : -0.4) + this.r() * 1.5 - (M.shut.has(i) ? 9 : 0); if (k > bk) { bk = k; best = i; } } return best;
  }
  /** Who this is. The same face on the same block is always the same person. */
  who(p: Person): Soul { if (p.soul) return p.soul; const w = this.s.world.key, used = new Set(this.people.map((q) => q.soul?.id)); let n = 0, q = soulOf(w, p.pos.x, p.pos.z, p.face); while (used.has(q.id) && n < 9) q = soulOf(w, p.pos.x, p.pos.z, p.face, ++n); return (p.soul = q); }
  /** A member walks the street near you, as the being they chose. */
  member(m: Member, near: THREE.Vector3) { const p = this.person(m.being, { model: m.being === "human" && m.woman ? "human_f" : m.being }); p.face = "member"; p.member = m; p.tag = nameTag({ name: m.name, friend: false }); this.s.scene.add(p.tag); if (!this.place(p, near, 14, 70)) { p.gone = true; p.tag.removeFromParent(); return null; } return p; }
  get members() { return this.people.filter((p) => p.member && !p.gone); }
  private outing(c: Ctx) { for (const p of this.members) { const d = Math.hypot(p.pos.x - c.me.x, p.pos.z - c.me.z); if (d > 190 && !p.stop) this.place(p, c.me, 55, 130); p.tag!.visible = d < 45; p.tag!.position.set(p.pos.x, p.pos.y + p.tall + 0.35, p.pos.z); } }
  /** Everything that can be seen moving around a point, for a replay. */
  shown(at: THREE.Vector3, far: number) {
    const near = (p: THREE.Vector3, d = far) => Math.hypot(p.x - at.x, p.z - at.z) < d; return [...this.cars.filter((c) => !c.gone && near(c.pos)).map((c) => ({ root: c.root as THREE.Object3D, go: c.role === "yours" ? Math.hypot(c.vel.x, c.vel.z) : c.go, wheels: { list: c.mesh.wheels, r: c.mesh.r } })), ...this.people.filter((p) => !p.gone && near(p.pos, 70) && p.fig.root.visible).map((p) => ({ root: p.root, fig: p.fig, speed: p.going ?? 0, air: p.loose || p.held, down: p.down > 0.5 })), ...this.cows.filter((c) => !c.gone && near(c.pos)).map((c) => ({ root: c.root })), ...this.helis.map((h) => ({ root: h.mesh.root as THREE.Object3D }))];
  }
  /** The crowd as numbers, and back again. */
  crowdNow(at: THREE.Vector3) { const d = new Float32Array(this.walkers.length * 6); this.walkers.forEach((w, i) => { d.set([w.x, w.y, w.z, w.yaw, w.walked, w.show && w.far !== false && Math.hypot(w.x - at.x, w.z - at.z) < 130 ? (w.still ? 2 : 1) : 0], i * 6); }); return d; }
  crowdAs(d: Float32Array, eye: THREE.Vector3) { this.crowd?.draw(this.walkers.map((w, i) => { const k = i * 6; return { x: d[k], y: d[k + 1], z: d[k + 2], yaw: d[k + 3], walked: d[k + 4], kind: w.kind, tint: w.tint, show: d[k + 5] > 0 && Math.hypot(d[k] - eye.x, d[k + 2] - eye.z) > 5, still: d[k + 5] > 1 }; })); }
  /** People who can talk, or see. */
  awake() { return this.people.filter((p) => !p.agent && !p.member && !p.gone && !p.held && !p.loose && p.down <= 0); }
  /** The driver of a car you take stands in the street. */
  eject(c: Car, me: THREE.Vector3) {
    const far = this.people.filter((p) => !p.agent && !p.still && !p.held && !p.loose && p.face[0] === "p" && p.pos.distanceTo(me) > 38).sort((a, b) => b.pos.distanceTo(me) - a.pos.distanceTo(me))[0], p = far ?? (this.people.length < 40 ? this.person("human", stranger(this.r)) : null); if (!p) return null;
    p.pos.set(c.pos.x - Math.cos(c.yaw) * 2.6, c.pos.y, c.pos.z + Math.sin(c.yaw) * 2.6); p.yaw = c.yaw; p.soul = undefined; p.fear = 0; p.down = 0; this.rejoin(p); p.stop = { t: 5, at: c.pos }; return p;
  }
  private rounds = 0;
  /** One car of the Federation drives its round through the traffic. */
  private patrol(me: THREE.Vector3, heat: number) { if (heat > 0 || this.t < this.rounds) return; this.rounds = this.t + 8; if (this.cars.some((x) => x.patrol && !x.gone && x.role === "traffic")) return; const x = this.car("agent", "#dfe5ec", "traffic"); x.patrol = true; x.mesh.siren?.forEach((q) => (q.visible = false)); if (!this.again(x, me, 70, 230)) this.remove(x); }
  /** What they look for: you on foot, or in this very car. */ private known: Car | "foot" | "ship" | null = null; /** Where you were seen last. */ last = V(); /** A ship scans now: where, and how far along. */ scan: { at: THREE.Vector3; k: number } | null = null;
  /** Can this eye see you now, walls and all? */
  private eye(k: Eye, from: THREE.Vector3, yaw: number, c: Ctx) {
    if (c.hidden) return false; const d = from.distanceTo(c.me), v = Math.hypot(c.meVel.x, c.meVel.z), now = c.mode === "car" ? c.car : c.mode; if (!sees(k, d, Math.atan2(c.me.x - from.x, c.me.z - from.z) - yaw, c.night, k === "person" ? (c.mode === "ship" ? 1.5 : 1) : blend({ mode: c.mode, speed: v, known: this.known === null || this.known === now }), c.heat >= FED)) return false;
    return !this.s.blocked(from, V(c.me.x, c.me.y + (c.mode === "foot" ? 1.1 : 1.3), c.me.z));
  }
  private spotted(c: Ctx) { this.seen = 1; this.last.copy(c.me); this.known = c.mode === "car" ? c.car : c.mode; }
  /** Somebody told them where you are, or where you were. */
  tip(at: THREE.Vector3, c: Ctx) { this.last.copy(at); this.known = c.mode === "car" ? c.car : c.mode; }
  /** Who sees what you do right now: the patrol, one of the people, or nobody. */
  witness(c: Ctx, victim?: Person | null): { who: "patrol" | "person"; p: Person | null; at: THREE.Vector3 } | null {
    for (const x of this.cars) if ((x.role === "agent" || (x.patrol && x.role === "traffic")) && !x.gone && this.eye("car", V(x.pos.x, x.pos.y + 1.4, x.pos.z), x.yaw, c)) return { who: "patrol", p: null, at: x.pos };
    for (const p of this.people) if (p.agent && p.down <= 0 && this.eye("officer", V(p.pos.x, p.pos.y + 1.6, p.pos.z), p.yaw, c)) return { who: "patrol", p: null, at: p.pos }; for (const h of this.helis) if (!h.falling && this.eye("heli", h.pos, h.yaw, c)) return { who: "patrol", p: null, at: h.pos };
    if (victim && !victim.gone) return { who: "person", p: victim, at: victim.pos };
    const l = this.awake().filter((p) => p.pos.distanceTo(c.me) < 46).sort((a, b) => a.pos.distanceTo(c.me) - b.pos.distanceTo(c.me)); for (const p of l.slice(0, 9)) if (this.eye("person", V(p.pos.x, p.pos.y + 1.55, p.pos.z), p.yaw, c)) return { who: "person", p, at: p.pos };
    const w = this.walkers.filter((q) => q.show && q.far !== false && Math.hypot(q.x - c.me.x, q.z - c.me.z) < 44).slice(0, 6); for (const q of w) if (this.eye("person", V(q.x, q.y + 1.55, q.z), q.yaw, c)) return { who: "person", p: null, at: V(q.x, q.y, q.z) }; return null;
  }
  /** Those who saw it with their own eyes, a few at most. */
  around(c: Ctx, not: Person | null) { return this.awake().filter((p) => p !== not && p.pos.distanceTo(c.me) < 32).slice(0, 8).filter((p) => this.eye("person", V(p.pos.x, p.pos.y + 1.55, p.pos.z), p.yaw, c)).slice(0, 4); }
  /** Where somebody who hunts you goes: to you, or to where you may be. */
  private hunt(i: number, c: Ctx) { if (c.quiet < 1.2) return c.me; if (c.quiet < 5) return this.last; const q = search(this.last, c.quiet, i, this.t); return V(q.x, this.last.y, q.z); }
  /** Somebody who waits at a place. */
  guest(at: THREE.Vector3, look: { x: number; z: number }) { const p = this.person("human", stranger(this.r)); p.still = true; p.pos.copy(at); p.pos.y = this.s.floor(at.x, at.z, at.y + 1); p.home = p.pos.clone(); p.yaw = Math.atan2(look.x - at.x, look.z - at.z); this.sync(p); return p; }
  /** A car that is yours, right here. */
  give(look: CarLook, color: string, at: THREE.Vector3, yaw: number, trim?: Trim) { const c = this.car(look, color, "yours", trim); c.pos.copy(at); c.yaw = yaw; c.root.position.copy(at); c.root.rotation.y = yaw; return c; }
  /** Your car finds you: it starts on a street near by and drives to where you are. */
  summon(x: Car, me: THREE.Vector3) { x.vel.set(0, 0, 0); x.way = null; x.loose = false; const far = Math.hypot(x.pos.x - me.x, x.pos.z - me.z) > 230 || !this.s.map?.nearest(x.pos.x, x.pos.z, (e) => e.kind < 7, 14); if (far && !this.again(x, me, 60, 130, me)) return false; x.come = true; x.fire = 0; x.best = 999; return true; }
  leave() { this.crowd?.stop(); }
  /** A car that stands in a base. */
  stand(look: CarLook, color: string, at: THREE.Vector3, yaw: number) { const c = this.car(look, color, "parked"); c.pos.copy(at); c.yaw = yaw; c.base = true; c.rad = 2.4; c.tall = 2.4; return c; }
  /** Somebody who walks a round in a base. */
  guard(at: THREE.Vector3[], h: Hold) { const p = this.person("human", AGENT, true); p.pos.copy(at[0]); p.post = { at, i: 1, wait: 1, sure: 0, h }; return p; }
  things(): Thing[] { return [...this.cars, ...this.people, ...this.cows].filter((x) => !x.gone && !(x.kind === "person" && x.member)); }
  remove(x: Thing) { x.gone = true; this.rules?.coming.delete(x); this.s.scene.remove(x.root); }
  /** Knocks everything near a point away from it. */
  blast(at: THREE.Vector3, rad: number, power: number, c: Ctx, skip?: Thing | null) {
    let hit = 0;
    for (const x of this.things()) {
      if (x === skip || x.held || (x.kind === "car" && x.role === "yours")) continue; const d = V(x.pos.x - at.x, 0, x.pos.z - at.z), l = Math.hypot(d.x, x.pos.y + 0.6 - at.y, d.z); if (l > rad + x.rad) continue;
      if (x.kind === "person" && x.post) { x.post.sure = 1; c.breach?.(x.post.h); }
      const f = power * (1 - (l / (rad + x.rad)) * 0.6) * (x.kind === "car" && x.look === "tank" ? 0.25 : 1) * (x.kind === "car" ? 0.62 : 1); d.y = 0; if (d.lengthSq() < 0.01) d.set(this.r() - 0.5, 0, this.r() - 0.5); d.normalize();
      this.fling(x, d.multiplyScalar(f).setY(f * 0.62)); hit++;
      if (x.kind !== "cow") c.noticed(x.kind === "person" && x.agent ? 0.35 : 0.45, x.kind === "person" && !x.agent ? x : null);
    }
    for (const h of this.helis) if (!h.falling && h.pos.distanceTo(at) < rad + 4) { if (--h.hp <= 0) { h.falling = true; c.noticed(0.6); } hit++; }
    return hit;
  }
  fling(x: Thing, v: THREE.Vector3) { if (x.kind === "person" && x.member) return; x.loose = true; x.held = false; x.vel.copy(v); x.spin.set((this.r() - 0.5) * v.length() * 0.35, (this.r() - 0.5) * 3, (this.r() - 0.5) * v.length() * 0.35); if (x.kind === "person") { if (x.down <= 0) this.onDown(x); x.down = 2.4 + this.r(); } if (x.kind === "car" && x.role === "traffic") x.role = "parked"; }
  shoot(from: THREE.Vector3, dir: THREE.Vector3, yours: boolean, color: string, hit?: Hit) { const g = new THREE.Group(); g.add(glow(color, yours ? 2.6 + (hit ? hit.wide * 0.3 : 0) : 1.7), glow("#ffffff", yours ? 0.9 : 0.6)); g.position.copy(from); this.s.scene.add(g); this.bolts.push({ m: g, v: dir.clone().multiplyScalar(yours ? 115 : 62), life: 1.9, yours, hit }); }

  /** Everything moves one step. `dt` is slowed when time is. */
  step(dt: number, c: Ctx) {
    this.t += dt; const s = this.s, me = c.me, wantCars = s.city ? Math.min(5, Math.ceil(c.heat)) : 0, wantHeli = s.city ? (c.heat > 4.2 ? 3 : c.heat > 3.2 ? 2 : c.heat > 1.9 ? 1 : 0) : 0; this.seen = 0; this.scan = null; this.hot = c.heat; if (this.rules) this.rules.t = this.t;
    const agents = this.cars.filter((x) => x.role === "agent" && !x.gone); this.spawnT -= dt;
    if (agents.length < wantCars && this.spawnT <= 0) { this.spawnT = 2.2; this.sendCar(me); }
    if (this.helis.length < wantHeli && this.spawnT <= 1) { this.spawnT = 3; const a = this.r() * 6.28, ship = this.helis.some((h) => !h.ship && !h.falling), mesh = (ship ? makePatrol : makeHeli)(this.m); s.scene.add(mesh.root); this.helis.push({ mesh, pos: V(me.x + Math.cos(a) * 230, me.y + 70, me.z + Math.sin(a) * 230), vel: V(), yaw: 0, fire: 2, hp: ship ? 5 : 3, falling: false, ship, scan: 2.5 }); }
    if (this.s.map && !this.calm_) this.patrol(me, c.heat); if (c.heat <= 0) this.known = null; else if (this.known === null) this.tip(me, c);
    for (const x of this.cars) if (!x.gone) this.moveCar(x, dt, c);
    this.red = c.mode === "car" && c.car ? this.lawFor(c.car) : null; this.over = []; for (const p of this.people) if (!p.gone) this.movePerson(p, dt, c); this.outing(c);
    this.stroll(dt, c); for (const w of this.cows) if (!w.gone) this.moveCow(w, dt, c);
    this.moveHelis(dt, c); this.moveBolts(dt, c); this.bump(c);
    for (const x of this.cars) if (x.gone || !x.way || x.loose || x.held || x.role === "parked" || (x.role === "yours" && x !== c.car)) this.rules?.coming.delete(x); this.cars = this.cars.filter((x) => !x.gone); this.people = this.people.filter((x) => { if (x.gone) { x.fig.free(); x.tag?.removeFromParent(); } return !x.gone; }); this.cows = this.cows.filter((x) => !x.gone);
  }
  private sendCar(me: THREE.Vector3) {
    const fast = this.hot > 2.4 && !this.cars.some((q) => q.look === "pursuit" && q.role === "agent" && !q.gone), x = this.car(fast ? "pursuit" : "agent", "#dfe5ec", "agent");
    if (this.again(x, me, 85, 220, me)) return;
    { let a = 0; for (let i = 0; i < 14; i++) { a = this.r() * 6.28; const px = me.x + Math.cos(a) * 120, pz = me.z + Math.sin(a) * 120; if (Math.hypot(px, pz) < EDGE && this.s.height(px, pz) > -1 && this.s.height(px, pz) < 30) break; } x.pos.set(me.x + Math.cos(a) * 120, 0, me.z + Math.sin(a) * 120); x.pos.y = Math.max(0, this.s.height(x.pos.x, x.pos.z)); x.yaw = Math.atan2(me.x - x.pos.x, me.z - x.pos.z); }
  }
  private free(x: Thing, dt: number, c: Ctx) { // thrown, dropped or falling
    x.vel.y -= this.s.world.gravity * dt; x.pos.addScaledVector(x.vel, dt); const hit = this.s.push(x.pos, x.rad * 0.7, x.tall); if (hit) { x.vel.x *= -0.35; x.vel.z *= -0.35; }
    const f = this.s.floor(x.pos.x, x.pos.z, x.pos.y + 0.4); x.root.rotation.x += x.spin.x * dt; x.root.rotation.z += x.spin.z * dt; x.yaw += x.spin.y * dt;
    if (x.pos.y <= f) { x.pos.y = f; if (x.vel.y < -7) { c.sound(x.kind === "cow" ? "moo" : "thud", x.pos); if (x.kind === "car") c.boom(x.pos, 5, "#ffb060"); } x.vel.y = x.vel.y < -4 ? -x.vel.y * 0.32 : 0; x.vel.x *= 0.72; x.vel.z *= 0.72; x.spin.multiplyScalar(0.55); if (x.vel.length() < 1.2) { x.loose = false; x.vel.set(0, 0, 0); x.root.rotation.x = 0; x.root.rotation.z = 0; } }
    if (this.s.liquid && x.pos.y < this.s.liquid.y - 1 || x.pos.y < -300) { c.boom(V(x.pos.x, this.s.liquid?.y ?? 0, x.pos.z), 6, "#bfe8ff"); this.remove(x); }
  }
  private sync(x: Thing) { x.root.position.copy(x.pos); x.root.rotation.y = x.yaw; x.root.rotation.order = "YXZ"; }
  private moveCar(x: Car, dt: number, c: Ctx) {
    if (x.role === "yours") return; // the player drives it
    const far = x.pos.distanceTo(c.me);
    if (x.held) { this.sync(x); return; }
    if (x.loose) { this.free(x, dt, c); this.sync(x); return; }
    if (x.role === "agent") {
      const mine = x.out ? this.people.filter((p) => p.agent && p.home === x.pos).length : 0;
      if ((c.heat <= 0 && far > 60) || far > 420) { this.remove(x); return; }
      const eye = V(x.pos.x, x.pos.y + 1.4, x.pos.z), see = far < 110 && this.eye("car", eye, x.yaw, c), to = this.hunt(this.cars.indexOf(x), c), away = Math.hypot(to.x - x.pos.x, to.z - x.pos.z), direct = away < 48 && !this.s.blocked(eye, V(to.x, to.y + 1.2, to.z)), town = !!x.way || !!this.s.map?.nearest(x.pos.x, x.pos.z, (e) => e.kind < 7, 26); if (see) this.spotted(c);
      if (c.heat <= 0 && town) this.lane(x, dt, 9); else if (to === c.me && (direct || !town)) { const stop = c.mode === "car" ? 0 : 15; this.steer(x, c.me, far > stop ? Math.min(x.look === "pursuit" ? 46 : 33, 13 + far * 0.4 + (c.mode === "car" ? c.meVel.length() * 0.55 : 0)) : 0, dt, 2.7); x.way = null; } else if (away < 9) { x.go = damp(x.go, 0, 3, dt); this.roll(x, dt); } else if (town) this.lane(x, dt, c.quiet > 5 ? 11 : x.look === "pursuit" ? 36 : 26, to); else this.steer(x, to, 12, dt, 2.7);
      if (see && direct && c.mode === "foot" && far < 24 && !x.out && Math.abs(x.go) < 6) { x.out = true; for (const o of [-1, 1]) { const p = this.person("human", AGENT, true); p.pos.set(x.pos.x + Math.cos(x.yaw) * o * 1.9, x.pos.y, x.pos.z - Math.sin(x.yaw) * o * 1.9); p.home = x.pos; } }
      if (x.out && c.mode !== "foot" && mine === 0) x.out = false;
      x.fire -= dt; if (x.fire <= 0 && far < 52 && see && c.heat >= 1 && !x.out) { x.fire = 1.5 + this.r(); this.fire(V(x.pos.x, x.pos.y + 1.5, x.pos.z), c); }
      const on = Math.sin(this.t * 14) > 0; x.mesh.siren?.forEach((q, i) => (q.visible = c.heat > 0 && on === !i));
    } else if (x.come) { x.fire += dt; x.best = Math.min(x.best ?? 999, far); if (far < 11 || (x.best < 34 && far > x.best + 1.5) || x.fire > 90) { x.go = damp(x.go, 0, 4, dt); this.roll(x, dt); if (x.go < 0.6) { x.come = false; x.go = 0; } } else if (this.blockedAhead(x, c)) { x.go = damp(x.go, 0, 5, dt); this.roll(x, dt); } else this.lane(x, dt, 0, c.me);
    } else if (x.role === "traffic") { if (x.patrol && c.heat > 0 && far < 190) { x.role = "agent"; x.patrol = false; } const v = Math.hypot(c.meVel.x, c.meVel.z); if (far > 270 + v * 2) this.again(x, V(c.me.x + c.meVel.x * 2.5, c.me.y, c.me.z + c.meVel.z * 2.5), 130, 250); x.fire = Math.abs(x.go) < 0.6 ? x.fire + dt : 0; if (x.fire > 38 && far > 45) { x.fire = 0; this.again(x, c.me, 120, 250); } if (!this.blockedAhead(x, c)) this.lane(x, dt, 0); else { x.mesh.brake(true); x.go = damp(x.go, 0, 5, dt); this.roll(x, dt); } }
    else { x.go = 0; if (x.curb && far > 190) this.dock(x, c.me, 110); }
    this.sync(x); x.mesh.root.visible = far < 420;
    x.mesh.driven(x.role !== "parked"); if (far < 420) { x.mesh.far(this.tier === "low" ? far + 26 : far); if (far < 60 && x.role !== "parked") x.mesh.feel(dt, x.go, x.yaw); } for (const w of x.mesh.wheels) w.children[0].rotation.x += (x.go * dt) / x.mesh.r;
  }
  /** A car that is long gone comes back round a corner nearby. */
  private again(x: Car, me: THREE.Vector3, min: number, max: number, goal?: THREE.Vector3) {
    const M = this.s.map; if (!M) return false; const main = this.r() < 0.72;
    for (let i = 0; i < 6; i++) { const q = this.q, o = M.spot(this.r, me, min, max, (e) => e.kind < 7 && e.len > 14 && (!main || i > 3 || e.kind < 5), q); if (!o) continue; const e = o.e!, back = !e.oneway && (goal ? Math.hypot(M.nx[e.a] - goal.x, M.nz[e.a] - goal.z) < Math.hypot(M.nx[e.b] - goal.x, M.nz[e.b] - goal.z) : this.r() < 0.5), pick = this.r(); M.point(e, clamp(o.s!, 5, e.len - 5), M.lane(e, back, pick), q); if (this.cars.some((c) => c !== x && Math.hypot(c.pos.x - q.x, c.pos.z - q.z) < 9)) continue; x.way = { e: e.i, back, pick, next: -1 }; x.pos.set(q.x, q.y, q.z); x.yaw = Math.atan2(back ? -q.dx : q.dx, back ? -q.dz : q.dz); x.go = 8; x.stuck = 0; x.vel.set(0, 0, 0); return true; }
    return false;
  }
  /** Parks a car at a kerb. */
  private dock(x: Car, me: THREE.Vector3, min: number) {
    const M = this.s.map!; for (let i = 0; i < 5; i++) { const q = this.q, o = M.spot(this.r, me, min, 170, (e) => e.kind > 3 && e.kind < 7 && !e.link && !e.high && e.len > 40, q); if (!o) continue; const e = o.e!, side = this.r() < 0.5 ? 1 : -1; M.point(e, clamp(o.s!, 16, e.len - 16), side * (e.w / 2 - 1.05), q); if (this.cars.some((c) => c !== x && Math.hypot(c.pos.x - q.x, c.pos.z - q.z) < 7)) continue; x.pos.set(q.x, q.y, q.z); x.yaw = Math.atan2(q.dx * side, q.dz * side); return true; } return false;
  }
  private blockedAhead(x: Car, c: Ctx) { const fx = Math.sin(x.yaw), fz = Math.cos(x.yaw), look = 5 + Math.abs(x.go) * 0.75, test = (p: THREE.Vector3, w: number) => { const dx = p.x - x.pos.x, dz = p.z - x.pos.z, a = dx * fx + dz * fz, b = Math.abs(dx * fz - dz * fx); return a > 0.5 && a < look && b < w && Math.abs(p.y - x.pos.y) < 2.5; };
    if (test(c.me, 1.7) && c.mode !== "ship") return true; for (const o of this.cars) if (o !== x && !o.loose && test(o.pos, 1.9) && (Math.cos(o.yaw - x.yaw) > -0.5 || Math.abs(o.go) < 0.5)) { x.stuck += 0.016; if (x.stuck > 4) { x.stuck = 0; return false; } return true; } for (const p of this.people) if (test(p.pos, 1.5)) return true; for (const p of this.over) if (test(p, 1.6)) return true; x.stuck = Math.max(0, x.stuck - 0.03); return false; }
  /** Follow the right-hand lane to the next crossing, wait for the light, and choose the next street there. */
  private lane(x: Car, dt: number, speed: number, goal?: THREE.Vector3) {
    const M = this.s.map!; let w = x.way;
    if (!w) { const e = M.nearest(x.pos.x, x.pos.z, (e) => e.kind < 7, 40); if (!e) { x.go = damp(x.go, 0, 3, dt); this.roll(x, dt); return; } const o = M.on(e, x.pos.x, x.pos.z), q = M.point(e, o.s, 0, this.q), ahead = goal ? (goal.x - x.pos.x) * q.dx + (goal.z - x.pos.z) * q.dz : Math.sin(x.yaw) * q.dx + Math.cos(x.yaw) * q.dz; w = x.way = { e: e.i, back: !e.oneway && ahead < 0, pick: this.r(), next: -1 }; }
    let e = M.edges[w.e], o = M.on(e, x.pos.x, x.pos.z), left = w.back ? o.s : e.len - o.s; const node = () => (w!.back ? e.a : e.b);
    if (w.next < 0) w.next = this.exit(node(), w.e, goal);
    if (left < 3.5 + Math.min(4, Math.abs(x.go) * 0.25) || o.d > 45) { const n = node(); if (o.d > 45) { x.way = null; return; } w.back = M.edges[w.next].a !== n || (M.edges[w.next].a === M.edges[w.next].b && this.r() < 0.5); w.e = w.next; w.next = -1; e = M.edges[w.e]; o = M.on(e, x.pos.x, x.pos.z); left = w.back ? o.s : e.len - o.s; w.next = this.exit(node(), w.e, goal); }
    const ahead = 6.5 + Math.abs(x.go) * 0.5, q = this.q; let want = speed || PACE[e.kind]; const n = M.edges[w.next], nb = n.a !== node();
    if (!speed) { const N = node(), d = toLine(e, N, left), me = { id: x, node: N, e: e.i, d, v: Math.abs(x.go), left: this.leftward(e, w.back, n, nb) }; this.rules!.coming.set(x, me); if (d < 30 && this.rules!.stop(me)) want = d < 0.8 ? 0 : Math.min(want, d * 0.62); } else this.rules!.coming.delete(x);
    if (left < ahead) { M.point(n, nb ? n.len - (ahead - left) : ahead - left, M.lane(n, nb, w.pick), q); } else M.point(e, o.s + (w.back ? -ahead : ahead), M.lane(e, w.back, w.pick), q); const tx = q.x, tz = q.z;
    if (left < 26 && want > 7) { M.point(e, w.back ? 0 : e.len, 0, q); const s = w.back ? -1 : 1, ax = q.dx * s, az = q.dz * s; M.point(n, nb ? n.len : 0, 0, q); const k = ax * q.dx * (nb ? -1 : 1) + az * q.dz * (nb ? -1 : 1); if (k < 0.8) want = lerp(want, 6.5, clamp((0.8 - k) * 1.6, 0, 1)); }
    this.steer(x, V(tx, 0, tz), want, dt, 3.6);
  }
  /** Your own car on its way to a crossing: metres to the line where the law stops it, or null. `ran` is set in the moment you drive over a red light. */
  red: number | null = null; ran = false; private calm_ = false; /** When a scan found you behind a wall. */ found = -99; private was: { node: number; d: number; red: boolean } | null = null;
  private lawFor(x: Car): number | null {
    const M = this.s.map, old = this.was; this.ran = false; this.was = null; if (!M || !this.rules) return null; const e = M.nearest(x.pos.x, x.pos.z, (q) => q.kind < 7, 14); if (!e) { this.rules.coming.delete(x); return null; } const o = M.on(e, x.pos.x, x.pos.z), q = M.point(e, o.s, 0, this.q), v = x.vel.x * q.dx + x.vel.z * q.dz, back = Math.abs(v) < 0.5 ? Math.sin(x.yaw) * q.dx + Math.cos(x.yaw) * q.dz < 0 : v < 0, node = back ? e.a : e.b;
    if (Math.abs(o.y - x.pos.y) > 3) return null; const me = { id: x, node, e: e.i, d: toLine(e, node, back ? o.s : e.len - o.s), v: Math.abs(v), left: false }; this.rules.coming.set(x, me); const red = M.light(node, e.i, this.t) === 2, l = M.light(node, e.i, this.t - 1.5) === 2; if (old && old.node === node && old.red && old.d > -3 && me.d <= -3 && red && l && me.v > 4) this.ran = true; this.was = { node, d: me.d, red }; return me.d < 34 && this.rules.stop(me) ? me.d : null;
  }
  /** Does a car that leaves one street for another turn left there? */
  private leftward(e: Edge, back: boolean, n: Edge, nb: boolean) { const M = this.s.map!, q = this.q; M.point(e, back ? 0 : e.len, 0, q); const s = back ? -1 : 1, ax = q.dx * s, az = q.dz * s; M.point(n, nb ? n.len : 0, 0, q); const k = nb ? -1 : 1; return ax * q.dz * k - az * q.dx * k < -0.5; }
  private steer(x: Car, to: THREE.Vector3, speed: number, dt: number, rate: number) {
    let want = Math.atan2(to.x - x.pos.x, to.z - x.pos.z), d = Math.atan2(Math.sin(want - x.yaw), Math.cos(want - x.yaw));
    if (x.stuck > 1.2 && x.role === "agent") { x.go = damp(x.go, -9, 4, dt); x.yaw -= clamp(d, -1, 1) * dt * 1.4; x.stuck += dt; if (x.stuck > 2.4) x.stuck = 0; } else { want = clamp(d, -1, 1); x.yaw += want * rate * dt * clamp(Math.abs(x.go) / 7, 0.15, 1); const v = speed * (1 - Math.min(0.62, Math.abs(d) * 0.55)); x.mesh.brake(v < Math.abs(x.go) - 1.2 || v < 0.1); x.go = damp(x.go, v, v < x.go ? 3.2 : 1.5, dt); d = 0; }
    this.roll(x, dt, speed);
  }
  private roll(x: Car, dt: number, want = 0) {
    const fx = Math.sin(x.yaw), fz = Math.cos(x.yaw); x.pos.x += fx * x.go * dt; x.pos.z += fz * x.go * dt;
    const p = V(x.pos.x + fx * 1.4, x.pos.y, x.pos.z + fz * 1.4), q = p.clone(); if (this.s.push(p, 1.05, 1.4)) { x.pos.x += p.x - q.x; x.pos.z += p.z - q.z; x.go *= 0.8; if (want > 4 && Math.abs(x.go) < 4) x.stuck += dt * 2; } this.s.push(x.pos, 1.1, 1.4);
    if (Math.abs(x.go) < 1 && want > 5) x.stuck += dt;
    this.ground(x, dt);
  }
  /** Sits a car on the ground: falls, lands and tilts with the hill. */
  ground(x: Car, dt: number) {
    const s = this.s, fx = Math.sin(x.yaw), fz = Math.cos(x.yaw), y = x.pos.y + 0.5, f = s.floor(x.pos.x, x.pos.z, y), a = s.floor(x.pos.x + fx * 1.5, x.pos.z + fz * 1.5, y), b = s.floor(x.pos.x - fx * 1.5, x.pos.z - fz * 1.5, y), l = s.floor(x.pos.x + fz * 0.9, x.pos.z - fx * 0.9, y), r = s.floor(x.pos.x - fz * 0.9, x.pos.z + fx * 0.9, y), g = Math.max(f, (a + b) / 2);
    if (x.pos.y > g + 0.12) { x.vel.y -= s.world.gravity * dt; x.pos.y += x.vel.y * dt; x.airborne = true; if (x.pos.y <= g) { x.pos.y = g; x.vel.y = 0; x.airborne = false; } } else { const up = (g - x.pos.y) / Math.max(dt, 0.001); x.vel.y = clamp(up, -4, 14) * 0.55; x.pos.y = g; x.airborne = false; }
    const pi = x.airborne ? 0 : clamp(Math.atan2(b - a, 3), -0.7, 0.7), ro = x.airborne ? 0 : clamp(Math.atan2(l - r, 1.8), -0.6, 0.6); x.root.rotation.x = damp(x.root.rotation.x, pi, 9, dt); x.root.rotation.z = damp(x.root.rotation.z, ro, 9, dt);
  }
  private movePerson(p: Person, dt: number, c: Ctx) {
    const far = p.pos.distanceTo(c.me);
    if (p.held) { p.fig.pose(dt, { speed: 0, air: true, held: true }); this.sync(p); return; }
    if (p.loose) { this.free(p, dt, c); p.fig.pose(dt, { speed: 0, air: true, held: true }); if (!p.gone) this.sync(p); return; }
    if (p.down > 0) { p.down -= dt; p.fear = 5; p.fig.pose(dt, { speed: 0, air: false, down: p.down > 0.5 }); this.sync(p); return; }
    if (p.act && (p.act.t += dt) > 3) p.act = null; let v = 0; const go = (tx: number, tz: number, sp: number, k = 8) => { p.yaw = turn(p.yaw, Math.atan2(tx - p.pos.x, tz - p.pos.z), k, dt); v = sp; };
    if (p.post) { v = this.onGuard(p, p.post, far, dt, c); if (v < 0) return; } else if (p.agent) {
      if (far > 130 || (c.heat <= 0 && far > 45)) { this.remove(p); return; }
      const eye = V(p.pos.x, p.pos.y + 1.6, p.pos.z), see = far < 90 && this.eye("officer", eye, p.yaw, c), to = this.hunt(this.people.indexOf(p) + 9, c), away = Math.hypot(to.x - p.pos.x, to.z - p.pos.z); if (see) this.spotted(c);
      if (c.heat > 0) { if (to === c.me ? far > 13 || !see : away > 3) go(to.x, to.z, c.quiet > 5 ? 3.2 : 7.8); else p.yaw = to === c.me ? turn(p.yaw, Math.atan2(c.me.x - p.pos.x, c.me.z - p.pos.z), 9, dt) : p.yaw + Math.sin(this.t * 1.1 + away) * dt * 1.6; p.fire -= dt; if (see && far < 34 && p.fire <= 0) { p.fire = 1.3 + this.r() * 0.9; this.fire(V(p.pos.x + Math.sin(p.yaw) * 0.6, p.pos.y + 1.35, p.pos.z + Math.cos(p.yaw) * 0.6), c); } } else if (Math.hypot(p.aim.x - p.pos.x, p.aim.z - p.pos.z) > 2 && this.s.city) go(p.aim.x, p.aim.z, 1.4);
    } else if (p.stop && p.fear <= 0 && !p.walk?.over) { const q = p.stop, d = Math.hypot(q.at.x - p.pos.x, q.at.z - p.pos.z); q.t -= dt; if (q.near && d > q.near) go(q.at.x, q.at.z, 1.5, 6); else if (d > 0.3) p.yaw = turn(p.yaw, Math.atan2(q.at.x - p.pos.x, q.at.z - p.pos.z), 6, dt); if (q.t <= 0) p.stop = undefined;
    } else if (p.still) { if (far < 14) p.yaw = turn(p.yaw, Math.atan2(c.me.x - p.pos.x, c.me.z - p.pos.z), 4, dt); if (p.fear > 0) { p.fear -= dt; go(p.pos.x * 2 - c.me.x, p.pos.z * 2 - c.me.z, 7); } else if (p.home && Math.hypot(p.home.x - p.pos.x, p.home.z - p.pos.z) > 2) go(p.home.x, p.home.z, 2); }
    else {
      if (far > 175) { if (!this.place(p, c.me, 60, 150)) p.fig.root.visible = false; return; }
      const scary = c.calm ? false : c.mode === "car" ? c.meVel.length() > 13 && far < 13 : c.mode === "ship" ? far < 26 : c.heat > 1.5 && far < 14; if (scary) p.fear = Math.max(p.fear, 3);
      if (p.fear > 0) { p.fear -= dt; go(p.pos.x * 2 - c.me.x, p.pos.z * 2 - c.me.z, 7.5); if (p.fear <= 0) this.rejoin(p); }
      else if (this.kerb(p.walk, p.pos, dt)) go(p.aim.x, p.aim.z, 0, 4); else { if (Math.hypot(p.aim.x - p.pos.x, p.aim.z - p.pos.z) < 1.4) this.corner(p); go(p.aim.x, p.aim.z, (p.walk?.over ? Math.max(1.55, p.pace) : p.pace) * (this.s.wet > 0.4 ? 1.35 : 1), 5); }
    }
    if (v) { p.pos.x += Math.sin(p.yaw) * v * dt; p.pos.z += Math.cos(p.yaw) * v * dt; if (this.s.push(p.pos, p.rad, p.tall) && !p.agent && !p.still && p.fear <= 0 && !p.walk?.over && p.walk?.wait === undefined && this.r() < dt * 2) this.corner(p); }
    p.going = v; const f = this.s.floor(p.pos.x, p.pos.z, p.pos.y); p.pos.y = f < p.pos.y - 0.6 ? Math.max(f, p.pos.y - 12 * dt) : f;
    p.fig.root.visible = far < (this.tier === "low" && this.crowd ? 80 : 150) && (!c.eye || Math.hypot(p.pos.x - c.eye.x, p.pos.z - c.eye.z, (p.pos.y + 1.4 - c.eye.y) * 0.7) > 1); p.nap = (p.nap ?? 0) + dt; if (far < 60 || (far < 150 && p.nap > (far < 95 ? 0.03 : 0.07))) { p.fig.pose(Math.min(p.nap, 0.12), { speed: v, air: false, reach: p.agent && c.heat > 0 && far < 34 && c.quiet < 1, act: p.act }); p.nap = 0; } this.sync(p);
  }
  /** A guard: walks a round, looks, and comes after whoever should not be there. Returns how fast, or less than zero to rest. */
  private onGuard(p: Person, q: NonNullable<Person["post"]>, far: number, dt: number, c: Ctx): number {
    if (far > 190) { p.fig.root.visible = false; return -1; } const h = q.h, eye = V(p.pos.x, p.pos.y + 1.6, p.pos.z), near = (m: number) => Math.abs(c.me.x - h.x) < h.hx + m && Math.abs(c.me.z - h.z) < h.hz + m, see = near(c.heat > 0 ? 24 : 0) && far < 70 && c.me.y < h.y + 40 && this.eye("officer", eye, p.yaw, c);
    if (c.heat <= 0) { q.sure = Math.max(0, q.sure + (see ? dt * (far < 11 ? 2.6 : far < 24 ? 1.1 : 0.55) : -dt * 0.3)); if (see) { p.yaw = turn(p.yaw, Math.atan2(c.me.x - p.pos.x, c.me.z - p.pos.z), 4, dt); if (q.sure >= 1) { this.spotted(c); c.breach?.(h); } return 0; } } else if (see) this.spotted(c);
    const go = (x: number, z: number, sp: number) => { p.yaw = turn(p.yaw, Math.atan2(x - p.pos.x, z - p.pos.z), 7, dt); return sp; };
    if (c.heat > 0 && near(24)) { const to = this.hunt(this.people.indexOf(p) + 9, c), away = Math.hypot(to.x - p.pos.x, to.z - p.pos.z); p.fire -= dt; if (see && far < 36 && p.fire <= 0) { p.fire = 1.5 + this.r() * 1.1; this.fire(V(p.pos.x + Math.sin(p.yaw) * 0.6, p.pos.y + 1.35, p.pos.z + Math.cos(p.yaw) * 0.6), c); } if (to === c.me ? far > 12 || !see : away > 3) return go(to.x, to.z, c.quiet > 5 ? 2.8 : 6.2); go(to.x, to.z, 0); return 0; }
    if (q.wait > 0) { q.wait -= dt; p.yaw += Math.sin(this.t * 0.9 + q.i) * dt * 0.5; return 0; } const t = q.at[q.i % q.at.length]; if (Math.hypot(t.x - p.pos.x, t.z - p.pos.z) < 1.2) { q.i++; q.wait = 1.5 + this.r() * 3; return 0; } return go(t.x, t.z, 1.35);
  }
  private moveCow(w: Cow, dt: number, c: Ctx) {
    if (w.held) { this.sync(w); return; } if (w.loose) { this.free(w, dt, c); if (!w.gone) this.sync(w); return; }
    w.turnT -= dt; if (w.turnT < 0) { w.turnT = 3 + this.r() * 6; w.spin.y = this.r() < 0.5 ? 0 : (this.r() - 0.5) * 0.9; w.vel.x = this.r() < 0.5 ? 0.7 : 0; } w.yaw += w.spin.y * dt; const v = w.vel.x; w.pos.x += Math.sin(w.yaw) * v * dt; w.pos.z += Math.cos(w.yaw) * v * dt; const h = this.s.cows[0]; if (h && Math.hypot(w.pos.x - h.x, w.pos.z - h.z) > 60) w.yaw = Math.atan2(h.x - w.pos.x, h.z - w.pos.z);
    this.s.push(w.pos, 0.9, 1.6); w.pos.y = this.s.floor(w.pos.x, w.pos.z, w.pos.y + 0.5); w.root.children[0].position.y = v ? Math.abs(Math.sin(this.t * 4 + w.yaw)) * 0.05 : 0; this.sync(w);
  }
  private fire(from: THREE.Vector3, c: Ctx) { const d = from.distanceTo(c.me), to = V(c.me.x + c.meVel.x * (d / 62) * 0.8, c.me.y + (c.mode === "foot" ? 1 : 0.8), c.me.z + c.meVel.z * (d / 62) * 0.8), sp = 0.035 + d * 0.0006; to.sub(from).normalize(); to.x += (this.r() - 0.5) * 2 * sp; to.y += (this.r() - 0.5) * sp; to.z += (this.r() - 0.5) * 2 * sp; this.shoot(from, to.normalize(), false, "#ff3a4a"); c.sound("zap", from); }
  private moveHelis(dt: number, c: Ctx) {
    for (const h of this.helis) {
      const far = h.pos.distanceTo(c.me);
      if (h.falling) { h.vel.y -= 14 * dt; h.yaw += dt * 5; h.pos.addScaledVector(h.vel, dt); const f = this.s.floor(h.pos.x, h.pos.z, h.pos.y); if (h.pos.y < f + 1) { c.boom(h.pos.clone(), 16, "#ff9a4a"); c.sound("hit", h.pos); h.hp = -9; } }
      else {
        const leave = c.heat <= 0, a = this.t * 0.35 + this.helis.indexOf(h) * 3, aim = this.hunt(this.helis.indexOf(h) + 20, c), to = leave ? V(h.pos.x * 1.5, 320, h.pos.z * 1.5 + 300) : V(aim.x + Math.cos(a) * (h.ship ? 46 : 34), aim.y + (c.mode === "ship" ? 9 : h.ship ? 36 : 27), aim.z + Math.sin(a) * (h.ship ? 46 : 34)); to.y = Math.max(to.y, this.s.floor(h.pos.x, h.pos.z, 999) + 12);
        to.sub(h.pos); const sp = Math.min(h.ship ? (c.mode === "ship" ? 84 : 48) : c.mode === "ship" ? 52 : 36, to.length() * 0.8); to.normalize().multiplyScalar(sp); h.vel.x = damp(h.vel.x, to.x, 1.4, dt); h.vel.y = damp(h.vel.y, to.y, 1.8, dt); h.vel.z = damp(h.vel.z, to.z, 1.4, dt); h.pos.addScaledVector(h.vel, dt); h.yaw = turn(h.yaw, Math.atan2(aim.x - h.pos.x, aim.z - h.pos.z), 2.4, dt);
        if (!leave && far < 170) { const see = this.eye("heli", h.pos, h.yaw, c); if (see) { this.spotted(c); h.fire -= dt; if (h.fire <= 0 && far < 80) { h.fire = h.fire < -0.2 ? 1.6 : 0.28; if (this.r() < 0.3) h.fire = 1.9; this.fire(V(h.pos.x + Math.sin(h.yaw) * 2, h.pos.y - 0.9, h.pos.z + Math.cos(h.yaw) * 2), c); } } }
        if (h.ship && !leave) { h.scan -= dt; if (h.scan < SCAN.sweep) { const k = clamp(1 - h.scan / SCAN.sweep, 0, 1), d = Math.hypot(c.me.x - h.pos.x, c.me.z - h.pos.z); this.scan = { at: h.pos, k }; if (d < SCAN.reach * k && d > SCAN.reach * k - 16 && !c.hidden && !this.seen) { this.spotted(c); this.found = this.t; } } if (h.scan <= 0) { h.scan = SCAN.every; this.scan = null; } }
        h.aim = aim; if (leave && (far > 330 || h.pos.y > 260)) h.hp = -9; if (far > 600) h.hp = -9;
      }
      h.mesh.root.position.copy(h.pos); h.mesh.root.rotation.set(h.falling ? 0.5 : h.ship ? 0.06 : 0.16, h.yaw, 0, "YXZ"); { const on = Math.sin(this.t * 13 + (h.ship ? 2 : 0)) > 0; h.mesh.lamps.forEach((l, i) => (l.visible = c.heat > 0 && on === !i)); } h.mesh.tick?.(this.t, clamp(h.vel.length() / 40, 0.25, 1)); h.mesh.rotor.rotation.y += dt * 38; h.mesh.tailRotor.rotation.x += dt * 44; if (h.aim) h.mesh.light.rotation.x = clamp(-Math.atan2(Math.hypot(h.aim!.x - h.pos.x, h.aim!.z - h.pos.z), h.pos.y - h.aim!.y) - (h.ship ? 0.06 : 0.16), -1.5, 0.4);
    }
    this.helis = this.helis.filter((h) => { if (h.hp <= -9) this.s.scene.remove(h.mesh.root); return h.hp > -9; });
  }
  private lands(p: THREE.Vector3, h: Hit | undefined, wide: number, push: number, c: Ctx) { this.blast(p, h?.wide ?? wide, h?.push ?? push, c); if (h?.still) for (const q of this.people) if (!q.member && q.pos.distanceTo(p) < h.wide + 1) { q.loose = false; q.vel.set(0, 0, 0); q.down = h.still; } }
  private moveBolts(dt: number, c: Ctx) {
    for (const b of this.bolts) {
      const n = Math.max(1, Math.ceil((b.v.length() * dt) / 1.2)); b.life -= dt;
      for (let i = 0; i < n && b.life > 0; i++) {
        const p = b.m.position; p.addScaledVector(b.v, dt / n);
        if (!b.yours) { const r = c.mode === "ship" ? 3.4 : c.mode === "car" ? 2 : 0.75, y = c.me.y + (c.mode === "foot" ? 0.9 : 0.8); if (Math.hypot(p.x - c.me.x, p.y - y, p.z - c.me.z) < r) { b.life = 0; c.hurt(c.mode === "foot" ? 9 : 5); c.boom(p.clone(), 2.4, "#ff4a5a"); } }
        else { let hit = false; for (const x of this.things()) if (!(x.kind === "car" && x.role === "yours") && !x.held && Math.hypot(p.x - x.pos.x, p.z - x.pos.z) < x.rad + 0.5 && p.y > x.pos.y - 0.3 && p.y < x.pos.y + x.tall + 0.5) { hit = true; break; } if (!hit) for (const h of this.helis) if (h.pos.distanceTo(p) < h.mesh.size * 0.65) hit = true; if (hit) { b.life = 0; this.lands(p.clone().add(V(0, -0.5, 0)), b.hit, 3.2, 15, c); c.boom(p.clone(), b.hit ? b.hit.wide * 1.7 : 6, "#b8f0ff"); c.sound("hit", p); } }
        if (b.life > 0 && this.s.blocked(V(p.x - b.v.x * 0.012, p.y - b.v.y * 0.012, p.z - b.v.z * 0.012), p.clone().addScaledVector(b.v, 0.004))) { b.life = 0; if (b.yours) this.lands(p.clone(), b.hit, 2.4, 11, c); c.boom(p.clone(), b.yours ? 4 : 1.6, b.yours ? "#b8f0ff" : "#ff4a5a"); }
      }
    }
    this.bolts = this.bolts.filter((b) => { if (b.life <= 0) this.s.scene.remove(b.m); return b.life > 0; });
  }
  /** Cars push cars, and people jump aside or get knocked over. */
  private bump(c: Ctx) {
    const cs = this.cars.filter((x) => !x.gone && !x.held);
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) { const a = cs[i], b = cs[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz); if (d > 3.5 || d < 0.01 || Math.abs(a.pos.y - b.pos.y) > 1.6) continue; const nx = dx / d, nz = dz / d, o = (3.5 - d) / 2; const mine = a.role === "yours" ? a : b.role === "yours" ? b : null; a.pos.x -= nx * o; a.pos.z -= nz * o; b.pos.x += nx * o; b.pos.z += nz * o;
      if (mine) { const other = mine === a ? b : a, s = mine === a ? 1 : -1, hit = (mine.vel.x * nx + mine.vel.z * nz) * s; if (hit > 9 && !other.loose) { this.fling(other, V(nx * s * hit * 0.62, hit * 0.16, nz * s * hit * 0.62)); mine.vel.x *= 0.62; mine.vel.z *= 0.62; c.boom(V(a.pos.x + (dx / 2), a.pos.y + 0.8, a.pos.z + dz / 2), 4, "#ffd08a"); c.sound("hit", mine.pos); c.noticed(other.role === "agent" ? 0.3 : 0.35); } else if (hit > 0) { mine.vel.x -= nx * s * hit * 0.5; mine.vel.z -= nz * s * hit * 0.5; } } else { a.go *= 0.9; b.go *= 0.9; } }
    for (const x of cs) { const v = x.role === "yours" ? Math.hypot(x.vel.x, x.vel.z) : x.loose ? x.vel.length() : 0; if (v < 6) continue; for (const p of [...this.people, ...this.cows]) if (!p.loose && !p.held && !p.gone && Math.hypot(p.pos.x - x.pos.x, p.pos.z - x.pos.z) < 2.1 && Math.abs(p.pos.y - x.pos.y) < 1.8) { this.fling(p, V(x.vel.x * 0.62, 4 + v * 0.16, x.vel.z * 0.62)); c.sound(p.kind === "cow" ? "moo" : "thud", p.pos); if (x.role === "yours") c.noticed(p.kind === "cow" ? 0.1 : 0.7, p.kind === "person" ? p : null); } }
  }
}
/** Sparks and light where something happened. */
export class Sparks {
  private list: { o: THREE.Object3D; v: THREE.Vector3[]; t: number; len: number }[] = [];
  constructor(private scene: THREE.Scene) {}
  at(p: THREE.Vector3, size: number, color: string) {
    const n = Math.round(10 + size * 3), g = new THREE.Group(), pt = points(Array.from({ length: n }, () => V()), [color, "#ffffff"], 0.35 + size * 0.09), gl = glow(color, size * 2.4, 0.9); g.add(pt, gl); g.position.copy(p); this.scene.add(g);
    this.list.push({ o: g, v: Array.from({ length: n }, () => V(Math.random() - 0.5, Math.random() * 0.9 - 0.15, Math.random() - 0.5).normalize().multiplyScalar(size * (0.8 + Math.random() * 2))), t: 0, len: 0.45 + size * 0.04 });
  }
  step(dt: number) {
    for (const s of this.list) { s.t += dt; const k = s.t / s.len, pt = s.o.children[0] as THREE.Points, a = pt.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) { s.v[i].y -= dt * 9; a.setXYZ(i, a.getX(i) + s.v[i].x * dt, a.getY(i) + s.v[i].y * dt, a.getZ(i) + s.v[i].z * dt); } a.needsUpdate = true; (pt.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - k); (s.o.children[1] as THREE.Sprite).material.opacity = Math.max(0, 0.9 * (1 - k * 1.7)); }
    this.list = this.list.filter((s) => { if (s.t < s.len) return true; this.scene.remove(s.o); (s.o.children[0] as THREE.Points).geometry.dispose(); return false; });
  }
}
