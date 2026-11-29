/**
 * Alienbook — declared SPECIES IDENTITY layer.
 *
 * This is a standalone identity system, intentionally separate from the Avatar
 * Studio species (`src/lib/species.ts`). It powers the "Species" selector in
 * Edit Profile and the small species badge shown wherever a being appears
 * (profile headers, post cards, comments, explore, search, mentions, messages).
 *
 * Curated list (12): Human, Reptilian, Hybrid, Pleiadian, Arcturian, Sirian,
 * Andromedan, Zeta Reticulan, Draconian, Insectoid, Lyran, and a free-text
 * "Other". All English. Never touches Avatar Studio config.
 */

import {
  Globe2,
  Shield,
  Atom,
  Sparkles,
  Orbit,
  Waves,
  Telescope,
  Eye,
  Flame,
  Bug,
  Cat,
  HelpCircle,
  type LucideIcon,
} from "lucide-react";
import type { SpeciesKey as AvatarSpeciesKey } from "./species";

export type SpeciesIdentityKey =
  | "human"
  | "reptilian"
  | "hybrid"
  | "pleiadian"
  | "arcturian"
  | "sirian"
  | "andromedan"
  | "zeta"
  | "draconian"
  | "insectoid"
  | "lyran"
  | "other";

export type SpeciesIdentityInfo = {
  key: SpeciesIdentityKey;
  /** Short display label. */
  name: string;
  /** Distinct lucide glyph shown in the badge. */
  icon: LucideIcon;
  /** Accent color (badge tint + border + icon). */
  color: string;
  /** One-line lore description, also used as the default tooltip. */
  description: string;
  /** True for beings that look human but are of off-world origin. */
  humanLooking?: boolean;
};

export const SPECIES_IDENTITY: Record<SpeciesIdentityKey, SpeciesIdentityInfo> = {
  human: {
    key: "human",
    name: "Human",
    icon: Globe2,
    color: "#6EA8FF",
    description: "An Earth being awakening to cosmic truth.",
  },
  reptilian: {
    key: "reptilian",
    name: "Reptilian",
    icon: Shield,
    color: "#43C96A",
    description: "A powerful shapeshifter of the ancient reptile bloodline.",
  },
  hybrid: {
    key: "hybrid",
    name: "Hybrid",
    icon: Atom,
    color: "#FF2EBE",
    description: "Human-looking, but of cosmic / off-world origin.",
    humanLooking: true,
  },
  pleiadian: {
    key: "pleiadian",
    name: "Pleiadian",
    icon: Sparkles,
    color: "#B79CFF",
    description: "A graceful being of light from the Seven Sisters.",
  },
  arcturian: {
    key: "arcturian",
    name: "Arcturian",
    icon: Orbit,
    color: "#6C7BFF",
    description: "An interdimensional architect of reality.",
  },
  sirian: {
    key: "sirian",
    name: "Sirian",
    icon: Waves,
    color: "#d3f82b",
    description: "An ancient water guardian of the cosmos.",
  },
  andromedan: {
    key: "andromedan",
    name: "Andromedan",
    icon: Telescope,
    color: "#A9B4FF",
    description: "A cosmic wanderer from beyond the local galaxy.",
  },
  zeta: {
    key: "zeta",
    name: "Zeta Reticulan",
    icon: Eye,
    color: "#7EE0FF",
    description: "A classic grey from the Reticulum system.",
  },
  draconian: {
    key: "draconian",
    name: "Draconian",
    icon: Flame,
    color: "#FF5C5C",
    description: "A dragon-blooded elder of the old galactic order.",
  },
  insectoid: {
    key: "insectoid",
    name: "Insectoid",
    icon: Bug,
    color: "#A3D94A",
    description: "An ancient seer of the insect realms.",
  },
  lyran: {
    key: "lyran",
    name: "Lyran",
    icon: Cat,
    color: "#FFD700",
    description: "A proud warrior of the ancient feline races.",
  },
  other: {
    key: "other",
    name: "Other",
    icon: HelpCircle,
    color: "#B0A8C9",
    description: "A species all their own.",
  },
};

