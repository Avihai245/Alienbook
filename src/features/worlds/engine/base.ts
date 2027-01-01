// Bases you can break into: the Federation's stores, and the desert base. The walls and what stands inside are built with the
// world; `Raid` runs the break-in: the lock, the guards, what you pick up, and what you get out through the fence.
import * as THREE from "three";
import { armOf, type ArmKey, type LootKey } from "../raids";
import type { Cue } from "./audio";
import { neon } from "./signs";
import type { Life } from "./life";
import { makeShip } from "./craft";
import type { Solid, Surface } from "./surface";
import { Shape, box, cyl, glow, sph, type Mats } from "./util";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), PI = Math.PI;
export type Hold = { name: string; fed: boolean; x: number; z: number; hx: number; hz: number; y: number; racks: { key: ArmKey; at: THREE.Vector3 }[]; lock: { at: THREE.Vector3; shield: THREE.Mesh; solid: Solid } | null; posts: THREE.Vector3[][]; tanks: { at: THREE.Vector3; yaw: number }[]; jet: { at: THREE.Vector3; yaw: number } | null; /** Where the file of this base stands. */ file: THREE.Vector3 };

/** A weapon, pointing forward, about as long as an arm. */
export function makeArm(k: ArmKey, m: Mats): THREE.Group {
  const c = armOf(k).color, g = new THREE.Group(), h = new Shape(), l = new Shape(), d = "#1d2027", s = "#8b929e"; h.add(box(0.05, 0.15, 0.07), d, [0, -0.12, -0.16], 1, [0.3, 0, 0]);
  if (k === "pulse") { h.add(box(0.08, 0.13, 0.5), "#e8ebf0", [0, 0, 0]).add(box(0.085, 0.06, 0.34), d, [0, -0.05, 0.1]).add(cyl(0.022, 0.026, 0.4, 14), s, [0, 0.02, 0.42], 1, [PI / 2, 0, 0]).add(box(0.05, 0.05, 0.16), d, [0, 0.1, -0.04]); l.add(box(0.09, 0.016, 0.3), c, [0, 0.035, 0.02]); }
  else if (k === "frost") { h.add(cyl(0.05, 0.06, 0.34, 20), "#dfe8f0", [0, 0, -0.06], 1, [PI / 2, 0, 0]).add(cyl(0.02, 0.03, 0.8, 14), s, [0, 0, 0.42], 1, [PI / 2, 0, 0]).add(sph(0.07, 20, 14), "#cfefff", [0, 0.09, -0.06]); for (let i = 0; i < 4; i++) l.add(new THREE.TorusGeometry(0.05 - i * 0.006, 0.009, 8, 24), c, [0, 0, 0.24 + i * 0.16]); }
  else if (k === "gravity") { h.add(cyl(0.11, 0.09, 0.4, 24), "#4a4560", [0, 0, 0], 1, [PI / 2, 0, 0]).add(box(0.1, 0.06, 0.5), d, [0, 0.11, -0.02]); for (let i = 0; i < 3; i++) { const a = i * 2.094; h.add(box(0.03, 0.05, 0.5), s, [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.38], 1, [0, 0, a]); } l.add(sph(0.06, 18, 14), c, [0, 0, 0.42]).add(new THREE.TorusGeometry(0.115, 0.01, 8, 30), c, [0, 0, 0.18]); }
  else { h.add(box(0.2, 0.2, 0.5), "#5a5f4a", [0, 0.02, 0]).add(box(0.21, 0.04, 0.4), d, [0, 0.14, -0.02]); for (let i = 0; i < 5; i++) { const a = i * 1.257; h.add(cyl(0.034, 0.034, 0.5, 14), s, [Math.cos(a) * 0.06, 0.02 + Math.sin(a) * 0.06, 0.28], 1, [PI / 2, 0, 0]); l.add(cyl(0.024, 0.024, 0.01, 14), c, [Math.cos(a) * 0.06, 0.02 + Math.sin(a) * 0.06, 0.535], 1, [PI / 2, 0, 0]); } }
  g.add(h.mesh(m.paint), l.mesh(m.glow)); return g;
}
/** A rack with a weapon floating over it. */
const rackOf = (h: Hold, key: ArmKey, x: number, y: number, z: number) => h.racks.push({ key, at: V(x, y, z) });

