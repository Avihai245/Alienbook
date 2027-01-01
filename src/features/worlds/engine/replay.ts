// The last seconds of the game, kept in memory: where everything was, not what it looked like. So they can be played again
// from another camera, as sharp as the game itself.
import * as THREE from "three";
import type { Figure } from "./beings";
import type { Heard } from "./audio";

export const KEEP = 15, RATE = 20;
/** Something that moved: the thing itself, and the body that walks, if it has one. */
export type Moved = { root: THREE.Object3D; fig?: Figure; speed?: number; air?: boolean; down?: boolean; /** What it sits in, and how large it is there. */ on?: THREE.Object3D; scale?: number; wheels?: { list: THREE.Object3D[]; r: number }; go?: number };
export type Shot = { t: number; things: Moved[]; /** Eight numbers each: place, turn, and speed. */ d: Float32Array; /** You: how you travel, where, and which way you face. */ me: { how: "foot" | "car" | "ship"; x: number; y: number; z: number; yaw: number; tall: number; size: number }; cam: number[]; ears: Heard; crowd: Float32Array | null };
const Q = new THREE.Quaternion(), R = new THREE.Quaternion();

export class Replay {
  private list: Shot[] = []; private next = 0; private hid: THREE.Object3D[] = []; private scene: THREE.Scene | null = null; private real: { o: THREE.Object3D; on: THREE.Object3D | null; k: number; p: THREE.Vector3; q: THREE.Quaternion; v: boolean }[] = [];
  clear() { this.list = []; this.next = 0; }
  get secs() { const l = this.list; return l.length > 1 ? l[l.length - 1].t - l[0].t : 0; }
  due(t: number) { return t >= this.next; }
  add(t: number, things: Moved[], rest: Omit<Shot, "t" | "things" | "d">) {
    this.next = t + 1 / RATE; const d = new Float32Array(things.length * 8); things.forEach(({ root: o, speed, go }, i) => { d.set([o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, speed ?? go ?? 0], i * 8); });
    this.list.push({ t, things, d, ...rest }); while (this.list.length && this.list[0].t < t - KEEP) this.list.shift();
  }
  /** Everybody takes their old places. `all` are the things in the world now: those who were not there are hidden. */
  open(scene: THREE.Scene, all: THREE.Object3D[]) { this.scene = scene; const was = new Set<THREE.Object3D>(); for (const s of this.list) for (const q of s.things) was.add(q.root); this.real = [...was].map((o) => ({ o, on: o.parent, k: o.scale.x, p: o.position.clone(), q: o.quaternion.clone(), v: o.visible })); for (const o of was) if (!o.parent) scene.add(o); for (const o of all) if (!was.has(o) && o.visible) { o.visible = false; this.hid.push(o); } }
  /** Everybody goes back to where they really are. */
  close() { for (const { o, on, k, p, q, v } of this.real) { if (o.parent !== on) { if (on) on.add(o); else o.removeFromParent(); } o.scale.setScalar(k); o.position.copy(p); o.quaternion.copy(q); o.visible = v; } this.real = []; for (const o of this.hid) o.visible = true; this.scene = null; this.hid = []; }
  /** The world as it was `at` seconds after the start. */
  show(at: number, dt: number): { me: Shot["me"]; cam: number[]; ears: Heard; crowd: Float32Array | null } | null {
    const l = this.list; if (l.length < 2) return null; const t = l[0].t + Math.max(0, Math.min(this.secs, at)); let i = 0, j = l.length - 1; while (j - i > 1) { const m = (i + j) >> 1; if (l[m].t <= t) i = m; else j = m; } const a = l[i], b = l[j], u = Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t || 1)));
    const later = new Map(b.things.map((q, k) => [q.root, k])), seen = new Set<THREE.Object3D>();
    a.things.forEach((q, k) => { const o = q.root, n = later.get(o), A = k * 8, B = (n ?? 0) * 8, D = n === undefined ? a.d : b.d, e = n === undefined ? A : B; seen.add(o); const jump = Math.hypot(D[e] - a.d[A], D[e + 2] - a.d[A + 2]) > 9, other = n !== undefined && b.things[n].on !== q.on, v = jump || other ? 0 : u, on = q.on ?? this.scene!; if (o.parent !== on) on.add(o); if (q.scale) o.scale.setScalar(q.scale); o.visible = true; o.position.set(a.d[A] + (D[e] - a.d[A]) * v, a.d[A + 1] + (D[e + 1] - a.d[A + 1]) * v, a.d[A + 2] + (D[e + 2] - a.d[A + 2]) * v); o.quaternion.copy(Q.set(a.d[A + 3], a.d[A + 4], a.d[A + 5], a.d[A + 6]).slerp(R.set(D[e + 3], D[e + 4], D[e + 5], D[e + 6]), v)); const go = a.d[A + 7]; if (q.fig && !q.on && dt > 0) q.fig.pose(dt, { speed: go, air: !!q.air, down: q.down, held: q.air && !go ? true : undefined }); if (q.wheels) for (const w of q.wheels.list) if (w.children[0]) w.children[0].rotation.x += (go * dt) / q.wheels.r; });
    for (const s of [l[0], b]) for (const q of s.things) if (!seen.has(q.root)) q.root.visible = false;
    const M = a.me, N = b.me, far = Math.hypot(N.x - M.x, N.z - M.z) > 25, v = far ? 0 : u, turn = Math.atan2(Math.sin(N.yaw - M.yaw), Math.cos(N.yaw - M.yaw));
    return { me: { ...M, x: M.x + (N.x - M.x) * v, y: M.y + (N.y - M.y) * v, z: M.z + (N.z - M.z) * v, yaw: M.yaw + turn * v }, cam: a.cam.map((x, k) => (k < 3 || k === 7 ? x + (b.cam[k] - x) * v : x + (b.cam[k] - x) * v)), ears: a.ears, crowd: a.crowd };
  }
}
