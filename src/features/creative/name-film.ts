"use client";
// The sound of a name as an upright film to send: the place, the figure the sound draws, the name, and each note as it
// plays. Drawn and recorded on the device with the sound that is really playing. Nothing is uploaded.
import { drift, scatter, type Grain } from "@/features/brand/figure";
import { brand, text } from "@/features/share/story";
import type { NameSound } from "./name-sound";

export const FILM = { w: 720, h: 1280 };
const MIME = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
export const filmMime = () => (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement.prototype.captureStream !== "function" ? undefined : MIME.find((m) => MediaRecorder.isTypeSupported(m)));
/** Long enough to hear the whole name once, and never so long that it stops being a story. */
export const filmSeconds = (s: NameSound) => Math.min(20, Math.max(9, (s.notes.length + 3) * (60 / s.bpm) + 1));
export const loadPicture = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("picture")); i.src = src; });

type Look = { t: number; loud: number; note: number; noteAt: number };
/** One frame. `k` is the scale: 1 for the film, 1.5 for the still picture. */
export function drawName(c: CanvasRenderingContext2D, w: number, h: number, s: NameSound, img: HTMLImageElement | null, grains: Grain[], { t, loud, note, noteAt }: Look) {
  const k = w / 720;
  c.globalAlpha = 1; c.fillStyle = "#010202"; c.fillRect(0, 0, w, h);
  if (img) { const z = (h / img.naturalHeight) * (1.02 + 0.03 * Math.sin(t * 0.25)), iw = img.naturalWidth * z, ih = img.naturalHeight * z; c.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih); }
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "rgba(1,2,2,.62)"); g.addColorStop(0.3, "rgba(1,2,2,.18)"); g.addColorStop(0.58, "rgba(1,2,2,.3)"); g.addColorStop(1, "rgba(1,2,2,.94)");
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  const R = w * 0.41, cy = h * 0.37;
  c.save(); c.translate(w / 2, cy);
  const halo = c.createRadialGradient(0, 0, 0, 0, 0, R * 1.2); halo.addColorStop(0, s.color); halo.addColorStop(1, "transparent");
  c.globalAlpha = 0.14 + 0.16 * Math.min(1, loud); c.fillStyle = halo; c.fillRect(-R * 1.2, -R * 1.2, R * 2.4, R * 2.4);
  c.rotate(t * 0.02); c.globalAlpha = 0.95; c.fillStyle = s.color; const d = 1.7 * k;
  for (const p of grains) c.fillRect(p.x * R, p.y * R, d, d);
  c.restore(); c.globalAlpha = 1;
  brand(c, 44 * k, 56 * k, k);
  const size = (s.name.length <= 6 ? 132 : s.name.length <= 11 ? 92 : 58) * k;
  text(c, s.name, w / 2, h * 0.755, w * 0.92, size, { display: true, align: "center", lh: 1 });
  drawNotes(c, s, w / 2, h * 0.845, Math.min(w * 0.8, s.notes.length * 52 * k), 44 * k, note, t - noteAt, k);
  text(c, "What does your name sound like?", w / 2, h * 0.925, w * 0.92, 30 * k, { weight: 800, align: "center" });
  text(c, "alienbook.io/my-sound", w / 2, h * 0.957, w * 0.92, 26 * k, { weight: 700, color: "#d3f82b", align: "center" });
}
/** Notes as points on a line, higher for higher notes, in the direction the name is read. */
function drawNotes(c: CanvasRenderingContext2D, s: NameSound, x: number, y: number, w: number, h: number, on: number, since: number, k: number) {
  const n = s.notes.length, rtl = isRtl(s.name), at = (i: number): [number, number] => { const p = n === 1 ? 0.5 : (i + 0.5) / n, q = rtl ? 1 - p : p; return [x - w / 2 + q * w, y + h / 2 - (s.notes[i] / 8) * h]; };
  c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 2 * k; c.beginPath(); s.notes.forEach((_, i) => { const [a, b] = at(i); if (i) c.lineTo(a, b); else c.moveTo(a, b); }); c.stroke();
  s.notes.forEach((_, i) => {
    const [a, b] = at(i), hot = i === on ? Math.max(0, 1 - since / 1.2) : 0;
    if (hot) { c.globalAlpha = hot * 0.45; c.fillStyle = s.color; c.beginPath(); c.arc(a, b, (10 + 22 * (1 - hot)) * k, 0, 7); c.fill(); c.globalAlpha = 1; }
    c.fillStyle = i <= on ? s.color : "#fff"; c.beginPath(); c.arc(a, b, (6 + 5 * hot) * k, 0, 7); c.fill();
  });
}
export const isRtl = (s: string) => /[\u0590-\u08ff]/.test(s);

/** Records while the sound plays. `note` tells which note sounded last and when (performance time). */
export async function recordName(s: NameSound, audio: MediaStream, level: () => number, note: () => { i: number; at: number }, onProgress: (p: number) => void, stop: AbortSignal): Promise<File | null> {
  const type = filmMime(); if (!type) throw new Error("unsupported");
  await Promise.all(["500 90px Saira", "700 40px Figtree", "800 60px Figtree"].map((f) => document.fonts.load(f))).catch(() => undefined);
  const img = await loadPicture(`/sound/art/${s.place}.webp`).catch(() => null);
  const cv = document.createElement("canvas"); cv.width = FILM.w; cv.height = FILM.h; const c = cv.getContext("2d")!;
  const grains = scatter(2600), secs = filmSeconds(s), t0 = performance.now();
  const frame = () => { const now = performance.now(), n = note(), loud = level(); drift(s.figure, grains, 0.5 + loud); drawName(c, FILM.w, FILM.h, s, img, grains, { t: (now - t0) / 1000, loud, note: n.i, noteAt: (n.at - t0) / 1000 }); };
  frame();
  const film = cv.captureStream(30); audio.getAudioTracks().forEach((t) => film.addTrack(t));
  const rec = new MediaRecorder(film, { mimeType: type, videoBitsPerSecond: 4_500_000 }), parts: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const done = new Promise<void>((r) => { rec.onstop = () => r(); });
  rec.start(500);
  await new Promise<void>((r) => {
    const end = () => { clearInterval(iv); r(); };
    const iv = setInterval(() => { frame(); const p = (performance.now() - t0) / 1000 / secs; onProgress(Math.min(1, p)); if (p >= 1 || stop.aborted) end(); }, 1000 / 30);
  });
  rec.stop(); await done; film.getVideoTracks().forEach((t) => t.stop());
  if (stop.aborted) return null;
  const mime = type.split(";")[0];
  return new File([new Blob(parts, { type: mime })], `my-sound.${mime === "video/mp4" ? "mp4" : "webm"}`, { type: mime });
}
