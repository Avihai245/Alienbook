// The living parts of a world: ports with ships to take, ships passing overhead, rings to race through, and your own home.
import * as THREE from "three";
import type { ShipKind } from "../data";
import { shipOf, type Home } from "../economy";
import { CRAFTS } from "../cases";
import { palmGeometry } from "./city";
import { makeShip, type ShipMesh } from "./craft";
import type { Surface } from "./surface";
import { Shape, box, cone, cyl, glow, points, rng, sph, type Mats } from "./util";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Berth = { kind: ShipKind; pos: THREE.Vector3; mesh: ShipMesh; yaw: number };
const COLORS: Partial<Record<ShipKind, string>> = {};
const paint = (k: ShipKind) => COLORS[k] ?? shipOf(k).color;

/** What stands on the pads: some of the ships everybody flies, and others from real cases. Which ones changes every hour, and it is the same for everybody. */
function port(all: ShipKind[], mine: ShipKind, r: () => number, n: number) { const mix = <T,>(l: T[], q: () => number) => l.map((v) => [q(), v] as const).sort((a, b) => a[0] - b[0]).map((v) => v[1]), h = rng(Math.floor(Date.now() / 3_600_000) + Math.floor(r() * 1e6)), old = mix(all.filter((k) => k !== mine), r), real = mix(CRAFTS.map((c) => c.key as ShipKind).filter((k) => k !== mine), h), out: ShipKind[] = []; for (let i = 0; i < n; i++) out.push(i % 2 ? real[i] : old[i]); return out; }
/** A row of landing pads near where you arrive. Every ship on them can be taken. */
export class Port {
  berths: Berth[] = []; at = V();
  constructor(private s: Surface, m: Mats, tier: "high" | "low", mine: ShipKind) {
    const r = rng(s.world.seed * 31 + 5), all: ShipKind[] = ["saucer", "delta", "hauler", "arrow", "orb", "manta", "needle"], kinds = port(all, mine, r, (tier === "high" ? 4 : 3) + (s.city ? 2 : 0)), spots: THREE.Vector3[] = [];
    if (s.city) spots.push(...s.pads.slice(0, kinds.length));
    else { let guard = 900; while (spots.length < kinds.length && guard-- > 0) { const a = r() * 6.283, d = 34 + r() * 80, x = s.spawn.x + Math.cos(a) * d, z = s.spawn.z + Math.sin(a) * d, y = s.height(x, z), p = V(x, y, z), q = p.clone(); if (y < -50 || (s.liquid && y < s.liquid.y + 1) || s.push(q, 9, 8) || spots.some((o) => o.distanceTo(p) < 22) || [0, 1, 2, 3].some((k) => Math.abs(s.height(x + Math.cos(k * 1.57) * 7, z + Math.sin(k * 1.57) * 7) - y) > 3) || Object.values(s.places).some((o) => o.distanceTo(p) < 24)) continue; spots.push(p); } }
    const st = new Shape(), li = new Shape(); spots.forEach((p, i) => {
      let top = -999; for (let k = 0; k < 9; k++) top = Math.max(top, s.height(p.x + (k ? Math.cos(k * 0.785) * 7.5 : 0), p.z + (k ? Math.sin(k * 0.785) * 7.5 : 0))); top += 0.5;
      st.add(cyl(8, 8.6, 6, 48), "#77787a", [p.x, top - 3, p.z]).add(cyl(6.2, 6.2, 0.04, 48), "#3f4144", [p.x, top + 0.02, p.z]); li.add(new THREE.TorusGeometry(6.6, 0.07, 6, 72), "#d3f82b", [p.x, top + 0.06, p.z], 1, [Math.PI / 2, 0, 0]); for (let k = 0; k < 8; k++) li.add(sph(0.13, 8, 6), k % 2 ? "#ffffff" : "#ff8a3a", [p.x + Math.cos(k * 0.785) * 7.6, top + 0.12, p.z + Math.sin(k * 0.785) * 7.6]);
      s.solid({ x: p.x, z: p.z, hx: 8, hz: 8, y0: top - 6, y1: top, round: true }); const mesh = makeShip(kinds[i], paint(kinds[i]), m), pos = V(p.x, top + (kinds[i] === "orb" ? 3.4 : 2), p.z), yaw = r() * 6; mesh.root.position.copy(pos); mesh.root.rotation.y = yaw; s.scene.add(mesh.root); this.berths.push({ kind: kinds[i], pos, mesh, yaw });
    });
    if (spots.length) { const a = st.mesh(m.rough); a.receiveShadow = a.castShadow = true; s.scene.add(a, li.mesh(m.glow)); this.at.copy(spots[s.city ? 1 : 0] ?? spots[0]); }
  }
  tick(t: number, eye: THREE.Vector3) { for (const b of this.berths) { const near = b.pos.distanceTo(eye) < 320; b.mesh.root.visible = near; if (near) { b.mesh.tick(t, 0); b.mesh.root.position.y = b.pos.y + Math.sin(t * 1.3 + b.yaw) * 0.09; } } }
  near(p: THREE.Vector3) { return this.berths.find((b) => Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < b.mesh.size + 3 && Math.abs(b.pos.y - p.y) < 7) ?? null; }
  take(b: Berth) { this.berths = this.berths.filter((x) => x !== b); this.s.scene.remove(b.mesh.root); }
}

