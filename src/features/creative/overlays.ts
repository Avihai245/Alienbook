"use client";
import type { CSSProperties } from "react";
// Text and sticker overlays shared by Post Studio (/create) and Being Studio (/studio). Positions and
// sizes are fractions of the output width/height so the DOM preview and the canvas export agree.

export type TextStyle = "outline" | "plain" | "box" | "neon";
export type TextOverlay = { id: string; kind: "text"; text: string; x: number; y: number; size: number; color: string; style: TextStyle };
export type StickerOverlay = { id: string; kind: "sticker"; stickerId: string; url: string; name: string; x: number; y: number; size: number };
export type Overlay = TextOverlay | StickerOverlay;

export const SWATCHES = ["#ffffff", "#d3f82b", "#ffe53b", "#ff4d6d", "#7ec8e3", "#b58cff", "#000000"];
export const TEXT_STYLES: [TextStyle, string][] = [["outline", "Outline"], ["plain", "Shadow"], ["box", "Box"], ["neon", "Neon"]];
export const FONT = "Figtree, system-ui, sans-serif";

export const newText = (): TextOverlay => ({ id: "t" + Math.random().toString(36).slice(2, 9), kind: "text", text: "Your text", x: 0.5, y: 0.4, size: 0.08, color: "#ffffff", style: "outline" });
export const newSticker = (s: { id: string; url: string; name: string }): StickerOverlay => ({ id: "s" + Math.random().toString(36).slice(2, 9), kind: "sticker", stickerId: s.id, url: s.url, name: s.name, x: 0.5, y: 0.5, size: 0.28 });

const imgCache = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(src: string): Promise<HTMLImageElement> {
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise((res, rej) => { const i = new Image(); i.decoding = "async"; i.onload = () => res(i); i.onerror = () => rej(new Error("image_load_failed")); i.src = src; });
    imgCache.set(src, p);
    p.catch(() => imgCache.delete(src));
  }
  return p;
}

function wrapLines(x: CanvasRenderingContext2D, text: string, maxW: number) {
  const words = String(text).split(/\s+/), lines: string[] = []; let cur = "";
  words.forEach((w) => { const t = cur ? cur + " " + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
  if (cur) lines.push(cur);
  return lines;
}

export function drawText(x: CanvasRenderingContext2D, tl: TextOverlay, W: number, H: number) {
  if (!tl.text.trim()) return;
  const size = tl.size * W;
  x.save();
  x.font = `${tl.style === "plain" ? 700 : 800} ${size}px ${FONT}`; x.textAlign = "center"; x.textBaseline = "middle";
  const lines = wrapLines(x, tl.text, W * 0.84), lh = size * 1.2, cx = tl.x * W, cy = tl.y * H, top = cy - (lines.length * lh) / 2;
  if (tl.style === "box") {
    const w = Math.max(...lines.map((l) => x.measureText(l).width)) + size * 0.5, h = lines.length * lh + size * 0.32;
    x.fillStyle = tl.color; x.beginPath(); if (x.roundRect) x.roundRect(cx - w / 2, cy - h / 2, w, h, size * 0.22); else x.rect(cx - w / 2, cy - h / 2, w, h); x.fill();
  }
  lines.forEach((l, i) => {
    const y = top + lh * (i + 0.5);
    if (tl.style === "outline") { x.lineWidth = size * 0.16; x.strokeStyle = "#000"; x.lineJoin = "round"; x.strokeText(l, cx, y); x.fillStyle = tl.color; }
    else if (tl.style === "neon") { x.shadowColor = tl.color; x.shadowBlur = size * 0.4; x.fillStyle = "#fff"; x.fillText(l, cx, y); x.shadowBlur = size * 0.7; x.fillStyle = tl.color; }
    else if (tl.style === "box") x.fillStyle = tl.color === "#ffffff" || tl.color === "#d3f82b" || tl.color === "#ffe53b" ? "#000" : "#fff";
    else { x.shadowColor = "rgba(0,0,0,.7)"; x.shadowBlur = size * 0.22; x.fillStyle = tl.color; }
    x.fillText(l, cx, y);
  });
  x.restore();
}

/** Burn every overlay into the canvas (stickers are generated SVG data URLs, so the canvas stays clean). */
export async function drawOverlays(x: CanvasRenderingContext2D, overlays: Overlay[], W: number, H: number) {
  for (const o of overlays) {
    if (o.kind === "text") drawText(x, o, W, H);
    else {
      try {
        const img = await loadImage(o.url);
        const s = o.size * W;
        x.drawImage(img, o.x * W - s / 2, o.y * H - s / 2, s, s);
      } catch { /* a sticker that fails to decode is skipped rather than failing the export */ }
    }
  }
}

/** CSS approximation of drawText for the live DOM preview (font size in container-width units). */
export function textCss(tl: TextOverlay): CSSProperties {
  const base: CSSProperties = { fontFamily: FONT, fontWeight: tl.style === "plain" ? 700 : 800, fontSize: `${tl.size * 100}cqw`, lineHeight: 1.2, color: tl.color, textAlign: "center", whiteSpace: "pre-wrap", overflowWrap: "anywhere" };
  if (tl.style === "outline") return { ...base, WebkitTextStroke: `${tl.size * 16}cqw #000`, paintOrder: "stroke fill" };
  if (tl.style === "neon") return { ...base, color: "#fff", textShadow: `0 0 ${tl.size * 40}cqw ${tl.color}, 0 0 ${tl.size * 70}cqw ${tl.color}` };
  if (tl.style === "box") return { ...base, background: tl.color, color: tl.color === "#ffffff" || tl.color === "#d3f82b" || tl.color === "#ffe53b" ? "#000" : "#fff", padding: `${tl.size * 16}cqw ${tl.size * 25}cqw`, borderRadius: `${tl.size * 22}cqw` };
  return { ...base, textShadow: `0 0 ${tl.size * 22}cqw rgba(0,0,0,.7)` };
}

/** Synchronous variant for animation frames: stickers must already be in `imgs` (see loadImage). */
export function drawOverlaysSync(x: CanvasRenderingContext2D, overlays: Overlay[], W: number, H: number, imgs: Map<string, HTMLImageElement>) {
  for (const o of overlays) {
    if (o.kind === "text") drawText(x, o, W, H);
    else { const img = imgs.get(o.url); if (img) { const s = o.size * W; x.drawImage(img, o.x * W - s / 2, o.y * H - s / 2, s, s); } }
  }
}
