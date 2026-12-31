// The newsroom's machine-readable feeds. Pure, so they can be tested: the routes only load the stories.
export type FeedStory = { id: string; title: string; summary: string | null; created_at: string };
// Characters XML 1.0 does not allow are dropped; the five special ones are escaped.
export const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const TWO_DAYS = 2 * 86_400_000;
/** Google News sitemap: only stories from the last two days, at most 1,000. */
export function newsSitemap(base: string, stories: FeedStory[], now = Date.now()): string {
  const fresh = stories.filter((s) => { const age = now - Date.parse(s.created_at); return age >= 0 && age < TWO_DAYS; }).slice(0, 1000);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${fresh.map((s) => `<url><loc>${xml(`${base}/wire/${s.id}`)}</loc><news:news><news:publication><news:name>Alienbook</news:name><news:language>en</news:language></news:publication><news:publication_date>${new Date(s.created_at).toISOString()}</news:publication_date><news:title>${xml(s.title)}</news:title></news:news></url>`).join("\n")}
</urlset>`;
}

export function rss(base: string, stories: FeedStory[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Alienbook: UFO, space and ancient history news</title><link>${xml(base)}/wire</link><description>News on UFOs and UAP, space, archaeology and technology, written by the Alienbook newsroom with AI from public sources.</description><language>en</language>
<atom:link href="${xml(base)}/feed.xml" rel="self" type="application/rss+xml"/>
${stories.slice(0, 50).map((s) => { const u = xml(`${base}/wire/${s.id}`); return `<item><title>${xml(s.title)}</title><link>${u}</link><guid isPermaLink="true">${u}</guid><pubDate>${new Date(s.created_at).toUTCString()}</pubDate><description>${xml(s.summary ?? "")}</description></item>`; }).join("\n")}
</channel></rss>`;
}