/** Full ordered list, curated selector order (Other last). */
export const SPECIES_IDENTITY_LIST: SpeciesIdentityInfo[] = [
  SPECIES_IDENTITY.human,
  SPECIES_IDENTITY.reptilian,
  SPECIES_IDENTITY.hybrid,
  SPECIES_IDENTITY.pleiadian,
  SPECIES_IDENTITY.arcturian,
  SPECIES_IDENTITY.sirian,
  SPECIES_IDENTITY.andromedan,
  SPECIES_IDENTITY.zeta,
  SPECIES_IDENTITY.draconian,
  SPECIES_IDENTITY.insectoid,
  SPECIES_IDENTITY.lyran,
  SPECIES_IDENTITY.other,
];

/** Species assignable via the filter (everything except free-text "Other"). */
export const SPECIES_IDENTITY_FILTERABLE: SpeciesIdentityInfo[] =
  SPECIES_IDENTITY_LIST.filter((s) => s.key !== "other");

/** Free-text origin / species names → identity key. */
const NAME_MAP: Record<string, SpeciesIdentityKey> = {
  human: "human",
  earthling: "human",
  reptilian: "reptilian",
  reptile: "reptilian",
  hybrid: "hybrid",
  pleiadian: "pleiadian",
  arcturian: "arcturian",
  sirian: "sirian",
  andromedan: "andromedan",
  andromeda: "andromedan",
  zeta: "zeta",
  "zeta reticulan": "zeta",
  grey: "zeta",
  gray: "zeta",
  draconian: "draconian",
  draco: "draconian",
  dragon: "draconian",
  insectoid: "insectoid",
  mantis: "insectoid",
  insect: "insectoid",
  lyran: "lyran",
  // Legacy avatar species that aren't in the curated list — mapped sensibly.
  orion: "zeta",
};

/**
 * Canonical species assignment for the seeded cast of beings. Deliberately
 * varied so the feed reads as a real mix of species (human, reptilian, hybrid,
 * pleiadian, arcturian, sirian, andromedan, zeta, draconian, insectoid, lyran).
 */
export const HANDLE_IDENTITY: Record<string, SpeciesIdentityKey> = {
  nova_pleiades: "pleiadian",
  vega_light: "hybrid",
  pleiadian_soma: "pleiadian",
  sirian_wave: "sirian",
  arcturus_rex: "arcturian",
  arcturian_77: "arcturian",
  cygnus_veil: "andromedan",
  lyran_pride: "lyran",
  lyran_heart: "lyran",
  andromeda_flux: "andromedan",
  orion_echo: "zeta",
  draco_mind: "draconian",
  draco_prime: "draconian",
  earthwatcher: "human",
  earth_watcher: "human",
  human_awakened: "human",
  cosmic_eve_247: "hybrid",
  star_wave_91: "sirian",
  mantis_seer: "insectoid",
  green_healer: "insectoid",
};

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Handle keyword scan → identity key, or null when nothing matches. */
function identityFromHandle(handle: string): SpeciesIdentityKey | null {
  const h = handle.toLowerCase();
  if (h.includes("hybrid")) return "hybrid";
  if (h.includes("draco") || h.includes("dragon") || h.includes("scale")) return "draconian";
  if (h.includes("rept")) return "reptilian";
  if (h.includes("mantis") || h.includes("insect") || h.includes("green")) return "insectoid";
  if (h.includes("zeta") || h.includes("grey") || h.includes("gray")) return "zeta";
  if (h.includes("human") || h.includes("earth")) return "human";
  if (h.includes("lyran") || h.includes("pride") || h.includes("feline")) return "lyran";
  if (h.includes("sirian") || h.includes("ocean") || h.includes("whale")) return "sirian";
  if (h.includes("arctur") || h.includes("crystal")) return "arcturian";
  if (h.includes("pleiad") || h.includes("nova") || h.includes("vega")) return "pleiadian";
  if (h.includes("andro") || h.includes("void")) return "andromedan";
  if (h.includes("orion")) return "zeta";
  return null;
}

