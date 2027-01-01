// The companies of a world next door. Every name and mark here is our own.
export type Brand = { name: string; line: string; bg: string; ink: string; mark: "ring" | "bolt" | "wave" | "star" | "eye" | "bars" | "leaf" | "delta" };
export const BRANDS: Brand[] = [
  { name: "ALIENBOOK", line: "Share your life with the universe", bg: "#d3f82b", ink: "#0b0e0a", mark: "eye" },
  { name: "ALIENBOOK ONE", line: "The car that drives by thought", bg: "#0b0e0a", ink: "#d3f82b", mark: "eye" },
  { name: "ALIENBOOK SPACE", line: "Mars, twice a day", bg: "#f4f6f8", ink: "#0b0e0a", mark: "delta" },
  { name: "NEBULA COFFEE", line: "Wake up somewhere else", bg: "#0f3d33", ink: "#f4ead8", mark: "star" },
  { name: "COSMO COLA", line: "Taste the big bang", bg: "#c4122f", ink: "#ffffff", mark: "wave" },
  { name: "ZETA BURGER", line: "Not made of cows. Ask the cows.", bg: "#ffb81c", ink: "#7a1408", mark: "bars" },
  { name: "ORBIT AIR", line: "Every window is a window seat", bg: "#123a8c", ink: "#ffffff", mark: "delta" },
  { name: "KESTREL", line: "Faster than it should be", bg: "#a80f1c", ink: "#ffe9c4", mark: "bolt" },
  { name: "NOVA MOTORS", line: "Built for the long way home", bg: "#1b2430", ink: "#8fd3ff", mark: "star" },
  { name: "IRON MESA", line: "Trucks that hold their ground", bg: "#5a3a22", ink: "#ffd9a0", mark: "bars" },
  { name: "QUARK", line: "Run on impulse", bg: "#111111", ink: "#ffffff", mark: "bolt" },
  { name: "LUMEN MOBILE", line: "Bars on every moon", bg: "#e6007e", ink: "#ffffff", mark: "bars" },
  { name: "THIRD EYE OPTICS", line: "See what they see", bg: "#3a1a6a", ink: "#ffd6ff", mark: "eye" },
  { name: "ANDROMEDA BANK", line: "Older than money", bg: "#0a4a5a", ink: "#e8fff8", mark: "ring" },
  { name: "STARHAUL", line: "It is already on its way", bg: "#ff6a13", ink: "#ffffff", mark: "delta" },
  { name: "HALO HOTELS", line: "Sleep above it", bg: "#f2ece0", ink: "#7a5a2a", mark: "ring" },
  { name: "GREEN SIGNAL", line: "Food that grew somewhere", bg: "#2e7d32", ink: "#f4ffe0", mark: "leaf" },
  { name: "PULSAR RADIO", line: "On every frequency", bg: "#20104a", ink: "#ff8ae8", mark: "wave" },
  { name: "RED DUST TOURS", line: "One way or both", bg: "#8a2f14", ink: "#ffe2c0", mark: "ring" },
  { name: "MOTHERSHIP", line: "Furniture for any gravity", bg: "#ffe14a", ink: "#1a3aa0", mark: "ring" },
  { name: "SOLARO", line: "Eight seats, one sun", bg: "#e8e4da", ink: "#c2410c", mark: "star" },
  { name: "VOID CINEMAS", line: "In five dimensions", bg: "#050508", ink: "#ff3a4a", mark: "eye" },
  { name: "SATURN RINGS", line: "Say yes on any planet", bg: "#e9f3f5", ink: "#2a6a7a", mark: "ring" },
  { name: "DEEP FIELD", line: "Books, maps and quiet", bg: "#22303a", ink: "#f0e2c0", mark: "leaf" },
];
/** Draws one sign, twice as wide as it is high. */
export function drawBrand(x: CanvasRenderingContext2D, b: Brand, X: number, Y: number, W: number, H: number) {
  x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.fillStyle = b.bg; x.fillRect(X, Y, W, H); x.fillStyle = x.strokeStyle = b.ink; x.translate(X + H * 0.42, Y + H / 2); const r = H * 0.22; x.lineWidth = r * 0.26; x.lineJoin = "round";
  if (b.mark === "ring") { x.beginPath(); x.arc(0, 0, r * 0.62, 0, 7); x.fill(); x.beginPath(); x.ellipse(0, 0, r * 1.25, r * 0.42, -0.4, 0, 7); x.stroke(); }
  else if (b.mark === "bolt") { x.beginPath(); x.moveTo(r * 0.3, -r); x.lineTo(-r * 0.7, r * 0.2); x.lineTo(0, r * 0.2); x.lineTo(-r * 0.3, r); x.lineTo(r * 0.7, -r * 0.2); x.lineTo(0, -r * 0.2); x.closePath(); x.fill(); }
  else if (b.mark === "wave") for (const o of [-0.5, 0, 0.5]) { x.beginPath(); x.moveTo(-r, o * r); x.bezierCurveTo(-r * 0.4, (o - 0.7) * r, r * 0.4, (o + 0.7) * r, r, o * r); x.stroke(); }
  else if (b.mark === "star") { x.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, q = i % 2 ? r * 0.34 : r * 1.1; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); x.fill(); }
  else if (b.mark === "eye") { x.beginPath(); x.moveTo(0, r * 1.1); x.bezierCurveTo(-r * 1.1, r * 0.3, -r * 1.2, -r * 1.1, 0, -r * 1.1); x.bezierCurveTo(r * 1.2, -r * 1.1, r * 1.1, r * 0.3, 0, r * 1.1); x.fill(); x.fillStyle = b.bg; for (const s of [-1, 1]) { x.save(); x.translate(s * r * 0.38, -r * 0.05); x.rotate(s * -0.5); x.beginPath(); x.ellipse(0, 0, r * 0.2, r * 0.38, 0, 0, 7); x.fill(); x.restore(); } x.fillStyle = b.ink; }
  else if (b.mark === "bars") for (let i = 0; i < 4; i++) x.fillRect(-r + i * r * 0.55, r - (i + 1) * r * 0.5, r * 0.36, (i + 1) * r * 0.5);
  else if (b.mark === "leaf") { x.beginPath(); x.moveTo(-r, r); x.bezierCurveTo(-r, -r * 0.6, 0, -r, r, -r); x.bezierCurveTo(r, 0, r * 0.6, r, -r, r); x.fill(); }
  else { x.beginPath(); x.moveTo(0, -r * 1.1); x.lineTo(r, r); x.lineTo(0, r * 0.5); x.lineTo(-r, r); x.closePath(); x.fill(); }
  x.translate(H * 0.36, 0); const w = W - H * 0.92; x.textBaseline = "middle"; x.textAlign = "left"; let f = H * 0.4; do { x.font = `800 ${f}px Figtree, Arial, sans-serif`; f *= 0.95; } while (x.measureText(b.name).width > w); x.fillText(b.name, 0, -H * 0.06); f = H * 0.15; do { x.font = `600 ${f}px Figtree, Arial, sans-serif`; f *= 0.95; } while (x.measureText(b.line).width > w); x.globalAlpha = 0.85; x.fillText(b.line, 0, H * 0.26); x.restore();
}
