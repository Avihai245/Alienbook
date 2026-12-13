// Learning paths: short journeys through Alienbook's own content, in order. Each step is a learning ref
// (what record_learning stores) plus a title; progress comes from the being's finished reads.
import { timelineSlug } from "@/features/briefs/slug";
import { TIMELINE } from "@/features/atlas/timeline";

export type PathStep = { ref: string; title: string };
export type LearnPath = { id: string; title: string; blurb: string; color: string; badge: string; steps: PathStep[] };

const tl = (title: string): PathStep => {
  const e = TIMELINE.find((x) => x.title === title);
  return { ref: e ? `timeline:${timelineSlug(e)}` : `timeline:${title}`, title };
};
const lessons = (channel: string, titles: string[]): PathStep[] => titles.map((t, i) => ({ ref: `lesson:${channel}:db-${i + 1}`, title: t }));

export const PATHS: LearnPath[] = [
  {
    id: "disclosure-101", title: "Disclosure 101", color: "#22c55e", badge: "Record Keeper",
    blurb: "From a pilot's sighting in 1947 to the Pentagon's file releases today: the turning points, in order.",
    steps: [
      tl("Kenneth Arnold sees nine objects near Mount Rainier"),
      tl("Roswell Army Air Field announces a 'flying disc'"),
      { ref: "archive:bluebook", title: "Project Blue Book files" },
      tl("USS Nimitz 'Tic Tac'"),
      tl("The New York Times breaks AATIP"),
      { ref: "archive:odni2021", title: "ODNI Preliminary Assessment" },
      { ref: "archive:aaro-hrr", title: "AARO Historical Record Report, Vol. 1" },
      { ref: "archive:pursue", title: "PURSUE: the Pentagon's UFO files" },
    ],
  },
  {
    id: "star-lineages", title: "The Star Lineages", color: "#a78bfa", badge: "Lineage Scholar",
    blurb: "Five of the best-known star traditions: where each story comes from and what the sky actually holds there.",
    steps: [
      { ref: "atlas:pleiadian", title: "Pleiadians" }, { ref: "atlas:sirian", title: "Sirians" }, { ref: "atlas:arcturian", title: "Arcturians" },
      { ref: "atlas:lyran", title: "Lyrans" }, { ref: "atlas:andromedan", title: "Andromedans" },
    ],
  },
  {
    id: "egypt", title: "Egypt and the Stars", color: "#eab308", badge: "Keeper of the Duat",
    blurb: "Sirius, Orion and the pyramids: how ancient Egypt read the sky and built toward it.",
    steps: lessons("4e1d2a10-7a2b-4c3d-9e4f-0a1b2c3d4e01", ["Sirius and the Egyptian New Year", "Orion, Osiris and the Duat", "How the Pyramids Were Aligned", "The Book of the Dead: A Map for the Soul", "The Dendera Zodiac"]),
  },
  {
    id: "tablets", title: "The Sumerian Tablets", color: "#d97706", badge: "Tablet Reader",
    blurb: "How cuneiform was cracked, and what the oldest written stories say about gods, floods and the sky.",
    steps: lessons("4e1d2a10-7a2b-4c3d-9e4f-0a1b2c3d4e02", ["How Cuneiform Was Cracked", "Gilgamesh and the Flood", "Enuma Elish: Babylon's Creation Story", "The Sumerian Sky and the Number Sixty", "The Sumerian King List"]),
  },
  {
    id: "faiths", title: "Sky Beings Across the Faiths", color: "#60a5fa", badge: "Bridge Builder",
    blurb: "Watchers, wheels, angels, devas and flying palaces, read carefully and side by side.",
    steps: lessons("4e1d2a10-7a2b-4c3d-9e4f-0a1b2c3d4e03", ["The Watchers in the Book of Enoch", "Ezekiel's Vision of the Wheels", "Angels, Devas and Jinn", "Vimanas in the Indian Epics", "The Star of Bethlehem: What Astronomers Say"]),
  },
  {
    id: "energy", title: "Raise Your Energy", color: "#ec4899", badge: "Frequency Raiser",
    blurb: "Breath, sound, attention, light and sleep: what old practice and new science agree on.",
    steps: lessons("4e1d2a10-7a2b-4c3d-9e4f-0a1b2c3d4e04", ["The Breath Is a Dial", "Sound and the Nervous System", "Attention Is Energy", "Light, Sleep and Your Inner Clock", "A Daily Practice to Raise Your Baseline"]),
  },
];

/** A number that changes once a day (UTC), for picking the daily quest. */
export const dayIndex = (d = new Date()) => Math.floor(d.getTime() / 86_400_000);
