import { useId, type CSSProperties } from "react";
import {
  SPECIES,
  BACKGROUNDS,
  AURA_INTENSITIES,
  type SpeciesKey,
  type MarkingKey,
  type BackgroundKey,
  type ExpressionKey,
  type AuraIntensity,
  type AuraFx,
} from "./species";

/**
 * AlienSpeciesAvatar — a pure React SVG portrait that renders a visually
 * distinct body for each of the galactic species. Fully driven by props so
 * the Avatar Studio can live-customize it and the feed / profile / creators
 * can render the right being everywhere.
 */

export type AvatarSize = "sm" | "md" | "lg" | "xl";

const SIZE_PX: Record<AvatarSize, number> = { sm: 40, md: 60, lg: 120, xl: 280 };

type Props = {
  species: SpeciesKey;
  auraColor?: string;
  skinVariant?: number;
  eyeStyle?: string;
  marking?: MarkingKey;
  accessories?: string[];
  background?: BackgroundKey;
  size?: AvatarSize;
  showBackground?: boolean;
  className?: string;
  expression?: ExpressionKey;
  auraIntensity?: AuraIntensity;
  auraFx?: AuraFx;
};


// ── small color helpers ────────────────────────────────────────────────────
function clampHex(n: number) {
  return Math.max(0, Math.min(255, Math.round(n)));
}
function parse(hex: string) {
  const c = hex.replace("#", "");
  const s = c.length === 3 ? c.split("").map((x) => x + x).join("") : c;
  const n = parseInt(s, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function toHex({ r, g, b }: { r: number; g: number; b: number }) {
  return `#${[r, g, b].map((v) => clampHex(v).toString(16).padStart(2, "0")).join("")}`;
}
function lighten(hex: string, amt = 60) {
  const { r, g, b } = parse(hex);
  return toHex({ r: r + amt, g: g + amt, b: b + amt });
}
function darken(hex: string, amt = 40) {
  const { r, g, b } = parse(hex);
  return toHex({ r: r - amt, g: g - amt, b: b - amt });
}
/** Blend the skin toward the aura color for a subtle species tint. */
function tintToward(hex: string, target: string, ratio = 0.16) {
  const a = parse(hex);
  const b = parse(target);
  return toHex({
    r: a.r + (b.r - a.r) * ratio,
    g: a.g + (b.g - a.g) * ratio,
    b: a.b + (b.b - a.b) * ratio,
  });
}

function hasAcc(accessories: string[], ...keys: string[]) {
  return accessories.some((a) => keys.some((k) => a.toLowerCase().includes(k)));
}

/** Default gear for lineages drawn with a shared body, used only when the being picked no accessories. */
const SIGNATURE_GEAR: Partial<Record<SpeciesKey, string[]>> = {
  anunnaki: ["crown"],
  hathor: ["halo"],
  venusian: ["circlet"],
  agarthan: ["thirdeye"],
  lemurian: ["laurel"],
  atlantean: ["circlet"],
  starseed: ["star-ring"],
  draconian: ["horns"],
  blue_avian: ["wings"],
  nordic: ["circlet"],
  tall_white: ["veil"],
  time_traveler: ["visor"],
  interdimensional: ["thirdeye"],
};

export function AlienSpeciesAvatar({
  species,
  auraColor,
  skinVariant = 1,
  eyeStyle,
  marking = "none",
  accessories = [],
  background,
  size = "md",
  showBackground = false,
  className = "",
  expression = "serene",
  auraIntensity = "glowing",
  auraFx = "none",
}: Props) {
  const known = SPECIES[species] ? species : "starseed";
  const info = SPECIES[known];
  // Lineages that share a body shape get their own signature gear so they still read as distinct.
  const gear = accessories.length ? accessories : SIGNATURE_GEAR[known] ?? [];
  const aura = auraColor || info.defaultAura;
  const baseSkin = info.skinVariants[Math.max(0, Math.min(4, skinVariant))];
  const skin = tintToward(baseSkin, aura, 0.14);
  const eyeStyleKey = eyeStyle || info.eyeStyles[0].key;
  const px = SIZE_PX[size];
  const detailed = size === "lg" || size === "xl";
  const uid = useId().replace(/:/g, "");
  const intensity = AURA_INTENSITIES.find((a) => a.key === auraIntensity)?.mult ?? 1;

  const bg = background ? BACKGROUNDS.find((b) => b.key === background) : undefined;

  const style: CSSProperties = { width: "100%", height: "100%", maxWidth: px, maxHeight: px, aspectRatio: "1 / 1" };

  const ctx: SpeciesCtx = {
    skin,
    skinLight: lighten(skin, 45),
    skinDark: darken(skin, 45),
    aura,
    eyeColor: info.eyeColor,
    eyeStyle: eyeStyleKey,
    detailed,
    uid,
    accessories: gear,
    expression,
  };

  return (
    <div className={`relative ${className}`} style={style} aria-hidden>
      {showBackground && bg && (
        <div className="absolute inset-0 overflow-hidden rounded-2xl" style={{ background: bg.css }}>
          {bg.stars && <Stars uid={uid} />}
        </div>
      )}

      {/* Aura glow — scaled by intensity */}
      <div
        className="absolute inset-0 rounded-full blur-md"
        style={{
          background: `radial-gradient(circle, ${aura} 0%, transparent ${Math.min(80, 45 + intensity * 15)}%)`,
          opacity: Math.min(0.72, 0.18 * intensity + 0.12),
        }}
      />

      <svg
        viewBox="0 0 200 210"
        className="relative h-full w-full"
        style={{ filter: `drop-shadow(0 0 ${(detailed ? 3 : 2) * intensity}px ${aura})` }}
      >
        <defs>
          <radialGradient id={`skin-${uid}`} cx="50%" cy="36%" r="72%">
            <stop offset="0%" stopColor={lighten(skin, 30)} />
            <stop offset="100%" stopColor={skin} />
          </radialGradient>
          <radialGradient id={`inner-${uid}`} cx="50%" cy="42%" r="55%">
            <stop offset="0%" stopColor={aura} stopOpacity={0.55} />
            <stop offset="100%" stopColor={aura} stopOpacity={0} />
          </radialGradient>
          <pattern id={`scales-${uid}`} width="16" height="14" patternUnits="userSpaceOnUse">
            <path d="M8 0 Q14 6 8 12 Q2 6 8 0 Z" fill={darken(skin, 30)} opacity="0.6" />
            <path d="M0 7 Q6 13 0 19 M16 7 Q22 13 16 19" fill={darken(skin, 30)} opacity="0.6" />
          </pattern>
        </defs>

        {/* Aura FX layer (behind body) */}
        {detailed && <AuraFxLayer fx={auraFx} aura={aura} intensity={intensity} uid={uid} />}

        <circle cx="100" cy="108" r="96" fill="none" stroke={aura} strokeWidth={detailed ? 2 : 3} opacity={0.3 + Math.min(0.5, intensity * 0.12)} />

        {renderSpecies(known, ctx)}

        {detailed && <ExpressionOverlay expression={expression} c={ctx} />}
        {detailed && marking !== "none" && <Marking marking={marking} aura={aura} />}
        {(detailed || !accessories.length) && gear.length > 0 && <Accessories aura={aura} accessories={gear} />}
      </svg>
    </div>
  );
}

function AuraFxLayer({ fx, aura, intensity, uid }: { fx: AuraFx; aura: string; intensity: number; uid: string }) {
  if (fx === "none") return null;
  const op = Math.min(0.9, 0.4 + intensity * 0.15);
  if (fx === "orbits") {
    return (
      <g fill="none" stroke={aura} opacity={op}>
        <ellipse cx="100" cy="108" rx="94" ry="34" strokeWidth={1.4} transform="rotate(-18 100 108)" />
        <ellipse cx="100" cy="108" rx="94" ry="34" strokeWidth={1.4} transform="rotate(22 100 108)" />
        <circle cx="14" cy="102" r="3.2" fill={aura} />
        <circle cx="186" cy="118" r="2.4" fill={aura} />
      </g>
    );
  }
  if (fx === "particles") {
    const pts = Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * Math.PI * 2 + (parseInt(uid.slice(-2) || "0", 36) % 10) * 0.1;
      const r = 88 + ((i * 7) % 18);
      return { x: 100 + Math.cos(a) * r, y: 108 + Math.sin(a) * r, s: 1 + (i % 3) };
    });
    return (
      <g fill={aura} opacity={op}>
        {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.s} />)}
      </g>
    );
  }
  if (fx === "rays") {
    const rays = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2);
    return (
      <g stroke={aura} opacity={op * 0.7} strokeWidth={1.2} strokeLinecap="round">
        {rays.map((a, i) => (
          <line key={i} x1={100 + Math.cos(a) * 80} y1={108 + Math.sin(a) * 80} x2={100 + Math.cos(a) * 100} y2={108 + Math.sin(a) * 100} />
        ))}
      </g>
    );
  }
  if (fx === "runes") {
    const runes = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2);
    return (
      <g fill={aura} opacity={op}>
        {runes.map((a, i) => (
          <text key={i} x={100 + Math.cos(a) * 96} y={108 + Math.sin(a) * 96 + 3} fontSize="8" textAnchor="middle" fontFamily="serif">
            {["✦","✧","☸","✵","✶","☾","★","⟁","◇","◈","✺","✹"][i]}
          </text>
        ))}
      </g>
    );
  }
  // sparks
  const sparks = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return { x: 100 + Math.cos(a) * 92, y: 108 + Math.sin(a) * 92 };
  });
  return (
    <g stroke={aura} fill={aura} opacity={op}>
      {sparks.map((p, i) => (
        <g key={i}>
          <line x1={p.x - 4} y1={p.y} x2={p.x + 4} y2={p.y} strokeWidth={1.4} />
          <line x1={p.x} y1={p.y - 4} x2={p.x} y2={p.y + 4} strokeWidth={1.4} />
          <circle cx={p.x} cy={p.y} r={1.4} />
        </g>
      ))}
    </g>
  );
}

