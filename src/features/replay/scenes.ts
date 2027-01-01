"use client";
// The three games made of buttons and cards, drawn on a canvas, so that a round of them can be filmed too.
// Same 480 by 480 field as the other games.
import { lineagePhotoUrl } from "@/features/species/LineagePhoto";
import type { SpeciesKey } from "@/features/species/species";

export type Paint = (c: CanvasRenderingContext2D) => void;
const LIME = "#d3f82b", FONT = "Figtree, system-ui, sans-serif";

const photos = new Map<string, HTMLImageElement>();
/** A portrait that may be drawn into a film: it has to come with permission to read it, or the film could not be saved. */
function photo(key: string): HTMLImageElement | null {
  let i = photos.get(key);
  if (!i) { i = new Image(); i.crossOrigin = "anonymous"; i.src = lineagePhotoUrl(key as SpeciesKey); photos.set(key, i); }
  return i.complete && i.naturalWidth ? i : null;
}
function box(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function portrait(c: CanvasRenderingContext2D, key: string, x: number, y: number, w: number, h: number, r: number) {
  c.save(); box(c, x, y, w, h, r); c.clip(); c.fillStyle = "#1c2340"; c.fillRect(x, y, w, h);
  const i = photo(key); if (i) { const s = Math.max(w / i.naturalWidth, h / i.naturalHeight), iw = i.naturalWidth * s, ih = i.naturalHeight * s; c.drawImage(i, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); }
  c.restore();
}
function ground(c: CanvasRenderingContext2D) { const g = c.createLinearGradient(0, 0, 0, 480); g.addColorStop(0, "#141a3a"); g.addColorStop(1, "#07070c"); c.fillStyle = g; c.fillRect(0, 0, 480, 480); c.textBaseline = "alphabetic"; }
function lines(c: CanvasRenderingContext2D, s: string, max: number): string[] {
  const out: string[] = []; let l = "";
  for (const w of s.split(/\s+/)) { const n = l ? `${l} ${w}` : w; if (l && c.measureText(n).width > max) { out.push(l); l = w; } else l = n; }
  return l ? [...out, l] : out;
}

export function paintMatch(c: CanvasRenderingContext2D, cards: { key: string; name: string; up: boolean; done: boolean }[]) {
  ground(c); const w = 88, h = 108, gap = 9, x0 = (480 - 4 * w - 3 * gap) / 2, y0 = (480 - 4 * h - 3 * gap) / 2;
  cards.forEach((k, i) => {
    const x = x0 + (i % 4) * (w + gap), y = y0 + Math.floor(i / 4) * (h + gap);
    if (!k.up && !k.done) {
      const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, "#4d68ff"); g.addColorStop(1, "#1b2fb8"); c.fillStyle = g; box(c, x, y, w, h, 12); c.fill();
      c.save(); c.translate(x + w / 2, y + h / 2); c.rotate(Math.PI / 4); c.strokeStyle = LIME; c.lineWidth = 4; box(c, -15, -15, 30, 30, 6); c.stroke(); c.restore(); return;
    }
    portrait(c, k.key, x, y, w, h, 12);
    c.save(); box(c, x, y, w, h, 12); c.clip(); c.fillStyle = "rgba(0,0,0,.66)"; c.fillRect(x, y + h - 24, w, 24); c.restore();
    c.fillStyle = "#fff"; c.textAlign = "center"; c.font = `700 12px ${FONT}`; c.fillText(k.name, x + w / 2, y + h - 8, w - 8);
    c.strokeStyle = k.done ? LIME : "rgba(255,255,255,.75)"; c.lineWidth = 3; box(c, x + 1, y + 1, w - 2, h - 2, 12); c.stroke();
  });
}

