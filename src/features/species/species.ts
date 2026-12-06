/**
 * Alienbook species system — the single source of truth for the 8 galactic
 * species. Drives the species avatar builder, species badges, onboarding and
 * every place a being appears across the app. All English.
 */

export type SpeciesKey =
  | "pleiadian"
  | "sirian"
  | "arcturian"
  | "lyran"
  | "reptilian"
  | "andromedan"
  | "orion"
  | "mantis"
  | "human"
  | "grey"
  | "nordic"
  | "tall_white"
  | "yahyel"
  | "essassani"
  | "hybrid"
  | "blue_avian"
  | "felinoid"
  | "draconian"
  | "insectoid"
  | "aquatic"
  | "time_traveler"
  | "interdimensional"
  | "anunnaki"
  | "hathor"
  | "venusian"
  | "agarthan"
  | "lemurian"
  | "atlantean"
  | "starseed";


export type SpeciesInfo = {
  key: SpeciesKey;
  name: string;
  description: string;
  /** Small pill / badge color used everywhere a being appears. */
  badgeColor: string;
  /** Emoji used as a tiny species glyph fallback. */
  emoji: string;
  /** Default aura hex if the being never picked one. */
  defaultAura: string;
  /** 5 skin swatches: dark → natural → light → neon → metallic. */
  skinVariants: string[];
  /** Default eye color. */
  eyeColor: string;
  /** Eye-style option keys specific to this species. */
  eyeStyles: { key: string; label: string }[];
};

