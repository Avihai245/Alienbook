// The people on the landing page, and what they might post on an ordinary day. These are examples of ours, named only by
// species and labelled as examples wherever they appear; they are not members, and carry no counts.
import { SPECIES, type SpeciesKey } from "@/features/species/species";

/** The species that have a portrait in public/species. Humans stand among them, not apart. */
export const FACES: SpeciesKey[] = ["grey", "human", "felinoid", "pleiadian", "blue_avian", "reptilian", "aquatic", "nordic", "mantis", "andromedan", "arcturian", "sirian"];
export const face = (k: SpeciesKey) => `/species/${k}.webp`;
export const kind = (k: SpeciesKey) => SPECIES[k].name;

export type Moment = { who: SpeciesKey; text: string; reply?: { who: SpeciesKey; text: string } };
/** What flies towards you behind the eye. */
export const MOMENTS: Moment[] = [
  { who: "human", text: "First coffee on the new balcony. The whole city is still asleep." },
  { who: "grey", text: "People keep asking if I'm tired. This is just my face." },
  { who: "aquatic", text: "Moved to a new city and I know nobody. Say hi?", reply: { who: "human", text: "Hi. What are you doing on Friday?" } },
  { who: "felinoid", text: "Slept sixteen hours. No regrets. Who else?" },
  { who: "reptilian", text: "Day 30 of only telling the truth. Harder than it looks. Better, too." },
];
