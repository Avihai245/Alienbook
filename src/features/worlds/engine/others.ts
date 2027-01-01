// Other people: real players, drawn where they say they are, and carried smoothly from one word to the next.
import * as THREE from "three";
import type { BeingKey, ShipKind } from "../data";
import { guess, type Gesture, type Person, type Where } from "../online";
import type { CarLook } from "../garage";
import { glowOf, itemOf, readWear } from "../shop";
import { makeBeing, type Figure } from "./beings";
import { makeCar, makeShip, type CarMesh, type ShipMesh } from "./craft";
import { canvasTex } from "./signs";
import type { Surface } from "./surface";
import { damp, turn, type Mats } from "./util";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), FAR = { foot: 420, car: 900, ship: 2600 };
type One = { p: Person; w: Where; heard: number; pos: THREE.Vector3; yaw: number; last: THREE.Vector3; go: number; made: string; root: THREE.Object3D | null; fig: Figure | null; car: CarMesh | null; ship: ShipMesh | null; tag: THREE.Sprite; act: { k: Gesture; t: number } | null };

export function nameTag(p: Pick<Person, "name" | "friend">) {
  const font = "800 46px Figtree, Arial, sans-serif", probe = document.createElement("canvas").getContext("2d")!; probe.font = font; let name = p.name; while (name.length > 3 && probe.measureText(name).width > 420) name = name.slice(0, -2) + "…"; const w = Math.ceil(probe.measureText(name).width) + 56;
  const tex = canvasTex(w, 78, (x) => { x.fillStyle = "rgba(8,10,14,.78)"; x.beginPath(); x.roundRect(0, 0, w, 78, 39); x.fill(); x.font = font; x.textBaseline = "middle"; x.textAlign = "center"; x.fillStyle = p.friend ? "#d3f82b" : "#fff"; x.fillText(name, w / 2, 41); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, sizeAttenuation: false })); s.scale.set((0.046 * w) / 78, 0.046, 1); s.renderOrder = 6; s.frustumCulled = false; return s;
}