export const SPECIES: Record<SpeciesKey, SpeciesInfo> = {
  pleiadian: {
    key: "pleiadian",
    name: "Pleiadian",
    description: "Graceful beings of light and harmony",
    badgeColor: "#7ec8e3",
    emoji: "✨",
    defaultAura: "#d3f82b",
    skinVariants: ["#b9c4e8", "#e8eaf6", "#f5f6fc", "#a0f0ff", "#dfe6f5"],
    eyeColor: "#0b1030",
    eyeStyles: [
      { key: "almond", label: "Almond" },
      { key: "wide", label: "Wide" },
      { key: "starlit", label: "Starlit" },
      { key: "closed", label: "Serene" },
    ],
  },
  sirian: {
    key: "sirian",
    name: "Sirian",
    description: "Ancient water guardians of the cosmos",
    badgeColor: "#00bcd4",
    emoji: "🌊",
    defaultAura: "#00bcd4",
    skinVariants: ["#0e5a6b", "#1b8ca8", "#2fb6d6", "#00e5ff", "#bfe9f2"],
    eyeColor: "#04202b",
    eyeStyles: [
      { key: "deep", label: "Deep" },
      { key: "wide", label: "Wide" },
      { key: "glowing", label: "Glowing" },
      { key: "nictitating", label: "Veiled" },
    ],
  },
  arcturian: {
    key: "arcturian",
    name: "Arcturian",
    description: "Interdimensional architects of reality",
    badgeColor: "#5c6bc0",
    emoji: "👾",
    defaultAura: "#3F51B5",
    skinVariants: ["#4a5270", "#6b7599", "#9aa3c4", "#8ab6ff", "#c8cede"],
    eyeColor: "#020208",
    eyeStyles: [
      { key: "void", label: "Void" },
      { key: "wraparound", label: "Wraparound" },
      { key: "glowing", label: "Glowing" },
      { key: "compound", label: "Compound" },
    ],
  },
  lyran: {
    key: "lyran",
    name: "Lyran",
    description: "Proud warriors of the ancient feline races",
    badgeColor: "#ffa000",
    emoji: "🦁",
    defaultAura: "#FFD700",
    skinVariants: ["#8b5e00", "#c8860a", "#e8a020", "#ffd700", "#fff0a0"],
    eyeColor: "#1a1000",
    eyeStyles: [
      { key: "slit", label: "Feline" },
      { key: "wide", label: "Wide" },
      { key: "glowing", label: "Glowing" },
      { key: "round", label: "Round" },
    ],
  },
  reptilian: {
    key: "reptilian",
    name: "Reptilian",
    description: "Powerful shapeshifters of the dragon bloodline",
    badgeColor: "#388e3c",
    emoji: "🐉",
    defaultAura: "#ff5c5c",
    skinVariants: ["#1a3d15", "#2d5a27", "#4a8a3f", "#00ff44", "#7fff7f"],
    eyeColor: "#f5d800",
    eyeStyles: [
      { key: "slit", label: "Normal Slit" },
      { key: "wide", label: "Wide Slit" },
      { key: "red", label: "Glowing Red" },
      { key: "compound", label: "Compound" },
    ],
  },
  andromedan: {
    key: "andromedan",
    name: "Andromedan",
    description: "Cosmic wanderers from beyond the local galaxy",
    badgeColor: "#9e9e9e",
    emoji: "🌌",
    defaultAura: "#F5F5F5",
    skinVariants: ["#7c7f96", "#b8bcd0", "#dfe2ee", "#c9b8ff", "#eef0fa"],
    eyeColor: "#c9d0ff",
    eyeStyles: [
      { key: "silver", label: "Silver" },
      { key: "wide", label: "Wide" },
      { key: "glowing", label: "Glowing" },
      { key: "almond", label: "Almond" },
    ],
  },
  orion: {
    key: "orion",
    name: "Orion",
    description: "Warrior souls born from the belt of Orion",
    badgeColor: "#e64a19",
    emoji: "🪐",
    defaultAura: "#FF2EBE",
    skinVariants: ["#7a2f16", "#b3441f", "#e05a28", "#ff7a3d", "#f2b48c"],
    eyeColor: "#fff2c2",
    eyeStyles: [
      { key: "intense", label: "Intense" },
      { key: "wide", label: "Wide" },
      { key: "glowing", label: "Glowing" },
      { key: "narrow", label: "Narrow" },
    ],
  },
  mantis: {
    key: "mantis",
    name: "Mantis",
    description: "Ancient seers and healers of the insect realms",
    badgeColor: "#827717",
    emoji: "🦗",
    defaultAura: "#d3f82b",
    skinVariants: ["#4a5a1e", "#6f8a2b", "#93b23e", "#c8e04a", "#b7c98a"],
    eyeColor: "#0a1400",
    eyeStyles: [
      { key: "compound", label: "Compound" },
      { key: "wide", label: "Wide" },
      { key: "glowing", label: "Glowing" },
      { key: "faceted", label: "Faceted" },
    ],
  },
  human: {
    key: "human",
    name: "Human",
    description: "An Earth being awakening to cosmic truth for the first time",
    badgeColor: "#8D6E63",
    emoji: "🌍",
    defaultAura: "#d3f82b",
    skinVariants: ["#6d4c33", "#a1724f", "#c68d63", "#e0b088", "#f0d0b0"],
    eyeColor: "#2a1a0a",
    eyeStyles: [
      { key: "round", label: "Round" },
      { key: "almond", label: "Almond" },
      { key: "warm", label: "Warm" },
      { key: "closed", label: "Serene" },
    ],
  },
  grey: {
    key: "grey",
    name: "Zeta Grey",
    description: "Classic short greys from Zeta Reticuli — telepathic observers",
    badgeColor: "#8ea0a8",
    emoji: "👽",
    defaultAura: "#a0d8ff",
    skinVariants: ["#4a5a63", "#7a8a92", "#a8b6bd", "#cdd8de", "#e6ecef"],
    eyeColor: "#050510",
    eyeStyles: [
      { key: "void", label: "Void" },
      { key: "wraparound", label: "Wraparound" },
      { key: "glowing", label: "Glowing" },
      { key: "wide", label: "Wide" },
    ],
  },
  nordic: {
    key: "nordic",
    name: "Nordic",
    description: "Tall fair-skinned humanoids of the Pleiades system",
    badgeColor: "#c8b46a",
    emoji: "☀️",
    defaultAura: "#FFD700",
    skinVariants: ["#c99b73", "#e5c19a", "#f2d7b8", "#f8e6d0", "#fff0dc"],
    eyeColor: "#1c3a6a",
    eyeStyles: [
      { key: "almond", label: "Almond" },
      { key: "wide", label: "Wide" },
      { key: "starlit", label: "Starlit" },
      { key: "closed", label: "Serene" },
    ],
  },
  tall_white: {
    key: "tall_white",
    name: "Tall White",
    description: "Elongated white-skinned envoys of the Andromedan reaches",
    badgeColor: "#e0e6f0",
    emoji: "🕊️",
    defaultAura: "#F5F5F5",
    skinVariants: ["#a8afc4", "#c7cbdb", "#dee1ec", "#eef0f7", "#ffffff"],
    eyeColor: "#a0b0ff",
    eyeStyles: [
      { key: "silver", label: "Silver" },
      { key: "wide", label: "Wide" },
      { key: "glowing", label: "Glowing" },
      { key: "almond", label: "Almond" },
    ],
  },
  yahyel: {
    key: "yahyel",
    name: "Yahyel",
    description: "Human-greys of the Yahyel bridge race, closest to Earth",
    badgeColor: "#b39ddb",
    emoji: "🌗",
    defaultAura: "#9C27B0",
    skinVariants: ["#5b4a63", "#8a7a9a", "#b3a4c0", "#d5c9dd", "#ece3f2"],
    eyeColor: "#0a0018",
    eyeStyles: [
      { key: "almond", label: "Almond" },
      { key: "wide", label: "Wide" },
      { key: "glowing", label: "Glowing" },
      { key: "starlit", label: "Starlit" },
    ],
  },
  essassani: {
    key: "essassani",
    name: "Essassani",
    description: "Playful human-Sassani hybrids of a future timeline",
    badgeColor: "#f48fb1",
    emoji: "🌸",
    defaultAura: "#FF2EBE",
    skinVariants: ["#7a5a5a", "#b98787", "#d9a5a5", "#eec2c2", "#f8e0e0"],
    eyeColor: "#1a0a1a",
    eyeStyles: [
      { key: "almond", label: "Almond" },
      { key: "warm", label: "Warm" },
      { key: "starlit", label: "Starlit" },
      { key: "closed", label: "Serene" },
    ],
  },
  hybrid: {
    key: "hybrid",
    name: "Hybrid",
    description: "Two worlds flow through your frequency — human vessel, cosmic soul",
    badgeColor: "#ce93d8",
    emoji: "🧬",
    defaultAura: "#FF2EBE",
    skinVariants: ["#5a4463", "#8a6a92", "#b593b8", "#d9b6d8", "#f0d8ef"],
    eyeColor: "#1a0824",
    eyeStyles: [
      { key: "almond", label: "Almond" },
      { key: "wide", label: "Wide" },
      { key: "glowing", label: "Glowing" },
      { key: "warm", label: "Warm" },
    ],
  },
  blue_avian: {
    key: "blue_avian",
    name: "Blue Avian",
    description: "Feathered emissaries of the Sphere-Being Alliance",
    badgeColor: "#42a5f5",
    emoji: "🦅",
    defaultAura: "#3F51B5",
    skinVariants: ["#1e3a8a", "#2f5fbf", "#4a86e8", "#7ab0ff", "#c6dbff"],
    eyeColor: "#052048",
    eyeStyles: [
      { key: "wide", label: "Wide" },
      { key: "glowing", label: "Glowing" },
      { key: "round", label: "Round" },
      { key: "starlit", label: "Starlit" },
    ],
  },
  felinoid: {
    key: "felinoid",
    name: "Felinoid",
    description: "Sleek feline star-walkers of many prides",
    badgeColor: "#ff8f00",
    emoji: "🐾",
    defaultAura: "#FFD700",
    skinVariants: ["#4a2e1a", "#8a552b", "#c98548", "#f0b070", "#fce0b8"],
    eyeColor: "#1a1000",
    eyeStyles: [
      { key: "slit", label: "Feline" },
      { key: "wide", label: "Wide" },
      { key: "glowing", label: "Glowing" },
      { key: "round", label: "Round" },
    ],
  },
  draconian: {
    key: "draconian",
    name: "Draconian",
    description: "Winged reptilian nobility of the Draco bloodline",
    badgeColor: "#6a1b1b",
    emoji: "🐲",
    defaultAura: "#ff2b2b",
    skinVariants: ["#1a0505", "#3a1010", "#6a1f1f", "#9a2a2a", "#c85050"],
    eyeColor: "#ffef00",
    eyeStyles: [
      { key: "slit", label: "Normal Slit" },
      { key: "red", label: "Glowing Red" },
      { key: "wide", label: "Wide Slit" },
      { key: "compound", label: "Compound" },
    ],
  },
  insectoid: {
    key: "insectoid",
    name: "Insectoid",
    description: "Hive-born beings of many limbs and many minds",
    badgeColor: "#4e342e",
    emoji: "🐜",
    defaultAura: "#8e24aa",
    skinVariants: ["#2a1a12", "#4a2c1c", "#6a3e28", "#a86438", "#d69860"],
    eyeColor: "#0a0500",
    eyeStyles: [
      { key: "compound", label: "Compound" },
      { key: "faceted", label: "Faceted" },
      { key: "glowing", label: "Glowing" },
      { key: "wide", label: "Wide" },
    ],
  },
  aquatic: {
    key: "aquatic",
    name: "Aquatic",
    description: "Ocean-song beings from waterworld civilizations",
    badgeColor: "#0288d1",
    emoji: "🐬",
    defaultAura: "#00bcd4",
    skinVariants: ["#053648", "#0b6c86", "#2a9dbf", "#6cd0e6", "#c0edf5"],
    eyeColor: "#02101a",
    eyeStyles: [
      { key: "deep", label: "Deep" },
      { key: "glowing", label: "Glowing" },
      { key: "wide", label: "Wide" },
      { key: "nictitating", label: "Veiled" },
    ],
  },
  time_traveler: {
    key: "time_traveler",
    name: "Time Traveler",
    description: "You move between the ages, past and yet to come",
    badgeColor: "#00e5ff",
    emoji: "⏳",
    defaultAura: "#00e5ff",
    skinVariants: ["#152238", "#2a3a5a", "#4a5d84", "#7d94c2", "#c8d6ef"],
    eyeColor: "#00ffe0",
    eyeStyles: [
      { key: "glowing", label: "Glowing" },
      { key: "starlit", label: "Starlit" },
      { key: "wide", label: "Wide" },
      { key: "almond", label: "Almond" },
    ],
  },
  interdimensional: {
    key: "interdimensional",
    name: "Interdimensional",
    description: "You exist beyond the folds of this reality",
    badgeColor: "#7c4dff",
    emoji: "🌀",
    defaultAura: "#9C27B0",
    skinVariants: ["#241040", "#4a2280", "#7a3fcf", "#b280ff", "#e0c8ff"],
    eyeColor: "#f0e6ff",
    eyeStyles: [
      { key: "void", label: "Void" },
      { key: "glowing", label: "Glowing" },
      { key: "starlit", label: "Starlit" },
      { key: "wraparound", label: "Wraparound" },
    ],
  },
  anunnaki: {
    key: "anunnaki",
    name: "Anunnaki",
    description: "Towering elders of Nibiru, keepers of the first codes",
    badgeColor: "#d4a017",
    emoji: "👑",
    defaultAura: "#FFD700",
    skinVariants: ["#5a3a1e", "#8a5a2e", "#b98a52", "#e0b870", "#f4dca0"],
    eyeColor: "#2a1800",
    eyeStyles: [
      { key: "intense", label: "Intense" },
      { key: "almond", label: "Almond" },
      { key: "glowing", label: "Glowing" },
      { key: "narrow", label: "Narrow" },
    ],
  },
  hathor: {
    key: "hathor",
    name: "Hathor",
    description: "Ascended masters of sound and love from Venus' inner planes",
    badgeColor: "#f6c177",
    emoji: "🔔",
    defaultAura: "#FFD700",
    skinVariants: ["#7a5a3a", "#b08a5e", "#d8b88a", "#f0d8b0", "#fff2dc"],
    eyeColor: "#3a2410",
    eyeStyles: [
      { key: "warm", label: "Warm" },
      { key: "wide", label: "Wide" },
      { key: "glowing", label: "Glowing" },
      { key: "closed", label: "Serene" },
    ],
  },
  venusian: {
    key: "venusian",
    name: "Venusian",
    description: "Radiant beauty-keepers of the morning star",
    badgeColor: "#ff8fab",
    emoji: "💗",
    defaultAura: "#FF2EBE",
    skinVariants: ["#b88aa0", "#d8a8c0", "#ecc8da", "#ffb8e0", "#fff0f7"],
    eyeColor: "#2a0a20",
    eyeStyles: [
      { key: "almond", label: "Almond" },
      { key: "starlit", label: "Starlit" },
      { key: "wide", label: "Wide" },
      { key: "closed", label: "Serene" },
    ],
  },
  agarthan: {
    key: "agarthan",
    name: "Agarthan",
    description: "Inner-Earth guardians of the crystal cities below",
    badgeColor: "#26a69a",
    emoji: "💎",
    defaultAura: "#20F6D3",
    skinVariants: ["#2a4a44", "#3e6e66", "#5e9a90", "#8ad0c4", "#c8efe8"],
    eyeColor: "#00140f",
    eyeStyles: [
      { key: "glowing", label: "Glowing" },
      { key: "deep", label: "Deep" },
      { key: "almond", label: "Almond" },
      { key: "wide", label: "Wide" },
    ],
  },
  lemurian: {
    key: "lemurian",
    name: "Lemurian",
    description: "Gentle heart-centred souls of the sunken Pacific motherland",
    badgeColor: "#80cbc4",
    emoji: "🌺",
    defaultAura: "#20F6D3",
    skinVariants: ["#3a5a5a", "#5a8888", "#86b8b4", "#b0e0d8", "#e0f6f2"],
    eyeColor: "#022020",
    eyeStyles: [
      { key: "deep", label: "Deep" },
      { key: "warm", label: "Warm" },
      { key: "starlit", label: "Starlit" },
      { key: "closed", label: "Serene" },
    ],
  },
  atlantean: {
    key: "atlantean",
    name: "Atlantean",
    description: "Crystal-tech priests and scientists of lost Atlantis",
    badgeColor: "#1e88e5",
    emoji: "🔱",
    defaultAura: "#3F51B5",
    skinVariants: ["#1a3a5a", "#2a5a8a", "#4a86b8", "#80b8e8", "#c8e2fa"],
    eyeColor: "#00ffe0",
    eyeStyles: [
      { key: "glowing", label: "Glowing" },
      { key: "deep", label: "Deep" },
      { key: "intense", label: "Intense" },
      { key: "nictitating", label: "Veiled" },
    ],
  },
  starseed: {
    key: "starseed",
    name: "Starseed",
    description: "Not sure yet — a cosmic soul still remembering where home is",
    badgeColor: "#d3f82b",
    emoji: "🌟",
    defaultAura: "#d3f82b",
    skinVariants: ["#2a2a48", "#4a4a7a", "#7a7ab0", "#b0b0e8", "#e8e8ff"],
    eyeColor: "#f8ffcc",
    eyeStyles: [
      { key: "starlit", label: "Starlit" },
      { key: "glowing", label: "Glowing" },
      { key: "wide", label: "Wide" },
      { key: "almond", label: "Almond" },
    ],
  },
};

