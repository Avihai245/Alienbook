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
// AI, business, blockchain and everyday news is full of promotion and rumour, so these sections read only the public RSS
// feeds of publications with a newsroom and a corrections policy, never a search. A link to any other site is dropped.
type Direct = { url: string; topic: string; source: string; host: string; need?: RegExp };
const AI = /\b(ai|a\.i\.|artificial intelligence|chatbots?|machine learning|neural|openai|anthropic|deepmind)\b/i;
const DIRECT: Direct[] = [
  { url: "https://www.theguardian.com/technology/artificialintelligenceai/rss", topic: "ai", source: "The Guardian", host: "theguardian.com" },
  { url: "https://www.technologyreview.com/feed/", topic: "ai", source: "MIT Technology Review", host: "technologyreview.com", need: AI },
  { url: "https://feeds.bbci.co.uk/news/technology/rss.xml", topic: "ai", source: "BBC News", host: "bbc.co.uk", need: AI },
  { url: "https://feeds.bbci.co.uk/news/business/rss.xml", topic: "business", source: "BBC News", host: "bbc.co.uk" },
  { url: "https://feeds.npr.org/1006/rss.xml", topic: "business", source: "NPR", host: "npr.org" },
  { url: "https://www.theguardian.com/business/rss", topic: "business", source: "The Guardian", host: "theguardian.com" },
  { url: "https://www.coindesk.com/arc/outboundfeeds/rss/", topic: "crypto", source: "CoinDesk", host: "coindesk.com" },
  { url: "https://decrypt.co/feed", topic: "crypto", source: "Decrypt", host: "decrypt.co" },
  { url: "https://www.sciencedaily.com/rss/top/health.xml", topic: "life", source: "ScienceDaily", host: "sciencedaily.com" },
  { url: "https://feeds.npr.org/1128/rss.xml", topic: "life", source: "NPR", host: "npr.org" },
  { url: "https://www.smithsonianmag.com/rss/latest_articles/", topic: "life", source: "Smithsonian Magazine", host: "smithsonianmag.com" },
  { url: "https://phys.org/rss-feed/space-news/", topic: "space", source: "Phys.org", host: "phys.org" },
  { url: "https://www.sciencedaily.com/rss/fossils_ruins/archaeology.xml", topic: "frontier", source: "ScienceDaily", host: "sciencedaily.com", need: /archaeolog|tomb|temple|pyramid|egypt|roman\b|maya|bronze age|iron age|inscription|cuneiform|settlement|neanderthal|civili[sz]ation/i },
  { url: "https://feeds.arstechnica.com/arstechnica/technology-lab", topic: "tech", source: "Ars Technica", host: "arstechnica.com" },
];
// Pieces that are not a news story: cartoons, letters, podcasts, lists, and everything about where a price may go.
const NOT_NEWS = /cartoon|podcast|\bvideo\b|\bletters?\b|\bquiz\b|photo of the day|on this day|best of 20|crystal ball|forecast|predict|\bprices? (target|analysis)|bitcoin (falls|rises|drops|jumps|slides|surges)|how to |opinion|newsletter|for advisors|review:|deals?:/i;
// Each of these sections is read once in four hours, two stories at a time, so the day's stories are spread out. The
// database also lets in at most six a day in each of the four new sections (private.wire_gate).
const TOPICS = [...new Set(DIRECT.map((d) => d.topic))];
const dueTopics = (now: number, empty: string[]) => { const slot = Math.floor(now / 1_800_000) % 8; return TOPICS.filter((t, i) => i % 8 === slot || empty.includes(t)); };
// Google News refuses a server that asks for everything at once, so each run asks for a few searches, in turn.
const PER_RUN = 4;
const dueSearches = (now: number) => { const at = Math.floor(now / 1_800_000) * PER_RUN; return Array.from({ length: PER_RUN }, (_, i) => FEEDS[(at + i) % FEEDS.length]); };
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