function ExpressionOverlay({ expression, c }: { expression: ExpressionKey; c: SpeciesCtx }) {
  // Draw a subtle mouth/brow overlay on top of species mouth to shift mood.
  const stroke = c.skinDark;
  switch (expression) {
    case "focused":
      return <path d="M84 168 q16 -4 32 0" stroke={stroke} strokeWidth={2.6} fill="none" strokeLinecap="round" />;
    case "wise":
      return (
        <g stroke={stroke} strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={0.85}>
          <path d="M84 164 q16 6 32 0" />
          <path d="M70 100 q10 -6 20 -2 M110 98 q10 -4 20 2" />
        </g>
      );
    case "joyful":
      return <path d="M80 158 q20 18 40 0" stroke={stroke} strokeWidth={2.8} fill="none" strokeLinecap="round" />;
    case "mysterious":
      return (
        <g stroke={stroke} strokeWidth={2.4} fill="none" strokeLinecap="round">
          <path d="M84 166 q16 4 32 -4" />
        </g>
      );
    case "fierce":
      return (
        <g stroke={stroke} strokeWidth={2.6} fill="none" strokeLinecap="round">
          <path d="M80 168 q20 -6 40 2" />
          <path d="M60 98 l24 6 M116 104 l24 -6" />
        </g>
      );
    default:
      return null;
  }
}


