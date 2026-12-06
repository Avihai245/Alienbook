import { SPECIES, SPECIES_KEYS, type SpeciesKey } from "./species";

// Tribe names for the original lineages come from src/lib/tribes.ts in the design handoff; the rest
// follow the same pattern. Member counts are never invented: real counts come from the database.
const TRIBE_NAMES: Partial<Record<SpeciesKey, string>> = {
  pleiadian: "Pleiadian Collective",
  reptilian: "Reptilian Council",
  sirian: "Sirian Waters",
  lyran: "Lyran Pride",
  arcturian: "Arcturian Matrix",
  andromedan: "Andromedan Void",
  orion: "Orion Warriors",
  mantis: "Mantis Healers",
  human: "Human Awakening",
  grey: "Zeta Hive",
  nordic: "Nordic Fleet",
  tall_white: "Tall White Envoys",
  yahyel: "Yahyel Bridge",
  essassani: "Essassani Joy",
  hybrid: "Hybrid Nexus",
  blue_avian: "Blue Avian Sphere",
  felinoid: "Felinoid Prides",
  draconian: "Draco Throne",
  insectoid: "Insectoid Hive",
  aquatic: "Ocean Song",
  time_traveler: "Timeline Walkers",
  interdimensional: "Beyond the Veil",
  anunnaki: "Anunnaki Assembly",
  hathor: "Hathor Choir",
  venusian: "Venusian Grace",
  agarthan: "Agartha Below",
  lemurian: "Lemurian Heart",
  atlantean: "Atlantean Temple",
  starseed: "Starseed Awakening",
};

export const TRIBES: { key: "all" | SpeciesKey; name: string; emoji: string; color: string }[] = [
  { key: "all", name: "All Frequencies", emoji: "🌌", color: "#d3f82b" },
  ...SPECIES_KEYS.map((k) => ({ key: k, name: TRIBE_NAMES[k] ?? `${SPECIES[k].name} Tribe`, emoji: SPECIES[k].emoji, color: SPECIES[k].badgeColor })),
];

export function tribeNameForSpecies(key: string) { return TRIBES.find((t) => t.key === key)?.name ?? "All Frequencies"; }

// Every species the database accepts (species_type enum, extended by 20261206153438_species_unification).
export const DB_SPECIES: readonly SpeciesKey[] = SPECIES_KEYS;
