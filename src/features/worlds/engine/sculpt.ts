// Shapes carved out of a formula: how far a point is from the stone. Used for what no box or ball can be, such as the Sphinx.
import * as THREE from "three";
import { clamp } from "./util";

type F = (x: number, y: number, z: number) => number;
/** Two shapes that melt into each other over `k` metres. */
export const melt = (a: number, b: number, k: number) => { const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); };
/** `a` with `b` taken out of it, with a soft edge. */
export const carve = (a: number, b: number, k: number) => -melt(-a, b, k);
export const egg = (x: number, y: number, z: number, a: number, b: number, c: number) => { const k = Math.hypot(x / a, y / b, z / c); return (k - 1) * Math.min(a, b, c); };
export const slab = (x: number, y: number, z: number, a: number, b: number, c: number, r: number) => { const p = Math.abs(x) - a + r, q = Math.abs(y) - b + r, s = Math.abs(z) - c + r; return Math.hypot(Math.max(p, 0), Math.max(q, 0), Math.max(s, 0)) + Math.min(Math.max(p, q, s), 0) - r; };
export const rod = (x: number, y: number, z: number, a: [number, number, number], b: [number, number, number], r: number) => { const u = b[0] - a[0], v = b[1] - a[1], w = b[2] - a[2], t = clamp(((x - a[0]) * u + (y - a[1]) * v + (z - a[2]) * w) / (u * u + v * v + w * w), 0, 1); return Math.hypot(x - a[0] - u * t, y - a[1] - v * t, z - a[2] - w * t) - r; };

/** Turns the formula into a mesh (surface nets), `s` metres between the points it looks at. */
export function sculpt(f: F, lo: [number, number, number], hi: [number, number, number], s: number, tint: (x: number, y: number, z: number, up: number, c: THREE.Color) => void): THREE.BufferGeometry {
  const nx = Math.ceil((hi[0] - lo[0]) / s) + 1, ny = Math.ceil((hi[1] - lo[1]) / s) + 1, nz = Math.ceil((hi[2] - lo[2]) / s) + 1, v = new Float32Array(nx * ny * nz), id = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[id(i, j, k)] = f(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s);
  const at = new Int32Array(v.length).fill(-1), pos: number[] = [], ix: number[] = [], o = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = id(i, j, k); let n = 0, x = 0, y = 0, z = 0; for (const [a, b] of E) { const p = v[c + o[a]], q = v[c + o[b]]; if (p < 0 === q < 0) continue; const t = p / (p - q); n++; x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; }
    if (n) { at[c] = pos.length / 3; pos.push(lo[0] + (i + x / n) * s, lo[1] + (j + y / n) * s, lo[2] + (k + z / n) * s); }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) ix.push(a, c, b, a, d, c); else ix.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const c = id(i, j, k), w = v[c] < 0; if (w !== v[c + 1] < 0) quad(at[c - nx - nx * ny], at[c - nx * ny], at[c], at[c - nx], !w); if (w !== v[c + nx] < 0) quad(at[c - 1 - nx * ny], at[c - 1], at[c], at[c - nx * ny], !w); if (w !== v[c + nx * ny] < 0) quad(at[c - 1 - nx], at[c - nx], at[c], at[c - 1], !w);
  }
  const g = new THREE.BufferGeometry(), m = pos.length / 3, nor = new Float32Array(m * 3), col = new Float32Array(m * 3), q = new THREE.Vector3(), c = new THREE.Color(), e = s * 0.5;
  for (let i = 0; i < m; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; q.set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize(); q.toArray(nor, i * 3); tint(x, y, z, q.y, c); c.toArray(col, i * 3); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setIndex(ix); return g;
}
