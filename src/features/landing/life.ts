// The people on the landing page, and what they might post on an ordinary day. These are examples of ours, named only by
// species and labelled as examples wherever they appear; they are not members, and carry no counts.
import { SPECIES, type SpeciesKey } from "@/features/species/species";

/** Everyone with a portrait in public/species, and their ordinary day. Humans stand among them, not apart. */
export const PEOPLE: { who: SpeciesKey; says: string }[] = [
  { who: "grey", says: "People keep asking if I'm tired. This is just my face." },
  { who: "human", says: "First coffee on the new balcony. The city is still asleep." },
  { who: "felinoid", says: "Slept sixteen hours. No regrets. Who else?" },
  { who: "pleiadian", says: "Looking for someone to watch the sunrise with. Any planet." },
  { who: "blue_avian", says: "Got my singing voice back after a week of silence." },
  { who: "reptilian", says: "Day 30 of only telling the truth. Harder than it looks." },
  { who: "aquatic", says: "Moved to a new city and I know nobody. Say hi?" },
  { who: "nordic", says: "It's minus nine and I'm going swimming. Join me." },
  { who: "mantis", says: "Sat still for an hour today. Highly recommend." },
  { who: "andromedan", says: "My sister had a baby. I'm an aunt!" },
  { who: "arcturian", says: "Finally fixed the kitchen tap. Ask me anything." },
  { who: "sirian", says: "Which song do you play when it rains?" },
];
export const FACES = PEOPLE.map((p) => p.who);
export const face = (k: SpeciesKey) => `/species/${k}.webp`;
export const kind = (k: SpeciesKey) => SPECIES[k].name;
