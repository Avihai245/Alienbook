// Lineage reference content from the design (ab-newworld.js NW.ALL + NW.DNA, which mirror
// src/lib/speciesIdentity.ts). Static lore only: no counts or people live here.
import type { SpeciesKey } from "@/features/species/species";

export type Lineage = { key: SpeciesKey; name: string; description: string; color: string; base: string };

export const LINEAGES: Lineage[] = [
  { key: "pleiadian", name: "Pleiadian", description: "Graceful beings of light and harmony", color: "#7ec8e3", base: "pleiadian" },
  { key: "sirian", name: "Sirian", description: "Ancient water guardians of the cosmos", color: "#00bcd4", base: "sirian" },
  { key: "arcturian", name: "Arcturian", description: "Interdimensional architects of reality", color: "#5c6bc0", base: "arcturian" },
  { key: "lyran", name: "Lyran", description: "Proud warriors of the ancient feline races", color: "#ffa000", base: "lyran" },
  { key: "reptilian", name: "Reptilian", description: "Powerful shapeshifters of the dragon bloodline", color: "#388e3c", base: "reptilian" },
  { key: "andromedan", name: "Andromedan", description: "Cosmic wanderers from beyond the local galaxy", color: "#9e9e9e", base: "andromedan" },
  { key: "orion", name: "Orion", description: "Warrior souls born from the belt of Orion", color: "#e64a19", base: "hybrid" },
  { key: "mantis", name: "Mantis", description: "Ancient seers and healers of the insect realms", color: "#827717", base: "insectoid" },
  { key: "human", name: "Human", description: "An Earth being awakening to cosmic truth for the first time", color: "#8D6E63", base: "human" },
  { key: "grey", name: "Zeta Grey", description: "Classic short greys from Zeta Reticuli — telepathic observers", color: "#8ea0a8", base: "zeta" },
  { key: "nordic", name: "Nordic", description: "Tall fair-skinned humanoids of the Pleiades system", color: "#c8b46a", base: "pleiadian" },
  { key: "tall_white", name: "Tall White", description: "Elongated white-skinned envoys of the Andromedan reaches", color: "#e0e6f0", base: "andromedan" },
  { key: "yahyel", name: "Yahyel", description: "Human-greys of the Yahyel bridge race, closest to Earth", color: "#b39ddb", base: "arcturian" },
  { key: "essassani", name: "Essassani", description: "Playful human-Sassani hybrids of a future timeline", color: "#f48fb1", base: "hybrid" },
  { key: "hybrid", name: "Hybrid", description: "Two worlds flow through your frequency — human vessel, cosmic soul", color: "#ce93d8", base: "hybrid" },
  { key: "blue_avian", name: "Blue Avian", description: "Feathered emissaries of the Sphere-Being Alliance", color: "#42a5f5", base: "sirian" },
  { key: "felinoid", name: "Felinoid", description: "Sleek feline star-walkers of many prides", color: "#ff8f00", base: "lyran" },
  { key: "draconian", name: "Draconian", description: "Winged reptilian nobility of the Draco bloodline", color: "#6a1b1b", base: "draconian" },
  { key: "insectoid", name: "Insectoid", description: "Hive-born beings of many limbs and many minds", color: "#4e342e", base: "insectoid" },
  { key: "aquatic", name: "Aquatic", description: "Ocean-song beings from waterworld civilizations", color: "#0288d1", base: "sirian" },
  { key: "time_traveler", name: "Time Traveler", description: "You move between the ages, past and yet to come", color: "#00e5ff", base: "andromedan" },
  { key: "interdimensional", name: "Interdimensional", description: "You exist beyond the folds of this reality", color: "#7c4dff", base: "other" },
];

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
  other: { code: "XEN", traits: ["Unclassified genome", "Shifting spectrum", "Unknown origin"] },
};

export const dnaFor = (l: Lineage) => DNA[l.key] ?? DNA[l.base] ?? DNA.other;
