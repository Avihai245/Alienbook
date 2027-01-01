// The many people further down the street. Each body is made simple once, its walk is written into a small picture, and
// the graphics card plays it back, so two hundred of them cost about as much as three real ones. Whoever comes close is
// handed over to Life, which puts a full body in the same place.
import * as THREE from "three";
import { PEOPLE, loadBody, makeBeing } from "./beings";
import type { Mats } from "./util";

const FRAMES = 16, PACE = 1.4;
type Kind = { mesh: THREE.InstancedMesh; phase: THREE.InstancedBufferAttribute; n: number; rest: number };
type Simple = { index: number[]; color: Float32Array; tex: THREE.DataTexture; verts: number; /** The moment of the walk with both feet together. */ rest: number };
const made = new Map<string, Promise<Simple>>();

/** Joins all points that share a small cell, keeps their average colour, and records sixteen moments of the walk. */
async function simple(name: string, m: Mats): Promise<Simple> {
  const body = await loadBody(name), fig = makeBeing("human", m, { model: name }); await fig.ready; const g = body.geometry, pos = g.attributes.position, uv = g.attributes.uv, CELL = 0.062;
  const cells = new Map<string, number>(), first: number[] = [], to = new Int32Array(pos.count), sum: number[][] = [];
  const img = body.material.map?.image as CanvasImageSource | undefined, c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d", { willReadFrequently: true })!; if (img) x.drawImage(img, 0, 0, 256, 256); const px = x.getImageData(0, 0, 256, 256).data, flip = body.material.map?.flipY ?? false;
  for (let i = 0; i < pos.count; i++) {
    const top = pos.getY(i) > 1.45 ? 0.75 : 1, k = `${Math.round(pos.getX(i) / CELL / top)},${Math.round(pos.getY(i) / CELL / 1.25 / top)},${Math.round(pos.getZ(i) / CELL / top)}`; let n = cells.get(k); if (n === undefined) { n = first.length; cells.set(k, n); first.push(i); sum.push([0, 0, 0, 0]); } to[i] = n;
    const u = ((uv.getX(i) % 1) + 1) % 1, v = ((uv.getY(i) % 1) + 1) % 1, q = (Math.min(255, Math.floor((flip ? 1 - v : v) * 256)) * 256 + Math.min(255, Math.floor(u * 256))) * 4, s = sum[n]; s[0] += px[q]; s[1] += px[q + 1]; s[2] += px[q + 2]; s[3]++;
  }
  const index: number[] = [], seen = new Set<string>(), ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = to[ix.getX(i)], b = to[ix.getX(i + 1)], d = to[ix.getX(i + 2)]; if (a === b || b === d || a === d) continue; const k = [a, b, d].sort((p, q) => p - q).join(); if (seen.has(k)) continue; seen.add(k); index.push(a, b, d); }
  const N = first.length, color = new Float32Array(N * 3), k = new THREE.Color(); sum.forEach((s, i) => { k.setRGB(s[0] / s[3] / 255, s[1] / s[3] / 255, s[2] / s[3] / 255, THREE.SRGBColorSpace); color.set([k.r, k.g, k.b], i * 3); });
  let mesh: THREE.SkinnedMesh | null = null; fig.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; }); const skin = mesh as unknown as THREE.SkinnedMesh, stride = fig.stride(PACE);
  for (let i = 0; i < 90; i++) fig.pose(0.03, { speed: PACE, air: false });
  const data = new Float32Array(N * FRAMES * 4), at = new Float32Array(N * 3), v = new THREE.Vector3(), tmp = new THREE.BufferGeometry(); tmp.setAttribute("position", new THREE.BufferAttribute(at, 3)); tmp.setIndex(index);
  let rest = 0, close = 1e9; for (let f = 0; f < FRAMES; f++) {
    fig.pose(stride / PACE / FRAMES, { speed: PACE, air: false }); fig.root.updateMatrixWorld(true); skin.skeleton.update();
    for (let i = 0; i < N; i++) { v.fromBufferAttribute(pos, first[i]); skin.applyBoneTransform(first[i], v); at.set([v.x, v.y, v.z], i * 3); }
    let lo = 1e9, hi = -1e9; for (let i = 0; i < N; i++) if (at[i * 3 + 1] < 0.3) { lo = Math.min(lo, at[i * 3 + 2]); hi = Math.max(hi, at[i * 3 + 2]); } if (hi - lo < close) { close = hi - lo; rest = f; }
    tmp.computeVertexNormals(); const nn = tmp.attributes.normal; for (let i = 0; i < N; i++) { let a = nn.getX(i), b = nn.getY(i); const z = nn.getZ(i), l = Math.abs(a) + Math.abs(b) + Math.abs(z) || 1; a /= l; b /= l; if (z < 0) { const t = a; a = (1 - Math.abs(b)) * (a < 0 ? -1 : 1); b = (1 - Math.abs(t)) * (b < 0 ? -1 : 1); } data.set([at[i * 3], at[i * 3 + 1], at[i * 3 + 2], Math.round((a * 0.5 + 0.5) * 1000) * 1024 + Math.round((b * 0.5 + 0.5) * 1000)], (f * N + i) * 4); }
  }
  tmp.dispose(); fig.free(); const tex = new THREE.DataTexture(data, N, FRAMES, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true; return { index, color, tex, verts: N, rest: rest / FRAMES };
}