export const SPECIES_LIST: SpeciesInfo[] = Object.values(SPECIES);

/** Every species key — the same values the database's species_type enum accepts. */
export const SPECIES_KEYS = Object.keys(SPECIES) as SpeciesKey[];

export function isSpeciesKey(v: unknown): v is SpeciesKey {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(SPECIES, v);
}

/** Families group the lineages so a 29-species picker stays easy to scan. */
export type SpeciesFamily = "humanoid" | "grey" | "reptilian" | "feline" | "avian" | "insectoid" | "aquatic" | "earth" | "energy";
export const SPECIES_FAMILIES: { key: SpeciesFamily; name: string; members: SpeciesKey[] }[] = [
  { key: "humanoid", name: "Star humanoids", members: ["pleiadian", "nordic", "anunnaki", "venusian", "andromedan", "tall_white", "orion"] },
  { key: "grey", name: "Greys & bridge races", members: ["grey", "arcturian", "yahyel", "essassani", "hybrid"] },
  { key: "reptilian", name: "Reptilian & Draco", members: ["reptilian", "draconian"] },
  { key: "feline", name: "Feline", members: ["lyran", "felinoid"] },
  { key: "avian", name: "Avian", members: ["blue_avian"] },
  { key: "insectoid", name: "Insectoid", members: ["mantis", "insectoid"] },
  { key: "aquatic", name: "Water beings", members: ["sirian", "aquatic", "atlantean", "lemurian"] },
  { key: "earth", name: "Earth & inner Earth", members: ["human", "agarthan"] },
  { key: "energy", name: "Light, time & beyond", members: ["hathor", "time_traveler", "interdimensional", "starseed"] },
];

