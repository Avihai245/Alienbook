import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Moves towards a value at a rate that does not depend on the frame rate. */
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const turn = (a: number, b: number, k: number, dt: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * (1 - Math.exp(-k * dt)); };
export function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const h2 = (x: number, y: number) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v);
}
export function fbm(x: number, y: number, o = 4) { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; a *= 0.5; } return s; }

/** Collects simple shapes, each with its own colour, into one mesh, so a whole character or car is a few draw calls. */
export class Shape {
  private list: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, p: number[] = [0, 0, 0], s: number | number[] = 1, r: number[] = [0, 0, 0]) {
    const sc = typeof s === "number" ? [s, s, s] : s;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])), new THREE.Vector3(sc[0], sc[1], sc[2]));
    const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", g.attributes.position.clone()); out.setAttribute("normal", g.attributes.normal.clone());
    out.setAttribute("color", new THREE.BufferAttribute(col, 3));
    out.setIndex(g.index ? g.index.clone() : Array.from({ length: n }, (_, i) => i));
    out.applyMatrix4(m); this.list.push(out); g.dispose(); return this;
  }
  get size() { return this.list.length; }
  geometry() { const g = mergeGeometries(this.list, false); for (const x of this.list) x.dispose(); this.list = []; return g; }
  mesh(mat: THREE.Material) { return new THREE.Mesh(this.geometry(), mat); }
}
export const sph = (r = 1, w = 18, h = 12) => new THREE.SphereGeometry(r, w, h);
export const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
export const cap = (r: number, l: number, n = 10) => new THREE.CapsuleGeometry(r, l, 5, n);
export const cyl = (a: number, b: number, h: number, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
export const cone = (r: number, h: number, n = 10) => new THREE.ConeGeometry(r, h, n);

export type Mats = ReturnType<typeof makeMats>;
/** The few materials everything shares. */
export function makeMats() {
  return {
    skin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.04 }),
    gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.2 }),
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.55 }),
    hull: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.9 }),
    rough: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),
    flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
}
/** A light that is drawn, not computed: a soft bright spot. */
let glowTex: THREE.CanvasTexture | null = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d")!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.18, "rgba(255,255,255,.55)"); g.addColorStop(0.5, "rgba(255,255,255,.12)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (glowTex = new THREE.CanvasTexture(c));
}
export function glow(color: THREE.ColorRepresentation, size: number, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  s.scale.setScalar(size); return s;
}
export function points(at: THREE.Vector3[], colors: THREE.ColorRepresentation[], size: number, opacity = 1) {
  const g = new THREE.BufferGeometry().setFromPoints(at), c = new Float32Array(at.length * 3), k = new THREE.Color();
  at.forEach((_, i) => { k.set(colors[i % colors.length]); c.set([k.r, k.g, k.b], i * 3); });
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTexture(), size, vertexColors: true, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  p.frustumCulled = false; return p;
}
/** Frees everything a scene holds on the graphics card. Shared materials are kept. */
export function freeScene(root: THREE.Object3D, keep: Set<THREE.Material>) {
  root.traverse((o) => {
    if (o.userData.shared) { (o as THREE.SkinnedMesh).skeleton?.dispose(); return; } // bodies are kept for the next world
    const m = o as THREE.Mesh; if (m.geometry && !(o instanceof THREE.Sprite)) m.geometry.dispose();
    if (o.userData.keepMaterial) return;
    for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
      if (keep.has(x)) continue;
      for (const v of Object.values(x)) if (v instanceof THREE.Texture && v !== glowTex) v.dispose();
      x.dispose();
    }
    if (o instanceof THREE.InstancedMesh) o.dispose();
  });
}

/** Loads a model. Its pictures are read as ordinary images, which the site's security rules allow; the loader's own way is blocked by them. */
export function loadModel(name: string) {
  const l = new GLTFLoader(); l.register((p) => { (p as unknown as { textureLoader: THREE.TextureLoader }).textureLoader = new THREE.TextureLoader(); return { name: "plain-images" }; });
  return l.loadAsync(`/games/worlds/${name}.glb`);
}
/** The dark under a car: deep between the wheels, soft at the edge. */
let underTex: THREE.Texture | null = null;
export function under(w: number, l: number) {
  if (!underTex) { const c = document.createElement("canvas"); c.width = 64; c.height = 128; const x = c.getContext("2d")!; x.shadowColor = "rgba(0,0,0,1)"; x.fillStyle = "#000"; x.shadowOffsetX = 300; for (const [b, a, e] of [[14, 0.5, 13], [7, 0.62, 17]]) { x.shadowBlur = b; x.globalAlpha = a; x.beginPath(); x.roundRect(e - 300, e, 64 - e * 2, 128 - e * 2, 8); x.fill(); } underTex = new THREE.CanvasTexture(c); }
  const g = new THREE.PlaneGeometry(w * 1.5, l * 1.24); g.rotateX(-Math.PI / 2); g.translate(0, 0.05, 0); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: underTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -10 })); m.renderOrder = 2; return m;
}