/** Others in the sky, on their own business. */
export class Traffic {
  private list: { mesh: ShipMesh; c: THREE.Vector3; r: number; k: number; o: number; y: number; w: number }[] = [];
  constructor(scene: THREE.Scene, m: Mats, n: number, where: (i: number, r: () => number) => { c: THREE.Vector3; r: number; speed: number }) {
    const r = rng(41), kinds: ShipKind[] = ["saucer", "hauler", "arrow", "delta", "orb", "manta"]; for (let i = 0; i < n; i++) { const w = where(i, r), k = kinds[i % kinds.length], mesh = makeShip(k, paint(k), m); mesh.root.traverse((o) => (o.castShadow = false)); scene.add(mesh.root); this.list.push({ mesh, c: w.c, r: w.r, k: (w.speed / w.r) * (r() < 0.5 ? 1 : -1), o: r() * 6.283, y: r() * 6, w: 0.6 + r() * 0.35 }); }
  }
  tick(t: number) { for (const s of this.list) { const f = (q: number) => V(s.c.x + Math.cos(q) * s.r, s.c.y + Math.sin(q * 2 + s.y) * s.r * 0.06, s.c.z + Math.sin(q) * s.r * s.w), a = s.o + t * s.k, p = f(a), n = f(a + 0.02 * Math.sign(s.k)).sub(p), R = s.mesh.root; R.position.copy(p); R.rotation.set(-Math.atan2(n.y, Math.hypot(n.x, n.z)), Math.atan2(n.x, n.z), Math.sign(s.k) * -0.24, "YXZ"); s.mesh.tick(t, 0.7); } }
}

/** The gate you must pass now, and a pale one after it. */
export class Gates {
  private a: THREE.Group; private b: THREE.Group;
  constructor(m: Mats) { const make = (dim: boolean) => { const g = new THREE.Group(), s = new Shape().add(new THREE.TorusGeometry(1, dim ? 0.018 : 0.04, 12, 72), dim ? "#7f9a3a" : "#d3f82b"); if (!dim) for (let i = 0; i < 12; i++) s.add(box(0.05, 0.16, 0.05), "#ffffff", [Math.cos(i * 0.5236) * 1.08, Math.sin(i * 0.5236) * 1.08, 0], 1, [0, 0, i * 0.5236 - Math.PI / 2]); g.add(s.mesh(m.glow)); g.visible = false; return g; }; this.a = make(false); this.b = make(true); }
  into(scene: THREE.Scene) { scene.add(this.a, this.b); }
  show(now: { p: THREE.Vector3; r: number; from: THREE.Vector3 } | null, then: { p: THREE.Vector3; r: number } | null, t: number) {
    this.a.visible = !!now; this.b.visible = !!then; if (now) { this.a.position.copy(now.p); this.a.scale.setScalar(now.r * (1 + Math.sin(t * 5) * 0.025)); this.a.rotation.set(0, Math.atan2(now.p.x - now.from.x, now.p.z - now.from.z), 0); } if (then && now) { this.b.position.copy(then.p); this.b.scale.setScalar(then.r); this.b.rotation.set(0, Math.atan2(then.p.x - now.p.x, then.p.z - now.p.z), 0); }
  }
}

