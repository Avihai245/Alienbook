// The Open Files: a house in Las Vegas you walk into and read. Real cases hang on its long walls, each with what is on record.
// The wall at the end has four frames for the files of the story, which fill up as you bring them.
import * as THREE from "three";
import { EXHIBITS, KIND, type Exhibit } from "../evidence";
import { FILES, type FileKey, type Told } from "../files";
import { fitLines } from "./fit";
import { canvasTex, neon } from "./signs";
import { lit, type Lamp } from "./sites";
import type { Surface } from "./surface";
import { Shape, box, cyl } from "./util";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), PI = Math.PI;
/** Its middle. The door faces east, to the street. */
export const LIBRARY = { x: -76, z: -212, hx: 19, hz: 10 };
/** What hangs there: cases that stand far apart in the game, side by side. */
const WALL = ["release", "bodies", "groom", "khufu", "merer", "sphinx", "face", "vostok"];
export type Library = { /** Pieces you can read, and where to stand. */ copies: { e: Exhibit; at: THREE.Vector3 }[]; desk: THREE.Vector3; hang: (got: readonly FileKey[], told: Told | null) => void };

const font = (c: CanvasRenderingContext2D, f: number, w = 800) => (c.font = `${w} ${f}px Figtree, Arial, sans-serif`);
function sheet(e: Exhibit) {
  return canvasTex(768, 900, (c) => {
    c.fillStyle = "#f3efe4"; c.fillRect(0, 0, 768, 900); c.fillStyle = "#14161a"; c.textAlign = "left"; c.textBaseline = "top"; const t = fitLines(e.title, 680, 190, (f) => { font(c, f * 1.25); return (q) => c.measureText(q).width; }), f = t.f * 1.25; font(c, f); t.lines.forEach((l, i) => c.fillText(l, 44, 44 + i * f * 1.05));
    let y = 62 + t.lines.length * f * 1.05; font(c, 32, 600); c.fillStyle = "#5b564a"; c.fillText(e.when, 44, y); y += 62; c.fillStyle = "#14161a"; c.fillRect(44, y, 680, 5); y += 30; font(c, 34); c.fillText(KIND[e.kind], 44, y); y += 58; font(c, 36, 500); let line = ""; for (const w of e.record.split(" ")) { if (c.measureText(`${line} ${w}`).width > 680) { if (y > 790) { line += " ..."; break; } c.fillText(line, 44, y); y += 48; line = w; } else line = line ? `${line} ${w}` : w; } c.fillText(line, 44, y);
  });
}
export function library(s: Surface): Library {
  const { x, z, hx, hz } = LIBRARY, y = s.height(x, z) + 0.12, H = 7.2, sh = new Shape(), out = new Shape(), li = new Shape(), lamps: Lamp[] = [], g = new THREE.Group(), solid = (a: number, b: number, p: number, q: number, y0: number, y1: number) => s.solid({ x: x + a, z: z + b, hx: p, hz: q, y0: y + y0, y1: y + y1 });
  // Outside: pale stone, a deep roof, and a front that is open.
  out.add(box(hx * 2 + 8, 1, hz * 2 + 3), "#b8b0a0", [2, -0.5, 0]).add(box(hx * 2, H, 0.5), "#d8d0bf", [0, H / 2, -hz]).add(box(hx * 2, H, 0.5), "#d8d0bf", [0, H / 2, hz]).add(box(0.5, H, hz * 2), "#d8d0bf", [-hx, H / 2, 0]).add(box(hx * 2 + 6, 0.7, hz * 2 + 2.4), "#2a2722", [2, H + 0.35, 0]).add(box(0.5, 1.5, hz * 2), "#2a2722", [hx, H - 0.75, 0]); solid(2, 0, hx + 4, hz + 1.5, -1, 0); solid(0, -hz, hx, 0.3, 0, H); solid(0, hz, hx, 0.3, 0, H); solid(-hx, 0, 0.3, hz, 0, H); solid(2, 0, hx + 3, hz + 1.2, H, H + 0.7);
  for (const b of [-hz + 0.5, -3.4, 3.4, hz - 0.5]) { out.add(cyl(0.28, 0.32, H, 20), "#efe7d6", [hx + 3, H / 2, b]); solid(hx + 3, b, 0.32, 0.32, 0, H); }
  for (const e of [-1, 1]) { out.add(box(0.3, H, 5.2), "#2a2722", [hx, H / 2, e * (hz - 2.6)]); solid(hx, e * (hz - 2.6), 0.25, 2.6, 0, H); for (let i = 0; i < 9; i++) out.add(box(0.12, 0.2 + ((i * 5) % 4) * 0.1, 0.34), ["#7a2f24", "#2f4a5e", "#8a6a2e", "#3c5a3c"][i % 4], [hx + 0.24, 1.3 + (i % 3) * 1.1, e * (hz - 1.2 - Math.floor(i / 3) * 1.3)]); }
  // Inside: its light is worked out once and painted on.
  const face = (w: number, h: number, a: number, b: number, c: number, ry: number, rx: number, color: string) => { const p = new THREE.PlaneGeometry(w, h, Math.ceil(w / 0.7), Math.ceil(h / 0.7)); if (rx) p.rotateX(rx); sh.add(p, color, [x + a, y + b, z + c], 1, [0, ry, 0]); };
  for (let a = -14; a <= 14; a += 7) for (const e of [-1, 1]) { lamps.push({ p: V(x + a, y + H - 1, z + e * (hz - 3)), k: 2.5 }); li.add(box(3.4, 0.07, 0.16), "#ffe7c0", [a, H - 0.55, e * (hz - 2.6)]); } lamps.push({ p: V(x - hx + 4, y + 5.6, z), k: 3 });
  face(hx * 2 - 0.5, hz * 2 - 0.5, 0, 0.02, 0, 0, -PI / 2, "#8a6a4c"); face(hx * 2 - 0.5, hz * 2 - 0.5, 0, H - 0.05, 0, 0, PI / 2, "#6a5a48"); face(hx * 2, H, 0, H / 2, -hz + 0.27, 0, 0, "#4e5a58"); face(hx * 2, H, 0, H / 2, hz - 0.27, PI, 0, "#4e5a58"); face(hz * 2, H, -hx + 0.27, H / 2, 0, PI / 2, 0, "#3a3f46");
  for (let b = -hz + 1; b < hz; b += 0.8) sh.add(new THREE.BoxGeometry(hx * 2 - 0.6, 0.02, 0.035, 50, 1, 1), "#4f3a28", [x, y + 0.02, z + b]); for (let a = -hx + 2; a < hx; a += 3.5) sh.add(new THREE.BoxGeometry(0.34, 0.5, hz * 2 - 0.6, 1, 1, 28), "#7a5a3c", [x + a, y + H - 0.28, z]);
  // Two long tables with lamps, and benches.
  for (const a of [-5, 6]) { const t = (w: number, h: number, d: number, c: string, q: [number, number, number]) => sh.add(new THREE.BoxGeometry(w, h, d, Math.ceil(w / 0.7), 1, Math.ceil(d / 0.7)), c, [x + q[0], y + q[1], z + q[2]]); t(6, 0.1, 1.6, "#a47a50", [a, 0.84, 0]); for (const u of [-2.7, 2.7]) t(0.12, 0.8, 1.3, "#5a4029", [a + u, 0.4, 0]); for (const e of [-1, 1]) t(5.4, 0.1, 0.42, "#7d5b3b", [a, 0.48, e * 1.5]); for (const u of [-1.6, 1.6]) { li.add(box(0.7, 0.1, 0.2), "#7dffb0", [a + u, 1.34, 0]); sh.add(cyl(0.03, 0.09, 0.42, 10), "#c79a4a", [x + a + u, y + 1.1, z]); } solid(a, 0, 3, 0.8, 0, 0.9); for (const e of [-1, 1]) solid(a, e * 1.5, 2.7, 0.21, 0, 0.53); }
  const room = new THREE.Mesh(lit(sh.geometry(), lamps, 0.2), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, map: canvasTex(4, 4, (q) => { q.fillStyle = "#fff"; q.fillRect(0, 0, 4, 4); }) })); s.scene.add(room);
  const copies: Library["copies"] = [], frame = new Shape(), pic = (map: THREE.Texture, w: number, h: number, a: number, b: number, c: number, ry: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color: "#dcd4c6" })); m.position.set(a, b, c); m.rotation.y = ry; g.add(m); return m; };
  WALL.forEach((k, i) => { const e = EXHIBITS.find((q) => q.key === k); if (!e) return; const north = i < 4, a = -12 + (i % 4) * 8, b = north ? -1 : 1; frame.add(box(3.9, 4.5, 0.14), "#1d1a16", [a, 3.1, b * (hz - 0.36)]); pic(sheet(e), 3.6, 4.2, a, 3.1, b * (hz - 0.46), north ? 0 : PI); copies.push({ e, at: V(x + a, y, z + b * (hz - 2.6)) }); });
  // The end wall, and the rule of the house over it.
  const over = canvasTex(1536, 128, (c) => { c.fillStyle = "#1d1f24"; c.fillRect(0, 0, 1536, 128); c.fillStyle = "#d3f82b"; c.textAlign = "center"; c.textBaseline = "middle"; font(c, 62); c.fillText("SAY WHAT YOU KNOW. SAY WHAT YOU DO NOT.", 768, 66); }); pic(over, 13, 1.08, -hx + 0.42, 5.9, 0, PI / 2);
  const art = FILES.map((f, i) => { const b = 6.3 - i * 4.2; frame.add(box(0.14, 3.9, 3.5), "#c79a4a", [-hx + 0.36, 3.1, b]); const t = canvasTex(640, 720, () => {}), m = pic(t, 3.2, 3.6, -hx + 0.46, 3.1, b, PI / 2); return { f, t, m }; });
  frame.add(box(1.1, 0.95, 4.6), "#4a3524", [-hx + 4.2, 0.48, 0]).add(box(1.3, 0.08, 4.9), "#8a6442", [-hx + 4.2, 0.98, 0]); solid(-hx + 4.2, 0, 0.6, 2.4, 0, 1.02);
  const hang: Library["hang"] = (got, told) => { for (const { f, t, m } of art) { const on = got.includes(f.key) && told !== "kept", c = (t.image as HTMLCanvasElement).getContext("2d")!; c.fillStyle = on ? "#e9dfc6" : "#15171b"; c.fillRect(0, 0, 640, 720); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = on ? "#1a1712" : "#7c828c"; font(c, 150); c.fillText(String(f.no), 320, 210); font(c, 52); c.fillText(on ? f.title : told === "kept" ? "Given back" : "Still missing", 320, 340); if (on) { c.fillRect(90, 396, 460, 4); const q = fitLines(f.line, 540, 200, (s_) => { font(c, s_, 600); return (w) => c.measureText(w).width; }); font(c, q.f, 600); q.lines.forEach((l, i) => c.fillText(l, 320, 470 + i * q.f * 1.15)); } t.needsUpdate = true; void m; } };
  const n = neon("THE OPEN FILES", "#d3f82b", { h: 1.5 }); n.position.set(hx + 5.2, H + 1.5, 0); n.rotation.y = PI / 2; g.add(n); g.add(out.mesh(s.m.rough), frame.mesh(s.m.rough), li.mesh(s.m.glow)); g.position.set(x, y, z); s.add(g); s.places.library = V(x + hx + 1, y, z); return { copies, desk: V(x - hx + 6.3, y, z), hang };
}
