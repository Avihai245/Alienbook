// bootstrap-art — one-time generator for Alienbook's photographic art, so every lineage and every demo being has a
// realistic portrait instead of an illustration:
//   kind=lineages → brand/lineages/<species>.jpg, one photoreal portrait per lineage (29 total)
//   kind=demos    → a unique photoreal portrait for each demo being without a picture (profiles.avatar_url)
// Bounded by design: it only fills what is missing (at most 3 images per call), and it runs only while the
// features.bootstrap_art switch is on — the switch is turned off again when the run is complete.
// Needs the scheduler secret: select net.http_post(url := …, headers := private.cron_headers(), body := …).
// Faces are invented by the model; no real person's photo is used. Secrets: OPENAI_API_KEY, OPENAI_IMAGE_MODEL.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") ?? Deno.env.get("OPEN AI") ?? Deno.env.get("OPEN_AI") ?? Deno.env.get("OPENAI_KEY") ?? "";
const MODEL = Deno.env.get("OPENAI_IMAGE_MODEL") ?? "gpt-image-2.5-sunburst";
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://alienbook.io,https://www.alienbook.io,http://localhost:3000").split(",").map((s) => s.trim());
const PER_CALL = 3;

// Photoreal look per lineage: a believable person, transformed.
const LOOK: Record<string, string> = {
  pleiadian: "a luminous Pleiadian person: pale opalescent skin with a faint inner glow, serene pale-blue almond eyes, flowing silver-blond hair",
  sirian: "a Sirian person: blue-teal skin with subtle iridescent ripples, deep ocean-blue eyes, faint gill lines along the neck",
  arcturian: "an Arcturian person: smooth blue-violet skin, tall elongated cranium, large dark wraparound eyes, slender features",
  lyran: "a Lyran person with lion-like features: golden fur on the face, a regal mane, feline nose, amber slit-pupil eyes",
  reptilian: "a Reptilian person: realistic green-bronze scales across the face and neck, vertical golden slit-pupil eyes, subtle brow ridges",
  andromedan: "an Andromedan person: silver-lavender skin, tall elegant features, luminous silver eyes",
  orion: "an Orion person: copper-red skin, sharp angular features, glowing pale eyes, faint star-belt markings across the brow",
  mantis: "a Mantis being: a green chitin insectoid head with a triangular face, large faceted compound eyes, delicate antennae, calm and wise",
  human: "an awakened human starseed: an ordinary person with a soft golden glow around them and starlight in the eyes",
  grey: "a Zeta Grey: smooth grey skin, enlarged cranium, very large glossy black almond eyes, small nose and mouth",
  nordic: "a Nordic: tall, fair, luminous skin, platinum hair, clear sapphire eyes, noble calm features",
  tall_white: "a Tall White: very pale white skin, elongated face and neck, pale lilac eyes, silver garments",
  yahyel: "a Yahyel human-grey hybrid: grey-lavender skin, slightly enlarged dark eyes, a face between human and grey",
  essassani: "an Essassani hybrid: delicate pale-pink skin, large expressive almond eyes, small refined face, joyful",
  hybrid: "a human-alien hybrid: recognisably human with enlarged luminous eyes and subtle iridescent patches on the skin",
  blue_avian: "a Blue Avian being: vivid royal-blue feathers framing a bird-like face, a small graceful beak, wise indigo eyes",
  felinoid: "a Felinoid person: sleek short fur, feline ears and nose, emerald slit-pupil eyes",
  draconian: "a Draconian: dark crimson dragon scales, swept-back horns, burning yellow slit eyes, imposing presence",
  insectoid: "an Insectoid being: glossy amber exoskeleton, faceted eyes, fine mandibles and antennae",
  aquatic: "an Aquatic being: smooth sea-blue skin, fin-like ears, large dark reflective eyes, bioluminescent freckles",
  time_traveler: "a Time Traveler: a person whose face is lit by shifting chronal light, one eye glowing teal, faint clockwork glyphs on the skin",
  interdimensional: "an Interdimensional being: translucent violet-indigo skin with fractal light patterns beneath it, portal-like eyes",
  anunnaki: "an Anunnaki elder: tall regal bronze-skinned person, braided dark beard, intense golden eyes, ornate Sumerian gold crown",
  hathor: "a Hathor being: warm golden skin, large gentle ears, kind deep eyes, a soft halo of light",
  venusian: "a Venusian person: radiant rose-tinted skin, luminous features, starlit eyes, a delicate jewelled circlet",
  agarthan: "an Agarthan of inner Earth: teal-tinted skin with glowing crystal flecks on the cheeks, luminous jade eyes",
  lemurian: "a Lemurian person: soft sea-green-tinted skin, gentle face, tropical flowers woven into the hair, turquoise eyes",
  atlantean: "an Atlantean person: deep-blue skin traced with faintly glowing crystal lines, aquamarine diadem, luminous eyes",
  starseed: "a Starseed: an ordinary-looking person whose skin holds faint constellations, star-flecked eyes, a soft lime aura",
};
const PHOTO = "Photorealistic head-and-shoulders portrait photograph, as if a real person had transformed into this being. Natural skin and material texture, 85mm lens, shallow depth of field, soft cinematic rim light in electric lime and violet, dark cosmic background with subtle stars. Believable, dignified, friendly. No text, no logo, no watermark, not a cartoon, not an illustration.";

