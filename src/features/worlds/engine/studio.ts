// The shop floor: a dark room with soft lights, where the thing you look at turns in front of you.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { BeingKey, ShipKind } from "../data";
import { glowOf, itemOf, type Item, type Wear } from "../shop";
import type { CarLook } from "../garage";
import { makeBeing, type Figure } from "./beings";
import { makeCar, makeShip, type CarMesh, type ShipMesh } from "./craft";
import { suitTime } from "./style";
import { damp, freeScene, glowTexture, lerp, type Mats } from "./util";

export type Show = { item: Item | null; wear: Wear; being: BeingKey; ship: ShipKind };
/** A light that runs through every colour. */
export const spectrum = (t: number, out = new THREE.Color()) => out.setHSL((t * 0.12) % 1, 1, 0.6);
export class Studio {
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 1, 0.1, 200); turn = -0.35; private to = -0.35; private t = 0; private idle = 0; private env: THREE.WebGLRenderTarget; private stand = new THREE.Group(); private fig: Figure | null = null; private ship: ShipMesh | null = null; private car: CarMesh | null = null; private made = ""; private far = 6; private high = 1; private aim = { far: 6, high: 1 }; private key: THREE.SpotLight; private wild: { color: THREE.Color }[] = []; private jump = 0;
  constructor(private gl: THREE.WebGLRenderer, private mats: Mats) {
    const p = new THREE.PMREMGenerator(gl); this.env = p.fromScene(new RoomEnvironment(), 0.03); p.dispose(); const s = this.scene; s.environment = this.env.texture; s.environmentIntensity = 0.62; s.background = new THREE.Color("#0b0c14"); s.fog = new THREE.Fog("#0b0c14", 14, 42);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ color: "#090a12", roughness: 0.95, metalness: 0, envMapIntensity: 0.12 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: glowTexture(), color: "#3a4a8a", transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.01; s.add(pool);
    this.key = new THREE.SpotLight("#fff1dc", 190, 40, 0.62, 0.7); this.key.position.set(4.5, 8, 6.5); this.key.castShadow = true; this.key.shadow.mapSize.set(1024, 1024); this.key.shadow.bias = -0.0006; const rim = new THREE.SpotLight("#7a8cff", 150, 40, 0.8, 0.9); rim.position.set(-6, 5.5, -6); s.add(this.key, rim, this.key.target, rim.target, this.stand);
  }
  show(q: Show) {
    const i = q.item, k = i?.kind, w: Wear = i ? { ...q.wear, [i.kind]: i.key } : q.wear, car = k === "car" || k === "finish" || k === "glow", made = JSON.stringify([w, q.being, car, k === "glow"]); if (made === this.made) return; this.made = made; this.clear(); const glow = glowOf(w), trim = { finish: w.finish, glow };
    if (car) {
      const look: CarLook = itemOf(w.car)?.look ?? "one", c = makeCar(look, w.paint ?? "#c8102e", this.mats, trim); this.car = c; c.far(5); c.root.traverse((o) => { if ((o as THREE.Mesh).geometry instanceof THREE.PlaneGeometry && o.position.z > 2) o.visible = false; }); this.stand.add(c.root); this.aim = { far: 9.6, high: 0.7 };
      if (k !== "car") { this.ship = makeShip(q.ship, "#a0d8ff", this.mats, trim); this.ship.root.position.set(-2.4, 3.1, -5.2); this.ship.root.rotation.y = 0.5; this.stand.add(this.ship.root); this.aim = { far: 17, high: 1.7 }; }
      if (i?.key === "glow_spectrum" || w.glow === "glow_spectrum") this.stand.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (m && !Array.isArray(m) && m.blending === THREE.AdditiveBlending && m.color && m.map === glowTexture()) this.wild.push(m); });
    } else { this.fig = makeBeing(q.being, this.mats, { wear: w }); this.stand.add(this.fig.root); const H = this.fig.height; this.aim = k === "head" ? { far: H * 1.12, high: H * 0.88 } : { far: H * 2.75, high: H * 0.53 }; this.to = k === "back" ? Math.PI * 0.8 : -0.35; if (k === "back") this.jump = 1.6; }
    if (car) this.to = -0.75; this.idle = 0;
  }
  private clear() { this.fig?.root.removeFromParent(); this.fig?.free(); this.fig = null; this.ship = null; this.car = null; this.wild = []; freeScene(this.stand, new Set(Object.values(this.mats))); this.stand.clear(); }
  drag(dx: number) { this.to -= dx; this.turn -= dx; this.idle = -3; }
  /** Draws the room. `cover` says how much of the right side and of the bottom the list covers, from 0 to 1. */
  draw(dt: number, w: number, h: number, cover: { right: number; bottom: number }) {
    this.t += dt; this.idle += dt; this.jump = Math.max(0, this.jump - dt); if (this.idle > 2.5) this.to += dt * 0.32; this.turn = damp(this.turn, this.to, 5, dt); this.stand.rotation.y = this.turn; suitTime(this.t);
    this.fig?.pose(dt, { speed: 0, air: this.jump > 0.2 && this.jump < 1.3 }); if (this.fig) this.fig.root.position.y = damp(this.fig.root.position.y, this.jump > 0.2 && this.jump < 1.3 ? 0.35 : 0, 6, dt); this.ship?.tick(this.t, 0.5); this.car?.far(5); for (const m of this.wild) spectrum(this.t, m.color);
    const vw = w * (1 - cover.right), vh = h * (1 - cover.bottom), a = vw / vh, need = this.fig ? 0.62 : 1.25, wide = a < need ? need / a : 1; this.far = damp(this.far, this.aim.far, 5, dt); this.high = damp(this.high, this.aim.high, 5, dt); const c = this.cam; c.aspect = vw / vh; c.setViewOffset(vw, vh, 0, 0, w, h); c.updateProjectionMatrix();
    const d = this.far * wide, fog = this.scene.fog as THREE.Fog; fog.near = d * 1.05; fog.far = d * 2.3; c.position.set(0, this.high + d * 0.1, d); c.lookAt(0, this.high, 0); this.gl.render(this.scene, c);
  }
  free() { this.clear(); this.env.dispose(); freeScene(this.scene, new Set(Object.values(this.mats))); }
}