type SpeciesCtx = {
  skin: string;
  skinLight: string;
  skinDark: string;
  aura: string;
  eyeColor: string;
  eyeStyle: string;
  detailed: boolean;
  uid: string;
  accessories: string[];
  expression: ExpressionKey;
};

function skinFill(uid: string) {
  return `url(#skin-${uid})`;
}

// ── Eye helpers ────────────────────────────────────────────────────────────
function eyeFillFor(style: string, base: string, aura: string) {
  if (style === "red") return "#ff2b2b";
  if (style === "glowing" || style === "starlit") return aura;
  return base;
}

// ── Per-species renderers ───────────────────────────────────────────────────
function renderSpecies(species: SpeciesKey, c: SpeciesCtx) {
  switch (species) {
    case "pleiadian": return <Pleiadian c={c} />;
    case "sirian": return <Sirian c={c} />;
    case "arcturian": return <Arcturian c={c} />;
    case "lyran": return <Lyran c={c} />;
    case "reptilian": return <Reptilian c={c} />;
    case "andromedan": return <Andromedan c={c} />;
    case "orion": return <Orion c={c} />;
    case "mantis": return <Mantis c={c} />;
    case "human": return <Human c={c} />;
    // Aliases — reuse existing renderers, tinted by their own skin/aura/eyes.
    case "grey": return <Arcturian c={c} />;
    case "nordic": return <Pleiadian c={c} />;
    case "tall_white": return <Andromedan c={c} />;
    case "yahyel": return <Arcturian c={c} />;
    case "essassani": return <Human c={c} />;
    case "hybrid": return <Human c={c} />;
    case "blue_avian": return <Orion c={c} />;
    case "felinoid": return <Lyran c={c} />;
    case "draconian": return <Reptilian c={c} />;
    case "insectoid": return <Mantis c={c} />;
    case "aquatic": return <Sirian c={c} />;
    case "time_traveler": return <Andromedan c={c} />;
    case "interdimensional": return <Arcturian c={c} />;
    case "anunnaki": return <Pleiadian c={c} />;
    case "hathor": return <Lyran c={c} />;
    case "venusian": return <Pleiadian c={c} />;
    case "agarthan": return <Human c={c} />;
    case "lemurian": return <Sirian c={c} />;
    case "atlantean": return <Sirian c={c} />;
    case "starseed": return <Andromedan c={c} />;
    default: return <Andromedan c={c} />;
  }
}