export function familyOf(key: SpeciesKey): SpeciesFamily {
  return SPECIES_FAMILIES.find((f) => f.members.includes(key))?.key ?? "energy";
}

/** The 6 aura colors offered in the ritual + avatar studio. */
export const AURA_COLORS_LIST: { hex: string; name: string }[] = [
  { hex: "#9C27B0", name: "Violet" },
  { hex: "#d3f82b", name: "Turquoise" },
  { hex: "#FFD700", name: "Gold" },
  { hex: "#FF2EBE", name: "Magenta" },
  { hex: "#3F51B5", name: "Indigo" },
  { hex: "#F5F5F5", name: "White" },
];

/** Map a free-text display origin ("Pleiadian", "sirian", …) to a species key. */
export function speciesKeyFromName(name?: string | null): SpeciesKey {
  if (!name) return "starseed";
  const n = name.trim().toLowerCase();
  const found = SPECIES_LIST.find(
    (s) => s.key === n || s.name.toLowerCase() === n,
  );
  return found?.key ?? "starseed";
}

/** Canonical species assignment for the mock beings across the app. */
export const HANDLE_SPECIES: Record<string, SpeciesKey> = {
  nova_pleiades: "pleiadian",
  arcturus_rex: "arcturian",
  sirian_wave: "sirian",
  lyran_pride: "lyran",
  andromeda_flux: "andromedan",
  orion_echo: "orion",
  vega_light: "pleiadian",
  draco_mind: "reptilian",
  cygnus_veil: "arcturian",
};

