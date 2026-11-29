"use client";
// Client-side PNG export of the Avatar Studio portrait. The species SVG is serialized and drawn into a
// canvas (pure SVG, so the canvas stays origin-clean); the CSS backdrops, aura glow and frames are
// re-painted with the Canvas 2D API so the PNG matches what the studio shows.
import { AURA_INTENSITIES, type AvatarConfig, type BackgroundKey, type FrameKey } from "@/features/species/species";

type Stop = [string, number];
type Layer =
  | { t: "color"; c: string }
  | { t: "radial"; at: [number, number]; stops: Stop[]; ellipse?: boolean }
  | { t: "linear"; deg: number; stops: Stop[] }
  | { t: "conic"; from: number; stops: string[] }
  | { t: "stars" };

// Same layers as BACKGROUNDS[].css, top layer last (CSS lists the top layer first).
const BG: Record<BackgroundKey, Layer[]> = {
  "deep-space": [{ t: "radial", at: [0.5, 0.3], stops: [["#141033", 0], ["#05020d", 0.8]] }, { t: "stars" }],
  nebula: [{ t: "color", c: "#0a0620" }, { t: "radial", at: [0.7, 0.7], stops: [["#FF2EBE33", 0], ["transparent", 0.55]] }, { t: "radial", at: [0.3, 0.3], stops: [["#9C27B033", 0], ["transparent", 0.55]] }],
  "crystal-cave": [{ t: "linear", deg: 160, stops: [["#06231f", 0], ["#05020d", 1]] }, { t: "radial", at: [0.5, 0.4], stops: [["#d3f82b33", 0], ["transparent", 0.6]] }],
  "solar-flare": [{ t: "radial", at: [0.5, 0.6], stops: [["#ff7a3d55", 0], ["#b3441f22", 0.4], ["#100404", 0.8]] }],
  void: [{ t: "color", c: "#020106" }],
  "galactic-core": [{ t: "radial", at: [0.5, 0.45], stops: [["#FFD70044", 0], ["#9C27B033", 0.4], ["#05020d", 0.82]] }],
  aurora: [{ t: "linear", deg: 160, stops: [["#052030", 0], ["#0a0620", 0.5], ["#05020d", 1]] }, { t: "stars" }],
  pulsar: [{ t: "color", c: "#05020d" }, { t: "radial", at: [0.5, 0.5], stops: [["#7a5cff66", 0], ["transparent", 0.4]] }, { t: "radial", at: [0.5, 0.5], stops: [["#ffffff22", 0], ["transparent", 0.12]] }, { t: "stars" }],
  mothership: [{ t: "linear", deg: 180, stops: [["#0b1226", 0], ["#05070d", 1]] }],
  "twin-suns": [{ t: "color", c: "#1a0808" }, { t: "radial", at: [0.7, 0.55], stops: [["#FFD70066", 0], ["transparent", 0.4]] }, { t: "radial", at: [0.3, 0.4], stops: [["#ff7a3d66", 0], ["transparent", 0.4]] }],
  obsidian: [{ t: "linear", deg: 140, stops: [["#0a0a10", 0], ["#050508", 1]] }],
  "sacred-grid": [{ t: "linear", deg: 180, stops: [["#06031a", 0], ["#020106", 1]] }],
  prism: [{ t: "color", c: "#05020d" }, { t: "conic", from: 200, stops: ["#ff2ebe22", "#7a5cff22", "#20f6d322", "#d3f82b22", "#ff2ebe22"] }],
  "coral-abyss": [{ t: "linear", deg: 160, stops: [["#041e2b", 0], ["#020a12", 1]] }, { t: "radial", at: [0.5, 0.3], stops: [["#00bcd455", 0], ["transparent", 0.55]] }],
  "starlit-forest": [{ t: "radial", at: [0.5, 0.65], stops: [["#0e2e1e", 0], ["#04120b", 0.6], ["#010604", 1]] }, { t: "stars" }],
  "chrome-void": [{ t: "linear", deg: 160, stops: [["#1a1c22", 0], ["#05060a", 1]] }],
};