function Human({ c }: { c: SpeciesCtx }) {
  const closed = c.eyeStyle === "closed";
  return (
    <g>
      {/* awakening cosmic halo — shows they are opening to the cosmos */}
      <circle cx="100" cy="104" r="82" fill="none" stroke={c.aura} strokeWidth={detailedStroke(c)} opacity={0.5} strokeDasharray="6 8" />
      {/* hair cap */}
      <path d="M52 96 C52 44 148 44 148 96 C148 74 128 58 100 58 C72 58 52 74 52 96 Z" fill={c.skinDark} opacity={0.85} />
      {/* rounded human face */}
      <path d="M100 44 C138 44 152 82 152 112 C152 158 128 190 100 190 C72 190 48 158 48 112 C48 82 62 44 100 44 Z" fill={skinFill(c.uid)} stroke={c.aura} strokeWidth={1.5} />
      {/* soft cheeks blush */}
      <ellipse cx="70" cy="134" rx="10" ry="6" fill={c.aura} opacity={0.18} />
      <ellipse cx="130" cy="134" rx="10" ry="6" fill={c.aura} opacity={0.18} />
      {/* eyes */}
      {closed ? (
        <g stroke={c.skinDark} strokeWidth={2.5} strokeLinecap="round" fill="none">
          <path d="M62 112 q14 8 28 0" />
          <path d="M110 112 q14 8 28 0" />
        </g>
      ) : (
        <g>
          <ellipse cx="76" cy="112" rx="11" ry="8" fill="#fff" />
          <ellipse cx="124" cy="112" rx="11" ry="8" fill="#fff" />
          <circle cx="76" cy="112" r="4.5" fill={c.eyeColor} />
          <circle cx="124" cy="112" r="4.5" fill={c.eyeColor} />
          <circle cx="77.5" cy="110" r="1.6" fill="#fff" />
          <circle cx="125.5" cy="110" r="1.6" fill="#fff" />
        </g>
      )}
      {/* eyebrows */}
      <g stroke={c.skinDark} strokeWidth={2.5} strokeLinecap="round" fill="none" opacity={0.8}>
        <path d="M64 98 q12 -5 24 -1" />
        <path d="M112 97 q12 -4 24 1" />
      </g>
      {/* nose */}
      <path d="M100 120 v14 q-5 3 -8 0" stroke={c.skinDark} strokeWidth={2} fill="none" strokeLinecap="round" opacity={0.7} />
      {/* warm smile */}
      <path d="M84 154 q16 12 32 0" stroke={c.skinDark} strokeWidth={2.5} fill="none" strokeLinecap="round" />
    </g>
  );
}

function detailedStroke(c: SpeciesCtx) {
  return c.detailed ? 2 : 2.5;
}

function Pleiadian({ c }: { c: SpeciesCtx }) {
  const eye = eyeFillFor(c.eyeStyle, c.eyeColor, c.aura);
  const closed = c.eyeStyle === "closed";
  return (
    <g>
      <path d="M100 20 C140 20 160 66 160 114 C160 172 130 198 100 198 C70 198 40 172 40 114 C40 66 60 20 100 20 Z" fill={skinFill(c.uid)} stroke={c.aura} strokeWidth={2} />
      <ellipse cx="100" cy="110" rx="54" ry="70" fill={`url(#inner-${c.uid})`} />
      {/* huge almond eyes */}
      {closed ? (
        <g stroke={c.skinDark} strokeWidth={3} strokeLinecap="round" fill="none">
          <path d="M56 118 q20 10 40 -2" />
          <path d="M104 116 q20 12 40 2" />
        </g>
      ) : (
        <g>
          <path d="M52 116 q22 -30 44 0 q-22 26 -44 0 Z" fill={eye} />
          <path d="M104 116 q22 -30 44 0 q-22 26 -44 0 Z" fill={eye} />
          <ellipse cx="70" cy="112" rx="4" ry="7" fill="#fff" opacity={0.85} />
          <ellipse cx="122" cy="112" rx="4" ry="7" fill="#fff" opacity={0.85} />
        </g>
      )}
      {/* tiny mouth */}
      <path d="M90 162 q10 6 20 0" stroke={c.skinDark} strokeWidth={2.5} fill="none" strokeLinecap="round" />
    </g>
  );
}