/** Deterministic variety pool for incidental handles with no explicit species. */
const VARIETY_POOL: SpeciesIdentityKey[] = [
  "human",
  "reptilian",
  "hybrid",
  "pleiadian",
  "arcturian",
  "sirian",
  "andromedan",
  "zeta",
  "draconian",
  "insectoid",
  "lyran",
];

/**
 * Resolve any being (by handle, with an optional free-text origin/species name)
 * to a curated species identity. Never returns empty — always yields a sensible,
 * stable species so nothing looks blank.
 */
export function resolveSpeciesIdentity(
  handle?: string | null,
  fallbackName?: string | null,
): SpeciesIdentityKey {
  const clean = (handle ?? "").replace(/^@/, "").toLowerCase();
  if (clean && HANDLE_IDENTITY[clean]) return HANDLE_IDENTITY[clean];

  if (fallbackName) {
    const n = fallbackName.trim().toLowerCase();
    if (SPECIES_IDENTITY[n as SpeciesIdentityKey]) return n as SpeciesIdentityKey;
    if (NAME_MAP[n]) return NAME_MAP[n];
  }

  const fromHandle = clean ? identityFromHandle(clean) : null;
  if (fromHandle) return fromHandle;

  if (clean) return VARIETY_POOL[hashString(clean) % VARIETY_POOL.length];
  return "human";
}

export function speciesIdentityInfo(key: SpeciesIdentityKey): SpeciesIdentityInfo {
  return SPECIES_IDENTITY[key] ?? SPECIES_IDENTITY.other;
}

// ── Bridge to the Avatar Studio species set ─────────────────────────────────
// The SVG portrait system (src/lib/species.ts) renders 9 body types. Every
// curated identity maps to the closest avatar body so any species/type picked
// in onboarding or Edit Profile always yields a valid portrait.
const IDENTITY_TO_AVATAR: Record<SpeciesIdentityKey, AvatarSpeciesKey> = {
  human: "human",
  reptilian: "reptilian",
  hybrid: "human",
  pleiadian: "pleiadian",
  arcturian: "arcturian",
  sirian: "sirian",
  andromedan: "andromedan",
  zeta: "arcturian",
  draconian: "reptilian",
  insectoid: "mantis",
  lyran: "lyran",
  other: "andromedan",
};

/** Resolve any curated identity to a valid Avatar Studio body species. */
export function avatarSpeciesForIdentity(key: SpeciesIdentityKey): AvatarSpeciesKey {
  return IDENTITY_TO_AVATAR[key] ?? "andromedan";
}

/**
 * The value stored in `profiles.species` for a declared identity. For "other"
 * we persist the free-text label; for everything else the canonical key, which
 * `resolveSpeciesIdentity` reads back into the correct badge everywhere.
 */
export function profileSpeciesValue(key: SpeciesIdentityKey, custom?: string): string {
  if (key === "other") return custom?.trim() || "Other";
  return key;
}

// ── The signed-in being's own declared species (local, no backend) ──────────
const MY_SPECIES_KEY = "alienbook_profile_species";
const MY_SPECIES_CUSTOM_KEY = "alienbook_profile_species_custom";

export type MySpecies = { key: SpeciesIdentityKey; custom: string };

export function loadMySpecies(fallback: SpeciesIdentityKey = "pleiadian"): MySpecies {
  if (typeof window === "undefined") return { key: fallback, custom: "" };
  try {
    const key = localStorage.getItem(MY_SPECIES_KEY) as SpeciesIdentityKey | null;
    const custom = localStorage.getItem(MY_SPECIES_CUSTOM_KEY) ?? "";
    if (key && SPECIES_IDENTITY[key]) return { key, custom };
  } catch {
    /* ignore — fall through to default */
  }
  return { key: fallback, custom: "" };
}

export function saveMySpecies(key: SpeciesIdentityKey, custom: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(MY_SPECIES_KEY, key);
    localStorage.setItem(MY_SPECIES_CUSTOM_KEY, custom.trim());
  } catch {
    /* ignore — persistence is best-effort */
  }
}
