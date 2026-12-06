// Academy lesson texts (v2, full lessons). Each course lives in ./courses/*. Lesson ids are stable: they are the
// keys stored in lesson_progress.lesson_key, so progress carries over. Course metadata (title, teaser, price,
// holder) comes from the `channels` table; see ./index.ts for which course backs which channel.
export { ancientAstronomy, oceanMinds } from "./courses/sky";
export { felineLineage, sacredGeometry, hermeticLaws, cosmicPlace } from "./courses/lineages";
export { dragonLore, soundFrequency, consciousnessMystery } from "./courses/mind";
export { insectIntelligence, dreamsSleep } from "./courses/night";
export { civilizationBefore, anunnakiTablets, whoMadeUs, originsOfHumanity } from "./courses/origins";