/** Can a home stand here? Gives the height of its floor, or why not. */
export function homeGround(s: Surface, x: number, z: number): { y: number } | { why: string } {
  if (s.map?.inside(x, z, -30)) return { why: "Not in the city. Find open ground outside it." }; if (s.box ? x < s.box[0] + 60 || x > s.box[2] - 60 || z < s.box[1] + 60 || z > s.box[3] - 60 : Math.hypot(x, z) > 1050) return { why: "Too close to the edge of the map." };
  let lo = 1e9, hi = -1e9; for (let i = 0; i < 17; i++) { const a = i * 0.785, d = i === 0 ? 0 : i < 9 ? 7 : 13, h = s.height(x + Math.cos(a) * d, z + Math.sin(a) * d); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  if (lo < -50 || (s.liquid && lo < s.liquid.y + 1)) return { why: "The ground stops here. Stand further in." }; if (hi - lo > 6) return { why: "Too steep. Find flatter ground." }; if (s.push(V(x, hi, z), 13, 12)) return { why: "Something is in the way. Move a little." }; return { y: hi + 0.35 };
}
const built = new WeakMap<Surface, number>();
/** Your home: a dome, then a garden and a pad, then a tower. Built again from scratch when it grows. */
export function buildHome(s: Surface, m: Mats, h: Home, y: number, color: string, rich: boolean) {
  const g = new THREE.Group(), st = new Shape(), li = new Shape(), w = new Shape(); g.position.set(h.x, y, h.z);
  st.add(cyl(13, 14.5, 8, 64), "#8d8a83", [0, -4.12, 0]).add(cyl(8.6, 9, 0.5, 64), "#c9c5bb", [0, 0.1, 0]).add(new THREE.TorusGeometry(8.1, 0.22, 12, 96), "#e4e1d8", [0, 0.45, 0], 1, [Math.PI / 2, 0, 0]); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI; const t = new THREE.TorusGeometry(8, 0.09, 8, 64, Math.PI); st.add(t, "#e4e1d8", [0, 0.4, 0], 1, [0, a, 0]); }
  const glass = new THREE.Mesh(new THREE.SphereGeometry(7.95, 48, 20, 0.35, 5.6, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: "#cfeaf4", transparent: true, opacity: 0.17, roughness: 0.03, metalness: 0, clearcoat: 1, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false })); glass.position.y = 0.4; g.add(glass);
  w.add(box(3, 0.5, 2.2), "#efe9dd", [-3.6, 0.7, -2.6]).add(box(3, 0.16, 2.2), "#b8864f", [-3.6, 0.42, -2.6]).add(box(0.9, 0.22, 1.7), "#ffffff", [-4.6, 1.02, -2.6]).add(cyl(1.3, 1.3, 0.1, 32), "#7d5a3a", [2.6, 1.05, -1.6]).add(cyl(0.12, 0.3, 0.7, 12), "#3a3c40", [2.6, 0.7, -1.6]).add(box(4.2, 0.45, 1.1), "#56727a", [1.6, 0.6, 3.4]).add(box(4.2, 0.6, 0.3), "#56727a", [1.6, 1.05, 3.85]).add(new THREE.CircleGeometry(3, 40), "#a14b38", [0, 0.37, 0.4], 1, [-Math.PI / 2, 0, 0]); for (let i = 0; i < 5; i++) w.add(sph(0.6, 14, 10), "#4d7038", [-5.6 + i * 0.9, 0.9, 3.6 + Math.sin(i) * 0.6], [1, 1.1, 1]);
  li.add(new THREE.TorusGeometry(8.75, 0.05, 6, 96), color, [0, 0.38, 0], 1, [Math.PI / 2, 0, 0]).add(sph(0.35, 16, 12), "#fff0cf", [0, 6.6, 0]); const lamp = glow("#ffdca8", 11, 0.35); lamp.position.y = 5.5; g.add(lamp);
  const solids = [{ x: h.x, z: h.z, hx: 13, hz: 13, y0: y - 8, y1: y - 0.12, round: true }, { x: h.x, z: h.z, hx: 8.7, hz: 8.7, y0: y - 1, y1: y + 0.35, round: true }];
  if (h.level > 1) { const at: { a: number; q: number }[] = Array.from({ length: 9 }, (_, i) => ({ a: 0.5 + i * 0.62, q: 11.2 })), pg = palmGeometry(rich), pm = m.rough.clone(); pm.side = THREE.DoubleSide; const im = new THREE.InstancedMesh(pg, pm, at.length), o = new THREE.Object3D(); at.forEach((p, i) => { o.position.set(Math.cos(p.a) * p.q, -0.15, Math.sin(p.a) * p.q); o.rotation.y = i; o.scale.setScalar(0.62 + (i % 3) * 0.12); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = true; im.frustumCulled = false; g.add(im);
    for (let i = 0; i < 26; i++) { const a = i * 0.2417, k = 9.7 + (i % 3) * 0.7; w.add(sph(0.34 + (i % 4) * 0.1, 10, 8), ["#4c6a38", "#5c7a40", "#3f5c33", "#6f7f45"][i % 4], [Math.cos(a) * k, 0.1, Math.sin(a) * k]); } for (let i = 0; i < 12; i++) li.add(sph(0.1, 8, 6), "#ffe0a8", [Math.cos(i * 0.5236) * 12.5, 0.35, Math.sin(i * 0.5236) * 12.5]); }
  if (h.level > 2) { st.add(cyl(0.9, 1.7, 34, 20), "#d8d5cc", [0, 17, -11]).add(cyl(4.6, 3.2, 1.2, 48), "#e4e1d8", [0, 33, -11]).add(cyl(3, 4.6, 3, 48), "#2c3a44", [0, 35.1, -11]).add(cone(3.2, 2.6, 48), "#e4e1d8", [0, 37.9, -11]).add(cyl(0.05, 0.16, 7, 8), "#c8c5bc", [0, 42, -11]); li.add(new THREE.TorusGeometry(6.4, 0.16, 12, 96), color, [0, 34.6, -11], 1, [Math.PI / 2 - 0.2, 0, 0]).add(new THREE.TorusGeometry(4.7, 0.08, 8, 72), "#fff0cf", [0, 33.7, -11], 1, [Math.PI / 2, 0, 0]); const b = glow(color, 34, 0.4); b.position.set(0, 35, -11); g.add(b); solids.push({ x: h.x, z: h.z - 11, hx: 1.7, hz: 1.7, y0: y - 1, y1: y + 39, round: true }); }
  const stars = points(Array.from({ length: 160 }, (_, i) => V(Math.cos(i * 0.31) * (0.08 + i * 0.006), Math.sin(i * 1.7) * 0.06, Math.sin(i * 0.31) * (0.08 + i * 0.006))), [color, "#ffffff"], 0.16); stars.position.set(2.6, 1.9, -1.6); stars.frustumCulled = true; g.add(stars);
  const a = st.mesh(m.rough), b = w.mesh(m.rough); for (const q of [a, b]) q.castShadow = q.receiveShadow = true; g.add(a, b, li.mesh(m.glow)); s.scene.add(g); const n = built.get(s) ?? 0; solids.slice(n).forEach((q) => s.solid(q)); built.set(s, solids.length); return g;
}
