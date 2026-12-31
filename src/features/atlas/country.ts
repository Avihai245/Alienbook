// One page per country in the Disclosure Tracker, and the open copy of the whole record. Pure.
import { slugify, timelineSlug } from "@/features/briefs/slug";
import { TIMELINE } from "./timeline";
import { TRACKER, countries, type TrackerRow } from "./tracker";

export const countrySlug = (name: string) => slugify(name);
export const countryHref = (name: string) => `/atlas/country/${countrySlug(name)}`;
/** Only countries with at least two entries get a page of their own; one entry reads better in the tracker. */
export const COUNTRY_PAGES = countries().filter((c) => c.n >= 2 && c.name !== "United Nations").map((c) => ({ ...c, slug: countrySlug(c.name) }));
export const hasCountryPage = (name: string) => COUNTRY_PAGES.some((c) => c.name === name);
export function countryBySlug(slug: string): { name: string; rows: TrackerRow[] } | null {
  const c = COUNTRY_PAGES.find((x) => x.slug === slug);
  return c ? { name: c.name, rows: TRACKER.filter((r) => r.country === c.name).sort((a, b) => (b.start ?? "").localeCompare(a.start ?? "")) } : null;
}
/** "the United States", "the United Kingdom", "France". */
export const inCountry = (name: string) => (/^(United|Soviet)/.test(name) ? `the ${name}` : name);

export type OpenRow = { type: "event" | "program"; date: string; end: string; country: string; title: string; summary: string; basis: string; source: string; page: string };
/** The record as rows anyone can reuse: every timeline event and every government program. */
export function openRecord(base: string): OpenRow[] {
  return [
    ...TIMELINE.map((e): OpenRow => ({ type: "event", date: e.date, end: "", country: "", title: e.title, summary: e.body, basis: e.kind, source: e.url ?? "", page: `${base}/atlas/timeline/${timelineSlug(e)}` })),
    ...TRACKER.map((r): OpenRow => ({ type: "program", date: r.start ?? "", end: r.end ?? "", country: r.country, title: r.name, summary: r.summary, basis: "documented", source: r.url, page: `${base}${hasCountryPage(r.country) ? countryHref(r.country) : "/atlas/tracker"}` })),
  ];
}
const COLS = ["type", "date", "end", "country", "title", "summary", "basis", "source", "page"] as const;
// A leading = + - @ would run as a formula when the file is opened in a spreadsheet.
const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
export const toCsv = (rows: OpenRow[]) => [COLS.join(","), ...rows.map((r) => COLS.map((c) => cell(r[c])).join(","))].join("\r\n") + "\r\n";