export function speciesForHandle(handle?: string | null, fallbackName?: string | null): SpeciesKey {
  if (handle && HANDLE_SPECIES[handle]) return HANDLE_SPECIES[handle];
  return speciesKeyFromName(fallbackName);
}

// ── Background scenes for the avatar card ──────────────────────────────────
export type BackgroundKey =
  | "deep-space"
  | "nebula"
  | "crystal-cave"
  | "solar-flare"
  | "void"
  | "galactic-core"
  | "aurora"
  | "pulsar"
  | "mothership"
  | "twin-suns"
  | "obsidian"
  | "sacred-grid"
  | "prism"
  | "coral-abyss"
  | "starlit-forest"
  | "chrome-void";

export const BACKGROUNDS: {
  key: BackgroundKey;
  label: string;
  css: string;
  stars?: boolean;
}[] = [
  { key: "deep-space", label: "Deep Space", css: "radial-gradient(circle at 50% 30%, #141033 0%, #05020d 80%)", stars: true },
  { key: "nebula", label: "Nebula Cloud", css: "radial-gradient(circle at 30% 30%, #9C27B033 0%, transparent 55%), radial-gradient(circle at 70% 70%, #FF2EBE33 0%, transparent 55%), #0a0620" },
  { key: "crystal-cave", label: "Crystal Cave", css: "radial-gradient(circle at 50% 40%, #d3f82b33 0%, transparent 60%), linear-gradient(160deg, #06231f, #05020d)" },
  { key: "solar-flare", label: "Solar Flare", css: "radial-gradient(circle at 50% 60%, #ff7a3d55 0%, #b3441f22 40%, #100404 80%)" },
  { key: "void", label: "Void", css: "#020106" },
  { key: "galactic-core", label: "Galactic Core", css: "radial-gradient(circle at 50% 45%, #FFD70044 0%, #9C27B033 40%, #05020d 82%)" },
  { key: "aurora", label: "Aurora Veil", css: "linear-gradient(160deg, #052030 0%, #0a0620 50%, #05020d 100%), radial-gradient(ellipse at 30% 20%, #20f6d366 0%, transparent 55%), radial-gradient(ellipse at 70% 60%, #7a5cff55 0%, transparent 55%)", stars: true },
  { key: "pulsar", label: "Pulsar", css: "radial-gradient(circle at 50% 50%, #ffffff22 0%, transparent 12%), radial-gradient(circle at 50% 50%, #7a5cff66 0%, transparent 40%), #05020d", stars: true },
  { key: "mothership", label: "Mothership Bay", css: "linear-gradient(180deg, #0b1226 0%, #05070d 100%), repeating-linear-gradient(90deg, transparent 0 22px, #d3f82b0d 22px 23px)" },
  { key: "twin-suns", label: "Twin Suns", css: "radial-gradient(circle at 30% 40%, #ff7a3d66 0%, transparent 40%), radial-gradient(circle at 70% 55%, #FFD70066 0%, transparent 40%), #1a0808" },
  { key: "obsidian", label: "Obsidian", css: "linear-gradient(140deg, #0a0a10 0%, #050508 100%)" },
  { key: "sacred-grid", label: "Sacred Grid", css: "linear-gradient(180deg, #06031a 0%, #020106 100%), repeating-linear-gradient(0deg, transparent 0 26px, #d3f82b18 26px 27px), repeating-linear-gradient(90deg, transparent 0 26px, #d3f82b18 26px 27px)" },
  { key: "prism", label: "Prism Cascade", css: "conic-gradient(from 200deg at 50% 50%, #ff2ebe22, #7a5cff22, #20f6d322, #d3f82b22, #ff2ebe22), #05020d" },
  { key: "coral-abyss", label: "Coral Abyss", css: "radial-gradient(circle at 50% 30%, #00bcd455 0%, transparent 55%), linear-gradient(160deg, #041e2b, #020a12)" },
  { key: "starlit-forest", label: "Starlit Forest", css: "radial-gradient(circle at 50% 65%, #0e2e1e 0%, #04120b 60%, #010604 100%)", stars: true },
  { key: "chrome-void", label: "Chrome Void", css: "linear-gradient(160deg, #1a1c22 0%, #05060a 100%), radial-gradient(circle at 50% 40%, #ffffff11 0%, transparent 55%)" },
];