function rgbaOf(hex: string, alpha?: number) {
  const h = hex.replace("#", "");
  const n = parseInt(h.slice(0, 6), 16);
  const a = alpha ?? (h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** CSS interpolates through "transparent" in premultiplied space; emulate with the neighbour's hue at alpha 0. */
function addStops(g: CanvasGradient, stops: Stop[]) {
  stops.forEach(([c, p], i) => {
    const near = stops[i - 1]?.[0] ?? stops[i + 1]?.[0] ?? "#000000";
    g.addColorStop(Math.min(1, Math.max(0, p)), c === "transparent" ? rgbaOf(near === "transparent" ? "#000000" : near, 0) : rgbaOf(c));
  });
  const last = stops[stops.length - 1];
  if (last && last[1] < 1) g.addColorStop(1, last[0] === "transparent" ? rgbaOf(stops[stops.length - 2]?.[0] ?? "#000000", 0) : rgbaOf(last[0]));
}

export function paintBackground(x: CanvasRenderingContext2D, key: BackgroundKey, S: number) {
  for (const l of BG[key] ?? BG["deep-space"]) {
    if (l.t === "color") { x.fillStyle = l.c; x.fillRect(0, 0, S, S); }
    else if (l.t === "radial") {
      const cx = l.at[0] * S, cy = l.at[1] * S;
      const r = Math.hypot(Math.max(cx, S - cx), Math.max(cy, S - cy)); // farthest-corner (CSS default)
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); addStops(g, l.stops);
      x.fillStyle = g; x.fillRect(0, 0, S, S);
    } else if (l.t === "linear") {
      const a = (l.deg * Math.PI) / 180, len = Math.abs(S * Math.sin(a)) + Math.abs(S * Math.cos(a));
      const dx = (Math.sin(a) * len) / 2, dy = (-Math.cos(a) * len) / 2;
      const g = x.createLinearGradient(S / 2 - dx, S / 2 - dy, S / 2 + dx, S / 2 + dy); addStops(g, l.stops);
      x.fillStyle = g; x.fillRect(0, 0, S, S);
    } else if (l.t === "conic") {
      if (typeof x.createConicGradient === "function") {
        const g = x.createConicGradient(((l.from - 90) * Math.PI) / 180, S / 2, S / 2);
        l.stops.forEach((c, i) => g.addColorStop(i / (l.stops.length - 1), rgbaOf(c)));
        x.fillStyle = g; x.fillRect(0, 0, S, S);
      }
    } else if (l.t === "stars") {
      for (let i = 0; i < 26; i++) {
        x.globalAlpha = 0.3 + ((i % 5) / 5) * 0.6; x.fillStyle = "#ffffff";
        const s = ((i % 3) + 1) * (S / 280);
        x.beginPath(); x.arc(((i * 37) % 100) / 100 * S + s / 2, ((i * 53) % 100) / 100 * S + s / 2, s / 2, 0, Math.PI * 2); x.fill();
      }
      x.globalAlpha = 1;
    }
  }
}

function roundRect(x: CanvasRenderingContext2D, px: number, py: number, w: number, h: number, r: number) {
  x.beginPath();
  if (x.roundRect) x.roundRect(px, py, w, h, r); else x.rect(px, py, w, h);
}

export function paintFrame(x: CanvasRenderingContext2D, frame: FrameKey, aura: string, S: number) {
  const k = S / 512, R = 24 * k;
  x.save();
  if (frame === "hex") {
    x.beginPath();
    [[0.5, 0.02], [0.98, 0.26], [0.98, 0.74], [0.5, 0.98], [0.02, 0.74], [0.02, 0.26]].forEach(([a, b], i) => (i ? x.lineTo(a * S, b * S) : x.moveTo(a * S, b * S)));
    x.closePath(); x.strokeStyle = aura; x.lineWidth = 3 * k; x.shadowColor = rgbaOf(aura, 0.55); x.shadowBlur = 24 * k; x.stroke();
  } else if (frame === "ornate") {
    x.strokeStyle = aura; x.lineWidth = 2 * k; x.shadowColor = rgbaOf(aura, 0.35); x.shadowBlur = 30 * k;
    roundRect(x, 1 * k, 1 * k, S - 2 * k, S - 2 * k, R); x.stroke();
    roundRect(x, 5 * k, 5 * k, S - 10 * k, S - 10 * k, R - 4 * k); x.stroke();
  } else if (frame === "cosmic-ring") {
    x.strokeStyle = rgbaOf(aura, 0.13); x.lineWidth = 16 * k; roundRect(x, 0, 0, S, S, R); x.stroke();
    x.strokeStyle = rgbaOf(aura, 0.53); x.lineWidth = 2 * k; x.shadowColor = rgbaOf(aura, 0.47); x.shadowBlur = 40 * k;
    roundRect(x, 9 * k, 9 * k, S - 18 * k, S - 18 * k, R); x.stroke();
  } else if (frame === "holo") {
    x.globalCompositeOperation = "screen"; x.strokeStyle = rgbaOf(aura, 0.13); x.lineWidth = 4 * k * Math.SQRT2;
    for (let d = -S; d < S * 2; d += 12 * k * Math.SQRT2) { x.beginPath(); x.moveTo(d, 0); x.lineTo(d - S, S); x.stroke(); }
    x.globalCompositeOperation = "source-over"; x.setLineDash([6 * k, 4 * k]); x.strokeStyle = aura; x.lineWidth = 2 * k;
    roundRect(x, 1 * k, 1 * k, S - 2 * k, S - 2 * k, R); x.stroke();
  } else if (frame === "runic") {
    x.strokeStyle = aura; x.lineWidth = 3 * k; x.shadowColor = rgbaOf(aura, 0.47); x.shadowBlur = 20 * k;
    roundRect(x, 1.5 * k, 1.5 * k, S - 3 * k, S - 3 * k, R); x.stroke();
    x.shadowBlur = 0; x.setLineDash([2 * k, 5 * k]); x.lineWidth = 2 * k; x.strokeStyle = rgbaOf(aura, 0.67);
    roundRect(x, 10 * k, 10 * k, S - 20 * k, S - 20 * k, R - 8 * k); x.stroke();
  } else if (frame === "prism") {
    if (typeof x.createConicGradient === "function") {
      const g = x.createConicGradient(-Math.PI / 2, S / 2, S / 2);
      [aura, "#ff2ebe", "#7a5cff", "#20f6d3", aura].forEach((c, i) => g.addColorStop(i / 4, c));
      x.strokeStyle = g;
    } else x.strokeStyle = aura;
    x.lineWidth = 4 * k; roundRect(x, 1 * k, 1 * k, S - 2 * k, S - 2 * k, R); x.stroke();
  }
  x.restore();
}

/** Rasterizable <img> of a mounted species SVG (viewBox 200×210), `px` wide. */
export function loadSvg(svg: SVGSVGElement, px: number): Promise<HTMLImageElement> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(px));
  clone.setAttribute("height", String(Math.round((px * 210) / 200)));
  clone.removeAttribute("class");
  const markup = new XMLSerializer().serializeToString(clone);
  const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }));
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("svg_render_failed")); };
    img.src = url;
  });
}

