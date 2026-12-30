// What each kind of page gives the narrator.
import type { Brief } from "@/features/briefs/brief";
import type { Course } from "@/features/academy/useAcademy";
import type { Lesson } from "@/features/academy/content/types";
import type { Reading } from "@/features/readings/readings";
import { parts } from "./script";
import type { Item } from "./player";

const FROM = { wire: "The Wire", archive: "The Archive", timeline: "The Record", lesson: "The Academy" } as const;

export function briefItem(b: Brief, href: string, signedIn: boolean): Item {
  return { key: b.ref, ref: b.ref, signedIn, title: b.title, from: FROM[b.kind], href, parts: parts({ title: b.title, lede: b.summary, body: b.body ?? "", question: b.question }) };
}
/** Lessons that ship with the site are recorded by staff; the ones the newsroom wrote are briefs. */
export const lessonParts = (l: Pick<Lesson, "title" | "body">) => parts({ title: l.title, body: l.body });
export function lessonItem(c: Course, idx: number, signedIn: boolean): Item {
  const l = c.lessons[idx], ref = l.id.startsWith("db-") ? `lesson:${c.id}:${l.id.slice(3)}` : undefined;
  return {
    key: ref ?? l.id, ref, signedIn, title: l.title, from: c.title, href: `/channels/${c.id}/${l.id}`, parts: lessonParts(l),
    next: () => (c.lessons[idx + 1] ? lessonItem(c, idx + 1, signedIn) : null),
  };
}
/** Body blocks of a document page, in the order they stand on the page. ReadingView marks them with the same numbers. */
export function readingBlocks(r: Reading) {
  const said = r.lines?.length ? [`## ${r.readBy === "open" ? "What you are looking at" : "What it says"}`, ...r.lines.map((l) => l.en)] : [];
  const story = ["## The story behind it", ...r.story], explain = r.explain ? ["## How it is explained", r.explain] : [], unknown = ["## What nobody knows yet", ...r.unknown];
  return { said: 0, story: said.length, explain: said.length + story.length, unknown: said.length + story.length + explain.length, body: [...said, ...story, ...explain, ...unknown].join("\n\n") };
}
export const readingParts = (r: Reading) => parts({ title: r.title, lede: r.lede, body: readingBlocks(r).body, question: r.question });
export const readingItem = (r: Reading, href: string): Item => ({ key: `reading:${r.id}`, title: r.title, from: "The Reading Room", href, parts: readingParts(r) });
