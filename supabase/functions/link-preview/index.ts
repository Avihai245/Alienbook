// link-preview — fetches Open Graph metadata for a URL a signed-in being attached to a transmission
// and caches it in public.link_previews (read by everyone through post_json).
// Security: JWT required (Supabase verify_jwt), per-user daily cap via bump_ai_usage, http(s) on
// ports 80/443 only, no credentials in URLs, DNS-resolved addresses must be public (blocks
// loopback/private/link-local/metadata ranges; IPv6 must be global unicast, so IPv4-mapped/NAT64/6to4 forms
// are refused), manual redirects re-validated (max 3), 5s timeout, 512 KB read cap, HTML only, linear meta-tag
// parsing of the first 64 KB, image URLs must be https, generic errors. Output is plain text fields only.
// Residual risk (documented): DNS is resolved for validation and again by fetch (rebinding window of one lookup).
// Dependency-free: talks to Supabase Auth/PostgREST over fetch.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function sb(path: string, init: RequestInit & { key?: string; jwt?: string } = {}) {
  const { key = ANON, jwt, ...rest } = init;
  return fetch(`${SB_URL}${path}`, { ...rest, headers: { apikey: key, Authorization: `Bearer ${jwt ?? key}`, "Content-Type": "application/json", ...(rest.headers ?? {}) } });
}

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://alienbook.io,https://www.alienbook.io,http://localhost:3000").split(",").map((s) => s.trim());
const MAX_BYTES = 512 * 1024;

function cors(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return { "Access-Control-Allow-Origin": allow, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
}

// IPv4: anything that is not ordinary public unicast is refused.
function isPrivateV4(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = p;
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0 && (c === 0 || c === 2))
    || (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113)
    || (a === 192 && b === 88 && c === 99) || a >= 224;
}

// Expands an IPv6 literal (with optional embedded dotted IPv4) to 8 hextets; null when malformed.
function v6hextets(ip: string): number[] | null {
  let s = ip.toLowerCase().split("%")[0];
  const v4 = s.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const q = v4[2].split(".").map(Number);
    if (q.some((n) => !Number.isInteger(n) || n > 255)) return null;
    s = v4[1] + ((q[0] << 8) | q[1]).toString(16) + ":" + ((q[2] << 8) | q[3]).toString(16);
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? head.length !== 8 : missing < 1) return null;
  const parts = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  if (parts.length !== 8 || parts.some((h) => !/^[0-9a-f]{1,4}$/.test(h))) return null;
  return parts.map((h) => parseInt(h, 16));
}

// IPv6: only global unicast (2000::/3) is allowed, minus Teredo (2001::/32), documentation (2001:db8::/32) and
// 6to4 (2002::/16, which embeds IPv4). IPv4-mapped/compatible (::ffff:a.b.c.d, ::a.b.c.d), NAT64 (64:ff9b::),
// ULA, link/site-local, loopback and multicast all fall outside 2000::/3 and are refused.
function isPrivateV6(ip: string): boolean {
  const h = v6hextets(ip);
  if (!h) return true;
  if ((h[0] & 0xe000) !== 0x2000) return true;
  if (h[0] === 0x2001 && (h[1] === 0x0000 || h[1] === 0x0db8)) return true;
  if (h[0] === 0x2002) return true;
  return false;
}

function isPrivateIp(ip: string): boolean { return ip.includes(":") ? isPrivateV6(ip) : isPrivateV4(ip); }

async function assertPublicUrl(raw: string): Promise<URL> {
  const u = new URL(raw);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("unsupported scheme");
  if (u.username || u.password) throw new Error("credentials not allowed");
  if (u.port && u.port !== "80" && u.port !== "443") throw new Error("port not allowed");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^[\d.]+$/.test(host) || host.includes(":")) { if (isPrivateIp(host)) throw new Error("address not allowed"); return u; }
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".")) throw new Error("host not allowed");
  const addrs = [...(await Deno.resolveDns(host, "A").catch(() => [])), ...(await Deno.resolveDns(host, "AAAA").catch(() => []))];
  if (!addrs.length || addrs.some(isPrivateIp)) throw new Error("address not allowed");
  return u;
}

function decode(s: string) { return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'"); }
function clean(s: string | null | undefined) { return s ? decode(s).replace(/\s+/g, " ").trim().slice(0, 300) || null : null; }

// Linear scan of <meta …> tags (no backtracking regex over the document): each tag is cut at the next ">"
// and at most 2,000 characters, and only the first 64 KB of the page (the <head>) is parsed.
function metaTags(html: string): Map<string, string> {
  const out = new Map<string, string>();
  const lower = html.toLowerCase();
  let i = 0;
  while ((i = lower.indexOf("<meta", i)) !== -1) {
    const end = lower.indexOf(">", i);
    if (end === -1) break;
    const tag = html.slice(i, Math.min(end, i + 2000));
    i = end + 1;
    const attrs: Record<string, string> = {};
    for (const m of tag.matchAll(/([a-zA-Z:_-]{1,40})\s*=\s*(?:"([^"]{0,1000})"|'([^']{0,1000})')/g)) attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? "";
    const key = (attrs.property ?? attrs.name ?? "").toLowerCase();
    if (key && attrs.content !== undefined && !out.has(key)) out.set(key, attrs.content);
  }
  return out;
}
function titleOf(html: string) {
  const lower = html.toLowerCase(); const a = lower.indexOf("<title"); if (a === -1) return null;
  const b = lower.indexOf(">", a); const c = lower.indexOf("</title", b); if (b === -1 || c === -1) return null;
  return clean(html.slice(b + 1, Math.min(c, b + 1 + 1000)));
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
    const all = new Uint8Array(size > MAX_BYTES ? MAX_BYTES : size); let off = 0;
    for (const c of chunks) { if (off >= all.length) break; all.set(c.subarray(0, all.length - off), off); off += c.length; }
    const html = new TextDecoder().decode(all).slice(0, 64 * 1024);
    const tags = metaTags(html);
    const meta = (k: string) => clean(tags.get(k));
    let image = meta("og:image") ?? meta("twitter:image");
    if (image) { try { const iu = new URL(image, current); image = iu.protocol === "https:" ? iu.toString() : null; } catch { image = null; } }
    const row = { url_hash: hash, url: target, title: meta("og:title") ?? titleOf(html), description: meta("og:description") ?? meta("description"),
      image_url: image, site_name: meta("og:site_name") ?? current.hostname.replace(/^www\./, ""), fetched_at: new Date().toISOString(), status: "ok" };
    await upsert(row);
    return new Response(JSON.stringify(row), { headers });
  } catch (e) {
    await upsert({ url_hash: hash, url: target, fetched_at: new Date().toISOString(), status: "failed" });
    // generic answer: the reason (DNS, connect, policy) is not echoed, so the function is no reachability oracle
    console.warn("link-preview failed", (e as Error).name);
    return new Response(JSON.stringify({ error: "unavailable" }), { status: 422, headers });
  }
});
