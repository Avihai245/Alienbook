// Lineage reference content: the list comes from the canonical species file; DNA sheets from the design
// (ab-newworld.js NW.DNA) plus the newer lineages. Static lore only: no counts or people live here.
import { SPECIES_LIST, type SpeciesKey } from "@/features/species/species";

export type Lineage = { key: SpeciesKey; name: string; description: string; color: string; base: string };

// Which DNA sheet each lineage reads from when it has none of its own.
const BASE: Partial<Record<SpeciesKey, string>> = {
  orion: "hybrid", mantis: "insectoid", grey: "zeta", nordic: "pleiadian", tall_white: "andromedan", yahyel: "arcturian",
  essassani: "hybrid", blue_avian: "sirian", felinoid: "lyran", aquatic: "sirian", time_traveler: "andromedan", interdimensional: "other",
};

/** Every lineage, straight from the canonical species list (src/features/species/species.ts). */
export const LINEAGES: Lineage[] = SPECIES_LIST.map((s) => ({ key: s.key, name: s.name, description: s.description, color: s.badgeColor, base: BASE[s.key] ?? s.key }));

/** NW.DNA: lineage code and the three traits the studio draws. */
export const DNA: Record<string, { code: string; traits: string[] }> = {
  lyran: { code: "LYR", traits: ["Feline bone structure", "Gold slit irises", "Solar mane aura"] },
  human: { code: "HUM", traits: ["Unaltered human genome", "Dormant cosmic strands", "Warm earth-light aura"] },
  reptilian: { code: "RPT", traits: ["Fine scale lattice", "Vertical-slit irises", "Emerald bioluminescence"] },
  hybrid: { code: "HYB", traits: ["Human vessel, cosmic soul", "Star-map freckling", "Dual-tone irises"] },
  pleiadian: { code: "PLE", traits: ["Light-body luminance", "Crystalline irises", "Seven-point aura"] },
  arcturian: { code: "ARC", traits: ["Geometric neural field", "Indigo skin tint", "Elongated cranial light"] },
  sirian: { code: "SIR", traits: ["Water-memory skin", "Deep ocean irises", "Teal phosphorescence"] },
  andromedan: { code: "AND", traits: ["Silver star-dust skin", "Timeline-shift irises", "Spiral galaxy aura"] },
  zeta: { code: "ZET", traits: ["Grey-tone skin", "Obsidian almond eyes", "Telepathic cranial glow"] },
  draconian: { code: "DRC", traits: ["Ember scale ridges", "Molten gold irises", "Crimson heat aura"] },
  insectoid: { code: "INS", traits: ["Faceted iris structure", "Chitin sheen", "Chlorophyll aura"] },
  anunnaki: { code: "ANU", traits: ["Towering regal frame", "Gold-fire irises", "Crown of first codes"] },
  hathor: { code: "HAT", traits: ["Sound-attuned ears", "Gentle deep eyes", "Harmonic halo"] },
  venusian: { code: "VEN", traits: ["Rose-gold luminance", "Starlit irises", "Morning-star aura"] },
  agarthan: { code: "AGA", traits: ["Crystal-fleck skin", "Jade glow irises", "Inner-sun aura"] },
  lemurian: { code: "LEM", traits: ["Sea-green warmth", "Heart-centred gaze", "Floral light field"] },
  atlantean: { code: "ATL", traits: ["Crystal circuit lines", "Aquamarine irises", "Temple-light aura"] },
  starseed: { code: "STR", traits: ["Constellation freckles", "Star-flecked irises", "Awakening aura"] },
  other: { code: "XEN", traits: ["Unclassified genome", "Shifting spectrum", "Unknown origin"] },
};

export const dnaFor = (l: Lineage) => DNA[l.key] ?? DNA[l.base] ?? DNA.other;