function Sirian({ c }: { c: SpeciesCtx }) {
  const eye = eyeFillFor(c.eyeStyle, c.eyeColor, c.aura);
  return (
    <g>
      {/* ear/fin ridges */}
      <path d="M44 96 L14 74 L26 118 L40 128 Z" fill={c.skinDark} stroke={c.aura} strokeWidth={1.5} />
      <path d="M156 96 L186 74 L174 118 L160 128 Z" fill={c.skinDark} stroke={c.aura} strokeWidth={1.5} />
      {/* rounded aquatic head */}
      <path d="M100 22 C146 22 166 66 166 112 C166 168 134 196 100 196 C66 196 34 168 34 112 C34 66 54 22 100 22 Z" fill={skinFill(c.uid)} stroke={c.aura} strokeWidth={2} />
      <ellipse cx="100" cy="108" rx="60" ry="72" fill={`url(#inner-${c.uid})`} opacity={0.5} />
      {/* gill lines */}
      <g stroke={c.skinDark} strokeWidth={2} strokeLinecap="round" opacity={0.7}>
        <path d="M52 140 q10 6 0 16" />
        <path d="M62 146 q10 6 0 16" />
        <path d="M148 140 q-10 6 0 16" />
        <path d="M138 146 q-10 6 0 16" />
      </g>
      {/* large dark eyes */}
      <g>
        <ellipse cx="74" cy="112" rx="18" ry="22" fill={eye} />
        <ellipse cx="126" cy="112" rx="18" ry="22" fill={eye} />
        <ellipse cx="80" cy="106" rx="5" ry="7" fill={c.aura} opacity={0.8} />
        <ellipse cx="132" cy="106" rx="5" ry="7" fill={c.aura} opacity={0.8} />
      </g>
      <path d="M88 166 q12 6 24 0" stroke={c.skinDark} strokeWidth={2.5} fill="none" strokeLinecap="round" />
    </g>
  );
}

function Arcturian({ c }: { c: SpeciesCtx }) {
  const eye = eyeFillFor(c.eyeStyle, c.eyeColor, c.aura);
  return (
    <g>
      {/* big domed head, small chin */}
      <path d="M100 16 C154 16 182 58 182 102 C182 138 150 158 128 178 C114 190 86 190 72 178 C50 158 18 138 18 102 C18 58 46 16 100 16 Z" fill={skinFill(c.uid)} stroke={c.aura} strokeWidth={2} />
      <ellipse cx="100" cy="86" rx="70" ry="60" fill={`url(#inner-${c.uid})`} opacity={0.5} />
      {/* huge black wraparound eyes */}
      <g>
        <path d="M46 96 q26 -34 52 -6 q-18 44 -52 6 Z" fill={eye} />
        <path d="M102 90 q26 -28 52 6 q-34 38 -52 -6 Z" fill={eye} />
        <ellipse cx="66" cy="92" rx="4" ry="8" fill="#fff" opacity={0.6} />
        <ellipse cx="132" cy="92" rx="4" ry="8" fill="#fff" opacity={0.6} />
      </g>
      {/* tiny nostrils + mouth */}
      <g fill={c.skinDark}>
        <circle cx="94" cy="150" r="1.6" />
        <circle cx="106" cy="150" r="1.6" />
      </g>
      <path d="M90 166 q10 4 20 0" stroke={c.skinDark} strokeWidth={2} fill="none" strokeLinecap="round" />
    </g>
  );
}

function Lyran({ c }: { c: SpeciesCtx }) {
  const eye = eyeFillFor(c.eyeStyle, c.eyeColor, c.aura);
  return (
    <g>
      {/* pointed ears */}
      <path d="M56 44 L40 6 L86 40 Z" fill={c.skinDark} stroke={c.aura} strokeWidth={1.5} />
      <path d="M144 44 L160 6 L114 40 Z" fill={c.skinDark} stroke={c.aura} strokeWidth={1.5} />
      <path d="M60 40 L50 18 L78 40 Z" fill={c.skinLight} opacity={0.8} />
      <path d="M140 40 L150 18 L122 40 Z" fill={c.skinLight} opacity={0.8} />
      {/* mane / ruff */}
      {c.detailed && (
        <g stroke={c.skinDark} strokeWidth={3} strokeLinecap="round" opacity={0.6}>
          {Array.from({ length: 9 }).map((_, i) => (
            <path key={i} d={`M${40 + i * 15} 176 l${(i - 4) * 3} 22`} />
          ))}
        </g>
      )}
      {/* face with muzzle */}
      <path d="M100 30 C142 30 162 68 162 108 C162 150 138 178 100 190 C62 178 38 150 38 108 C38 68 58 30 100 30 Z" fill={skinFill(c.uid)} stroke={c.aura} strokeWidth={2} />
      {/* fur strokes */}
      {c.detailed && (
        <g stroke={c.skinLight} strokeWidth={1} opacity={0.4}>
          {Array.from({ length: 10 }).map((_, i) => (
            <path key={i} d={`M${60 + i * 9} 60 q3 8 0 16`} />
          ))}
        </g>
      )}
      {/* cat eyes with horizontal oval pupils */}
      <g>
        <path d="M58 106 q18 -18 36 0 q-18 16 -36 0 Z" fill="#fff8e6" />
        <path d="M106 106 q18 -18 36 0 q-18 16 -36 0 Z" fill="#fff8e6" />
        <ellipse cx="76" cy="106" rx="9" ry="5" fill={eye} />
        <ellipse cx="124" cy="106" rx="9" ry="5" fill={eye} />
      </g>
      {/* nose */}
      <path d="M94 132 l6 8 l6 -8 Z" fill={c.skinDark} />
      {/* whiskers */}
      <g stroke={c.skinDark} strokeWidth={1.5} strokeLinecap="round" opacity={0.7}>
        <path d="M78 142 L34 136" /><path d="M78 148 L34 150" /><path d="M78 154 L38 164" />
        <path d="M122 142 L166 136" /><path d="M122 148 L166 150" /><path d="M122 154 L162 164" />
      </g>
      <path d="M92 148 q8 8 16 0" stroke={c.skinDark} strokeWidth={2.5} fill="none" strokeLinecap="round" />
    </g>
  );
}

