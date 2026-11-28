// link-preview — fetches Open Graph metadata for a URL a signed-in being attached to a transmission
// and caches it in public.link_previews (read by everyone through post_json).
// Security: JWT required (Supabase verify_jwt), per-user daily cap via bump_ai_usage, http(s) on
// ports 80/443 only, no credentials in URLs, DNS-resolved addresses must be public (blocks
// loopback/private/link-local/metadata ranges), manual redirects re-validated (max 3), 5s timeout,
// 512 KB read cap, HTML only, image URLs must be https. Output is plain text fields only.
// Dependency-free: talks to Supabase Auth/PostgREST over fetch.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function sb(path: string, init: RequestInit & { key?: string; jwt?: string } = {}) {
  const { key = ANON, jwt, ...rest } = init;
  return fetch(`${SB_URL}${path}`, { ...rest, headers: { apikey: key, Authorization: `Bearer ${jwt ?? key}`, "Content-Type": "application/json", ...(rest.headers ?? {}) } });
}

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "http://localhost:3000").split(",").map((s) => s.trim());
const MAX_BYTES = 512 * 1024;

function cors(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return { "Access-Control-Allow-Origin": allow, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
}

function isPrivateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:") && isPrivateIp(v.slice(7)) || v.startsWith("64:ff9b");
  }
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => Number.isNaN(n))) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}

async function assertPublicUrl(raw: string): Promise<URL> {
  const u = new URL(raw);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("unsupported scheme");
  if (u.username || u.password) throw new Error("credentials not allowed");
  if (u.port && u.port !== "80" && u.port !== "443") throw new Error("port not allowed");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^[\d.]+$/.test(host) || host.includes(":")) { if (isPrivateIp(host)) throw new Error("address not allowed"); return u; }
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".")) throw new Error("host not allowed");
  const addrs = [...(await Deno.resolveDns(host, "A").catch(() => [])), ...(await Deno.resolveDns(host, "AAAA").catch(() => []))];
  if (!addrs.length || addrs.some(isPrivateIp)) throw new Error("address not allowed");
  return u;
}

function pick(html: string, re: RegExp) { const m = html.match(re); return m ? decode(m[1]).trim().slice(0, 300) : null; }
function decode(s: string) { return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'"); }
function meta(html: string, key: string) {
  return pick(html, new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']*)["']`, "i"))
      ?? pick(html, new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${key}["']`, "i"));
}

async function sha256hex(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const headers = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "method" }), { status: 405, headers });
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const who = jwt ? await sb("/auth/v1/user", { jwt }) : null;
  if (!who || !who.ok) return new Response(JSON.stringify({ error: "auth" }), { status: 401, headers });
  const allowed = await sb("/rest/v1/rpc/bump_ai_usage", { method: "POST", jwt, body: JSON.stringify({ _kind: "link_preview", _daily_cap: 200 }) }).then((r) => r.json()).catch(() => false);
  if (allowed !== true) return new Response(JSON.stringify({ error: "rate_limited" }), { status: 429, headers });

  let target: string;
  try { target = String((await req.json()).url ?? ""); } catch { return new Response(JSON.stringify({ error: "bad request" }), { status: 400, headers }); }
  if (target.length > 2048) return new Response(JSON.stringify({ error: "url too long" }), { status: 400, headers });

  const hash = await sha256hex(target);
  const upsert = (row: Record<string, unknown>) => sb("/rest/v1/link_previews", { method: "POST", key: SERVICE, headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(row) });
  const cachedRows = await sb(`/rest/v1/link_previews?url_hash=eq.${hash}&select=title,description,image_url,site_name,fetched_at,status`, { key: SERVICE }).then((r) => r.json()).catch(() => []);
  const cached = Array.isArray(cachedRows) ? cachedRows[0] : null;
  if (cached && Date.now() - new Date(cached.fetched_at).getTime() < 7 * 86400_000) return new Response(JSON.stringify(cached), { headers });

  try {
    let current = await assertPublicUrl(target);
    let res: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(5000), headers: { "User-Agent": "AlienbookLinkPreview/1.0 (+link previews)", Accept: "text/html,application/xhtml+xml" } });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        if (hop === 3) throw new Error("too many redirects");
        current = await assertPublicUrl(new URL(res.headers.get("location")!, current).toString());
        continue;
      }
      break;
    }
    if (!res || !res.ok || !(res.headers.get("content-type") ?? "").includes("html")) throw new Error("not html");
    const reader = res.body!.getReader(); let size = 0; const chunks: Uint8Array[] = [];
    while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; chunks.push(value); if (size > MAX_BYTES) { await reader.cancel(); break; } }
    const html = new TextDecoder().decode(new Uint8Array(chunks.flatMap((c) => [...c])));
    let image = meta(html, "og:image") ?? meta(html, "twitter:image");
    if (image) { try { const iu = new URL(image, current); image = iu.protocol === "https:" ? iu.toString() : null; } catch { image = null; } }
    const row = { url_hash: hash, url: target, title: meta(html, "og:title") ?? pick(html, /<title[^>]*>([^<]*)<\/title>/i), description: meta(html, "og:description") ?? meta(html, "description"),
      image_url: image, site_name: meta(html, "og:site_name") ?? current.hostname.replace(/^www\./, ""), fetched_at: new Date().toISOString(), status: "ok" };
    await upsert(row);
    return new Response(JSON.stringify(row), { headers });
  } catch (e) {
    await upsert({ url_hash: hash, url: target, fetched_at: new Date().toISOString(), status: "failed" });
    return new Response(JSON.stringify({ error: "unavailable", detail: (e as Error).message.slice(0, 80) }), { status: 422, headers });
  }
});
