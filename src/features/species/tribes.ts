import type { SpeciesKey } from "./species";

// Tribe names, emoji and colors from src/lib/tribes.ts in the design handoff. The handoff's member
// counts were invented, so they are not carried over; real counts come from the database.
export const TRIBES: { key: "all" | SpeciesKey; name: string; emoji: string; color: string }[] = [
  { key: "all", name: "All Frequencies", emoji: "🌌", color: "#d3f82b" },
  { key: "pleiadian", name: "Pleiadian Collective", emoji: "✨", color: "#7ec8e3" },
  { key: "reptilian", name: "Reptilian Council", emoji: "🐉", color: "#4a8a3f" },
  { key: "sirian", name: "Sirian Waters", emoji: "🌊", color: "#00bcd4" },
  { key: "lyran", name: "Lyran Pride", emoji: "🦁", color: "#ffa000" },
  { key: "arcturian", name: "Arcturian Matrix", emoji: "🔷", color: "#5c6bc0" },
  { key: "andromedan", name: "Andromedan Void", emoji: "🪐", color: "#9e9e9e" },
  { key: "orion", name: "Orion Warriors", emoji: "⚔️", color: "#e64a19" },
  { key: "mantis", name: "Mantis Healers", emoji: "🌿", color: "#93b23e" },
  { key: "human", name: "Human Awakening", emoji: "🌍", color: "#8D6E63" },
];
export function tribeNameForSpecies(key: string) { return TRIBES.find((t) => t.key === key)?.name ?? "All Frequencies"; }
// The 9 species values the database accepts (species_type enum).
export const DB_SPECIES = ["pleiadian", "arcturian", "sirian", "lyran", "andromedan", "reptilian", "orion", "mantis", "human"] as const;
