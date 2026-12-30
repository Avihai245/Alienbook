// cosmos-ingest — fills the feed and Beams with real space imagery and video from the NASA Image and Video Library
// (images.nasa.gov, public-domain media), posted by Alienbook's Guide profiles with a clear "Credit: NASA" line.
// Media stays on NASA's servers; we store the link. Run by pg_cron only (fromScheduler). Takes no input: fixed queries, self-throttled (one run per
// 4 minutes at most), each item posted once (public.cosmos_ingested). Run by pg_cron.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const API = "https://images-api.nasa.gov";
const VIDEO_Q = ["nebula"];
const IMAGE_Q = ["pleiades", "orion nebula", "andromeda galaxy", "sirius", "nebula webb", "pillars of creation", "earth blue marble", "aurora", "saturn rings", "jupiter juno", "mars surface", "europa", "enceladus", "galaxy cluster", "supernova remnant", "carina nebula", "milky way center", "exoplanet", "moon earthrise", "deep field"];
const TAGS: Record<string, string> = { pleiades: "#Pleiades", orion: "#Orion", andromeda: "#Andromeda", sirius: "#Sirius", mars: "#Mars", europa: "#Europa", webb: "#JWST", hubble: "#Hubble", aurora: "#Aurora", earth: "#Earth", moon: "#Moon", saturn: "#Saturn", jupiter: "#Jupiter", galaxy: "#Galaxy", nebula: "#Nebula" };
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const sb = (path: string, init: RequestInit = {}) => fetch(`${SB_URL}${path}`, { ...init, headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
const get = (u: string) => fetch(u, { headers: { "User-Agent": "AlienbookCosmos/1.0 (+https://alienbook.io)" }, signal: AbortSignal.timeout(15_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const https = (u: string) => encodeURI(decodeURI(u.replace(/^http:\/\//, "https://")));
const clean = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
function blurb(desc: string, max: number) {
  const t = clean(desc);
  if (t.length <= max) return t;
  const cut = t.slice(0, max), dot = cut.lastIndexOf(". ");
  return dot > 80 ? cut.slice(0, dot + 1) : cut.slice(0, cut.lastIndexOf(" ")) + "…";
}

type Found = { id: string; title: string; desc: string };
async function search(q: string, media: "video" | "image"): Promise<Found[]> {
  const j = await get(`${API}/search?q=${encodeURIComponent(q)}&media_type=${media}&page=${1 + Math.floor(Math.random() * 3)}&page_size=40`);
  const items = j?.collection?.items ?? [];
  return items.map((i: { data?: { nasa_id?: string; title?: string; description?: string }[] }) => ({ id: String(i.data?.[0]?.nasa_id ?? ""), title: clean(String(i.data?.[0]?.title ?? "")), desc: String(i.data?.[0]?.description ?? "") }))
    .filter((f: Found) => f.id && f.id.length <= 200 && f.title.length > 3);
}
async function assetUrl(id: string, media: "video" | "image"): Promise<string | null> {
  const j = await get(`${API}/asset/${encodeURIComponent(id)}`);
  const hrefs: string[] = (j?.collection?.items ?? []).map((i: { href?: string }) => String(i.href ?? ""));
  const want = media === "video" ? ["~mobile.mp4", "~small.mp4", "~medium.mp4", "~preview.mp4"] : ["~large.jpg", "~medium.jpg", "~orig.jpg"];
  for (const w of want) { const h = hrefs.find((x) => x.endsWith(w)); if (h) return https(h); }
  return null;
}

// Only the scheduler may run this: pg_cron sends a secret from Vault (private.cron_headers), checked in the database.
async function fromScheduler(req: Request): Promise<boolean> {
  const secret = req.headers.get("x-cron-secret") ?? "";
  if (!secret || secret.length > 200) return false;
  const r = await sb("/rest/v1/rpc/check_cron_secret", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ _secret: secret }) }).catch(() => null);
  return !!r?.ok && (await r.json().catch(() => false)) === true;
}

Deno.serve(async (req) => {
  const headers = { "Content-Type": "application/json" };
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "method" }), { status: 405, headers });
  if (!(await fromScheduler(req))) return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers });
  const last = await sb("/rest/v1/cosmos_ingested?select=created_at&order=created_at.desc&limit=1").then((r) => r.json()).catch(() => []);
  if (Array.isArray(last) && last[0] && Date.now() - new Date(last[0].created_at).getTime() < 4 * 60_000) return new Response(JSON.stringify({ throttled: true }), { status: 200, headers });
  const guides = await sb("/rest/v1/profiles?is_demo=eq.true&handle=neq.ali&account_status=eq.active&select=id&limit=200").then((r) => r.json()).catch(() => []);
  if (!Array.isArray(guides) || !guides.length) return new Response(JSON.stringify({ error: "no guides" }), { status: 200, headers });

  let made = 0;
  for (const media of ["image", "image"] as ("video" | "image")[]) { // images only: NASA video files were too dated for Beams
    const q = pick(media === "video" ? VIDEO_Q : IMAGE_Q);
    const found = await search(q, media);
    if (!found.length) continue;
    const known = await sb(`/rest/v1/cosmos_ingested?source=eq.nasa&source_id=in.(${found.map((f) => `"${f.id.replace(/"/g, "")}"`).join(",")})&select=source_id`).then((r) => r.json()).catch(() => []);
    const seen = new Set((Array.isArray(known) ? known : []).map((k: { source_id: string }) => k.source_id));
    const fresh = found.filter((f) => !seen.has(f.id)).sort(() => Math.random() - 0.5).slice(0, 4);
    for (const f of fresh) {
      const url = await assetUrl(f.id, media);
      // Claim first so an item is never posted twice, even if two runs overlap.
      const claim = await sb("/rest/v1/cosmos_ingested", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify({ source: "nasa", source_id: f.id }) });
      const claimed = claim.ok ? await claim.json().catch(() => []) : [];
      if (!url || !Array.isArray(claimed) || !claimed.length) continue;
      const key = Object.keys(TAGS).find((k) => `${q} ${f.title}`.toLowerCase().includes(k));
      const text = `${f.title}\n\n${blurb(f.desc, media === "video" ? 180 : 320)}\n\nCredit: NASA ${key ? TAGS[key] + " " : ""}#Space`.replace(/\n\n\n+/g, "\n\n").slice(0, 1900);
      const ins = await sb("/rest/v1/transmissions", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ author_id: pick(guides).id, content: text, media_urls: [url], media_alt: [f.title.slice(0, 200)], post_type: media === "video" ? "beam" : "image", frequency_tag: media === "video" ? "CosmicArt" : "StarMessage", visibility: "public" }) });
      if (!ins.ok) continue;
      const row = (await ins.json().catch(() => []))?.[0];
      if (row?.id) { made++; await sb(`/rest/v1/cosmos_ingested?source=eq.nasa&source_id=eq.${encodeURIComponent(f.id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ transmission_id: row.id }) }); }
    }
  }
  return new Response(JSON.stringify({ made }), { status: 200, headers });
});