export class Crowd {
  private kinds: (Kind | null)[] = PEOPLE.map(() => null); private shade: THREE.InstancedMesh; private o = new THREE.Object3D(); private gone = false;
  constructor(scene: THREE.Scene, m: Mats, private max: number, blob: THREE.Mesh) {
    this.shade = new THREE.InstancedMesh(blob.geometry.clone().rotateX(-Math.PI / 2), blob.material as THREE.Material, max); this.shade.frustumCulled = false; this.shade.count = 0; this.shade.renderOrder = 2; scene.add(this.shade);
    PEOPLE.forEach(async (name, i) => {
      let p = made.get(name); if (!p) made.set(name, (p = simple(name, m))); let s: Simple; try { s = await p; } catch { made.delete(name); return; } if (this.gone) return;
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(s.verts * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(s.verts * 3), 3)); g.setAttribute("color", new THREE.BufferAttribute(s.color, 3)); g.setIndex(s.index); const phase = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); phase.setUsage(THREE.DynamicDrawUsage); g.setAttribute("aP", phase);
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }); mat.onBeforeCompile = (q) => { q.uniforms.uW = { value: s.tex }; q.vertexShader = `attribute float aP; uniform highp sampler2D uW; vec4 wA,wB; float wF;
vec3 un(float a){ vec2 e=vec2(floor(a/1024.),mod(a,1024.))/500.-1.; vec3 v=vec3(e,1.-abs(e.x)-abs(e.y)); if(v.z<0.) v.xy=(1.-abs(v.yx))*vec2(v.x<0.?-1.:1.,v.y<0.?-1.:1.); return normalize(v); }
` + q.vertexShader.replace("#include <beginnormal_vertex>", `wF=fract(aP)*${FRAMES}.; int f0=int(wF)%${FRAMES}, f1=(f0+1)%${FRAMES}; wA=texelFetch(uW,ivec2(gl_VertexID,f0),0); wB=texelFetch(uW,ivec2(gl_VertexID,f1),0); vec3 objectNormal=normalize(mix(un(wA.w),un(wB.w),fract(wF)));`).replace("#include <begin_vertex>", "vec3 transformed=mix(wA.xyz,wB.xyz,fract(wF));"); };
      const mesh = new THREE.InstancedMesh(g, mat, max); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, new THREE.Color("#fff")); mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh); this.kinds[i] = { mesh, phase, n: 0, rest: s.rest };
    });
  }
  /** Draws them where they are now. `walked` is metres walked, which sets the feet. */
  draw(list: { x: number; y: number; z: number; yaw: number; walked: number; kind: number; tint: THREE.Color; show: boolean; far?: boolean; still?: boolean }[]) {
    for (const k of this.kinds) if (k) k.n = 0; const o = this.o; let n = 0;
    for (const p of list) { const k = this.kinds[p.kind]; if (!k || !p.show || p.far === false || n >= this.max) continue; o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.yaw, 0); o.updateMatrix(); k.mesh.setMatrixAt(k.n, o.matrix); k.mesh.setColorAt(k.n, p.tint); k.phase.setX(k.n, p.still ? k.rest : p.walked / 1.42); k.n++; o.position.y += 0.045; o.updateMatrix(); this.shade.setMatrixAt(n++, o.matrix); }
    this.shade.count = n; this.shade.instanceMatrix.needsUpdate = true; for (const k of this.kinds) if (k) { k.mesh.count = k.n; k.mesh.instanceMatrix.needsUpdate = true; k.phase.needsUpdate = true; if (k.mesh.instanceColor) k.mesh.instanceColor.needsUpdate = true; }
  }
  stop() { this.gone = true; }
}
