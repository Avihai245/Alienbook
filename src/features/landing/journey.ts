// The stops on the way through the eye: people looking up, from the first temple to this year's file releases.
// Dates follow the linked sources; entries from the Record link to it.
import { timelineSlug } from "@/features/briefs/slug";
import { TIMELINE } from "@/features/atlas/timeline";

export type StopArt = "pillar" | "passage" | "pyramid" | "disc" | "broadsheet" | "saucers" | "moon" | "files";
export type Stop = { when: string; line: string; art: StopArt; href: string };

const entry = (title: string) => { const e = TIMELINE.find((x) => x.title.startsWith(title)); return e ? `/atlas/timeline/${timelineSlug(e)}` : "/atlas/timeline"; };

export const STOPS: Stop[] = [
  { when: "9500 BCE", art: "pillar", line: "Before writing and before the wheel, people raise the stone pillars of Göbekli Tepe.", href: "https://whc.unesco.org/en/list/1572" },
  { when: "3200 BCE", art: "passage", line: "At Newgrange in Ireland, they build a passage that the sunrise enters at midwinter.", href: "https://www.worldhistory.org/Newgrange/" },
  { when: "2560 BCE", art: "pyramid", line: "The Great Pyramid is set almost perfectly to true north. We still debate how.", href: "https://www.livescience.com/61799-great-pyramid-near-perfect-alignment.html" },
  { when: "1600 BCE", art: "disc", line: "Someone in Nebra buries a bronze disc with the Sun or full Moon, a crescent and stars in gold.", href: "https://www.esa.int/ESA_Multimedia/Images/2022/03/The_Nebra_Sky_Disc" },
  { when: "1561", art: "broadsheet", line: "Nuremberg prints a sheet about globes and crosses fighting in the morning sky.", href: entry("Nuremberg broadsheet") },
  { when: "1947", art: "saucers", line: "A pilot reports nine shining objects near Mount Rainier. Newspapers call them flying saucers.", href: entry("Kenneth Arnold sees") },
  { when: "1969", art: "moon", line: "We become the visitors. Two humans walk on the Moon.", href: "https://www.nasa.gov/mission/apollo-11/" },
  { when: "2026", art: "files", line: "The Pentagon starts opening its UFO files. It calls the cases unresolved.", href: entry("PURSUE launches") },
];

/** How a stop looks at distance d (1 = one stop ahead, 0 = here, below 0 = already passing the viewer). */
export function passing(d: number, last = false): { scale: number; opacity: number } {
  if (last && d < 0) return { scale: 1, opacity: 1 };
  const scale = d >= 0 ? 1 / (1 + d * 2.4) : 1 + d * d * 6;
  const opacity = d >= 0 ? Math.min(1, Math.max(0, (0.72 - d) / 0.34)) : Math.min(1, Math.max(0, (0.46 + d) / 0.26));
  return { scale, opacity };
}