/** One of the Federation's stores: a wall, a shield in the gate, a yard, and a long hall at the back. */
export function depot(s: Surface, x: number, z: number, no: number, arms: ArmKey[], jet: boolean) {
  const y = s.height(x, z), W = 58, D = 46, sh = new Shape(), li = new Shape(), pa = new Shape(), solid = (a: number, b: number, hx: number, hz: number, y0: number, y1: number, round = false): Solid => { const q = { x: x + a, z: z + b, hx, hz, y0: y + y0, y1: y + y1, round }; s.solid(q); return q; };
  const g = new THREE.Group(); g.position.set(x, y, z); sh.add(box(W * 2 + 4, 3, D * 2 + 4), "#70767f", [0, -1.42, 0]); solid(0, 0, W + 2, D + 2, -3, 0.08);
  const wall = (a: number, b: number, hx: number, hz: number) => { sh.add(box(hx * 2, 5, hz * 2), "#c3c9d2", [a, 2.5, b]).add(box(hx * 2 + 0.3, 0.5, hz * 2 + 0.3), "#3a3f49", [a, 5, b]).add(box(hx * 2 + 0.3, 0.7, hz * 2 + 0.3), "#3a3f49", [a, 0.35, b]); li.add(box(hx > 1 ? hx * 2 : 0.1, 0.09, hz > 1 ? hz * 2 : 0.1), "#5aa8ff", [a + (hx > 1 ? 0 : Math.sign(a) * 0.42), 4.2, b + (hz > 1 ? 0 : Math.sign(b) * 0.42)]); solid(a, b, hx, hz, 0, 5.2); };
  wall(0, -D, W, 0.4); wall(-W, 0, 0.4, D); wall(W, 0, 0.4, D); wall(-W / 2 - 4.5, D, W / 2 - 4.5, 0.4); wall(W / 2 + 4.5, D, W / 2 - 4.5, 0.4);
  for (const e of [-1, 1]) { sh.add(box(1.6, 7.6, 1.6), "#3a3f49", [e * 9.4, 3.8, D]); solid(e * 9.4, D, 0.8, 0.8, 0, 7.6); li.add(box(0.2, 5.6, 0.2), "#5aa8ff", [e * 8.5, 3, D]); } sh.add(box(20.4, 1.1, 1.4), "#3a3f49", [0, 7.4, D]);
  const sg = new THREE.PlaneGeometry(17.2, 6.8), sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, a: { value: 1 } }, vertexShader: "varying vec2 q; void main(){ q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying vec2 q; uniform float t,a; void main(){ vec2 p=vec2(q.x*26.,q.y*10.); p.x+=mod(floor(p.y),2.)*.5; vec2 f=abs(fract(p)-.5); float e=smoothstep(.38,.5,max(f.x,f.y)); float w=pow(.5+.5*sin(q.y*9.-t*3.),6.); gl_FragColor=vec4(vec3(.25,.6,1.)*(.13+e*.5+w*.3),1.)*a; }" }), shield = new THREE.Mesh(sg, sm); shield.position.set(0, 3.4, D); g.add(shield); s.ticks.push((t) => { sm.uniforms.t.value = t; });
  const lock = { at: V(x + 12.4, y + 0.08, z + D + 1.9), shield, solid: solid(0, D, 8.6, 0.3, 0, 6.8) }; pa.add(box(0.7, 1.15, 0.45), "#24262b", [12.4, 0.62, D + 0.8]); li.add(box(0.5, 0.34, 0.04), "#ff3a4a", [12.4, 0.98, D + 1.04]);
  // The hall: three open bays, shelves to the roof, and glass tubes with what they keep.
  const H = { z: -27, hx: 40, hz: 15, h: 12 }; sh.add(box(H.hx * 2, 0.7, H.hz * 2 + 3), "#4a505c", [0, H.h, H.z + 1]).add(box(H.hx * 2, H.h, 0.5), "#aab1bc", [0, H.h / 2, H.z - H.hz]).add(box(H.hx * 2, 3, 0.6), "#3a3f49", [0, H.h - 1.6, H.z + H.hz + 2]); solid(0, H.z + 1, H.hx, H.hz + 1.5, H.h - 0.4, H.h + 0.4); solid(0, H.z - H.hz, H.hx, 0.4, 0, H.h); for (const e of [-1, 1]) { sh.add(box(0.5, H.h, H.hz * 2), "#aab1bc", [e * H.hx, H.h / 2, H.z]); solid(e * H.hx, H.z, 0.4, H.hz, 0, H.h); } for (const a of [-13.4, 13.4]) { sh.add(box(1, H.h, 1), "#3a3f49", [a, H.h / 2, H.z + H.hz + 1]); solid(a, H.z + H.hz + 1, 0.5, 0.5, 0, H.h); }
  for (let i = -3; i <= 3; i++) li.add(box(0.4, 0.08, H.hz * 1.7), "#dbe8ff", [i * 11, H.h - 0.5, H.z]); const cs = ["#5a6a4a", "#8a5a2e", "#41586e", "#6e6a62"]; for (const a of [-35, -29, 29, 35]) for (let r = 0; r < 3; r++) { sh.add(box(3.2, 0.16, 24), "#5a606c", [a, 0.4 + r * 3.1, H.z]); for (let k = 0; k < 6; k++) { const q = 1.4 + ((k * 7 + r * 3 + a * a) % 5) * 0.26; sh.add(box(2.6, q, 2.7), cs[(k + r + Math.abs(a)) % 4], [a, 0.5 + r * 3.1 + q / 2, H.z - 10 + k * 4]); } } for (const a of [-35, -29, 29, 35]) { solid(a, H.z, 1.6, 12, 0, 9); for (const b of [-12, 0, 12]) for (const e of [-1, 1]) sh.add(box(0.14, 9.4, 0.14), "#3a3f49", [a + e * 1.6, 4.7, H.z + b]); }
  if (s.world.key === "moon") { const l = new THREE.PointLight("#dbe8ff", 110, 90, 1.25); l.position.set(0, H.h - 2.4, H.z + 2); g.add(l); }
  const tube = new THREE.MeshStandardMaterial({ color: "#a8ffe0", transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false }); for (let i = 0; i < 6; i++) { const a = -19 + i * 7.6, b = H.z - 11.6; sh.add(cyl(1.3, 1.4, 0.6, 24), "#2a2e37", [a, 0.35, b]).add(cyl(1.35, 1.3, 0.6, 24), "#2a2e37", [a, 4.7, b]); const t = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 3.8, 28, 1, true), tube); t.position.set(a, 2.6, b); g.add(t); li.add(cyl(1, 1, 0.05, 24), "#5affc8", [a, 0.68, b]); solid(a, b, 1.3, 1.3, 0, 5, true);
    if (i % 3 === 0) pa.add(new THREE.SphereGeometry(0.8, 24, 12), "#6a7580", [a, 2.4, b], [1, 0.3, 1]).add(sph(0.36, 18, 12), "#2a3540", [a, 2.6, b]); else if (i % 3 === 1) sh.add(new THREE.IcosahedronGeometry(0.55, 1), "#4affd8", [a, 2.4, b], [0.8, 1.6, 0.8]); else pa.add(new THREE.TorusKnotGeometry(0.42, 0.12, 64, 10), "#c79a4a", [a, 2.5, b]); }
  const hold: Hold = { name: `Federation store ${no}`, fed: true, x, z, hx: W, hz: D, y: y + 0.08, racks: [], lock, posts: [], tanks: [{ at: V(x - 36, y + 0.1, z + 18), yaw: 0.5 }], jet: jet ? { at: V(x + 37, y + 0.1, z + 15), yaw: -2.6 } : null, file: V(x + 23.5, y + 0.08, z - 30) }; arms.forEach((k, i) => rackOf(hold, k, x + (i - (arms.length - 1) / 2) * 11, y + 0.08, z - 24));
  if (jet) { sh.add(cyl(11, 11, 0.1, 48), "#4a505c", [37, 0.1, 15]); const t = new THREE.TorusGeometry(10.2, 0.14, 6, 72); t.rotateX(PI / 2); li.add(t, "#ffb040", [37, 0.16, 15]); }
  // Cover in the yard, and crates outside that somebody forgot to move.
  for (const [a, b, q, c] of [[-16, 18, 2.4, 0], [-10, 22, 1.5, 1], [14, 30, 2.4, 2], [12, 4, 2, 3], [-22, 0, 2.4, 1], [-48, -2, 2.4, 2], [20, 20, 1.5, 0]] as const) { sh.add(box(q * 1.3, q, q), cs[c], [a, q / 2 + 0.1, b]); solid(a, b, q * 0.65, q / 2, 0, q + 0.1); } for (const [b, q] of [[6, 1.2], [3.6, 2.4], [1.2, 3.7]] as const) { sh.add(box(2.4, q, 2.4), cs[1], [-W - 1.8, q / 2, b]); solid(-W - 1.8, b, 1.2, 1.2, -1, q); }
  for (const [a, b] of [[-W + 3, -D + 3], [W - 3, D - 3]]) { sh.add(cyl(0.5, 0.9, 13, 12), "#8b929e", [a, 6.5, b]).add(cyl(2.4, 1.8, 2, 20), "#3a3f49", [a, 13.6, b]); li.add(cyl(2.42, 2.42, 0.5, 20), "#dbe8ff", [a, 13.8, b]); solid(a, b, 0.9, 0.9, 0, 15, true); s.floodlight(V(x + a, y + 15, z + b), "#9ac8ff"); }
  const p = (...l: [number, number][]) => l.map(([a, b]) => V(x + a, y + 0.08, z + b)); hold.posts = [p([-44, 34], [44, 34]), p([-20, 8], [24, 8], [24, -6], [-20, -6]), p([-24, -20], [24, -20]), p([48, -2], [48, 36])]; if (s.tier === "low") hold.posts.pop();
  const n = neon(`GALACTIC FEDERATION, STORE ${no}`, "#8ac4ff", { h: 1.5 }); n.position.set(0, 9.1, D + 0.2); g.add(n); g.add(sh.mesh(s.m.rough), pa.mesh(s.m.paint), li.mesh(s.m.glow)); s.add(g); s.holds.push(hold); s.places.file = hold.file; s.places.depot = V(x + 12, y, z + D + 9);
}
/** The same kind of trouble in the desert base, which is there already and stands the other way round. `x` and `z` are its middle. */
export function desertBase(s: Surface, x: number, z: number) {
  const y = 0.08, h: Hold = { name: "Area 51", fed: false, x, z, hx: 124, hz: 99, y, racks: [], lock: null, posts: [], tanks: [{ at: V(x + 30, y, z + 8), yaw: PI }, { at: V(x + 18, y, z + 8), yaw: PI }], jet: { at: V(x - 80, y + 0.05, z - 52), yaw: 0 }, file: V(x + 80, y, z + 46) }, p = (...l: [number, number][]) => l.map(([a, b]) => V(x - a, y, z - b));
  rackOf(h, "pulse", x + 87, y, z + 36); rackOf(h, "frost", x + 73, y, z + 36); h.posts = [p([-100, -12], [10, -12]), p([60, 70], [60, -70]), p([-108, 74], [-10, 74])]; s.holds.push(h); s.places.file = h.file;
}

