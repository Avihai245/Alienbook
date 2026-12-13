// Archive items and Record events as linkable entries (shared by the list pages, detail pages and routes).
import { timelineSlug } from "@/features/briefs/slug";
import { ARCHIVE } from "./archive";
import { TIMELINE } from "./timeline";
import { eventDate } from "./format";
import type { Ledger } from "./types";

type Entry = { ref: string; href: string; title: string; meta: string; ledger: Ledger; lead: string; watchFor?: string; url?: string; where?: string };

export function entries(kind: "archive" | "timeline"): Entry[] {
  if (kind === "archive") return ARCHIVE.map((a) => ({ ref: `archive:${a.id}`, href: `/atlas/archive/${a.id}`, title: a.title, meta: `${a.year} · ${a.where}`, ledger: a.ledger, lead: a.summary, watchFor: a.watchFor, url: a.url, where: a.where }));
  return TIMELINE.slice().reverse().map((e) => ({ ref: `timeline:${timelineSlug(e)}`, href: `/atlas/timeline/${timelineSlug(e)}`, title: e.title, meta: eventDate(e.date), ledger: e.kind, lead: e.body, url: e.url }));
}

export const archiveIds = () => ARCHIVE.map((a) => a.id);
export const timelineIds = () => TIMELINE.map((e) => timelineSlug(e));
export function entryFor(kind: "archive" | "timeline", id: string) {
  return entries(kind).find((e) => e.ref === `${kind}:${id}`) ?? null;
}