export function paintTrivia(c: CanvasRenderingContext2D, q: { n: number; of: number; text: string; opts: { key: string; name: string }[]; correct: string; picked: string | null }) {
  ground(c);
  for (let i = 0; i < q.of; i++) { c.fillStyle = i < q.n - 1 || (i === q.n - 1 && q.picked) ? LIME : "rgba(255,255,255,.2)"; box(c, 24 + i * (432 / q.of), 24, 432 / q.of - 6, 6, 3); c.fill(); }
  c.textAlign = "left"; c.fillStyle = "rgba(255,255,255,.75)"; c.font = `700 15px ${FONT}`; c.fillText(`Question ${q.n} of ${q.of}: which family is this?`, 24, 60);
  let size = 21; c.font = `600 ${size}px ${FONT}`; let t = lines(c, q.text, 432);
  while (t.length * size * 1.32 > 180 && size > 12) { size -= 1; c.font = `600 ${size}px ${FONT}`; t = lines(c, q.text, 432); }
  c.fillStyle = "#fff"; t.forEach((l, i) => c.fillText(l, 24, 88 + size * 0.4 + i * size * 1.32));
  q.opts.forEach((o, i) => {
    const x = 24 + (i % 2) * 220, y = 292 + Math.floor(i / 2) * 88, right = o.key === q.correct, mine = o.key === q.picked;
    c.globalAlpha = q.picked && !right && !mine ? 0.5 : 1;
    box(c, x, y, 212, 78, 16); c.fillStyle = q.picked && right ? "rgba(211,248,43,.24)" : mine ? "rgba(255,77,94,.28)" : "rgba(255,255,255,.1)"; c.fill();
    c.strokeStyle = q.picked && right ? LIME : mine ? "#ff4d5e" : "rgba(255,255,255,.2)"; c.lineWidth = 2; c.stroke();
    portrait(c, o.key, x + 9, y + 9, 60, 60, 12); c.fillStyle = "#fff"; c.font = `700 17px ${FONT}`; c.textAlign = "left";
    const n = lines(c, o.name, 124).slice(0, 2); n.forEach((l, k) => c.fillText(l, x + 80, y + (n.length > 1 ? 34 : 45) + k * 21, 124)); c.globalAlpha = 1;
  });
}

export function paintPulse(c: CanvasRenderingContext2D, p: { round: number; at: number; word: string }) {
  ground(c);
  for (let i = 0; i < 10; i++) { c.fillStyle = i < p.round ? LIME : "rgba(255,255,255,.2)"; box(c, 24 + i * 43.2, 24, 37, 6, 3); c.fill(); }
  c.textAlign = "center"; c.fillStyle = "#fff"; c.font = `800 40px ${FONT}`; c.fillText(p.word, 240, 150, 440);
  const x = 24, y = 210, w = 432, h = 104, at = (v: number) => x + (v / 100) * w;
  c.save(); box(c, x, y, w, h, h / 2); c.clip(); c.fillStyle = "#05060c"; c.fillRect(x, y, w, h);
  c.fillStyle = "rgba(255,255,255,.1)"; c.fillRect(at(25), y, w * 0.5, h); c.fillStyle = "rgba(211,248,43,.35)"; c.fillRect(at(37), y, w * 0.26, h); c.fillStyle = LIME; c.fillRect(at(45), y, w * 0.1, h); c.restore();
  c.strokeStyle = "rgba(255,255,255,.2)"; c.lineWidth = 2; box(c, x, y, w, h, h / 2); c.stroke();
  const g = c.createRadialGradient(at(p.at) - 7, y + h / 2 - 9, 0, at(p.at), y + h / 2, 24); g.addColorStop(0, "#fff"); g.addColorStop(0.45, "#ff8ac0"); g.addColorStop(1, "#ff2f86");
  c.fillStyle = g; c.beginPath(); c.arc(at(p.at), y + h / 2, 24, 0, 7); c.fill();
  c.fillStyle = "rgba(255,255,255,.8)"; c.font = `700 22px ${FONT}`; c.fillText(`Round ${Math.min(10, p.round + 1)} of 10`, 240, 380);
}
