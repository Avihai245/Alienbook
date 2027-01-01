// Homes in real buildings: a sign at every door, and the terrace on the roof that everybody who lives there shares.
import * as THREE from "three";
import type { Lot } from "../online";
import { palmGeometry } from "./city";
import { canvasTex } from "./signs";
import type { Surface } from "./surface";
import { Shape, box, clamp, cyl, glow, sph, type Mats } from "./util";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SALE = new THREE.Color("#d3f82b"), LIVED = new THREE.Color("#f4f6ff"), MINE = new THREE.Color("#ffc14a");
export type Door = { lot: Lot; at: THREE.Vector3; /** You are on the roof. */ up: boolean };
type Roof = { lot: Lot; lift: THREE.Vector3; y: number };

export class Homes {
  lots: Lot[]; private doors: THREE.Vector3[] = []; private roofs = new Map<number, Roof>(); private signs: THREE.InstancedMesh | null = null; private board: { id: string; o: THREE.Mesh } | null = null; private next = 0; private s: Surface; private m: Mats; private rich: boolean;
  constructor(s: Surface, m: Mats, lots: Lot[], rich: boolean) {
    this.s = s; this.m = m; this.rich = rich; const M = s.map!; this.lots = lots.filter((l) => l.b < M.n && !M.gone[l.b] && Math.hypot(M.bx[l.b] - l.x, M.bz[l.b] - l.z) < 2);
    // The sign: a slim post with the shape of a house on it.
    const post = new Shape().add(cyl(0.05, 0.07, 2.5, 8), "#22252b", [0, 1.25, 0]).add(cyl(0.3, 0.34, 0.12, 16), "#22252b", [0, 0.06, 0]).geometry(), h = new THREE.Shape(); h.moveTo(-0.44, 0); h.lineTo(0.44, 0); h.lineTo(0.44, 0.5); h.lineTo(0, 0.95); h.lineTo(-0.44, 0.5); h.closePath(); const hole = new THREE.Path(); hole.moveTo(-0.13, 0); hole.lineTo(-0.13, 0.36); hole.lineTo(0.13, 0.36); hole.lineTo(0.13, 0); hole.closePath(); h.holes.push(hole);
    const face = new THREE.ExtrudeGeometry(h, { depth: 0.1, bevelEnabled: false }); face.translate(0, 2.5, -0.05); const n = this.lots.length; if (!n) return;
    const posts = new THREE.InstancedMesh(post, m.rough, n), signs = (this.signs = new THREE.InstancedMesh(face, new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 0.25, roughness: 0.4 }), n)), o = new THREE.Object3D(); signs.material.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= vColor.rgb;"); };
    this.lots.forEach((l, i) => { const y = s.floor(l.dx, l.dz, M.ground(l.dx, l.dz) + 3); this.doors.push(V(l.dx, y, l.dz)); const yaw = Math.atan2(l.dx - l.x, l.dz - l.z); o.position.set(l.dx + Math.cos(yaw) * 1.3, y, l.dz - Math.sin(yaw) * 1.3); o.rotation.y = yaw; o.updateMatrix(); posts.setMatrixAt(i, o.matrix); signs.setMatrixAt(i, o.matrix); signs.setColorAt(i, this.color(l)); });
    for (const q of [posts, signs]) { q.frustumCulled = false; s.scene.add(q); }
  }
  private color(l: Lot) { return l.mine ? MINE : l.taken >= l.floors ? LIVED : SALE; }
  /** After somebody bought or left. */
  set(l: Lot) { const i = this.lots.findIndex((q) => q.id === l.id); if (i < 0) return; this.lots[i] = l; this.signs?.setColorAt(i, this.color(l)); if (this.signs?.instanceColor) this.signs.instanceColor.needsUpdate = true; const r = this.roofs.get(l.id); if (r) r.lot = l; }
  door(l: Lot) { const i = this.lots.findIndex((q) => q.id === l.id); return i < 0 ? null : this.doors[i]; }
  /** The door you stand at, on the street or on a roof. */
  at(p: THREE.Vector3): Door | null {
    for (const r of this.roofs.values()) if (r.lift.distanceTo(p) < 2.6) return { lot: r.lot, at: r.lift, up: true };
    for (let i = 0; i < this.doors.length; i++) { const d = this.doors[i]; if (Math.abs(d.x - p.x) < 2.6 && Math.abs(d.z - p.z) < 2.6 && Math.abs(d.y - p.y) < 3) return { lot: this.lots[i], at: d, up: false }; } return null;
  }
  /** Whether you are on the roof of a building you live in. */
  mine(p: THREE.Vector3) { for (const r of this.roofs.values()) if (r.lot.mine && Math.hypot(r.lot.x - p.x, r.lot.z - p.z) < r.lot.r + 2 && Math.abs(p.y - r.y) < 6) return true; return false; }
  close(p: { x: number; z: number }, n: number, f: (l: Lot) => boolean = () => true) { return this.lots.filter(f).map((l) => ({ l, d: Math.hypot(l.dx - p.x, l.dz - p.z) })).sort((a, b) => a.d - b.d).slice(0, n); }
  tick(t: number, p: THREE.Vector3) {
    if (t < this.next) return; this.next = t + 0.7; for (const { l, d } of this.close(p, 3, (q) => q.taken > 0)) if (d < 420 && this.roofs.size < 14) this.roof(l);
    const near = this.close(p, 1)[0], l = near && near.d < 45 ? near.l : null, id = l ? `${l.id}/${l.taken}/${l.mine}/${l.top}` : ""; if (this.board?.id === id) return; if (this.board) { const o = this.board.o; o.removeFromParent(); o.geometry.dispose(); const m = o.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); this.board = null; } if (!l) return;
    // The plate under the sign says where you are and whether there is room.
    const say = l.mine ? `You live on floor ${l.mine}` : l.taken >= l.floors ? "Every floor is taken" : `${l.price.toLocaleString("en-US")} credits`, sub = l.mine ? "" : l.top ? `${l.top} lives here` : "Nobody lives here yet", tex = canvasTex(620, 250, (x) => { x.fillStyle = "#0c0f14"; x.beginPath(); x.roundRect(0, 0, 620, 250, 34); x.fill(); x.textBaseline = "middle"; x.fillStyle = "#fff"; let f = 40; do { x.font = `800 ${f}px Figtree, Arial, sans-serif`; f -= 2; } while (x.measureText(l.name).width > 560 && f > 20); x.fillText(l.name, 30, 58); x.fillStyle = l.mine ? "#ffc14a" : l.taken >= l.floors ? "#f4f6ff" : "#d3f82b"; x.font = "800 54px Figtree, Arial, sans-serif"; x.fillText(say, 30, 130); x.fillStyle = "rgba(255,255,255,.8)"; x.font = "600 34px Figtree, Arial, sans-serif"; x.fillText(sub, 30, 198, 560); });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.75), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, side: THREE.DoubleSide })), d = this.door(l)!, yaw = Math.atan2(l.dx - l.x, l.dz - l.z); o.position.set(d.x + Math.cos(yaw) * 1.3, d.y + 1.85, d.z - Math.sin(yaw) * 1.3).add(V(Math.sin(yaw) * 0.12, 0, Math.cos(yaw) * 0.12)); o.rotation.y = yaw; this.s.scene.add(o); this.board = { id, o };
  }
  /** Builds the terrace on the roof, once, and gives the place where the lift comes up. */
  roof(l: Lot): Roof {
    const was = this.roofs.get(l.id); if (was) return was; const s = this.s, M = s.map!, y = M.top(l.b), R = clamp(l.r - 0.6, 6.5, 13), k = R / 13, yaw = Math.atan2(l.dx - l.x, l.dz - l.z), g = new THREE.Group(); g.position.set(l.x, y, l.z); g.rotation.y = yaw;
    const st = new Shape(), wo = new Shape(), li = new Shape(), W = 5.4 * k + 1.4, D = 3.2 * k + 0.9, hz = -R + D + 1.1 * k, H = 3; // everything looks towards the street: +z
    st.add(cyl(R, R, 0.24, 72), "#b98f63", [0, 0.12, 0]).add(new THREE.TorusGeometry(R - 0.05, 0.1, 8, 96), "#e9e6de", [0, 0.26, 0], 1, [Math.PI / 2, 0, 0]);
    const posts = 28; for (let i = 0; i < posts; i++) { const a = (i / posts) * Math.PI * 2; st.add(cyl(0.03, 0.03, 1, 6), "#dfe3e8", [Math.cos(a) * (R - 0.12), 0.74, Math.sin(a) * (R - 0.12)]); } st.add(new THREE.TorusGeometry(R - 0.12, 0.045, 8, 96), "#dfe3e8", [0, 1.24, 0], 1, [Math.PI / 2, 0, 0]);
    // The house: a stone floor, a thin roof, glass all round.
    st.add(box(W * 2, 0.14, D * 2), "#d9d4c9", [0, 0.3, hz]).add(box(W * 2 + 1, 0.26, D * 2 + 1.5), "#f1efe9", [0, 0.36 + H, hz + 0.3]).add(box(W * 2 - 0.4, H, 0.16), "#6b4a31", [0, 0.36 + H / 2, hz - D + 0.1]); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) st.add(box(0.14, H, 0.14), "#2a2d33", [a * (W - 0.1), 0.36 + H / 2, hz + b * (D - 0.1)]);
    li.add(box(W * 2 - 0.6, 0.05, 0.12), "#fff0cf", [0, 0.2 + H, hz + D - 0.4]).add(box(W * 2 - 0.6, 0.05, 0.12), "#fff0cf", [0, 0.2 + H, hz - D + 0.5]).add(new THREE.TorusGeometry(R + 0.04, 0.045, 6, 110), l.mine ? "#ffc14a" : "#d3f82b", [0, 0.1, 0], 1, [Math.PI / 2, 0, 0]);
    const f = hz; wo.add(box(2.1, 0.34, 2), "#efe9dd", [-W + 1.6, 0.72, f - D + 1.3]).add(box(2.2, 0.22, 2.1), "#9a6b42", [-W + 1.6, 0.46, f - D + 1.3]).add(box(2.2, 0.9, 0.12), "#6b4a31", [-W + 1.6, 0.85, f - D + 0.28]).add(box(1.9, 0.14, 0.5), "#ffffff", [-W + 1.6, 0.95, f - D + 0.66]).add(box(2.1, 0.06, 0.8), "#c8563a", [-W + 1.6, 0.91, f - D + 1.85])
      .add(box(3, 0.4, 0.95), "#56727a", [W - 2.3, 0.6, f - D + 0.9]).add(box(3, 0.55, 0.24), "#4a646b", [W - 2.3, 1.02, f - D + 0.52]).add(box(0.95, 0.4, 1.4), "#56727a", [W - 1.1, 0.6, f - D + 1.9]).add(cyl(0.55, 0.55, 0.08, 28), "#e8e4da", [W - 2.7, 0.78, f - D + 2.2]).add(cyl(0.07, 0.2, 0.42, 12), "#2a2d33", [W - 2.7, 0.57, f - D + 2.2]);
    const glass = new THREE.MeshPhysicalMaterial({ color: "#d6edf5", transparent: true, opacity: 0.14, roughness: 0.03, clearcoat: 1, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false }), pane = (w: number, x: number, z: number, r: number) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, H), glass); q.position.set(x, 0.36 + H / 2, z); q.rotation.y = r; g.add(q); }; pane(D * 2, -W, hz, Math.PI / 2); pane(D * 2, W, hz, Math.PI / 2); pane(W - 1.1, -(W + 1.1) / 2, hz + D, 0); pane(W - 1.1, (W + 1.1) / 2, hz + D, 0);
    const lamp = glow("#ffdca8", 9 * k + 2, 0.3); lamp.position.set(0, 2.3, hz); g.add(lamp);
    // Outside: a warm pool, two chairs, plants, and the lift.
    const px = R * 0.5, pz = R * 0.28, pr = 1.25 + 0.75 * k; st.add(new THREE.TorusGeometry(pr, 0.2, 10, 56), "#efece5", [px, 0.62, pz], 1, [Math.PI / 2, 0, 0]).add(cyl(pr + 0.16, pr + 0.16, 0.5, 56), "#7d5a3a", [px, 0.42, pz]); const water = new THREE.Mesh(new THREE.CircleGeometry(pr - 0.05, 48), new THREE.MeshStandardMaterial({ color: "#3fc6d8", emissive: "#1c8fa3", emissiveIntensity: 0.55, roughness: 0.08, metalness: 0.1 })); water.rotation.x = -Math.PI / 2; water.position.set(px, 0.7, pz); g.add(water);
    for (const [x, z] of [[-0.85, 0], [0.85, 0]]) wo.add(box(0.72, 0.12, 1.5), "#e8dcc4", [x, 0.52, R * 0.62 + z]).add(box(0.72, 0.8, 0.12), "#e8dcc4", [x, 0.86, R * 0.62 - 0.72], 1, [-0.45, 0, 0]).add(box(0.62, 0.24, 1.3), "#6b4a31", [x, 0.36, R * 0.62]);
    for (let i = 0; i < 22; i++) { const a = 0.5 + i * 0.1, q = R - 0.85; wo.add(sph(0.3 + (i % 3) * 0.09, 9, 7), ["#4c6a38", "#5c7a40", "#3f5c33"][i % 3], [-Math.cos(a) * q, 0.62, Math.sin(a) * q * 0.96 - R * 0.1]); } wo.add(new THREE.TorusGeometry(R - 0.85, 0.24, 8, 40, 2.2), "#8c8a84", [0, 0.38, -R * 0.1], 1, [Math.PI / 2, 0, Math.PI - 2.75]);
    const pg = palmGeometry(this.rich), pm = this.m.rough.clone(); pm.side = THREE.DoubleSide; const at = [[-R * 0.62, R * 0.36], [R * 0.72, -R * 0.12]], im = new THREE.InstancedMesh(pg, pm, at.length), o = new THREE.Object3D(); at.forEach(([x, z], i) => { o.position.set(x, 0.3, z); o.rotation.y = i * 2 + l.id; o.scale.setScalar(0.42 + 0.1 * i); o.updateMatrix(); im.setMatrixAt(i, o.matrix); st.add(cyl(0.55, 0.42, 0.7, 20), "#d9d4c9", [x, 0.55, z]); }); im.castShadow = true; g.add(im);
    const lx = -R * 0.5, lz = R * 0.74; st.add(box(1.7, 2.5, 0.12), "#2a2d33", [lx, 1.5, lz - 0.7]).add(box(1.9, 0.14, 1.6), "#2a2d33", [lx, 2.75, lz]).add(cyl(0.72, 0.72, 0.06, 32), "#2a2d33", [lx, 0.27, lz]); li.add(new THREE.TorusGeometry(0.72, 0.04, 6, 40), "#d3f82b", [lx, 0.31, lz], 1, [Math.PI / 2, 0, 0]).add(box(1.3, 0.05, 0.06), "#d3f82b", [lx, 2.62, lz - 0.6]);
    const a = st.mesh(this.m.rough), b = wo.mesh(this.m.rough); for (const q of [a, b]) q.castShadow = q.receiveShadow = true; g.add(a, b, li.mesh(this.m.glow)); s.scene.add(g);
    const w = (x: number, z: number) => V(l.x + x * Math.cos(yaw) + z * Math.sin(yaw), y + 0.24, l.z - x * Math.sin(yaw) + z * Math.cos(yaw)); s.solid({ x: l.x, z: l.z, hx: R, hz: R, y0: y - 0.5, y1: y + 0.24, round: true });
    { const n = Math.max(3, Math.round(W * 1.6)); for (let i = 0; i <= n; i++) { const q = w(-W + (2 * W * i) / n, hz - D + 0.1); s.solid({ x: q.x, z: q.z, hx: 0.36, hz: 0.36, y0: y, y1: y + H + 0.2, round: true }); } } { const q = w(px, pz); s.solid({ x: q.x, z: q.z, hx: pr + 0.16, hz: pr + 0.16, y0: y, y1: y + 0.7, round: true }); }
    const r: Roof = { lot: l, lift: w(lx, lz), y }; this.roofs.set(l.id, r); return r;
  }
}