// ── Face / body markings ───────────────────────────────────────────────────
export type MarkingKey =
  | "none"
  | "third-eye"
  | "constellation"
  | "sacred-geometry"
  | "tribal"
  | "rune"
  | "circuitry"
  | "starlace"
  | "solar-glyph"
  | "lunar-crest"
  | "warpaint"
  | "orion-belt"
  | "chakra-line"
  | "dna-helix";

export const MARKINGS: { key: MarkingKey; label: string }[] = [
  { key: "none", label: "None" },
  { key: "third-eye", label: "Third Eye" },
  { key: "constellation", label: "Star Constellation" },
  { key: "sacred-geometry", label: "Sacred Geometry" },
  { key: "tribal", label: "Tribal Lines" },
  { key: "rune", label: "Rune Script" },
  { key: "circuitry", label: "Bio-Circuitry" },
  { key: "starlace", label: "Star Lace" },
  { key: "solar-glyph", label: "Solar Glyph" },
  { key: "lunar-crest", label: "Lunar Crest" },
  { key: "warpaint", label: "Warpaint" },
  { key: "orion-belt", label: "Orion Belt" },
  { key: "chakra-line", label: "Chakra Line" },
  { key: "dna-helix", label: "DNA Helix" },
];

// ── Expression / mood ──────────────────────────────────────────────────────
export type ExpressionKey =
  | "serene"
  | "focused"
  | "wise"
  | "joyful"
  | "mysterious"
  | "fierce";

