// The way ahead, drawn in the world itself: lime arrows that run over the street, over open ground, or through the sky and
// space, towards the place you chose.
import * as THREE from "three";

export type Along = { x: number; y: number; z: number };
/** Points every `step` along a path, from `start` on. Each one knows which way the path goes there. */
export function beads(path: Along[], start: number, step: number, n: number): { p: Along; d: Along }[] {
  const out: { p: Along; d: Along }[] = []; let next = start, been = 0;
  for (let i = 1; i < path.length && out.length < n; i++) { const a = path[i - 1], b = path[i], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz); if (l < 1e-6) continue; while (next <= been + l && out.length < n) { const u = (next - been) / l; out.push({ p: { x: a.x + dx * u, y: a.y + dy * u, z: a.z + dz * u }, d: { x: dx / l, y: dy / l, z: dz / l } }); next += step; } been += l; }
  return out;
}
const N = 16;
export class Trail {
  private m: THREE.InstancedMesh; private o = new THREE.Object3D(); private c = new THREE.Color(); private at = new THREE.Vector3();
  constructor() {
    const s = new THREE.Shape(); s.moveTo(0, 0.62); s.lineTo(0.62, 0); s.lineTo(0.62, -0.34); s.lineTo(0, 0.28); s.lineTo(-0.62, -0.34); s.lineTo(-0.62, 0); s.closePath(); const g = new THREE.ShapeGeometry(s); g.rotateX(Math.PI / 2);
    this.m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }), N); this.m.frustumCulled = false; this.m.renderOrder = 5; this.m.visible = false; this.m.setColorAt(0, this.c);
  }
  into(s: THREE.Scene) { if (this.m.parent !== s) s.add(this.m); }
  out() { this.m.removeFromParent(); }
  hide() { this.m.visible = false; }
  /** `lay` puts a point on the ground. Without it the arrows hang in the air. */
  show(path: Along[], t: number, o: { start: number; step: number; size: number; speed: number; lay?: (p: Along) => number }) {
    const run = (t * o.speed) % o.step, l = beads(path, o.start + run, o.step, N); this.m.visible = l.length > 0; this.m.count = l.length; const end = N * o.step;
    l.forEach((b, i) => { const q = this.o, d = b.d, y = o.lay ? o.lay(b.p) + 0.14 : b.p.y, far = (i * o.step + run) / end, k = Math.min(1, (i * o.step + run) / (o.step * 1.2)) * (1 - far) ** 1.2; q.position.set(b.p.x, y, b.p.z); const ahead = o.lay ? o.lay({ x: b.p.x + d.x * 0.8, y: b.p.y, z: b.p.z + d.z * 0.8 }) + 0.14 - y : d.y * 0.8; this.at.set(b.p.x + d.x * 0.8, y + Math.max(-0.7, Math.min(0.7, ahead)), b.p.z + d.z * 0.8); q.lookAt(this.at); q.scale.setScalar(o.size); q.updateMatrix(); this.m.setMatrixAt(i, q.matrix); this.m.setColorAt(i, this.c.set("#d3f82b").multiplyScalar(k * 0.95)); });
    this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true;
  }
  free() { this.m.removeFromParent(); this.m.geometry.dispose(); (this.m.material as THREE.Material).dispose(); this.m.dispose(); }
}
