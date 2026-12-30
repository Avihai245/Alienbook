"use client";
// A post as a tall picture (1080 x 1920) for Instagram and WhatsApp stories. Drawn in the browser, so any language,
// emoji and photo the page can show also works here, and nothing is sent anywhere until the person shares it.
import { initialsOf } from "@/components/ui/BeingAvatar";
import { wrapLines } from "./wrapLines";

export type PictureOf = { name: string; handle: string; avatar?: string | null; text: string; photo?: string | null; question?: string | null };
const W = 1080, H = 1920, M = 84, LIME = "#d3f82b";

const load = (src: string) => new Promise<HTMLImageElement | null>((res) => {
  const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => res(null); i.src = src;
  setTimeout(() => res(null), 8000);
});
const cover = (c: CanvasRenderingContext2D, i: HTMLImageElement, x: number, y: number, w: number, h: number) => {
  const k = Math.max(w / i.width, h / i.height), sw = w / k, sh = h / k;
  c.drawImage(i, (i.width - sw) / 2, (i.height - sh) / 2, sw, sh, x, y, w, h);
};

const rtl = (s: string) => /^[^A-Za-z\u00c0-\u024f]*[\u0590-\u08ff\ufb1d-\ufefc]/.test(s);

export async function postPicture(p: PictureOf): Promise<Blob | null> {
  const el = document.createElement("canvas"); el.width = W; el.height = H;
  const c = el.getContext("2d"); if (!c) return null;
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  const [photo, avatar] = await Promise.all([p.photo ? load(p.photo) : null, p.avatar ? load(p.avatar) : null, document.fonts?.ready]);

  // Background: the photo itself, soft and dark, or night with a lime horizon.
  c.fillStyle = "#07080b"; c.fillRect(0, 0, W, H);
  if (photo) {
    const s = document.createElement("canvas"); s.width = 54; s.height = 96; const t = s.getContext("2d");
    if (t) { cover(t, photo, 0, 0, 54, 96); c.imageSmoothingQuality = "high"; c.filter = "blur(40px)"; c.drawImage(s, -80, -80, W + 160, H + 160); c.filter = "none"; }
    c.fillStyle = "rgba(5,6,9,.58)"; c.fillRect(0, 0, W, H);
  } else {
    const g = c.createRadialGradient(W * .7, H, 60, W * .7, H, 1250);
    g.addColorStop(0, "rgba(211,248,43,.55)"); g.addColorStop(.45, "rgba(211,248,43,.10)"); g.addColorStop(1, "rgba(211,248,43,0)");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = "rgba(211,248,43,.8)"; c.lineWidth = 4; c.beginPath(); c.arc(W * .7, H + 1330, 1500, 0, Math.PI * 2); c.stroke();
  }

  const inner = W - M * 2 - 104, hasPhoto = !!photo;
  const n = [...p.text].length, size = hasPhoto ? (n < 90 ? 50 : 40) : n < 60 ? 84 : n < 140 ? 66 : n < 300 ? 52 : 42, lh = Math.round(size * 1.32);
  const body = `${hasPhoto || n >= 140 ? 500 : 700} ${size}px ${font}`;
  c.font = body;
  const lines = p.text.trim() ? wrapLines((s) => c.measureText(s).width, p.text, inner, hasPhoto ? 5 : Math.floor(860 / lh)) : [];
  c.font = `700 40px ${font}`;
  const ask = p.question ? wrapLines((s) => c.measureText(s).width, p.question, inner - 56, 2) : [];
  const photoH = photo ? Math.round(Math.min(960, Math.max(480, (W - M * 2) * (photo.height / photo.width)))) : 0;
  const askH = ask.length ? ask.length * 50 + 52 : 0;
  const h = 172 + (askH ? askH + 28 : 0) + (lines.length ? lines.length * lh + 20 : 0) + (photo ? photoH + 24 : 44);
  const x = M, w = W - M * 2, y = Math.max(200, (H - 190 - h) / 2);

  c.save(); c.shadowColor = "rgba(0,0,0,.5)"; c.shadowBlur = 80; c.shadowOffsetY = 24; c.fillStyle = "#141417"; c.beginPath(); c.roundRect(x, y, w, h, 56); c.fill(); c.restore();
  c.save(); c.beginPath(); c.roundRect(x, y, w, h, 56); c.clip();
  const ax = x + 52, ay = y + 44, D = 96;
  c.save(); c.beginPath(); c.arc(ax + D / 2, ay + D / 2, D / 2, 0, Math.PI * 2); c.clip();
  if (avatar) cover(c, avatar, ax, ay, D, D);
  else { c.fillStyle = "#2a2a30"; c.fillRect(ax, ay, D, D); c.fillStyle = "#c9ccd2"; c.font = `600 38px ${font}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(initialsOf({ display_name: p.name, handle: p.handle }), ax + D / 2, ay + D / 2 + 2); }
  c.restore();
  const clip = (s: string, room: number) => { let t = s; while (t.length > 1 && c.measureText(t).width > room) t = t.slice(0, -2) + "…"; return t; };
  c.textAlign = "left"; c.textBaseline = "alphabetic"; c.direction = "ltr";
  c.fillStyle = "#fff"; c.font = `700 42px ${font}`; c.fillText(clip(p.name, w - 260), ax + D + 28, ay + 44);
  c.fillStyle = "#8d929b"; c.font = `400 32px ${font}`; c.fillText(clip(`@${p.handle}`, w - 260), ax + D + 28, ay + 88);
  let cy = y + 172;
  if (ask.length) {
    c.fillStyle = "#23232a"; c.beginPath(); c.roundRect(ax, cy, inner, askH, 28); c.fill();
    c.fillStyle = LIME; c.font = `700 40px ${font}`; ask.forEach((l, i) => c.fillText(l, ax + 28, cy + 62 + i * 50)); cy += askH + 28;
  }
  c.fillStyle = "#f4f5f7"; c.font = body;
  for (const l of lines) { const r = rtl(l); c.direction = r ? "rtl" : "ltr"; c.textAlign = r ? "right" : "left"; c.fillText(l, r ? ax + inner : ax, cy + size); cy += lh; }
  c.direction = "ltr"; c.textAlign = "left";
  if (photo) cover(c, photo, x, y + h - photoH, w, photoH);
  c.restore();

  // The mark and the address.
  const by = H - 150;
  c.save(); c.translate(W / 2 - 172, by - 46); c.scale(1.05, 1.05);
  c.fillStyle = LIME; c.beginPath(); c.arc(30, 28, 25, 0, 7); c.fill(); c.beginPath(); c.moveTo(45, 43); c.lineTo(57, 59); c.lineTo(38, 50); c.fill();
  c.fillStyle = "#0a0a0a"; c.beginPath(); c.arc(30, 26.5, 17.5, 0, 7); c.fill(); c.fillStyle = LIME;
  for (const [ex, a] of [[23, -20], [37, 20]]) { c.beginPath(); c.ellipse(ex, 29, 3.7, 6.1, (a * Math.PI) / 180, 0, 7); c.fill(); }
  c.restore();
  c.fillStyle = "#fff"; c.font = `800 48px ${font}`; c.fillText("alienbook.io", W / 2 - 92, by);
  try { return await new Promise((res) => el.toBlob(res, "image/jpeg", 0.92)); } catch { return null; }
}
