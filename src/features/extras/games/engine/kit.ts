/* eslint-disable */
// @ts-nocheck
// Drawing kit shared by every canvas game: rendered 3D sprites, lit tiles, deep backgrounds, particles and score pops.
// The canvas is drawn at the screen's real resolution; games still think in a 480 by 480 field.
const TAU = Math.PI * 2, W = 480, H = 480;

/** Order of the cells in /games/sprites.webp (8 across, 192 px each). */
const NAMES = ["basket3", "candle3", "comet", "cube_blue", "cube_lime", "cube_violet", "dark", "drone", "eye", "eyeshut", "fly", "gem3", "heart3", "heartbad", "inv_gold", "inv_green", "inv_red", "meteor", "meteor2", "orbblue", "orbgold", "orbgreen", "orblime", "orbviolet", "orbwhite", "shard", "ship_blue", "ship_gold", "ship_lime", "ship_pink", "snakebody", "snakehead", "spike", "spike_gold", "star3", "trap", "ufo_pink"];
const CELL = 192, COLS = 8, AT = Object.fromEntries(NAMES.map((n, i) => [n, i]));
let sheet = null, ready = false;
export function loadSprites() { if (sheet) return; sheet = new Image(); sheet.decoding = "async"; sheet.onload = () => { ready = true; }; sheet.src = "/games/sprites.webp"; }

/** Draws a sprite centred on x, y. Falls back to a plain disc until the sheet has arrived. */
export function spr(c, name, x, y, size, rot, sx) {
  const i = AT[name]; if (i == null) return;
  c.save(); c.translate(x, y); if (rot) c.rotate(rot); if (sx) c.scale(sx, 1);
  if (ready) c.drawImage(sheet, (i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL, -size / 2, -size / 2, size, size);
  else { c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.arc(0, 0, size * 0.32, 0, TAU); c.fill(); }
  c.restore();
}

const path = (c, x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };

/** A solid, lit key: a darker edge below, a soft light from above. `down` (0 to 1) presses it in. */
export function tile(c, x, y, w, h, r, col, down) {
  const d = Math.min(8, h * 0.09) * (1 - (down || 0) * 0.8), off = Math.min(8, h * 0.09) - d; y += off; h -= Math.min(8, h * 0.09);
  c.save(); path(c, x, y + d, w, h, r); c.fillStyle = col; c.fill(); c.shadowBlur = 0; c.fillStyle = "rgba(0,0,0,.42)"; c.fill();
  path(c, x, y, w, h, r); c.fillStyle = col; c.fill();
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, "rgba(255,255,255,.26)"); g.addColorStop(0.5, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(0,0,0,.14)"); c.fillStyle = g; c.fill();
  path(c, x + 1, y + 1, w - 2, h - 2, r); c.strokeStyle = "rgba(255,255,255,.22)"; c.lineWidth = 1.2; c.stroke(); c.restore();
}

/** A soft round light. */
export function halo(c, x, y, r, col, a) { c.save(); c.globalAlpha = a == null ? 0.5 : a; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore(); }

const cache = new Map();
function sky(top, bot, acc) {
  const k = top + bot + acc; let cv = cache.get(k); if (cv) return cv;
  cv = document.createElement("canvas"); cv.width = cv.height = W; const c = cv.getContext("2d");
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, bot); c.fillStyle = g; c.fillRect(0, 0, W, H); c.globalAlpha = 0.09; c.fillStyle = acc; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
  halo(c, W * 0.5, H * 1.08, W * 0.9, acc, 0.5); halo(c, W * 0.12, H * 0.06, W * 0.66, acc, 0.3); halo(c, W * 0.95, H * 0.28, W * 0.56, "#5b6cff", 0.28);
  const v = c.createRadialGradient(W / 2, H / 2, W * 0.36, W / 2, H / 2, W * 0.76); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.36)"); c.fillStyle = v; c.fillRect(0, 0, W, H);
  if (cache.size > 24) cache.clear(); cache.set(k, cv); return cv;
}
/** Night sky in the game's own colour, with three layers of drifting stars. */
export function backdrop(c, top, bot, t, acc) {
  c.drawImage(sky(top, bot, acc), 0, 0, W, H); t = t || 0; c.fillStyle = "#fff";
  for (let i = 0; i < 46; i++) { const z = 1 + (i % 3); c.globalAlpha = (0.14 + 0.16 * z) * (0.65 + 0.35 * Math.sin(t / 700 + i * 1.7)); c.beginPath(); c.arc((i * 97.3 + 13) % W, (i * 53.7 + t * 0.008 * z * z) % H, 0.45 + z * 0.33, 0, TAU); c.fill(); }
  c.globalAlpha = 1;
}

