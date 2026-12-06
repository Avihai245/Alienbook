// demo-portraits — gives demo beings (profiles.is_demo) a lifelike portrait of their lineage so Explore and the
// feed show characters instead of placeholders. Text-to-image only: the faces are invented, never real people.
// Admin-only (super_admin / admin with MFA when security.require_staff_mfa is on). Processes up to 4 beings per
// call (each takes ~20–60 s); call again until `remaining` is 0. Only demo profiles without a picture are touched.
// Secrets: OPENAI_API_KEY, OPENAI_IMAGE_MODEL (optional), ALLOWED_ORIGINS.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") ?? Deno.env.get("OPEN AI") ?? Deno.env.get("OPEN_AI") ?? Deno.env.get("OPENAI_KEY") ?? "";
const MODEL = Deno.env.get("OPENAI_IMAGE_MODEL") ?? "gpt-image-2.5-sunburst";
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://alienbook.io,https://www.alienbook.io,http://localhost:3000").split(",").map((s) => s.trim());
const BATCH = 4;

function cors(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return { "Access-Control-Allow-Origin": allow, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
}
const sb = (path: string, init: RequestInit & { key?: string; jwt?: string } = {}) => {
  const { key = SERVICE, jwt, ...rest } = init;
  return fetch(`${SB_URL}${path}`, { ...rest, headers: { apikey: key, Authorization: `Bearer ${jwt ?? key}`, "Content-Type": "application/json", ...(rest.headers ?? {}) } });
};
const json = (b: unknown, status: number, headers: Record<string, string>) => new Response(JSON.stringify(b), { status, headers });

function claims(jwt: string): Record<string, unknown> {
  try { return JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch { return {}; }
}

// Short visual cue per lineage (kept in step with species-portrait).
const CUE: Record<string, string> = {
  pleiadian: "luminous opalescent skin, serene starlit almond eyes", sirian: "blue-teal iridescent skin, deep ocean eyes, faint gill lines",
  arcturian: "blue-violet skin, tall smooth cranium, large dark wraparound eyes", lyran: "lion-like golden fur and mane, amber feline eyes",
  reptilian: "green-bronze scales, golden vertical slit eyes, brow ridges", andromedan: "silver-lavender skin, luminous silver eyes, galaxy shimmer",
  orion: "copper-red skin, angular features, star-belt brow markings", mantis: "green chitin triangular head, faceted compound eyes, antennae",
  human: "a human face with a radiant golden aura and starlight in the eyes", grey: "smooth grey skin, large black almond eyes, enlarged cranium",
  nordic: "tall fair luminous skin, platinum hair, sapphire eyes", tall_white: "very pale elongated face, pale lilac eyes, silver robe",
  yahyel: "grey-lavender skin, slightly enlarged eyes, between human and grey", essassani: "pale pink skin, large expressive eyes, joyful",
  hybrid: "human with enlarged luminous eyes and iridescent skin patches", blue_avian: "royal-blue feathers, small beak, indigo eyes, light crest",
  felinoid: "sleek short fur, feline ears, emerald slit eyes", draconian: "dark crimson dragon scales, swept-back horns, burning yellow eyes",
  insectoid: "glossy amber exoskeleton, faceted eyes, fine antennae", aquatic: "sea-blue skin, fin-like ears, bioluminescent freckles",
  time_traveler: "chronal light across the face, one glowing teal eye, timeline glyphs", interdimensional: "translucent violet skin with fractal light, portal eyes",
  anunnaki: "regal bronze skin, braided beard or hair, golden eyes, Sumerian gold crown", hathor: "warm golden skin, large gentle ears, halo of sound-light",
  venusian: "rose-tinted radiant skin, starlit eyes, jewelled circlet", agarthan: "teal skin with glowing crystal flecks, jade eyes",
  lemurian: "sea-green skin, gentle face, tropical flowers in the hair", atlantean: "deep-blue skin with glowing crystal circuit lines, aquamarine diadem",
  starseed: "a face filled with soft constellations and star-flecked eyes",
};

Deno.serve(async (req) => {
  const headers = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "method" }, 405, headers);
  if (!OPENAI_KEY) return json({ error: "unavailable" }, 503, headers);

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const who = jwt ? await sb("/auth/v1/user", { key: ANON, jwt }) : null;
  if (!who || !who.ok) return json({ error: "auth" }, 401, headers);
  const uid = String((await who.json()).id ?? "");
  const roles = await sb(`/rest/v1/user_roles?user_id=eq.${uid}&select=role`).then((r) => r.json()).catch(() => []);
  const isAdmin = Array.isArray(roles) && roles.some((r: { role: string }) => r.role === "super_admin" || r.role === "admin");
  const mfa = await sb("/rest/v1/app_settings?key=eq.security.require_staff_mfa&select=value").then((r) => r.json()).catch(() => []);
  const needAal2 = !Array.isArray(mfa) || !mfa.length || mfa[0].value === true || mfa[0].value === "true";
  if (!isAdmin || (needAal2 && claims(jwt).aal !== "aal2")) return json({ error: "forbidden" }, 403, headers);

  const rows = await sb(`/rest/v1/profiles?is_demo=eq.true&avatar_url=is.null&account_status=eq.active&select=id,display_name,species,aura_color&order=followers_count.desc&limit=${BATCH}`).then((r) => r.json());
  const done: string[] = [];
  const failed: string[] = [];
  for (const p of Array.isArray(rows) ? rows : []) {
    const sp = CUE[p.species] ? p.species : "starseed";
    const aura = /^#[0-9a-f]{6}$/i.test(p.aura_color ?? "") ? p.aura_color : "#d3f82b";
    const prompt = `Head-and-shoulders portrait of an invented, fictional alien being: ${CUE[sp]}. Friendly, expressive and characterful, `
      + `soft glowing ${aura} aura, deep-space background with stars and nebula. Cinematic high-detail digital art, centred. No text, no watermark.`;
    try {
      let ai: Response | null = null;
      for (const m of [...new Set([MODEL, "gpt-image-2"])]) {
        ai = await fetch("https://api.openai.com/v1/images/generations", {
          method: "POST", headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: m, prompt, size: "1024x1024", quality: "medium", output_format: "png" }), signal: AbortSignal.timeout(120_000),
        });
        if (ai.ok || !(ai.status === 404 || (ai.status === 400 && /model/i.test(await ai.clone().text().catch(() => ""))))) break;
      }
      if (!ai) { failed.push(p.id); continue; }
      const b64 = ai.ok ? (await ai.json())?.data?.[0]?.b64_json : null;
      if (typeof b64 !== "string") { failed.push(p.id); continue; }
      const png = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const path = `${p.id}/portrait-demo-${crypto.randomUUID()}.png`;
      const up = await sb(`/storage/v1/object/profile-images/${path}`, { method: "POST", headers: { "Content-Type": "image/png", "Cache-Control": "max-age=31536000" }, body: png });
      if (!up.ok) { failed.push(p.id); continue; }
      const url = `${SB_URL}/storage/v1/object/public/profile-images/${path}`;
      const upd = await sb(`/rest/v1/profiles?id=eq.${p.id}&is_demo=eq.true&avatar_url=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ avatar_url: url }) });
      (upd.ok ? done : failed).push(p.id);
    } catch { failed.push(p.id); }
  }
  const left = await sb("/rest/v1/profiles?is_demo=eq.true&avatar_url=is.null&account_status=eq.active&select=id", { headers: { Prefer: "count=exact", Range: "0-0" } });
  const remaining = Number((left.headers.get("content-range") ?? "*/0").split("/")[1]) || 0;
  return json({ done: done.length, failed: failed.length, remaining }, 200, headers);
});