export const EXPRESSIONS: { key: ExpressionKey; label: string }[] = [
  { key: "serene", label: "Serene" },
  { key: "focused", label: "Focused" },
  { key: "wise", label: "Wise" },
  { key: "joyful", label: "Joyful" },
  { key: "mysterious", label: "Mysterious" },
  { key: "fierce", label: "Fierce" },
];

// ── Aura intensity + FX ────────────────────────────────────────────────────
export type AuraIntensity = "subtle" | "glowing" | "radiant" | "blazing";
export const AURA_INTENSITIES: { key: AuraIntensity; label: string; mult: number }[] = [
  { key: "subtle", label: "Subtle", mult: 0.55 },
  { key: "glowing", label: "Glowing", mult: 1 },
  { key: "radiant", label: "Radiant", mult: 1.6 },
  { key: "blazing", label: "Blazing", mult: 2.4 },
];

export type AuraFx = "none" | "orbits" | "particles" | "rays" | "runes" | "sparks";
export const AURA_FX: { key: AuraFx; label: string }[] = [
  { key: "none", label: "None" },
  { key: "orbits", label: "Orbits" },
  { key: "particles", label: "Particles" },
  { key: "rays", label: "Cosmic Rays" },
  { key: "runes", label: "Rune Ring" },
  { key: "sparks", label: "Sparks" },
];

