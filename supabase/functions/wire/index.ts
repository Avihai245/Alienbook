// wire — keeps public.wire_items fresh with headlines from a fixed list of public RSS feeds (disclosure, space,
// frontier science, technology, AI, business, blockchain, everyday life). Stores only the title, link, source name and date; readers open the original article.
// Run by pg_cron only (fromScheduler). Self-throttled: does nothing if the last fetch was under 20 minutes ago.
// The feed list is fixed here (no caller-supplied URLs). Headlines with a finished article are kept for good; the
// rest are pruned after 21 days by the alienbook-wire-prune cron job.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://alienbook.io,https://www.alienbook.io,http://localhost:3000").split(",").map((s) => s.trim());
// Google News search, in many languages and regions, so the newsroom reads the world and not one agency.
const g = (q: string, hl = "en-US", gl = "US", ceid = "US:en") => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${hl}&gl=${gl}&ceid=${ceid}`;
// Business, AI, blockchain and everyday news is full of promotion and rumour, so these sections read only publications
// with a newsroom and a corrections policy. A story from anywhere else is dropped, whatever the search returns.
const TRUSTED: Record<string, string[]> = {
  ai: ["reuters.com", "apnews.com", "bbc.com", "bbc.co.uk", "technologyreview.com", "arstechnica.com", "nature.com", "science.org", "spectrum.ieee.org", "theguardian.com", "theverge.com", "wired.com"],
  business: ["reuters.com", "apnews.com", "bbc.com", "bbc.co.uk", "ft.com", "economist.com", "cnbc.com", "npr.org", "theguardian.com"],
  crypto: ["reuters.com", "apnews.com", "bbc.com", "bbc.co.uk", "ft.com", "cnbc.com", "coindesk.com", "theblock.co", "decrypt.co"],
  life: ["apnews.com", "bbc.com", "bbc.co.uk", "npr.org", "theguardian.com", "smithsonianmag.com", "nationalgeographic.com", "positive.news", "sciencedaily.com"],
};
// The database lets in at most six new stories a day in each of those sections (private.wire_gate), so no subject
// floods the page or the writing budget.
const from = (topic: string, q: string) => g(`(${q}) (${TRUSTED[topic].slice(0, 10).map((h) => `site:${h}`).join(" OR ")}) when:2d`);
const trusted = (topic: string, host: string) => !TRUSTED[topic] || TRUSTED[topic].some((h) => host === h || host.endsWith(`.${h}`));
const FEEDS: { url: string; topic: string; source?: string; max?: number }[] = [
  // Disclosure: hearings, files, programs and sightings, worldwide.
  { url: g("UAP OR UFO disclosure when:7d"), topic: "disclosure" },
  { url: g("Pentagon UAP files OR AARO OR \"non-human intelligence\" when:7d"), topic: "disclosure" },
  { url: g("UAP OR UFO when:7d", "en-GB", "GB", "GB:en"), topic: "disclosure" },
  { url: g("UAP OR UFO when:7d", "en-AU", "AU", "AU:en"), topic: "disclosure" },
  { url: g("OVNI OR \"fenómenos anómalos\" when:7d", "es-419", "MX", "MX:es-419"), topic: "disclosure" },
  { url: g("OVNI OR \"fenômenos anômalos\" when:7d", "pt-BR", "BR", "BR:pt-419"), topic: "disclosure" },
  { url: g("OVNI OR PAN GEIPAN when:7d", "fr", "FR", "FR:fr"), topic: "disclosure" },
  { url: g("UFO OR UAP Sichtung when:7d", "de", "DE", "DE:de"), topic: "disclosure" },
  { url: g("UFO 目撃 OR 未確認 when:7d", "ja", "JP", "JP:ja"), topic: "disclosure" },
  // The sky and the search for life: findings, not agency press releases.
  { url: g("technosignature OR SETI OR \"signs of life\" OR exoplanet atmosphere when:7d"), topic: "space" },
  { url: g("interstellar object OR fireball meteor OR \"unexplained lights\" sky when:7d"), topic: "space" },
  // Ancient records: archaeology, early writing, astronomy of the ancients.
  { url: g("Sumer OR Mesopotamia OR cuneiform discovery when:14d"), topic: "frontier" },
  { url: g("ancient Egypt OR pyramid OR tomb discovery when:7d"), topic: "frontier" },
  { url: g("archaeoastronomy OR \"ancient astronomy\" OR Göbekli Tepe when:14d"), topic: "frontier" },
  // Technology that changes what is possible. Few stories on purpose: this subject has endless headlines.
  { url: g("humanoid robot OR \"brain-computer interface\" OR exoskeleton breakthrough when:3d"), topic: "tech", max: 1 },
  { url: g("fusion energy OR \"quantum computer\" OR \"room-temperature\" scientists when:3d"), topic: "tech", max: 1 },
  { url: g("\"ion thruster\" OR \"plasma propulsion\" OR hypersonic OR \"new propulsion\" when:7d"), topic: "tech", max: 1 },
  { url: from("ai", "\"artificial intelligence\" OR \"AI model\" OR \"AI safety\""), topic: "ai", max: 3 },
  { url: from("business", "economy OR startup OR \"small business\" OR jobs OR trade"), topic: "business", max: 3 },
  { url: from("crypto", "blockchain OR stablecoin OR tokenized OR \"crypto regulation\" OR ethereum"), topic: "crypto", max: 3 },
  { url: from("life", "health study OR food OR wildlife OR travel OR community"), topic: "life", max: 3 },
];

function cors(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return { "Access-Control-Allow-Origin": allow, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin", "Content-Type": "application/json" };
}
const sb = (path: string, init: RequestInit = {}) => fetch(`${SB_URL}${path}`, { ...init, headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
// Sources we never carry: agency press offices (we report the finding, not the release) and social networks.
const SKIP_SOURCE = /^(nasa|esa|facebook|instagram|youtube|tiktok|x|twitter|reddit|linkedin|threads|pinterest|us muslims)\b/i;
// Two headlines about the same story usually share most of their longer words.
const words = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9\u00c0-\uffff ]/g, " ").split(/\s+/).filter((w) => w.length > 3));
const similar = (a: Set<string>, b: Set<string>) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n / Math.max(1, Math.min(a.size, b.size)) >= 0.6; };
const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/\s+/g, " ").trim();
const tag = (xml: string, t: string) => { const m = xml.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, "i")); return m ? decode(m[1]) : ""; };

// The publisher's own address, from <source url="…">: the item's link is a Google News redirect.
const publisher = (item: string) => { try { return new URL(item.match(/<source[^>]*\burl="([^"]+)"/i)?.[1] ?? "").hostname.replace(/^www\./, ""); } catch { return ""; } };

async function read(feed: (typeof FEEDS)[number]) {
  const r = await fetch(feed.url, { headers: { "User-Agent": "AlienbookWire/1.0 (+https://alienbook.io)" }, signal: AbortSignal.timeout(12_000) }).catch(() => null);
  if (!r || !r.ok) return [];
  const xml = (await r.text()).slice(0, 1_500_000);
  const out: { url: string; title: string; source: string; topic: string; published_at: string }[] = [];
  for (const item of xml.split(/<item[\s>]/i).slice(1, 60)) {
    if (out.length >= (feed.max ?? 8)) break;
    let title = tag(item, "title");
    const url = tag(item, "link");
    const src = feed.source ?? tag(item, "source");
    const at = new Date(tag(item, "pubDate"));
    if (src && title.endsWith(` - ${src}`)) title = title.slice(0, -(src.length + 3));
    if (!/^https:\/\//.test(url) || url.length > 1000 || title.length < 5 || !src || isNaN(at.getTime())) continue;
    if (SKIP_SOURCE.test(src.trim())) continue;
    if (!trusted(feed.topic, publisher(item))) continue;
    if (Date.now() - at.getTime() > 14 * 86_400_000) continue;
    out.push({ url, title: title.slice(0, 300), source: src.slice(0, 80), topic: feed.topic, published_at: at.toISOString() });
  }
  return out;
}

// Only the scheduler may run this: pg_cron sends a secret from Vault (private.cron_headers), checked in the database.
async function fromScheduler(req: Request): Promise<boolean> {
  const secret = req.headers.get("x-cron-secret") ?? "";
  if (!secret || secret.length > 200) return false;
  const r = await sb("/rest/v1/rpc/check_cron_secret", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ _secret: secret }) }).catch(() => null);
  return !!r?.ok && (await r.json().catch(() => false)) === true;
}

Deno.serve(async (req) => {
  const headers = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "method" }), { status: 405, headers });
  if (!(await fromScheduler(req))) return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers });
  const last = await sb("/rest/v1/wire_items?select=fetched_at&order=fetched_at.desc&limit=1").then((r) => r.json()).catch(() => []);
  if (Array.isArray(last) && last[0] && Date.now() - new Date(last[0].fetched_at).getTime() < 20 * 60_000) return new Response(JSON.stringify({ fresh: true }), { status: 200, headers });
  const items = (await Promise.all(FEEDS.map(read))).flat();
  const seen = new Set<string>();
  const kept: Set<string>[] = [];
  const rows = items.filter((i) => {
    const k = i.title.toLowerCase();
    if (seen.has(k) || seen.has(i.url)) return false;
    const w = words(i.title);
    if (kept.some((x) => similar(w, x))) return false;
    seen.add(k); seen.add(i.url); kept.push(w); return true;
  });
  if (rows.length) await sb("/rest/v1/wire_items?on_conflict=url", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(rows) });
  // Mark the check even when nothing new arrived, so the throttle holds.
  await sb(`/rest/v1/wire_items?published_at=gte.${new Date(Date.now() - 3 * 86_400_000).toISOString()}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ fetched_at: new Date().toISOString() }) });
  return new Response(JSON.stringify({ added: rows.length }), { status: 200, headers });
});
