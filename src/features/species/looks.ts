// What each being looks like, in plain words, and simple groups by appearance. Used wherever someone chooses a being,
// so nobody has to know the lore first. The descriptions match the portraits (the same looks the portrait function uses).
import { SPECIES_KEYS, type SpeciesKey } from "./species";

export const LOOKS: Record<SpeciesKey, string> = {
  pleiadian: "Pale glowing skin, starlit almond eyes, hair of light",
  sirian: "Blue-teal skin that ripples like water, deep ocean eyes",
  arcturian: "Slender and blue-violet, tall smooth head, large dark eyes",
  lyran: "A lion: golden fur, a mane and amber eyes",
  reptilian: "Green-bronze scales, golden slit eyes, strong jaw",
  andromedan: "Silver-lavender skin with faint galaxies, silver eyes",
  orion: "Copper-red skin, sharp features, star marks on the brow",
  mantis: "A green mantis: triangular face, huge eyes, antennae",
  human: "Your human face with a golden glow and starlit eyes",
  grey: "The classic Grey: smooth grey skin, big black almond eyes",
  nordic: "Tall and fair, platinum hair, clear blue eyes",
  tall_white: "Very pale, with a long face and pale lilac eyes",
  yahyel: "Between human and Grey: soft grey skin, larger eyes",
  essassani: "Small delicate face, pale pink skin, big playful eyes",
  hybrid: "Human, with larger glowing eyes and shimmering skin",
  blue_avian: "A bird: royal-blue feathers, small beak, wise eyes",
  felinoid: "A sleek cat: short fur, pointed ears, emerald eyes",
  draconian: "A dragon: dark red scales, horns, burning yellow eyes",
  insectoid: "Glossy amber shell, many-sided eyes, fine antennae",
  aquatic: "Smooth sea-blue skin, fin ears, glowing freckles",
  time_traveler: "Human, one glowing teal eye, clockwork marks on the skin",
  interdimensional: "See-through violet skin, patterns of light, portal eyes",
  anunnaki: "Tall and regal: bronze skin, golden eyes, a golden crown",
  hathor: "Warm golden skin, large gentle ears, kind deep eyes",
  venusian: "Rose-tinted glowing skin, starlit eyes, a jewelled circlet",
  agarthan: "Teal skin with crystal flecks, bright jade eyes",
  lemurian: "Soft sea-green skin, flowers in the hair, turquoise eyes",
  atlantean: "Deep blue skin traced with glowing crystal lines",
  starseed: "Your own face, filled with stars. A good choice if you are not sure",
};

export type LookGroup = { key: string; name: string; members: SpeciesKey[] };
export const LOOK_GROUPS: LookGroup[] = [
  { key: "known", name: "Best known", members: ["grey", "reptilian", "pleiadian", "lyran", "arcturian", "anunnaki", "nordic", "sirian", "starseed"] },
  { key: "human", name: "Human-like", members: ["human", "starseed", "hybrid", "nordic", "pleiadian", "venusian", "anunnaki", "hathor", "orion", "time_traveler"] },
  { key: "grey", name: "Greys", members: ["grey", "tall_white", "yahyel", "essassani", "arcturian"] },
  { key: "scales", name: "Reptiles and dragons", members: ["reptilian", "draconian"] },
  { key: "animal", name: "Cats and birds", members: ["lyran", "felinoid", "blue_avian"] },
  { key: "insect", name: "Insects", members: ["mantis", "insectoid"] },
  { key: "water", name: "Water and crystal", members: ["sirian", "aquatic", "atlantean", "lemurian", "agarthan"] },
  { key: "light", name: "Made of light", members: ["andromedan", "interdimensional", "pleiadian"] },
  { key: "all", name: `All ${SPECIES_KEYS.length}`, members: SPECIES_KEYS },
];

/** The group to open first, so a being that is already chosen is always visible. */
export const groupShowing = (k: SpeciesKey | null): string => (!k || LOOK_GROUPS[0].members.includes(k) ? "known" : LOOK_GROUPS.slice(1).find((g) => g.members.includes(k))!.key);
