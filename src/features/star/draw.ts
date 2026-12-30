// Draws the real night sky around a point: 2,290 stars at their true places, brightness and colour, with constellation
// lines. Used on the page, in the picture people save, and (project only) in the link preview.
import sky from "./sky.json";

const R = Math.PI / 180;
export type View = { ra: number; dec: number; fov: number; cx?: number; cy?: number };
export const SKY = sky as unknown as { stars: number[]; lines: [string, ...number[][]][] };

/** Points along the galactic equator, turned into right ascension and declination (J2000). */
const BAND = Array.from({ length: 72 }, (_, i) => {
  const l = i * 5, a = (122.932 - l) * R, d0 = 27.1284 * R, s = Math.cos(d0) * Math.cos(a);
  const ra = 192.8595 + Math.atan2(Math.sin(a), -Math.sin(d0) * Math.cos(a)) / R;
  return [(ra + 360) % 360, Math.asin(s) / R, l] as const;
});

/** Stereographic projection, east to the left as when looking up. Null when the point is behind the viewer. */
export function projector(v: View, w: number, h: number) {
  const s0 = Math.sin(v.dec * R), c0 = Math.cos(v.dec * R), k = Math.max(w, h) / (4 * Math.tan((v.fov * R) / 4)), ox = w * (v.cx ?? 0.5), oy = h * (v.cy ?? 0.5);
  return (ra: number, dec: number): [number, number] | null => {
    const d = (ra - v.ra) * R, s = Math.sin(dec * R), c = Math.cos(dec * R), cosc = s0 * s + c0 * c * Math.cos(d);
    if (cosc < -0.35) return null;
    const m = (2 * k) / (1 + cosc);
    return [ox - m * c * Math.sin(d), oy - m * (c0 * s - s0 * c * Math.cos(d))];
  };
}
export const tint = (ci: number) => (ci < 0 ? "#b4ccff" : ci < 0.35 ? "#eef3ff" : ci < 0.75 ? "#fffaf0" : ci < 1.1 ? "#ffe9c4" : ci < 1.45 ? "#ffd2a0" : "#ffb58a");

export type Mark = { ra: number; dec: number; con: string; color: string; show: number; t: number };
export function drawSky(c: CanvasRenderingContext2D, w: number, h: number, v: View, t: number, mark?: Mark | null, scale = 1) {
  const at = projector(v, w, h), pad = 30, zoom = Math.min(1.7, Math.sqrt(100 / v.fov)) * scale;
  c.lineJoin = c.lineCap = "round";
  // The Milky Way: a soft band along the galaxy's own equator, brightest towards its centre.
  for (const [ra, dec, l] of BAND) {
    const q = at(ra, dec); if (!q) continue;
    const r = (Math.max(w, h) * 13) / v.fov; if (q[0] < -r || q[1] < -r || q[0] > w + r || q[1] > h + r) continue;
    const g = c.createRadialGradient(q[0], q[1], 0, q[0], q[1], r), a = 0.03 + 0.045 * (0.5 + 0.5 * Math.cos(l * R));
    g.addColorStop(0, `rgba(176,196,226,${a})`); g.addColorStop(1, "rgba(120,140,190,0)"); c.globalAlpha = 1; c.fillStyle = g; c.fillRect(q[0] - r, q[1] - r, r * 2, r * 2);
  }
  for (const [name, ...parts] of SKY.lines) {
    const own = mark && name === mark.con;
    c.strokeStyle = own ? "#d3f82b" : "#ffffff"; c.globalAlpha = own ? 0.16 + 0.5 * mark.show : 0.13; c.lineWidth = (own ? 1.5 : 1) * scale;
    c.beginPath();
    for (const p of parts) { let pen = false; for (let i = 0; i < p.length; i += 2) { const q = at(p[i], p[i + 1]); if (!q || Math.abs(q[0]) > w * 3 || Math.abs(q[1]) > h * 3) { pen = false; continue; } if (pen) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); pen = true; } }
    c.stroke();
  }
  const S = SKY.stars;
  for (let i = 0; i < S.length; i += 4) {
    const q = at(S[i], S[i + 1]); if (!q || q[0] < -pad || q[1] < -pad || q[0] > w + pad || q[1] > h + pad) continue;
    const m = S[i + 2], r = Math.max(0.75, 3.7 - 0.56 * m) * zoom, tw = m < 3 ? 0.86 + 0.14 * Math.sin(t * 2.1 + i) : 1;
    c.fillStyle = tint(S[i + 3]);
    if (m < 2.2) { c.globalAlpha = 0.13 * tw; c.beginPath(); c.arc(q[0], q[1], r * 3.4, 0, 7); c.fill(); }
    c.globalAlpha = Math.max(0.5, Math.min(1, 1.2 - 0.12 * m)) * tw; c.beginPath(); c.arc(q[0], q[1], r, 0, 7); c.fill();
  }
  if (mark && mark.show > 0) {
    const q = at(mark.ra, mark.dec);
    if (q) {
      const a = mark.show, u = Math.min(w, h) * (h > w * 1.5 ? 0.42 : 0.4), g = c.createRadialGradient(q[0], q[1], 0, q[0], q[1], u);
      g.addColorStop(0, "rgba(233,255,176,.95)"); g.addColorStop(0.035, "rgba(211,248,43,.55)"); g.addColorStop(0.22, "rgba(211,248,43,.13)"); g.addColorStop(1, "rgba(211,248,43,0)");
      c.globalAlpha = a; c.fillStyle = g; c.fillRect(q[0] - u, q[1] - u, u * 2, u * 2);
      c.strokeStyle = "#d3f82b"; c.lineWidth = 1.6 * scale;
      for (let i = 0; i < 3; i++) { const p = (mark.t * 0.16 + i / 3) % 1; c.globalAlpha = a * (1 - p) * 0.55; c.beginPath(); c.arc(q[0], q[1], (18 + p * u * 0.8), 0, 7); c.stroke(); }
      c.globalAlpha = a; c.fillStyle = "#fff"; c.beginPath(); c.arc(q[0], q[1], 5.5 * scale, 0, 7); c.fill();
      // four points of light
      c.strokeStyle = "#f4ffcf"; c.lineWidth = 1.4 * scale; const L = 30 * scale * (0.92 + 0.08 * Math.sin(mark.t * 2.4)); c.globalAlpha = a * 0.9;
      c.beginPath(); c.moveTo(q[0] - L, q[1]); c.lineTo(q[0] + L, q[1]); c.moveTo(q[0], q[1] - L); c.lineTo(q[0], q[1] + L); c.stroke();
    }
  }
  c.globalAlpha = 1;
}