function Reptilian({ c }: { c: SpeciesCtx }) {
  const eye = eyeFillFor(c.eyeStyle, c.eyeColor, c.aura);
  return (
    <g>
      {/* head spikes */}
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M${76 + i * 12} 30 l6 -18 l6 18 Z`} fill={c.skinDark} stroke={c.aura} strokeWidth={1} />
      ))}
      {/* elongated oval, pointed top */}
      <path d="M100 22 C142 30 160 70 160 112 C160 168 130 196 100 196 C70 196 40 168 40 112 C40 70 58 30 100 22 Z" fill={skinFill(c.uid)} stroke={c.aura} strokeWidth={2} />
      {/* scales */}
      {c.detailed && <path d="M100 30 C138 36 154 72 154 112 C154 164 128 190 100 190 C72 190 46 164 46 112 C46 72 62 36 100 30 Z" fill={`url(#scales-${c.uid})`} />}
      {/* eyes with vertical slit pupils */}
      <g>
        <ellipse cx="74" cy="108" rx="17" ry="17" fill="#f7e58a" />
        <ellipse cx="126" cy="108" rx="17" ry="17" fill="#f7e58a" />
        <ellipse cx="74" cy="108" rx="4" ry="15" fill={eye === "#f5d800" ? "#111" : eye} />
        <ellipse cx="126" cy="108" rx="4" ry="15" fill={eye === "#f5d800" ? "#111" : eye} />
      </g>
      {/* nostrils */}
      <g fill={c.skinDark}>
        <ellipse cx="94" cy="148" rx="2" ry="3" />
        <ellipse cx="106" cy="148" rx="2" ry="3" />
      </g>
      {/* serious lip line */}
      <path d="M78 168 q22 -8 44 0" stroke={c.skinDark} strokeWidth={3} fill="none" strokeLinecap="round" />
    </g>
  );
}

function Andromedan({ c }: { c: SpeciesCtx }) {
  const eye = eyeFillFor(c.eyeStyle, c.eyeColor, c.aura);
  return (
    <g>
      {/* tall elongated skull */}
      <path d="M100 8 C132 8 150 40 150 82 C150 120 138 148 122 176 C114 190 86 190 78 176 C62 148 50 120 50 82 C50 40 68 8 100 8 Z" fill={skinFill(c.uid)} stroke={c.aura} strokeWidth={2} />
      <ellipse cx="100" cy="80" rx="46" ry="80" fill={`url(#inner-${c.uid})`} opacity={0.4} />
      {/* large silver-iris eyes */}
      <g>
        <path d="M62 100 q20 -26 40 0 q-20 24 -40 0 Z" fill="#0a0a14" />
        <path d="M98 100 q20 -26 40 0 q-20 24 -40 0 Z" fill="#0a0a14" />
        <ellipse cx="82" cy="98" rx="8" ry="10" fill={eye} />
        <ellipse cx="118" cy="98" rx="8" ry="10" fill={eye} />
        <ellipse cx="84" cy="95" rx="2.5" ry="3.5" fill="#fff" />
        <ellipse cx="120" cy="95" rx="2.5" ry="3.5" fill="#fff" />
      </g>
      <path d="M92 150 q8 5 16 0" stroke={c.skinDark} strokeWidth={2} fill="none" strokeLinecap="round" />
    </g>
  );
}

function Orion({ c }: { c: SpeciesCtx }) {
  const eye = eyeFillFor(c.eyeStyle === "intense" ? "glowing" : c.eyeStyle, c.eyeColor, c.aura);
  return (
    <g>
      {/* angular warrior face with strong jaw */}
      <path d="M60 34 L140 34 L166 96 L138 176 Q100 196 62 176 L34 96 Z" fill={skinFill(c.uid)} stroke={c.aura} strokeWidth={2} strokeLinejoin="round" />
      <path d="M60 34 L140 34 L152 80 L100 92 L48 80 Z" fill={c.skinLight} opacity={0.25} />
      {/* three-star tattoo on forehead */}
      <g fill={c.aura}>
        <StarMark cx={78} cy={58} r={4} />
        <StarMark cx={100} cy={54} r={4} />
        <StarMark cx={122} cy={58} r={4} />
      </g>
      {/* intense glowing eyes */}
      <g>
        <path d="M56 108 L92 100 L88 118 L58 122 Z" fill="#100" />
        <path d="M144 108 L108 100 L112 118 L142 122 Z" fill="#100" />
        <ellipse cx="74" cy="110" rx="8" ry="6" fill={eye} />
        <ellipse cx="126" cy="110" rx="8" ry="6" fill={eye} />
      </g>
      {/* strong jaw mouth */}
      <path d="M80 158 q20 10 40 0" stroke={c.skinDark} strokeWidth={3} fill="none" strokeLinecap="round" />
    </g>
  );
}

function Mantis({ c }: { c: SpeciesCtx }) {
  const eye = eyeFillFor(c.eyeStyle === "faceted" ? "glowing" : c.eyeStyle, c.eyeColor, c.aura);
  return (
    <g>
      {/* antennae */}
      <g stroke={c.skinDark} strokeWidth={3} fill="none" strokeLinecap="round">
        <path d="M84 34 q-16 -22 -30 -30" />
        <path d="M116 34 q16 -22 30 -30" />
      </g>
      <circle cx="54" cy="4" r="4" fill={c.aura} />
      <circle cx="146" cy="4" r="4" fill={c.aura} />
      {/* triangular head narrowing to a chin */}
      <path d="M40 42 L160 42 L128 150 Q100 176 72 150 Z" fill={skinFill(c.uid)} stroke={c.aura} strokeWidth={2} strokeLinejoin="round" />
      {/* segmented neck */}
      <g stroke={c.skinDark} strokeWidth={2} opacity={0.5}>
        <path d="M84 170 h32" /><path d="M86 180 h28" /><path d="M88 190 h24" />
      </g>
      {/* large compound eyes at the corners */}
      <g>
        <ellipse cx="66" cy="74" rx="20" ry="26" fill={eye} transform="rotate(-16 66 74)" />
        <ellipse cx="134" cy="74" rx="20" ry="26" fill={eye} transform="rotate(16 134 74)" />
        {c.detailed && (
          <g stroke={c.skinDark} strokeWidth={0.8} opacity={0.5} fill="none">
            <path d="M52 66 h28 M50 76 h32 M52 86 h28" />
            <path d="M120 66 h28 M118 76 h32 M120 86 h28" />
          </g>
        )}
        <ellipse cx="60" cy="66" rx="4" ry="5" fill="#fff" opacity={0.7} />
        <ellipse cx="128" cy="66" rx="4" ry="5" fill="#fff" opacity={0.7} />
      </g>
      {/* small mandible mouth */}
      <path d="M92 132 l8 8 l8 -8" stroke={c.skinDark} strokeWidth={2.5} fill="none" strokeLinecap="round" />
    </g>
  );
}

function StarMark({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const pts = Array.from({ length: 8 }).map((_, i) => {
    const ang = (Math.PI / 4) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r / 2.4;
    return `${cx + Math.cos(ang) * rad},${cy + Math.sin(ang) * rad}`;
  });
  return <polygon points={pts.join(" ")} />;
}

// ── Markings overlay ────────────────────────────────────────────────────────
function Marking({ marking, aura }: { marking: MarkingKey; aura: string }) {
  return (
    <g opacity={0.7}>
      {marking === "third-eye" && (
        <g>
          <path d="M100 62 l10 12 l-10 12 l-10 -12 Z" fill={aura} />
          <circle cx="100" cy="74" r="3" fill="#fff" />
        </g>
      )}
      {marking === "constellation" && (
        <g stroke={aura} strokeWidth={1.5} fill={aura}>
          <line x1="54" y1="128" x2="76" y2="120" />
          <line x1="76" y1="120" x2="98" y2="132" />
          <circle cx="54" cy="128" r="3" />
          <circle cx="76" cy="120" r="3" />
          <circle cx="98" cy="132" r="3" />
        </g>
      )}
      {marking === "sacred-geometry" && (
        <g stroke={aura} strokeWidth={1.4} fill="none">
          {[[100, 66], [93, 72], [107, 72], [93, 60], [107, 60], [100, 78], [100, 54]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={7} />
          ))}
        </g>
      )}
      {marking === "tribal" && (
        <g stroke={aura} strokeWidth={2.5} strokeLinecap="round" fill="none">
          <path d="M60 118 l14 6 l-8 12" />
          <path d="M140 118 l-14 6 l8 12" />
          <path d="M92 168 l8 6 l8 -6" />
        </g>
      )}
      {marking === "rune" && (
        <g stroke={aura} strokeWidth={2} strokeLinecap="round" fill="none">
          <path d="M64 150 v12 M70 150 l6 12 M82 152 v10 M82 152 h6" />
          <path d="M120 152 v10 M120 157 h6 M132 150 v12 M138 150 l6 12" />
        </g>
      )}
    </g>
  );
}

// ── Accessories overlay ─────────────────────────────────────────────────────
function Accessories({ aura, accessories }: { aura: string; accessories: string[] }) {
  return (
    <g>
      {hasAcc(accessories, "crown") && (
        <path d="M56 34 L68 6 L84 28 L100 0 L116 28 L132 6 L144 34 Z" fill={aura} stroke="#FFD700" strokeWidth={2} opacity={0.95} />
      )}
      {hasAcc(accessories, "antenna") && (
        <g stroke={aura} strokeWidth={3} fill={aura} strokeLinecap="round">
          <path d="M100 24 v-22" fill="none" />
          <circle cx="100" cy="-4" r="6" />
        </g>
      )}
      {hasAcc(accessories, "halo", "ring") && (
        <ellipse cx="100" cy="18" rx="54" ry="12" fill="none" stroke={aura} strokeWidth={5} opacity={0.9} />
      )}
      {hasAcc(accessories, "lens", "visor") && (
        <rect x="50" y="96" width="100" height="30" rx="15" fill={aura} opacity={0.4} stroke={aura} strokeWidth={2} />
      )}
      {hasAcc(accessories, "collar", "armor", "tail") && (
        <path d="M64 196 q36 -16 72 0 l-6 14 q-30 -12 -60 0 Z" fill={aura} opacity={0.5} stroke={aura} strokeWidth={2} />
      )}
      {/* Draconian Horns */}
      {hasAcc(accessories, "horn") && (
        <g fill={aura} stroke="#FFD700" strokeWidth={1.5} opacity={0.95}>
          <path d="M62 40 q-22 -20 -30 -46 q22 10 34 34 Z" />
          <path d="M138 40 q22 -20 30 -46 q-22 10 -34 34 Z" />
        </g>
      )}
      {/* Third Eye — glowing pineal sigil */}
      {hasAcc(accessories, "thirdeye", "third-eye") && (
        <g>
          <ellipse cx="100" cy="70" rx="10" ry="6" fill="#04110e" stroke={aura} strokeWidth={2} />
          <circle cx="100" cy="70" r="3" fill={aura} />
          <g stroke={aura} strokeWidth={1.5} opacity={0.8}>
            <path d="M100 58 v-8" />
            <path d="M88 64 l-6 -5" />
            <path d="M112 64 l6 -5" />
          </g>
        </g>
      )}
      {/* Circlet — thin band with a centre jewel */}
      {hasAcc(accessories, "circlet") && (
        <g>
          <path d="M58 52 q42 -18 84 0" fill="none" stroke={aura} strokeWidth={3} />
          <path d="M100 36 l6 8 l-6 8 l-6 -8 Z" fill={aura} stroke="#fff" strokeWidth={1} />
        </g>
      )}
      {/* Laurel — leaves around the brow */}
      {hasAcc(accessories, "laurel") && (
        <g fill={aura} opacity={0.85}>
          {[-3, -2, -1, 1, 2, 3].map((i) => (
            <ellipse key={i} cx={100 + i * 13} cy={44 + Math.abs(i) * 4} rx="7" ry="3.5" transform={`rotate(${i * 14} ${100 + i * 13} ${44 + Math.abs(i) * 4})`} />
          ))}
        </g>
      )}
      {/* Veil — soft light falling from the crown */}
      {hasAcc(accessories, "veil") && (
        <path d="M54 46 q46 -30 92 0 l14 120 q-60 -26 -120 0 Z" fill={aura} opacity={0.14} stroke={aura} strokeWidth={1} />
      )}
      {/* Astral Wings — luminous energy wings behind the head */}
      {hasAcc(accessories, "wing") && (
        <g fill={aura} opacity={0.32} stroke={aura} strokeWidth={1.5}>
          <path d="M40 150 q-40 -30 -34 -78 q26 30 40 58 Z" />
          <path d="M160 150 q40 -30 34 -78 q-26 30 -40 58 Z" />
        </g>
      )}
    </g>
  );
}


// ── Starfield for deep-space background ─────────────────────────────────────
function Stars({ uid }: { uid: string }) {
  const stars = Array.from({ length: 26 }).map((_, i) => ({
    key: `${uid}-${i}`,
    left: `${(i * 37) % 100}%`,
    top: `${(i * 53) % 100}%`,
    size: (i % 3) + 1,
    opacity: 0.3 + ((i % 5) / 5) * 0.6,
  }));
  return (
    <>
      {stars.map((s) => (
        <span
          key={s.key}
          className="absolute rounded-full bg-white"
          style={{ left: s.left, top: s.top, width: s.size, height: s.size, opacity: s.opacity }}
        />
      ))}
    </>
  );
}
