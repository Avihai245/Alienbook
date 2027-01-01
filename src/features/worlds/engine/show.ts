// What happens over the city on the hour: the lights, the mothership, the thing that came down. Where it is follows from the
// clock, so everybody in the same city sees the same thing in the same place.
import * as THREE from "three";
import { LIVE_MS, pathOf, type Now } from "../live";
import { makeShip, type ShipMesh } from "./craft";
import { Puffs } from "./effects";
import type { Surface } from "./surface";
import { clamp, freeScene, glow, rng, smooth, type Mats } from "./util";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Bit = { at: THREE.Vector3; from: THREE.Vector3; o: THREE.Group; body: THREE.Object3D; tail: THREE.Mesh | null; wait: number; got: boolean; down: boolean };
const DARK = new THREE.Color("#3a3634"), FIRE = new THREE.Color("#ff8a3a");
export class Show {
  root = new THREE.Group(); /** Seconds stayed, or pieces brought in. */ k = 0; done = false; /** The middle of it, in the air or on the ground. */ at = V(); /** It is one you are close to now. */ close = false;
  private hull: ShipMesh; private bits: Bit[] = []; private lamps: THREE.Sprite[] = []; private t = 0; private o: THREE.Vector3; private light = { value: new THREE.Color(1, 1, 1) }; private smoke: Puffs; private fire: Puffs; private due = 0; private was = V(); private dir = V(0, 0, 1); private beam: THREE.Mesh | null = null; private r: () => number;
  constructor(private s: Surface, mats: Mats, readonly now: Now, private ms: () => number, high: boolean, private sound: (k: "thud" | "arrive" | "pass", at: THREE.Vector3) => void) {
    const { live, id } = now, r = (this.r = rng(id * 131 + 7)); this.o = V(s.spawn.x, 0, s.spawn.z); this.smoke = new Puffs(high ? 90 : 40, false, this.light); this.fire = new Puffs(high ? 110 : 50, true, this.light); this.hull = makeShip(live.ship, live.key === "lights" ? "#ffb25a" : "#ffcf8a", mats);
    const size = { lights: 62, mother: 118, chase: 9, fall: 6.5, stones: 1 }[live.key]; this.hull.root.scale.setScalar(size / this.hull.size); this.root.add(this.hull.root, this.smoke.mesh, this.fire.mesh); if (live.key === "stones") this.hull.root.visible = false; this.hull.root.traverse((x) => { x.castShadow = live.key === "fall"; x.frustumCulled = live.key === "fall" || live.key === "chase"; });
    this.move(0); if (live.key === "fall") { const q = s.map?.spot(r, this.at, 20, 190, (e) => e.kind < 7 && !e.high, { x: 0, y: 0, z: 0, dx: 0, dz: 0 }); if (q) this.at.set(q.x - q.dz * 9, q.y, q.z + q.dx * 9); this.at.y = s.floor(this.at.x, this.at.z, this.at.y + 4); this.hull.root.position.copy(this.at).add(V(0, 0.7, 0)); this.hull.root.rotation.set(0.5, r() * 6, 0.34); const g = glow("#ff7a2a", 26, 0.5); g.position.copy(this.at).add(V(0, 2, 0)); this.root.add(g); }
    if (live.key === "lights") for (let i = 0; i < 7; i++) { const g = glow("#ffc47a", 30, 0.95); this.lamps.push(g); this.root.add(g); }
    if (live.key === "chase") { const g = glow("#cfe4ff", 34, 0.5); this.lamps.push(g); this.root.add(g); }
    if (live.key === "mother") { const g = new THREE.CylinderGeometry(9, 46, 1, 40, 1, true); g.translate(0, -0.5, 0); this.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 } }, vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying vec2 u; uniform float uT; void main(){ float r=.5+.5*sin(u.y*60.+uT*3.); gl_FragColor=vec4(vec3(1.,.82,.5)*(.10+.07*r)*smoothstep(0.,.22,u.y),1.); }" })); this.root.add(this.beam); }
    if (live.how === "gather") for (let i = 0; i < live.n; i++) {
      const c = this.at, q = s.map?.spot(r, c, live.key === "fall" ? 14 : 20, live.key === "fall" ? 130 : 210, (e) => e.kind < 7 && !e.high, { x: 0, y: 0, z: 0, dx: 0, dz: 0 }), p = q ? V(q.x - q.dz * (r() * 9 - 4.5), q.y, q.z + q.dx * (r() * 9 - 4.5)) : V(c.x + (r() - 0.5) * 200, 0, c.z + (r() - 0.5) * 200); p.y = s.floor(p.x, p.z, p.y + 2.5); s.push(p, 0.8, 1.4);
      const o = new THREE.Group(), body = this.piece(live.key, r, mats), col = live.key === "stones" ? "#ff9a4a" : live.key === "mother" ? "#ffe08a" : "#9adcff", gl = glow(col, live.key === "fall" ? 5 : 8, 0.8); gl.position.y = 0.9; o.add(body, gl); let tail: THREE.Mesh | null = null;
      if (live.key !== "fall") { const len = live.key === "stones" ? 70 : 46, g = new THREE.CylinderGeometry(live.key === "stones" ? 2.4 : 1.1, 0.5, len, 14, 1, true); g.translate(0, len / 2, 0); tail = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(col) }, uA: { value: 1 } }, vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying vec2 u; uniform vec3 uC; uniform float uA; void main(){ gl_FragColor=vec4(uC*1.5*pow(1.-u.y,2.)*uA,1.); }" })); o.add(tail); }
      const from = live.key === "stones" ? p.clone().add(V(-260 - r() * 120, 420, 180 * (r() - 0.5))) : live.key === "mother" ? this.at.clone().add(V((r() - 0.5) * 60, -30, (r() - 0.5) * 60)) : p.clone(); o.position.copy(from); this.root.add(o); this.bits.push({ at: p, from, o, body, tail, wait: live.key === "fall" ? 0 : 1.5 + i * 3.2, got: false, down: live.key === "fall" }); if (live.key === "fall") o.position.copy(p);
    }
    s.scene.add(this.root);
  }
  private piece(key: string, r: () => number, mats: Mats): THREE.Object3D {
    if (key === "stones") { const g = new THREE.IcosahedronGeometry(0.62, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.78 + 0.34 * Math.abs(Math.sin(p.getX(i) * 7.1 + p.getY(i) * 4.3) * Math.cos(p.getZ(i) * 5.7)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.82, p.getZ(i) * k); } g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: "#2a2220", roughness: 0.75, metalness: 0.35, emissive: "#ff4a12", emissiveIntensity: 0.34 })); m.position.y = 0.35; return m; }
    if (key === "mother") { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.SphereGeometry(0.72, 28, 18), new THREE.MeshPhysicalMaterial({ color: "#e8dcc0", metalness: 0.9, roughness: 0.18, clearcoat: 1 })), b = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.06, 10, 44), new THREE.MeshBasicMaterial({ color: "#ffe9a8", toneMapped: false })); b.rotation.x = Math.PI / 2; g.add(a, b); g.position.y = 1; return g; }
    const w = 0.7 + r() * 0.9, sh = new THREE.PlaneGeometry(w, w * 0.7, 8, 6), p = sh.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 4 + w * 9) * 0.13 + Math.cos(p.getY(i) * 6) * 0.08); sh.computeVertexNormals(); void mats; const m = new THREE.Mesh(sh, new THREE.MeshPhysicalMaterial({ color: "#b8bcc4", metalness: 1, roughness: 0.24, side: THREE.DoubleSide, iridescence: 0.7 })); m.rotation.set(-1.2, 0, r() * 6); m.position.y = 0.35; m.castShadow = true; return m;
  }
  /** Seconds since it began, by everybody's clock. */
  private clock() { return (this.ms() - this.now.starts) / 1000; }
  private move(dt: number) { const [x, y, z] = pathOf(this.now.live.key, this.now.id, this.clock()); this.was.copy(this.at); if (this.now.live.key === "fall" && dt) return; this.at.set(this.o.x + x, 0, this.o.z + z); const g = this.now.live.key === "chase" || this.now.live.key === "fall" ? this.s.height(this.at.x, this.at.z) : 0; this.at.y = y + Math.max(0, g); if (dt) { const d = V().subVectors(this.at, this.was); if (d.lengthSq() > 1e-4) this.dir.lerp(d.normalize(), 1 - Math.exp(-dt * 4)).normalize(); } }
  /** One step. Gives back "piece" when you brought one in, and "done" when it was the last. */
  tick(dt: number, me: THREE.Vector3, mode: string, night: number): "piece" | "done" | null {
    this.t += dt; const { live, left } = { live: this.now.live, left: this.now.starts + LIVE_MS - this.ms() }; this.move(dt); this.light.value.setScalar(0.2 + (1 - night) * 0.75); const q = this.hull.root, far = Math.hypot(me.x - this.at.x, me.z - this.at.z); let out: "piece" | "done" | null = null; const arrive = smooth(0, 7, this.t), go = smooth(0, 20_000, left);
    if (live.key === "lights") { q.position.copy(this.at); q.position.y += (1 - go) * 400; q.rotation.y = Math.atan2(this.dir.x, this.dir.z); const fx = Math.sin(q.rotation.y), fz = Math.cos(q.rotation.y); this.lamps.forEach((g, i) => { const k = i - 3, a = Math.abs(k) / 3; g.position.set(q.position.x - fz * k * 17 * -1 + fx * (34 - a * 84), q.position.y - 6, q.position.z + fx * k * 17 * -1 + fz * (34 - a * 84)); g.material.opacity = (0.55 + night * 0.4 + 0.08 * Math.sin(this.t * 1.3 + i * 2)) * arrive; }); }
    else if (live.key === "mother") { q.position.copy(this.at); q.position.y += (1 - arrive) * 260 + (1 - go) * 500 + Math.sin(this.t * 0.25) * 3; q.rotation.y = this.t * 0.02; const b = this.beam!; b.position.copy(q.position).add(V(0, -18, 0)); b.scale.set(1, q.position.y - 18, 1); (b.material as THREE.ShaderMaterial).uniforms.uT.value = this.t; b.visible = arrive > 0.95 && go > 0.95; }
    else if (live.key === "chase") { q.position.copy(this.at); q.rotation.set(0, Math.atan2(this.dir.x, this.dir.z), 0); this.lamps[0].position.copy(this.at); }
    this.hull.tick(this.t, live.key === "chase" ? 1 : 0.4);
    if (live.key === "fall") { this.due += dt * 9; while (this.due > 1) { this.due--; const j = () => (Math.random() - 0.5) * 2; this.smoke.add(this.at.x + j() * 1.6, this.at.y + 2.4, this.at.z + j() * 1.6, j() + 1.2, 5.5 + Math.random() * 2, j(), { size: 2.6, grow: 4.4, life: 6.5, alpha: 0.5, color: DARK, drag: 0.12, lift: 0.5 }); if (Math.random() < 0.6) this.fire.add(this.at.x + j() * 2, this.at.y + 1.2, this.at.z + j() * 2, j(), 3.4, j(), { size: 1.1, grow: 0.8, life: 0.7, alpha: 0.5, color: FIRE, drag: 0.4, lift: 1 }); } }
    for (const b of this.bits) {
      if (b.got) continue; const k = clamp((this.t - b.wait) / (live.key === "stones" ? 1.5 : 7), 0, 1); b.o.visible = b.down || k > 0; if (!b.down) { const e = live.key === "stones" ? k : 1 - (1 - k) ** 2.2; b.o.position.lerpVectors(b.from, b.at, e); if (b.tail && live.key === "stones") { b.tail.quaternion.setFromUnitVectors(UP, V().subVectors(b.from, b.at).normalize()); this.fire.add(b.o.position.x, b.o.position.y, b.o.position.z, 0, 0, 0, { size: 2.6, grow: 1, life: 0.5, alpha: 0.5, color: FIRE }); }
        if (k >= 1) { b.down = true; if (live.key === "stones") { if (b.tail) b.tail.visible = false; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; this.smoke.add(b.at.x, b.at.y + 0.3, b.at.z, Math.cos(a) * 9, 2.5, Math.sin(a) * 9, { size: 1, grow: 4.5, life: 1.6, alpha: 0.4, color: DARK, drag: 2 }); } } this.sound(live.key === "stones" ? "thud" : "arrive", b.at); } }
      b.body.rotation.y += dt * (live.key === "mother" ? 1 : 0.35); if (b.down && live.key === "mother" && b.tail) ((b.tail.material as THREE.ShaderMaterial).uniforms.uA.value as number) = 0.45 + 0.2 * Math.sin(this.t * 3);
      if (!this.done && b.down && Math.hypot(b.at.x - me.x, b.at.z - me.z) < (mode === "ship" ? 9 : live.r) && Math.abs(b.at.y - me.y) < (mode === "ship" ? 14 : 5)) { b.got = true; b.o.visible = false; this.k++; out = "piece"; if (this.k >= live.n) { this.done = true; out = "done"; } break; }
    }
    this.close = live.how === "stay" && far < live.r && (live.key !== "chase" || (mode === "ship" && Math.abs(me.y - this.at.y) < live.r)); if (this.close && !this.done && arrive >= 1) { this.k = Math.min(live.n, this.k + dt); if (this.k >= live.n) { this.done = true; out = "done"; } }
    this.smoke.step(dt); this.fire.step(dt); return out;
  }
  /** Where to go now. */
  target(me: THREE.Vector3): { at: THREE.Vector3; r: number; label: string } | null {
    const { live } = this.now; if (live.how === "stay") return { at: live.key === "chase" ? this.at : V(this.at.x, this.s.floor(this.at.x, this.at.z, 60), this.at.z), r: 9, label: live.name };
    let b: Bit | null = null, d = 1e9; for (const q of this.bits) if (!q.got) { const l = q.at.distanceTo(me) + (q.down ? 0 : 900); if (l < d) { d = l; b = q; } } return b && { at: b.at, r: 4, label: live.piece! };
  }
  /** Pieces that still lie there, for the map. */
  get left() { return this.bits.filter((b) => !b.got && b.down).map((b) => b.at); }
  free(keep: Set<THREE.Material>) { this.root.removeFromParent(); freeScene(this.root, keep); void this.r; }
}
const UP = V(0, 1, 0);