// ── Portrait frame around the card ─────────────────────────────────────────
export type FrameKey = "none" | "hex" | "ornate" | "cosmic-ring" | "holo" | "runic" | "prism";
export const FRAMES: { key: FrameKey; label: string }[] = [
  { key: "none", label: "None" },
  { key: "hex", label: "Hex" },
  { key: "ornate", label: "Ornate" },
  { key: "cosmic-ring", label: "Cosmic Ring" },
  { key: "holo", label: "Holo Grid" },
  { key: "runic", label: "Runic" },
  { key: "prism", label: "Prism" },
];

// ── Persisted avatar config ────────────────────────────────────────────────
export type AvatarConfig = {
  species: SpeciesKey;
  auraColor: string;
  skinVariant: number;
  eyeStyle: string;
  marking: MarkingKey;
  accessories: string[];
  background: BackgroundKey;
  expression: ExpressionKey;
  auraIntensity: AuraIntensity;
  auraFx: AuraFx;
  frame: FrameKey;
  tagline?: string;
};

export const AVATAR_CONFIG_KEY = "alienbook_avatar_config";

export function defaultAvatarConfig(species: SpeciesKey = "lyran"): AvatarConfig {
  return {
    species,
    auraColor: SPECIES[species].defaultAura,
    skinVariant: 1,
    eyeStyle: SPECIES[species].eyeStyles[0].key,
    marking: "none",
    accessories: [],
    background: "deep-space",
    expression: "serene",
    auraIntensity: "glowing",
    auraFx: "none",
    frame: "none",
  };
}

export function loadAvatarConfig(): AvatarConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(AVATAR_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AvatarConfig>;
    if (!parsed.species || !SPECIES[parsed.species]) return null;
    return { ...defaultAvatarConfig(parsed.species), ...parsed };
  } catch {
    return null;
  }
}

export function saveAvatarConfig(config: AvatarConfig) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(AVATAR_CONFIG_KEY, JSON.stringify(config));
  } catch {
    /* ignore */
  }
}

/**
 * Roll a unique avatar for the given species — every dial randomized so two
 * beings never start from the same portrait. Purely front-end; no calls out.
 */
export function randomAvatarConfig(species?: SpeciesKey): AvatarConfig {
  const keys = Object.keys(SPECIES) as SpeciesKey[];
  const sp = species ?? keys[Math.floor(Math.random() * keys.length)];
  const info = SPECIES[sp];
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const bgKeys = BACKGROUNDS.map((b) => b.key);
  const markingKeys = MARKINGS.map((m) => m.key);
  const exprKeys = EXPRESSIONS.map((e) => e.key);
  const fxKeys = AURA_FX.map((f) => f.key);
  const intensityKeys = AURA_INTENSITIES.map((i) => i.key);
  const frameKeys = FRAMES.map((f) => f.key);
  return {
    species: sp,
    auraColor: pick(AURA_COLORS_LIST).hex,
    skinVariant: Math.floor(Math.random() * info.skinVariants.length),
    eyeStyle: pick(info.eyeStyles).key,
    marking: pick(markingKeys),
    accessories: [],
    background: pick(bgKeys),
    expression: pick(exprKeys),
    auraIntensity: pick(intensityKeys),
    auraFx: pick(fxKeys),
    frame: pick(frameKeys),
  };
}

