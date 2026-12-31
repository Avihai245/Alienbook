// A community says what it is about with one picture. Its owner's own cover and picture always win; until they add them,
// the picture is chosen from the address, the name and the topic. No match means no picture, never a wrong one.
export type RoomPic = { src: string; bg: string };

const BG = {
  ancient: "#ec8f1e", art: "#7249f3", books: "#1c37ed", food: "#f36734", home: "#f39bae", lineages: "#5826ec", love: "#6e0fdc", making: "#f3ae2e",
  music: "#f43c7d", nature: "#69cb2b", pets: "#f3833d", practice: "#09aa98", record: "#22abed", sky: "#110d41", sport: "#0ab96d", talk: "#f3bd2d", tech: "#2a56f1", travel: "#3191f2", work: "#0b9265",
} as const;
export type RoomKey = keyof typeof BG;

const EXACT: Record<string, RoomKey> = { lineages: "lineages", "ancient-records": "ancient", "mind-practice": "practice", "sky-watch": "sky", "the-record": "record" };
// Whole words, most specific subject first.
const WORDS: [RoomKey, string][] = [
  ["pets", "pets?|dogs?|cats?|pupp(?:y|ies)|kittens?|animals?|horses?"],
  ["tech", "ai|tech|technology|robots?|robotics|blockchain|crypto|computers?|software|gadgets?"],
  ["work", "business|businesses|work|career|careers|jobs?|startups?|founders?|entrepreneurs?|money|finance|marketing|freelance(?:rs?)?"],
  ["food", "food|foodies?|cook(?:s|ing|ery)?|kitchens?|recipes?|baking|bak(?:er|ery|ers)|vegan|vegetarian|coffee|tea|dinner|meals?"],
  ["music", "music|musicians?|songs?|singing|singers?|guitars?|piano|jazz|techno|djs?|bands?|vinyl"],
  ["sport", "sports?|fitness|gym|running|runners?|football|soccer|basketball|tennis|cycling|surf(?:ing|ers)?|workouts?"],
  ["travel", "travel(?:s|ers?|lers?|ling|ing)?|trips?|backpack(?:ing|ers)?|nomads?|adventures?|vacations?"],
  ["books", "books?|reading|readers?|writing|writers?|poetry|poems?|poets?|literature|novels?"],
  ["art", "art|artists?|paint(?:ing|ers?)?|drawing|design(?:ers?)?|photos?|photography|photographers?|film|films|movies?|cinema"],
  ["making", "makers?|making|build(?:ing|ers?)?|diy|craft(?:s|ers)?|tools?|repair|woodwork(?:ing)?|coding|code|programming|engineering|inventors?"],
  ["nature", "nature|gardens?|gardening|gardeners?|plants?|forests?|trees|hiking|hikers?|outdoors?|farming|ecology|ocean"],
  ["practice", "mind|meditation|meditators?|yoga|breath(?:work|ing)?|mindfulness|calm|quiet|healing|wellness|sleep|practice"],
  ["home", "home|homes|house|family|families|parents?|parenting|moms?|dads?|kids|neighbou?rs?|neighbou?rhood"],
  ["love", "love|dating|relationships?|friendship|kindness|couples"],
  ["sky", "sky|skies|stars?|stargazing|stargazers?|astronomy|moon|space|cosmos|planets?|astrology|ufos?|uaps?|sightings?"],
  ["ancient", "ancient|egypt|pyramids?|temples?|myths?|mythology|archaeology|civili[sz]ations?|history"],
  ["record", "records?|files?|documents?|archives?|research|evidence|disclosure|science"],
  ["lineages", "lineages?|species|origins?|starseeds?|beings?|pleiadians?|arcturians?|sirians?"],
  ["talk", "talk|chat|questions?|help|newcomers?|welcome|introductions?|advice|languages?|general"],
];
const TESTS = WORDS.map(([k, w]) => [k, new RegExp(`(?:^|[^a-z])(?:${w})(?![a-z])`)] as const);

export function roomKeyFor(c: { slug?: string | null; name?: string | null; topic?: string | null }): RoomKey | null {
  if (c.slug && EXACT[c.slug]) return EXACT[c.slug];
  for (const text of [c.name, c.slug, c.topic]) {
    const t = text?.toLowerCase(); if (!t) continue;
    for (const [k, re] of TESTS) if (re.test(t)) return k;
  }
  return null;
}
export function roomPicFor(c: Parameters<typeof roomKeyFor>[0]): RoomPic | null {
  const k = roomKeyFor(c);
  return k ? { src: `/rooms/${k}.webp`, bg: BG[k] } : null;
}
