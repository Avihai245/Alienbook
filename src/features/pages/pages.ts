// Alienbook's official pages: the accounts that publish the news. They have a name, a logo and a subject, never a face
// or a character. They are automated and say so (the mark beside the name, the line under it, the profile).
// The handles must match private.official_pages (tests/unit/pages.test.ts checks it).
import type { Pool } from "@/features/guides/photos";

export type OfficialPage = { handle: string; name: string; subject: string; about: string; color: string; pool: Pool; banner: string };

export const PAGE_LIST: OfficialPage[] = [
  { handle: "alienbook", name: "Alienbook", subject: "What's new, and a question for everyone", color: "#d3f82b", pool: "news", banner: "airglow",
    about: "The home page of the network. New things on Alienbook, and a question or a vote for everyone, human or not." },
  { handle: "aliennews", name: "Alien News", subject: "UFO and disclosure news", color: "#ff6a5c", pool: "news", banner: "capitol",
    about: "Hearings, files and sightings from around the world. What happened, who says so, and what nobody knows yet." },
  { handle: "alienresearch", name: "Alien Research", subject: "Case files, documents and ancient history", color: "#f3bd5b", pool: "ancient", banner: "richat",
    about: "The long read: old cases, original documents and new finds from the ancient world, with the sources beside them." },
  { handle: "alienspace", name: "Alien Space", subject: "Space and the search for life", color: "#8fbcff", pool: "space", banner: "nebula",
    about: "Planets, signals and the search for life. New findings, told in plain words." },
  { handle: "alientech", name: "Alien Tech", subject: "Technology that changes what is possible", color: "#b9a2ff", pool: "tech", banner: "chip",
    about: "Robots, energy, engines and chips. The technology that used to be science fiction, and how far along it really is." },
];
const BY_HANDLE = new Map(PAGE_LIST.map((p) => [p.handle, p]));

type AccountLike = { handle?: string | null; is_demo?: boolean | null } | null | undefined;
/** The official page behind an account, or null. Only our own automated accounts count, whatever the handle says. */
export const pageOf = (a: AccountLike): OfficialPage | null => (a?.is_demo && a.handle ? BY_HANDLE.get(a.handle) ?? null : null);

/** The picture pool of a Wire section, so a story keeps the same photo everywhere it appears. */
export const poolOfTopic = (topic: string): Pool => (topic === "space" ? "space" : topic === "frontier" ? "ancient" : topic === "tech" ? "tech" : "news");
