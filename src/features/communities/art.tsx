import { memo, type ReactNode } from "react";
import type { CoverPreset } from "./types";
import { roomPicFor } from "./rooms";

// Cover presets from the design's Community studio (coverBg in Alienbook v2.dc.html, script L5015).
export const COVER_PRESETS: { key: CoverPreset; label: string }[] = [
  { key: "aurora", label: "Aurora" }, { key: "nebula", label: "Nebula" }, { key: "grid", label: "Grid" },
  { key: "waves", label: "Waves" }, { key: "sunrise", label: "Sunrise" }, { key: "void", label: "Void" },
];
// The studio's 8 colours.
export const ACCENTS = ["#d3f82b", "#4a9eff", "#FF44A8", "#FFD700", "#9c7bff", "#00bcd4", "#ff7a45", "#4ade80"];
export const DEFAULT_ACCENT = "#d3f82b";

export function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** A stable preset for rows created before presets existed (purely decorative, derived from the slug). */
export function presetFor(slug: string, preset?: CoverPreset | null): CoverPreset {
  return preset ?? COVER_PRESETS[hash(slug) % COVER_PRESETS.length].key;
}

export function coverBackground(preset: CoverPreset, color?: string | null): string {
  const c = color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : DEFAULT_ACCENT;
  switch (preset) {
    case "nebula": return `radial-gradient(ellipse at 70% 0%, ${c}66, transparent 60%), radial-gradient(ellipse at 10% 90%, #ff6bd655, transparent 55%), #070510`;
    case "grid": return `linear-gradient(${c}26 1px, transparent 1px) 0 0/26px 26px, linear-gradient(90deg, ${c}26 1px, transparent 1px) 0 0/26px 26px, radial-gradient(ellipse at 50% 0%, ${c}55, transparent 62%), #050607`;
    case "waves": return `repeating-radial-gradient(circle at 50% 130%, ${c}40 0 2px, transparent 2px 20px), radial-gradient(ellipse at 50% 0%, ${c}33, transparent 60%), #050607`;
    case "sunrise": return `linear-gradient(180deg, #050607 10%, ${c}66 100%)`;
    case "void": return `radial-gradient(circle at 50% 40%, ${c}44, #000 72%)`;
    default: return `radial-gradient(ellipse at 20% 0%, ${c}77, transparent 55%), radial-gradient(ellipse at 90% 30%, #7a5cff55, transparent 55%), #050607`;
  }
}

export const initialOf = (name: string) => (name.trim()[0] || "?").toUpperCase();

const KIND: Record<CoverPreset, "aurora" | "nebula" | "geometry" | "waves" | "rings" | "cosmos"> = {
  aurora: "aurora", nebula: "nebula", grid: "geometry", waves: "waves", sunrise: "rings", void: "cosmos",
};

/**
 * Static stand-in for the design's animated <ab-art> canvas: a seeded star field plus one motif per
 * preset, blended over the cover gradient. Decorative only (aria-hidden).
 */
export const CosmicArt = memo(function CosmicArt({ seed, color, preset, className = "" }: { seed: string; color?: string | null; preset: CoverPreset; className?: string }) {
  const c = color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : DEFAULT_ACCENT;
  const h = hash(seed);
  const stars = Array.from({ length: 46 }, (_, i) => { const s = hash(seed + ":" + i); return { x: s % 400, y: (s >>> 9) % 240, o: 0.15 + ((s >>> 18) % 60) / 100, r: (s % 3) === 0 ? 1.3 : 0.8 }; });
  const kind = KIND[preset];
  return (
    <svg aria-hidden viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" className={`pointer-events-none ${className}`}>
      {kind === "aurora" ? [0, 1, 2, 3].map((b) => (
        <path key={b} d={`M -10 ${60 + b * 34} ${Array.from({ length: 22 }, (_, k) => `L ${k * 20} ${60 + b * 34 + Math.sin(k * 0.6 + b * 1.3 + h % 7) * 18}`).join(" ")}`}
          fill="none" stroke={b % 2 ? "#7a5cff" : c} strokeOpacity={0.22} strokeWidth={14} strokeLinecap="round" />
      )) : null}
      {kind === "nebula" ? [0, 1, 2].map((b) => <circle key={b} cx={(h >>> (b * 4)) % 400} cy={40 + ((h >>> (b * 5)) % 160)} r={50 + b * 16} fill={b === 1 ? "#ff6bd6" : c} opacity={0.12} />) : null}
      {kind === "geometry" ? [0, 1, 2].map((b) => <polygon key={b} points={hexPoints(300, 120, 30 + b * 28)} fill="none" stroke={c} strokeOpacity={0.35 - b * 0.08} strokeWidth={1.2} />) : null}
      {kind === "waves" ? [0, 1, 2, 3, 4].map((b) => <path key={b} d={`M -10 ${150 + b * 16} Q 100 ${120 + b * 16} 200 ${150 + b * 16} T 410 ${150 + b * 16}`} fill="none" stroke={c} strokeOpacity={0.3 - b * 0.04} strokeWidth={1.4} />) : null}
      {kind === "rings" ? [0, 1, 2, 3].map((b) => <circle key={b} cx={200} cy={250} r={60 + b * 36} fill="none" stroke={c} strokeOpacity={0.32 - b * 0.06} strokeWidth={1.4} />) : null}
      {kind === "cosmos" ? Array.from({ length: 120 }, (_, s) => { const arm = s % 3, d = (s / 120) * 150, an = d * 0.045 + arm * 2.094 + (h % 10); return <rect key={s} x={270 + Math.cos(an) * d * 1.2} y={120 + Math.sin(an) * d * 0.55} width={1.4} height={1.4} fill="#fff" opacity={0.3 + 0.5 * (1 - s / 120)} />; }) : null}
      {stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} />)}
    </svg>
  );
});

function hexPoints(cx: number, cy: number, r: number) {
  return Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i + Math.PI / 6; return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`; }).join(" ");
}

/** Cover block: the owner's upload, then the picture of the room's subject, then the preset gradient with art. */
export function CommunityCover({ slug, name, topic, accent, preset, coverUrl, className = "", children }: {
  slug: string; name?: string; topic?: string | null; accent: string | null; preset: CoverPreset | null; coverUrl: string | null; className?: string; children?: ReactNode;
}) {
  const p = presetFor(slug, preset), room = coverUrl ? null : roomPicFor({ slug, name, topic });
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: room ? room.bg : coverBackground(p, accent) }}>
      {coverUrl ? <img src={coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" decoding="async" />
        : room ? <img src={room.src} alt="" loading="lazy" decoding="async" className="ab-room-pic absolute left-1/2 top-0 aspect-square h-full max-w-none -translate-x-1/2 object-cover" />
        : <CosmicArt seed={slug} color={accent} preset={p} className="absolute inset-0 h-full w-full opacity-90 mix-blend-screen" />}
      {children}
    </div>
  );
}

export function CommunityBadge({ name, slug, topic, accent, avatarUrl, size = 48, className = "" }: { name: string; slug?: string; topic?: string | null; accent: string | null; avatarUrl: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.44) }, src = avatarUrl ?? roomPicFor({ slug, name, topic })?.src;
  if (src) return <img src={src} alt="" style={style} loading="lazy" decoding="async" className={`shrink-0 rounded-xl object-cover ${className}`} />;
  return <span aria-hidden style={{ ...style, background: accent || DEFAULT_ACCENT, color: "#0a0a0a" }} className={`flex shrink-0 items-center justify-center rounded-xl font-extrabold ${className}`}>{initialOf(name)}</span>;
}