const HEART = typeof Path2D === "undefined" ? null : new Path2D("M0 6C-8 0-8-7-3.6-7-1.4-7 0-5 0-3.6 0-5 1.4-7 3.6-7 8-7 8 0 0 6Z");
/** Lives as hearts in the top left corner. */
export function hearts(c, n, max, x, y) { for (let i = 0; i < (max || 3); i++) { c.save(); c.translate((x || 20) + i * 22, (y || 22)); c.scale(1.25, 1.25); c.fillStyle = i < n ? "#ff4d6d" : "rgba(255,255,255,.18)"; if (HEART) c.fill(HEART); c.restore(); } }

/** Particles, rising scores and screen shake for one game. */
export class Fx {
  constructor() { this.p = []; this.s = []; this.r = []; this.k = 0; this.red = 0; this.calm = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches; }
  burst(x, y, col, n) { if (this.calm) return; for (let i = 0; i < (n || 14); i++) { const a = Math.random() * TAU, v = 0.05 + Math.random() * 0.2; this.p.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.05, l: 1, d: 420 + Math.random() * 380, r: 1.6 + Math.random() * 3.4, c: i % 4 ? col : "#fff" }); } if (this.p.length > 160) this.p.splice(0, this.p.length - 160); }
  ring(x, y, col, r) { this.r.push({ x, y, c: col, l: 1, r: r || 46 }); }
  pop(x, y, text, col) { this.s.push({ x: Math.max(30, Math.min(W - 30, x)), y: Math.max(34, y), t: text, c: col || "#fff", l: 1 }); if (this.s.length > 6) this.s.shift(); }
  hurt() { this.red = 1; if (!this.calm) this.k = 1; }
  step(dt) { this.k = Math.max(0, this.k - dt / 320); this.red = Math.max(0, this.red - dt / 420);
    for (const q of this.p) { q.l -= dt / q.d; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 0.00035 * dt; } this.p = this.p.filter((q) => q.l > 0);
    for (const q of this.s) q.l -= dt / 780; this.s = this.s.filter((q) => q.l > 0); for (const q of this.r) q.l -= dt / 420; this.r = this.r.filter((q) => q.l > 0); }
  draw(c) {
    for (const q of this.r) { c.globalAlpha = q.l; c.strokeStyle = q.c; c.lineWidth = 4 * q.l; c.beginPath(); c.arc(q.x, q.y, q.r * (1.25 - q.l * 0.75), 0, TAU); c.stroke(); }
    for (const q of this.p) { c.globalAlpha = Math.min(1, q.l * 1.6); c.fillStyle = q.c; c.beginPath(); c.arc(q.x, q.y, q.r * (0.4 + q.l * 0.6), 0, TAU); c.fill(); }
    for (const q of this.s) { const u = 1 - q.l, z = u < 0.16 ? 0.6 + u * 3 : 1.08 - Math.min(0.08, (u - 0.16) * 0.5); c.save(); c.globalAlpha = Math.min(1, q.l * 2.4); c.translate(q.x, q.y - u * 38); c.scale(z, z); c.font = "900 24px Figtree, system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 5; c.strokeStyle = "rgba(0,0,0,.55)"; c.lineJoin = "round"; c.strokeText(q.t, 0, 0); c.fillStyle = q.c; c.fillText(q.t, 0, 0); c.restore(); }
    c.globalAlpha = 1;
    if (this.red > 0) { const g = c.createRadialGradient(W / 2, H / 2, W * 0.25, W / 2, H / 2, W * 0.72); g.addColorStop(0, "rgba(255,40,70,0)"); g.addColorStop(1, `rgba(255,40,70,${this.red * 0.55})`); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  }
}