/** What the game does for a break-in. */
export type Break = { alarm: (h: Hold, seen: boolean) => void; say: (text: string, bad?: boolean) => void; out: (k: LootKey) => void; /** The file is over the fence. */ paper: () => void; cue: (k: Cue) => void };
export class Raid {
  /** What you carry. */ arm: ArmKey | null = null; private held: THREE.Group | null = null; private racks: { h: Hold; key: ArmKey; at: THREE.Vector3; o: THREE.Group; back: number }[] = []; private jets: { h: Hold; o: ReturnType<typeof makeShip>; gone: boolean }[] = []; private open = new Map<Hold, number>(); private work: { h: Hold; t: number } | null = null; private in_: Hold | null = null; private stole: LootKey | null = null; private loud = false; private t = 0;
  /** The file in this base: a lit glass case. */ private paper: { h: Hold; o: THREE.Object3D; has: boolean } | null = null;
  /** You have the file on you. */ get carrying() { return !!this.paper?.has; }
  constructor(private s: Surface, life: Life, private m: Mats, private on: Break, no: number | null) {
    const f = no === null ? null : s.holds[0]; if (f) { const o = new THREE.Group(), gl = glow("#d3f82b", 2.4, 0.4); o.add(new Shape().add(box(0.5, 0.66, 0.06), "#c9a86a", [0, 0, 0]).add(box(0.2, 0.06, 0.06), "#c9a86a", [-0.13, 0.36, 0]).add(box(0.4, 0.5, 0.065), "#f4efe0", [0, -0.02, 0]).mesh(m.rough), gl); const t = neon(`FILE ${no}`, "#d3f82b", { h: 0.34 }); t.position.y = 0.95; o.add(t); o.position.copy(f.file).y += 1.55; s.scene.add(o); const st = new Shape().add(box(0.9, 1, 0.9), "#24262b", [0, 0.5, 0]).add(box(1, 0.06, 1), "#3a3f49", [0, 1.02, 0]).mesh(m.paint); st.position.copy(f.file); s.add(st); s.solid({ x: f.file.x, z: f.file.z, hx: 0.45, hz: 0.45, y0: f.file.y, y1: f.file.y + 1.05 }); this.paper = { h: f, o, has: false }; }
    for (const h of s.holds) {
      for (const r of h.racks) { const st = new Shape().add(box(1.5, 0.9, 0.7), "#24262b", [0, 0.45, 0]).add(box(1.6, 0.08, 0.8), "#3a3f49", [0, 0.93, 0]).mesh(m.paint), o = new THREE.Group(), base = new THREE.Group(); base.add(st, new Shape().add(box(1.4, 0.03, 0.05), armOf(r.key).color, [0, 0.8, 0.37]).mesh(m.glow)); base.position.copy(r.at); s.add(base); s.solid({ x: r.at.x, z: r.at.z, hx: 0.75, hz: 0.35, y0: r.at.y, y1: r.at.y + 0.95 }); const w = makeArm(r.key, m); w.scale.setScalar(1.7); const gl = glow(armOf(r.key).color, 2.6, 0.35); o.add(w, gl); o.position.copy(r.at).y += 1.45; s.scene.add(o); this.racks.push({ h, key: r.key, at: r.at, o, back: 0 }); }
      for (const t of h.tanks) { life.stand("tank", h.fed ? "#5f6d80" : "#8a7a58", t.at, t.yaw); }
      if (h.jet) { const o = makeShip("jet", "#ffb060", m); o.root.position.copy(h.jet.at).y += 1.7; o.root.rotation.y = h.jet.yaw; s.scene.add(o.root); this.jets.push({ h, o, gone: false }); }
      for (const p of h.posts) life.guard(p, h);
    }
  }
  /** The base this point is in. */
  at(p: THREE.Vector3, more = 0) { return this.s.holds.find((h) => Math.abs(p.x - h.x) < h.hx + more && Math.abs(p.z - h.z) < h.hz + more && p.y > h.y - 4 && p.y < h.y + 60) ?? null; }
  get inside() { return this.in_; }
  near(p: THREE.Vector3): { kind: "arm" | "lock" | "jet" | "paper"; say: string; go: () => boolean } | null {
    const r = this.racks.find((q) => !q.back && q.key !== this.arm && q.at.distanceTo(p) < 2.3); if (r) return { kind: "arm", say: `Take the ${armOf(r.key).name.toLowerCase()}`, go: () => { this.drop(); this.take(r.key); r.back = this.t + 240; r.o.visible = false; return true; } };
    const q = this.paper; if (q?.o.visible && q.h.file.distanceTo(p) < 2.4) return { kind: "paper", say: "Take the file", go: () => { q.has = true; q.o.visible = false; this.on.cue("signal"); this.on.say("You have the file. Get it over the fence"); return true; } };
    for (const h of this.s.holds) if (h.lock && !this.open.has(h) && !this.work && h.lock.at.distanceTo(p) < 2.4) return { kind: "lock", say: "Open the lock with your mind", go: () => { this.work = { h, t: 0 }; this.on.cue("call"); this.on.say("Hold still. The lock is listening."); return true; } };
    const j = this.jets.find((q) => !q.gone && q.o.root.position.distanceTo(p) < 8.5); if (j) return { kind: "jet", say: "Take the jet", go: () => { j.gone = true; j.o.root.visible = false; this.stole = "jet"; return true; } }; return null;
  }
  /** Where the jet you just took stands. */
  get seat() { const j = this.jets.find((q) => q.gone); return j ? { at: j.o.root.position, yaw: j.o.root.rotation.y } : null; }
  private take(k: ArmKey) { this.arm = k; this.held = makeArm(k, this.m); this.s.scene.add(this.held); this.on.cue("signal"); const a = armOf(k); this.on.say(`${a.name}. ${a.line} It only works inside the fence`); }
  drop() { this.arm = null; this.held?.removeFromParent(); this.held = null; }
  drove() { this.stole = "tank"; }
  /** They caught you: everything goes back. */
  lost() { this.drop(); this.stole = null; if (this.paper?.has) { this.paper.has = false; this.paper.o.visible = true; } for (const j of this.jets) { j.gone = false; j.o.root.visible = true; } for (const r of this.racks) { r.back = 0; r.o.visible = true; } }
  tick(t: number, dt: number, me: THREE.Vector3, mode: "foot" | "car" | "ship", yaw: number, height: number, tank: boolean, moving: number, heat: number, jet: boolean, hand?: THREE.Object3D) {
    this.t = t; for (const r of this.racks) { if (r.back && t > r.back) { r.back = 0; r.o.visible = true; } if (r.o.visible) { r.o.rotation.y = t * 0.8; r.o.position.y = r.at.y + 1.45 + Math.sin(t * 1.7 + r.at.x) * 0.06; } }
    if (this.paper) this.paper.o.rotation.y = Math.sin(t * 0.7) * 0.5; const w = this.work; if (w) { w.t += dt; if (mode !== "foot" || w.h.lock!.at.distanceTo(me) > 3.4) { this.work = null; this.on.say("You let go of the lock", true); } else if (w.t > 2.6) { this.work = null; this.open.set(w.h, t + 60); this.on.cue("door"); this.on.say("The shield is down. Be quick"); } }
    for (const h of this.s.holds) { const l = h.lock; if (!l) continue; const till = this.open.get(h), on = till === undefined; /* never shuts you in */ if (till !== undefined && t > till && this.in_ !== h && Math.abs(me.z - h.z - h.hz) > 4) this.open.delete(h); l.solid.y1 = on ? h.y + 6.7 : h.y - 5; l.shield.visible = on; }
    if (this.held) { const o = this.held, c = Math.cos(yaw), n = Math.sin(yaw); o.visible = mode === "foot"; if (hand) { hand.getWorldPosition(o.position); o.position.x += n * 0.14; o.position.z += c * 0.14; o.position.y += 0.07; } else o.position.set(me.x + n * 0.6 - c * 0.2, me.y + height * 0.76, me.z + c * 0.6 + n * 0.2); o.rotation.set(0, yaw, 0); }
    const h = this.at(me), was = this.in_; this.in_ = h; if (h && !was) { this.loud = heat > 0; this.on.say(`${h.name}. You are not meant to be here`, true); } if (h && !this.loud && (mode === "ship" ? me.y < h.y + 45 && !jet : mode === "car" && moving > 12 && !tank)) { this.loud = true; this.on.alarm(h, false); } if (heat <= 0 && this.loud && !(mode === "ship")) this.loud = false;
    const safe = this.at(me, 6); if (!safe) { if (this.paper?.has) { this.paper = null; this.on.paper(); } if (this.arm) { const k = this.arm; this.drop(); this.on.out(k); } if (this.stole && ((this.stole === "tank" && tank) || (this.stole === "jet" && jet))) { const k = this.stole; this.stole = null; this.on.out(k); } else if (this.stole) this.stole = null; }
  }
}