/**
 * Render the square portrait (backdrop + aura + species SVG + frame) to a PNG blob.
 * `svg` is the <svg> of a mounted AlienSpeciesAvatar rendered with the same config at size "xl".
 */
export async function renderPortraitPng(config: AvatarConfig, svg: SVGSVGElement, S = 1024): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = S; c.height = S;
  const x = c.getContext("2d");
  if (!x) throw new Error("canvas_unavailable");
  const aura = config.auraColor;
  const k = S / 512;

  // Rounded card like the studio's square capture.
  roundRect(x, 0, 0, S, S, 24 * k); x.clip();
  paintBackground(x, config.background, S);

  // Inner aura glow along the edges (box-shadow: 0 0 80px aura55 inset).
  const edge = x.createRadialGradient(S / 2, S / 2, S * 0.36, S / 2, S / 2, S * 0.74);
  edge.addColorStop(0, rgbaOf(aura, 0)); edge.addColorStop(1, rgbaOf(aura, 0.33));
  x.fillStyle = edge; x.fillRect(0, 0, S, S);

  // Portrait box: inset 40/512 like the studio square.
  const pad = 40 * k, box = S - pad * 2;
  const mult = AURA_INTENSITIES.find((a) => a.key === config.auraIntensity)?.mult ?? 1;
  const glowR = box / 2;
  const glow = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, glowR);
  glow.addColorStop(0, rgbaOf(aura, 1)); glow.addColorStop(Math.min(0.8, 0.45 + mult * 0.15), rgbaOf(aura, 0)); glow.addColorStop(1, rgbaOf(aura, 0));
  x.save(); x.globalAlpha = Math.min(0.72, 0.18 * mult + 0.12);
  if ("filter" in x) x.filter = `blur(${12 * k}px)`;
  x.fillStyle = glow; x.fillRect(pad, pad, box, box);
  x.restore();

  const img = await loadSvg(svg, Math.round(box));
  const h = (box * 210) / 200, w = (box * 200) / 210; // viewBox 200×210, fit inside the square box
  const dw = Math.min(box, w), dh = Math.min(box, h);
  x.save();
  x.shadowColor = aura; x.shadowBlur = 3 * mult * (box / 280);
  x.drawImage(img, pad + (box - dw) / 2, pad + (box - dh) / 2, dw, dh);
  x.restore();

  paintFrame(x, config.frame, aura, S);

  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode_failed"))), "image/png"));
}
