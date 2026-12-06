import type { Lesson } from "./types";
import {
  ancientAstronomy, anunnakiTablets, civilizationBefore, consciousnessMystery, cosmicPlace, dragonLore, dreamsSleep,
  felineLineage, hermeticLaws, insectIntelligence, oceanMinds, originsOfHumanity, sacredGeometry, soundFrequency, whoMadeUs,
} from "./library";

export type { Lesson, LessonVisual } from "./types";

/**
 * Which design course backs which row of the `channels` table. The catalog itself (title, teaser,
 * price, holder, tag) always comes from the database; this only supplies the lesson text.
 * Editorial choices: every course here comes from the design's balanced academy modules, which
 * present tradition and evidence side by side, matching the channels' own "lore, not fact" framing.
 * `community` is the slug of the community with the same name and steward, used for the course's
 * Community tab and for shared reflections.
 */
type Entry = { title: string; community: string; lessons: Lesson[] };

const pick = (lessons: Lesson[], ids: string[]) => lessons.filter((l) => ids.includes(l.id));

const BY_ID: Record<string, Entry> = {
  "159fa0eb-b42a-4ee3-aff5-333b33c6b764": { title: "The Seven Sisters", community: "pleiadian", lessons: ancientAstronomy.lessons },
  "cfa7dcb5-9c5b-434e-85d0-81c08325e3e2": { title: "The Dog Star Current", community: "sirian", lessons: oceanMinds.lessons },
  "7f782c3c-9926-4180-9b2f-73bd48d7bb96": { title: "The First Flame", community: "lyran", lessons: felineLineage.lessons },
  "5774c212-ab56-4242-94b1-d9f8d700be89": { title: "The Healers of the North Sky", community: "arcturian", lessons: sacredGeometry.lessons },
  "c6e8e46d-c4ce-452b-9535-8a7d973756f6": { title: "The Belt and the Balance", community: "orion", lessons: hermeticLaws.lessons },
  "31793bf6-3723-487b-a3f5-2f3a804a9e1f": { title: "Voices from the Other Galaxy", community: "andromedan", lessons: cosmicPlace.lessons },
  "f38381f6-e59f-4515-9dfd-5fa1d821c35a": { title: "Shadow, Serpent, and the Oldest Brain", community: "reptilian", lessons: dragonLore.lessons },
  "433ea096-a462-4440-a4cc-eef3908faf82": { title: "Consciousness and the Vibrating World", community: "frequency", lessons: [...soundFrequency.lessons, ...consciousnessMystery.lessons] },
  "ae0ddfcf-0bbb-40ce-af0b-0b967500abac": { title: "The Dreaming Engineers", community: "mantis", lessons: [...insectIntelligence.lessons, ...dreamsSleep.lessons] },
  "ad3d832e-e81b-4050-a122-1803650f6f1e": { title: "Myths as Memory?", community: "ancient-astronauts", lessons: civilizationBefore.lessons },
  "e9f7b248-4e74-4a06-8c75-837d8c9f2f98": { title: "The Anunnaki Mythos", community: "anunnaki", lessons: [...anunnakiTablets.lessons, ...pick(whoMadeUs.lessons, ["wm3", "wm4"])] },
  "7937fb19-28ff-4c1e-bf5a-16ae03b509a8": { title: "Where We Came From", community: "origins", lessons: originsOfHumanity.lessons },
};

const BY_TITLE = new Map(Object.values(BY_ID).map((e) => [e.title.toLowerCase(), e]));

/** Lesson content for a channel row (by id, falling back to its title), or null when none is published. */
export function courseContent(channel: { id: string; title: string }): Entry | null {
  return BY_ID[channel.id] ?? BY_TITLE.get(channel.title.trim().toLowerCase()) ?? null;
}

export const cleanText = (s: string) => s.replace(/^## /, "").replace(/\*([^*]+)\*/g, "$1");
/** Blank-line separated blocks; a "## Heading" line always becomes its own block, even with no blank line after it. */
export const paragraphs = (body: string) => body.split(/\n\s*\n/).flatMap((block) => {
  const b = block.trim();
  if (!b.startsWith("## ")) return [b];
  const nl = b.indexOf("\n");
  return nl < 0 ? [b] : [b.slice(0, nl).trim(), b.slice(nl + 1).trim()];
}).filter(Boolean);
export const wordCount = (body: string) => body.split(/\s+/).filter(Boolean).length;
export const readMinutes = (body: string) => Math.max(1, Math.round(wordCount(body) / 200));
/**
 * "In this lesson": the section headings of a v2 lesson (practice excluded); for a lesson without headings, the
 * first sentence of each paragraph (the design's original takeaways).
 */
export function takeaways(body: string): string[] {
  const heads = paragraphs(body).filter((p) => p.startsWith("## ")).map((p) => p.slice(3).trim()).filter((h) => !/^practice\b/i.test(h));
  if (heads.length >= 2) return heads.slice(0, 5);
  return paragraphs(cleanText(body)).map((p) => (p.match(/^[^.!?]+[.!?]/) || [p])[0].trim()).filter((x) => x.length > 25 && x.length < 220).slice(0, 4);
}