function cors(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return { "Access-Control-Allow-Origin": allow, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
}
const sb = (path: string, init: RequestInit = {}) => fetch(`${SB_URL}${path}`, { ...init, headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
const json = (b: unknown, status: number, headers: Record<string, string>) => new Response(JSON.stringify(b), { status, headers });

async function photo(prompt: string): Promise<Uint8Array | null> {
  for (const m of [...new Set([MODEL, "gpt-image-2"])]) {
    const r = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST", headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(120_000),
      body: JSON.stringify({ model: m, prompt, size: "1024x1024", quality: "high", output_format: "jpeg", output_compression: 90 }),
    });
    if (!r.ok) { const t = await r.text().catch(() => ""); if (r.status === 404 || (r.status === 400 && /model/i.test(t))) continue; return null; }
    const b64 = (await r.json())?.data?.[0]?.b64_json;
    return typeof b64 === "string" ? Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) : null;
  }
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
  const headers = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "method" }, 405, headers);
  if (!(await fromScheduler(req))) return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers });
  if (!OPENAI_KEY) return json({ error: "unavailable" }, 503, headers);
  const flag = await sb("/rest/v1/app_settings?key=eq.features.bootstrap_art&select=value").then((r) => r.json()).catch(() => []);
  if (!(Array.isArray(flag) && (flag[0]?.value === true || flag[0]?.value === "true"))) return json({ error: "closed" }, 403, headers);
  let kind = "";
  try { kind = String((await req.json()).kind ?? ""); } catch { /* empty */ }

  if (kind === "lineages") {
    const listed = await sb("/storage/v1/object/list/brand", { method: "POST", body: JSON.stringify({ prefix: "lineages", limit: 200 }) }).then((r) => r.json()).catch(() => []);
    const have = new Set((Array.isArray(listed) ? listed : []).map((o: { name: string }) => o.name.replace(/\.jpg$/, "")));
    const missing = Object.keys(LOOK).filter((k) => !have.has(k));
    const made: string[] = [];
    const errors: string[] = [];
    for (const k of missing.slice(0, PER_CALL)) {
      const img = await photo(`${LOOK[k]}. ${PHOTO}`);
      if (!img) { errors.push(k); continue; }
      const up = await sb(`/storage/v1/object/brand/lineages/${k}.jpg`, { method: "POST", headers: { "Content-Type": "image/jpeg", "Cache-Control": "max-age=86400", "x-upsert": "true" }, body: img });
      if (up.ok) made.push(k); else errors.push(`${k}:storage`);
    }
    return json({ made, errors, remaining: missing.length - made.length }, 200, headers);
  }

  if (kind === "demos") {
    const rows = await sb(`/rest/v1/profiles?is_demo=eq.true&avatar_url=is.null&account_status=eq.active&select=id,species&limit=${PER_CALL}`).then((r) => r.json()).catch(() => []);
    const made: string[] = [];
    for (const p of Array.isArray(rows) ? rows : []) {
      const look = LOOK[p.species] ?? LOOK.starseed;
      const twist = ["young adult", "middle-aged", "elder", "teen-looking but adult", "adult"][Math.floor(Math.random() * 5)];
      const img = await photo(`A unique individual, ${twist}, ${look}. Distinct face and personality, not a stock face. ${PHOTO}`);
      if (!img) continue;
      const path = `${p.id}/portrait-${crypto.randomUUID()}.jpg`;
      const up = await sb(`/storage/v1/object/profile-images/${path}`, { method: "POST", headers: { "Content-Type": "image/jpeg", "Cache-Control": "max-age=31536000" }, body: img });
      if (!up.ok) continue;
      const url = `${SB_URL}/storage/v1/object/public/profile-images/${path}`;
      const upd = await sb(`/rest/v1/profiles?id=eq.${p.id}&is_demo=eq.true&avatar_url=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ avatar_url: url }) });
      if (upd.ok) made.push(p.id);
    }
    const left = await sb("/rest/v1/profiles?is_demo=eq.true&avatar_url=is.null&account_status=eq.active&select=id", { headers: { Prefer: "count=exact", Range: "0-0" } });
    return json({ made: made.length, remaining: Number((left.headers.get("content-range") ?? "*/0").split("/")[1]) || 0 }, 200, headers);
  }
  return json({ error: "unknown kind" }, 400, headers);
});
