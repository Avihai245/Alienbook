// A dark room with soft lights, where your car or ship turns in front of you. It is drawn apart from the world and handed over as a picture.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { ShipKind } from "../data";
import type { OwnCar } from "../estate";
import { loadCar, makeCar, makeShip, type CarMesh, type ShipMesh } from "./craft";
import { makePiece } from "./pieces";
import { freeScene, glowTexture, type Mats } from "./util";

export type Shown = { car: OwnCar } | { ship: ShipKind; color: string } | { piece: string };
export class Studio {
  private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(28, 2, 0.1, 120); private env: THREE.WebGLRenderTarget; private stand = new THREE.Group(); private made = ""; private car: CarMesh | null = null; private ship: ShipMesh | null = null; private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private out = new OutputPass(); private px: Uint8ClampedArray<ArrayBuffer>; private far = 9.5; private top = 2.2;
  constructor(private gl: THREE.WebGLRenderer, private mats: Mats, private w: number, private h: number) {
    this.a = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }); this.b = new THREE.WebGLRenderTarget(w, h); this.px = new Uint8ClampedArray(w * h * 4); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    const p = new THREE.PMREMGenerator(gl); this.env = p.fromScene(new RoomEnvironment(), 0.03); p.dispose(); const s = this.scene; s.environment = this.env.texture; s.environmentIntensity = 0.7; s.background = new THREE.Color("#14151d");
    const fm = new THREE.MeshStandardMaterial({ color: "#101119", roughness: 0.9, envMapIntensity: 0.15 }); fm.onBeforeCompile = (q) => { q.uniforms.uWall = { value: new THREE.Color("#14151d") }; q.vertexShader = "varying vec2 vF;\n" + q.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vF=position.xy;"); q.fragmentShader = "varying vec2 vF; uniform vec3 uWall;\n" + q.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight=mix(outgoingLight,uWall,smoothstep(4.,17.,length(vF)));\n#include <opaque_fragment>"); }; const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64), fm); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; const pool = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.MeshBasicMaterial({ map: glowTexture(), color: "#4a5690", transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.01;
    const key = new THREE.SpotLight("#fff1dc", 210, 40, 0.62, 0.7); key.position.set(4.5, 8, 6.5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006; const rim = new THREE.SpotLight("#8a9aff", 160, 40, 0.8, 0.9); rim.position.set(-6, 5.5, -6); const wall = new THREE.Mesh(new THREE.SphereGeometry(45, 24, 16), new THREE.MeshBasicMaterial({ color: "#14151d", side: THREE.BackSide, fog: false })); s.add(wall, floor, pool, key, rim, key.target, rim.target, this.stand);
  }
  private clear() { this.car = this.ship = null; freeScene(this.stand, new Set(Object.values(this.mats))); this.stand.clear(); }
  /** Draws what you ask for, turned by `turn`, into a canvas on the page. */
  draw(q: Shown, turn: number, t: number, to: CanvasRenderingContext2D) {
    const made = JSON.stringify(q); if (made !== this.made) {
      this.made = made; this.clear(); if ("car" in q) { void loadCar(q.car.look).catch(() => {}); const c = (this.car = makeCar(q.car.look, q.car.paint, this.mats, q.car)); c.driven(false); this.stand.add(c.root); this.far = Math.max(7.7, c.len * 1.62); } else if ("piece" in q) { const o = makePiece(q.piece, this.mats); o.scale.setScalar(4.4); this.stand.add(o); const b = new THREE.Box3().setFromObject(o); this.top = b.max.y; this.far = Math.max(6.4, this.top * 2.75); } else { const s = (this.ship = makeShip(q.ship, q.color, this.mats)); s.root.position.y = 1.9; this.stand.add(s.root); this.far = Math.max(9.4, s.size * 2.9); }
    }
    this.stand.rotation.y = turn; this.car?.far(5); this.ship?.tick(t, 0.5); const high = this.car ? 0.72 : "piece" in q ? this.top * 0.5 : 1.75, c = this.cam; c.position.set(0, high + this.far * 0.14, this.far); c.lookAt(0, high, 0); const g = this.gl, auto = g.shadowMap.autoUpdate; g.shadowMap.autoUpdate = true; g.setRenderTarget(this.a); g.clear(); g.render(this.scene, c); this.out.renderToScreen = false; this.out.render(g, this.b, this.a, 0, false); g.readRenderTargetPixels(this.b, 0, 0, this.w, this.h, this.px); g.setRenderTarget(null); g.shadowMap.autoUpdate = auto;
    // The picture comes upside down.
    const row = this.w * 4, tmp = new Uint8ClampedArray(row); for (let i = 0; i < this.h >> 1; i++) { const u = i * row, v = (this.h - 1 - i) * row; tmp.set(this.px.subarray(u, u + row)); this.px.copyWithin(u, v, v + row); this.px.set(tmp, v); } to.putImageData(new ImageData(this.px, this.w, this.h), 0, 0);
  }
  free() { this.clear(); this.env.dispose(); this.a.dispose(); this.b.dispose(); this.out.dispose(); freeScene(this.scene, new Set(Object.values(this.mats))); }
}