type Row = { url: string; title: string; source: string; topic: string; published_at: string };
let failed: string[] = [];
async function load(url: string) {
  const r = await fetch(url, { headers: { "User-Agent": "AlienbookWire/1.0 (+https://alienbook.io)" }, signal: AbortSignal.timeout(12_000) }).catch(() => null);
  if (r?.ok) return (await r.text()).slice(0, 1_500_000);
  failed.push(`${new URL(url).hostname} ${r?.status ?? "no answer"}`);
  return "";
}

// A publisher's own feed: the link goes to the article itself, without its tracking parameters.
async function readDirect(feed: Direct) {
  const out: Row[] = [];
  for (const item of (await load(feed.url)).split(/<item[\s>]/i).slice(1, 60)) {
    const title = tag(item, "title");
    const at = new Date(tag(item, "pubDate"));
    let link: URL;
    try { link = new URL(tag(item, "link")); } catch { continue; }
    const host = link.hostname.replace(/^www\./, "");
    if (link.protocol !== "https:" || !(host === feed.host || host.endsWith(`.${feed.host}`) || (feed.host === "bbc.co.uk" && host === "bbc.com"))) continue;
    if (title.length < 20 || isNaN(at.getTime()) || Date.now() - at.getTime() > 3 * 86_400_000) continue;
    if (NOT_NEWS.test(title) || (feed.need && !feed.need.test(title))) continue;
    out.push({ url: `${link.origin}${link.pathname}`.slice(0, 1000), title: title.slice(0, 300), source: feed.source, topic: feed.topic, published_at: at.toISOString() });
  }
  return out;
}

async function read(feed: (typeof FEEDS)[number]) {
  const xml = await load(feed.url);
  const out: Row[] = [];
  for (const item of xml.split(/<item[\s>]/i).slice(1, 60)) {
    if (out.length >= (feed.max ?? 8)) break;
    let title = tag(item, "title");
    const url = tag(item, "link");
    const src = feed.source ?? tag(item, "source");
    const at = new Date(tag(item, "pubDate"));
    if (src && title.endsWith(` - ${src}`)) title = title.slice(0, -(src.length + 3));
    if (!/^https:\/\//.test(url) || url.length > 1000 || title.length < 5 || !src || isNaN(at.getTime())) continue;
    if (SKIP_SOURCE.test(src.trim())) continue;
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
  failed = [];
  const now = Date.now();
  // What we already carry, so a section offers stories that are new, and a section with nothing from today is read at once.
  const since = new Date(now - 4 * 86_400_000).toISOString();
  const have: { url: string; topic: string; published_at: string }[] = await sb(`/rest/v1/wire_items?select=url,topic,published_at&published_at=gte.${since}&limit=1000`).then((r) => r.json()).then((j) => (Array.isArray(j) ? j : [])).catch(() => []);
  const known = new Set(have.map((h) => h.url));
  const empty = TOPICS.filter((t) => !have.some((h) => h.topic === t && now - new Date(h.published_at).getTime() < 86_400_000));
  const due = dueTopics(now, empty);
  const [direct, searched] = await Promise.all([Promise.all(DIRECT.filter((d) => due.includes(d.topic)).map(readDirect)), Promise.all(dueSearches(now).map(read))]);
  // Two stories from each section, one publication after the other, so no single one fills it.
  const picked = due.flatMap((t) => {
    const lists = direct.map((l) => l.filter((i) => i.topic === t && !known.has(i.url))).filter((l) => l.length);
    const turn = Math.floor(now / 14_400_000) % Math.max(1, lists.length);
    return [...lists.slice(turn), ...lists.slice(0, turn)].map((l) => l[0]).slice(0, 2);
  });
  const items = [...picked, ...searched.flat()];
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
  return new Response(JSON.stringify({ added: rows.length, direct: picked.length, failed }), { status: 200, headers });
});