export class Others {
  private all = new Map<string, One>(); private s: Surface; private m: Mats;
  /** Real seconds: a slow picture must not slow the others down. */ private get t() { return performance.now() / 1000; }
  constructor(s: Surface, m: Mats) { this.s = s; this.m = m; }
  hear(p: Person, w: Where) {
    const o = this.all.get(p.tag); if (o) { o.w = w; o.heard = this.t; o.p = p; return; }
    const tag = nameTag(p); this.s.scene.add(tag); this.all.set(p.tag, { p, w, heard: this.t, pos: V(w.x, w.y, w.z), last: V(w.x, w.y, w.z), yaw: w.yaw, go: 0, made: "", root: null, fig: null, car: null, ship: null, tag, act: null });
  }
  did(p: Person, k: Gesture) { const o = this.all.get(p.tag); if (o) o.act = { k, t: 0 }; }
  /** Keeps only the people the server says are here. */
  only(l: Person[]) { for (const p of l) { const o = this.all.get(p.tag); if (o) o.p = p; } const here = new Set(l.map((p) => p.tag)); for (const [k, o] of this.all) if (!here.has(k)) this.drop(k, o); }
  private bare(o: One) { o.root?.removeFromParent(); o.fig?.free(); o.root = o.fig = o.car = o.ship = null; o.made = ""; }
  private drop(k: string, o: One) { this.bare(o); o.tag.removeFromParent(); o.tag.material.map?.dispose(); o.tag.material.dispose(); this.all.delete(k); }
  private dress(o: One) {
    const w = o.w, own = JSON.stringify(o.p.wear ?? null), made = `${w.how}/${w.look}/${w.woman ? "f" : ""}/${w.color}/${own}`; if (made === o.made) return; this.bare(o); o.made = made; const q = readWear(o.p.wear), trim = w.how === "ship" || itemOf(q.car)?.look === w.look ? { finish: q.finish, glow: glowOf(q) } : {};
    if (w.how === "foot") { o.fig = makeBeing(w.look as BeingKey, this.m, { wear: q, model: w.look === "human" && w.woman ? "human_f" : w.look }); o.root = o.fig.root; } else if (w.how === "car") { o.car = makeCar(w.look as CarLook, w.color, this.m, trim); o.root = o.car.root; } else { o.ship = makeShip(w.look as ShipKind, w.color, this.m, trim); o.root = o.ship.root; } this.s.scene.add(o.root);
  }
  /** Moves everybody. `eye` is the camera. */
  tick(dt: number, eye: THREE.Vector3) {
    for (const [k, o] of this.all) {
      const age = this.t - o.heard; if (age > 45) { this.drop(k, o); continue; } const w = o.w, g = guess(w, age), to = V(g.x, g.y, g.z), jump = to.distanceTo(o.pos) > 45; o.last.copy(o.pos);
      if (jump) { o.pos.copy(to); o.yaw = w.yaw; } else { o.pos.x = damp(o.pos.x, to.x, 9, dt); o.pos.y = damp(o.pos.y, to.y, 9, dt); o.pos.z = damp(o.pos.z, to.z, 9, dt); o.yaw = turn(o.yaw, w.yaw, 9, dt); }
      if (w.how !== "ship" && !w.air && !w.fly) { const f = this.s.floor(o.pos.x, o.pos.z, o.pos.y + 1.2); if (Math.abs(f - o.pos.y) < 1.6) o.pos.y = f; }
      const d = o.pos.distanceTo(eye), near = d < FAR[w.how]; if (near) this.dress(o); if (o.root) o.root.visible = near; const go = jump ? 0 : Math.hypot(o.pos.x - o.last.x, o.pos.z - o.last.z) / Math.max(dt, 0.001); o.go = damp(o.go, go, 10, dt);
      if (near && o.root) {
        o.root.position.copy(o.pos); if (o.act) { o.act.t += dt; if (o.act.t > 3.2) o.act = null; }
        if (o.fig) { o.root.rotation.y = o.yaw; o.fig.pose(dt, { speed: o.go, air: w.air, fly: w.fly && o.go > 6, act: o.act }); }
        else if (o.car) { const c = o.car; o.root.rotation.y = o.yaw; c.far(d); c.feel(dt, o.go, o.yaw); for (const q of c.wheels) q.children[0].rotation.x += (o.go * dt) / c.r; }
        else if (o.ship) { o.root.rotation.set(0, o.yaw, 0); o.ship.tick(this.t, Math.min(1, o.go / 60)); }
      }
      o.tag.position.copy(o.pos); o.tag.position.y += (w.how === "foot" ? (o.fig?.height ?? 1.8) + 0.42 : w.how === "car" ? 2.5 : (o.ship?.size ?? 4) * 0.6 + 2) + Math.min(6, d * 0.012); o.tag.visible = d < FAR[w.how]; o.tag.material.opacity = d < 60 ? 1 : 0.8;
    }
  }
  /** What is drawn of them now. */
  get shown() { return [...this.all.values()].filter((o) => o.root?.visible).flatMap((o) => [{ root: o.root!, fig: o.fig ?? undefined, speed: o.go, wheels: o.car ? { list: o.car.wheels, r: o.car.r } : undefined }, { root: o.tag }]); }
  /** Is this member here now? */
  has(handle: string) { return [...this.all.values()].some((o) => o.p.handle === handle); }
  get list() { return [...this.all.values()].map((o) => ({ p: o.p, pos: o.pos, how: o.w.how })); }
  /** The closest person, and how far they are. */
  near(at: THREE.Vector3) { let b: { p: Person; d: number; pos: THREE.Vector3 } | null = null; for (const o of this.all.values()) { const d = o.pos.distanceTo(at); if (!b || d < b.d) b = { p: o.p, d, pos: o.pos }; } return b; }
  free() { for (const [k, o] of [...this.all]) this.drop(k, o); }
}
