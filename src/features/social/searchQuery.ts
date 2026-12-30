// Search operators, written the way people know them from X: from:ari since:2026-12-01 until:2026-12-31 has:media min_likes:10
// Anything that is not a valid operator stays part of the words to search for.
export type SearchHas = "media" | "video" | "link";
export type SearchQuery = { text: string; from?: string; since?: string; until?: string; has?: SearchHas; minLikes?: number };

const HAS: Record<string, SearchHas> = { media: "media", photo: "media", photos: "media", image: "media", images: "media", video: "video", videos: "video", link: "link", links: "link" };

function isDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function parseSearch(input: string): SearchQuery {
  const out: SearchQuery = { text: "" };
  const words: string[] = [];
  for (const tok of input.trim().split(/\s+/).filter(Boolean)) {
    const m = /^(from|since|until|has|filter|min_likes|min_faves):(.+)$/i.exec(tok);
    const key = m?.[1].toLowerCase(), v = m?.[2] ?? "";
    if (key === "from" && /^@?[a-z0-9_]{2,30}$/i.test(v)) out.from = v.replace(/^@/, "").toLowerCase();
    else if (key === "since" && isDate(v)) out.since = v;
    else if (key === "until" && isDate(v)) out.until = v;
    else if ((key === "has" || key === "filter") && HAS[v.toLowerCase()]) out.has = HAS[v.toLowerCase()];
    else if ((key === "min_likes" || key === "min_faves") && /^\d{1,7}$/.test(v)) out.minLikes = Number(v);
    else words.push(tok);
  }
  out.text = words.join(" ");
  return out;
}

export const hasOperators = (s: SearchQuery) => !!(s.from || s.since || s.until || s.has || s.minLikes !== undefined);

export function formatSearch(s: SearchQuery): string {
  return [s.text.trim(), s.from ? `from:${s.from}` : "", s.since ? `since:${s.since}` : "", s.until ? `until:${s.until}` : "", s.has ? `has:${s.has}` : "", s.minLikes ? `min_likes:${s.minLikes}` : ""].filter(Boolean).join(" ");
}
