// Between the worlds: planets to land on, light speed, and a black hole that leads to another galaxy.
import * as THREE from "three";
import type { Body, Galaxy } from "../data";
import { makeHole, makePlanet, makeSpaceSky } from "./shaders";
import { clamp, damp, freeScene, glow, points, rng, smooth, sph } from "./util";

export const HOLE = 58;
export class Space {
  scene = new THREE.Scene(); sky: THREE.Mesh; hole: THREE.Vector3; warp = 0; private planets: { b: Body; tick: (t: number) => void }[]; private holeMesh: THREE.Mesh; private dust: THREE.Points; private lines: THREE.LineSegments; private seeds: Float32Array;
  constructor(public g: Galaxy, tier: "high" | "low", env: THREE.Texture | null) {
    const s = this.scene, star = new THREE.Vector3(...g.star.at), r = rng(g.name.length * 91); s.environment = env; s.environmentIntensity = 0.5;
    this.sky = makeSpaceSky(g.nebula[0], g.nebula[1]); s.add(this.sky);
    const sun = new THREE.Mesh(sph(g.star.r, 48, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(g.star.color).multiplyScalar(2.2), toneMapped: false })); sun.position.copy(star); const a = glow(g.star.color, g.star.r * 9, 0.8), b = glow("#ffffff", g.star.r * 3.4, 0.7); a.position.copy(star); b.position.copy(star); s.add(sun, a, b);
    const l = new THREE.DirectionalLight(g.star.color, 3); l.position.copy(star); s.add(l, new THREE.HemisphereLight(g.nebula[1], g.nebula[0], 1.6));
    this.planets = g.bodies.map((x) => { const p = makePlanet(x, star); s.add(p.root); return { b: x, tick: p.tick }; });
    this.hole = new THREE.Vector3(...g.hole); this.holeMesh = makeHole(this.hole, HOLE, g.nebula[0], g.nebula[1], tier === "high" ? 96 : 48); s.add(this.holeMesh);
    // A belt of rocks between here and there.
    const n = tier === "high" ? 900 : 350, rock = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: "#8a7f78", roughness: 1, flatShading: true }), n), o = new THREE.Object3D(), far = g.bodies[1] ? new THREE.Vector3(...g.bodies[1].at) : new THREE.Vector3(600, 0, 0), c = new THREE.Vector3(0, 0, 0).lerp(far, 0.4), R = 780;
    for (let i = 0; i < n; i++) { const q = r() * 6.283, d = R + (r() - 0.5) * 190; o.position.set(c.x + Math.cos(q) * d, c.y + (r() - 0.5) * 70, c.z + Math.sin(q) * d); if (g.bodies.some((x) => o.position.distanceTo(new THREE.Vector3(...x.at)) < x.r * 1.6)) o.position.y += 400; o.rotation.set(r() * 6, r() * 6, r() * 6); const k = 1 + Math.pow(r(), 4) * 11; o.scale.set(k, k * (0.6 + r() * 0.5), k * (0.7 + r() * 0.4)); o.updateMatrix(); rock.setMatrixAt(i, o.matrix); } s.add(rock);
    const m = tier === "high" ? 420 : 200; this.dust = points(Array.from({ length: m }, () => new THREE.Vector3((r() - 0.5) * 240, (r() - 0.5) * 240, (r() - 0.5) * 240)), ["#ffffff", g.star.color], 0.5, 0.6); s.add(this.dust);
    this.seeds = new Float32Array(m * 3); for (let i = 0; i < m; i++) { const q = r() * 6.283, d = 5 + r() * 42; this.seeds.set([Math.cos(q) * d, Math.sin(q) * d, (r() - 0.5) * 260], i * 3); }
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(m * 6), 3)), new THREE.LineBasicMaterial({ color: "#cfe4ff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.lines.frustumCulled = false; s.add(this.lines);
  }
  /** The way up from a place on a planet, given in degrees north and east. North America faces you when you arrive. */
  over(key: string, at: [number, number]) { void key; const a = (at[0] * Math.PI) / 180, o = ((at[1] + 100) * 1.5 * Math.PI) / 180; return new THREE.Vector3(Math.sin(o) * Math.cos(a), Math.sin(a), Math.cos(o) * Math.cos(a)); }
  /** The nearest surface, and how far it is. */
  nearest(p: THREE.Vector3) { let best: Body = this.g.bodies[0], d = 1e9; for (const x of this.g.bodies) { const q = Math.hypot(p.x - x.at[0], p.y - x.at[1], p.z - x.at[2]) - x.r; if (q < d) { d = q; best = x; } } return { b: best, d }; }
  tick(t: number, dt: number, eye: THREE.Vector3, ship: THREE.Vector3, dir: THREE.Vector3, vel: THREE.Vector3, warp: number) {
    this.warp = damp(this.warp, warp, 3, dt); const u = (this.sky.material as THREE.ShaderMaterial).uniforms; u.uT.value = t; u.uWarp.value = this.warp; u.uFwd.value.copy(dir);
    (this.holeMesh.material as THREE.ShaderMaterial).uniforms.uT.value = t; this.holeMesh.visible = eye.distanceTo(this.hole) < 9000; for (const p of this.planets) p.tick(t);
    const a = this.dust.geometry.attributes.position as THREE.BufferAttribute; this.dust.position.copy(ship); for (let i = 0; i < a.count; i++) { let x = a.getX(i) - vel.x * dt, y = a.getY(i) - vel.y * dt, z = a.getZ(i) - vel.z * dt; if (Math.abs(x) > 120) x = -Math.sign(x) * 119; if (Math.abs(y) > 120) y = -Math.sign(y) * 119; if (Math.abs(z) > 120) z = -Math.sign(z) * 119; a.setXYZ(i, x, y, z); } a.needsUpdate = true; (this.dust.material as THREE.PointsMaterial).opacity = 0.6 * (1 - this.warp);
    const L = this.lines, q = L.geometry.attributes.position as THREE.BufferAttribute, len = 4 + this.warp * 90; (L.material as THREE.LineBasicMaterial).opacity = smooth(0.05, 0.8, this.warp) * 0.75; L.visible = this.warp > 0.03;
    if (L.visible) { L.position.copy(ship); L.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir); for (let i = 0; i < q.count / 2; i++) { let z = this.seeds[i * 3 + 2] - dt * (120 + this.warp * 520); if (z < -130) z += 260; this.seeds[i * 3 + 2] = z; const x = this.seeds[i * 3], y = this.seeds[i * 3 + 1]; q.setXYZ(i * 2, x, y, z); q.setXYZ(i * 2 + 1, x, y, z - len); } q.needsUpdate = true; }
  }
  /** Where ships slow down: the gate of Earth. */ slowAt: THREE.Vector3 | null = null;
  /** How fast it is safe to go here: light speed far from everything, slower near a surface. */
  limit(p: THREE.Vector3) { return clamp((Math.min(this.nearest(p).d, p.distanceTo(this.hole) - HOLE * 9) - 40) * 1.15, 90, this.slowAt ? clamp(66 + p.distanceTo(this.slowAt), 90, 1700) : 1700); }
  free(keep: Set<THREE.Material>) { freeScene(this.scene, keep); }
}
