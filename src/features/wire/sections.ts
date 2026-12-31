// The sections of the news, in the order the menus show them. Plain names, the way people already sort the news.
// The slugs must match the wire_items topic check in the database (tests/unit/pages.test.ts checks it).
export const SECTION_SLUGS = ["ai", "business", "crypto", "tech", "space", "disclosure", "frontier", "life"] as const;
export type SectionSlug = (typeof SECTION_SLUGS)[number];
export const SECTION: Record<string, string> = {
  ai: "AI", business: "Business", crypto: "Blockchain", tech: "Tech", space: "Space", disclosure: "UFO & UAP", frontier: "Archaeology", life: "Everyday",
};
export const isSection = (s: string | null | undefined): s is SectionSlug => SECTION_SLUGS.includes(s as SectionSlug);

/** The newest stories, one from each section first, so no single subject fills the top of a list. */
export function mixed<T extends { topic: string; at: string }>(stories: T[], n: number): T[] {
  const list = [...stories].sort((a, b) => b.at.localeCompare(a.at));
  const seen = new Set<string>(), first: T[] = [], rest: T[] = [];
  for (const s of list) { if (seen.has(s.topic)) rest.push(s); else { seen.add(s.topic); first.push(s); } }
  return [...first, ...rest].slice(0, n);
}

const words = (t: string) => new Set(t.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").split(/\s+/).filter((w) => w.length > 3).map((w) => w.replace(/s$/, "")));
/** One story per event: a headline that shares half its words (at least three) with a newer one is the same news again. */
export function distinct<T extends { title: string; at: string }>(stories: T[]): T[] {
  const kept: { s: T; w: Set<string> }[] = [];
  for (const s of [...stories].sort((a, b) => b.at.localeCompare(a.at))) {
    const w = words(s.title);
    const same = kept.some((k) => { let n = 0; for (const x of w) if (k.w.has(x)) n++; return n >= Math.max(3, Math.ceil(0.5 * Math.min(w.size, k.w.size))); });
    if (!same) kept.push({ s, w });
  }
  return kept.map((k) => k.s);
}
