// species-portrait — turns a photo a signed-in being uploads of themselves into a portrait of their lineage
// (Reptilian, Pleiadian, Zeta Grey, …) with OpenAI GPT Image, and stores only the result.
// Security: JWT required; the job is claimed through public.portrait_claim (service_role only), which enforces the
// kill switch features.portraits, an active account, a valid species and the daily cap. JPEG/PNG/WebP only, 8 MB
// max, magic bytes checked. The uploaded photo is never written anywhere: it goes straight to the model.
// Result: profile-images/<uid>/portrait-<job>.png (public URL, like every avatar). Errors are generic.
// Secrets: OPENAI_API_KEY (required), OPENAI_IMAGE_MODEL (optional, default gpt-image-2.5-sunburst), ALLOWED_ORIGINS.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") ?? Deno.env.get("OPEN AI") ?? Deno.env.get("OPEN_AI") ?? Deno.env.get("OPENAI_KEY") ?? "";
const MODEL = Deno.env.get("OPENAI_IMAGE_MODEL") ?? "gpt-image-2.5-sunburst";
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://alienbook.io,https://www.alienbook.io,http://localhost:3000").split(",").map((s) => s.trim());
const MAX_BYTES = 8 * 1024 * 1024;

// How each lineage looks. Kept server-side so the client cannot send its own prompt.
const LOOKS: Record<string, string> = {
  pleiadian: "a luminous Pleiadian: pale opalescent skin with a soft inner glow, serene almond eyes reflecting starlight, flowing light-woven hair",
  sirian: "a Sirian water guardian: blue-teal skin with subtle iridescent ripples, deep ocean eyes, faint gill lines along the neck",
  arcturian: "an Arcturian: slender blue-violet skin, a tall smooth cranium, large dark wraparound eyes, a geometric light sigil on the forehead",
  lyran: "a Lyran lion-being: golden fur, a regal mane, feline nose and whiskers, amber slit-pupil eyes, proud warrior bearing",
  reptilian: "a Reptilian: detailed green-bronze scales across the face and neck, vertical golden slit-pupil eyes, subtle brow ridges, a powerful jaw",
  andromedan: "an Andromedan: silver-lavender skin, tall elegant features, luminous silver eyes, faint galaxy patterns shimmering on the skin",
  orion: "an Orion warrior: copper-red skin, sharp angular features, glowing pale eyes, star-belt markings across the brow",
  mantis: "a Mantis being: a green chitin exoskeleton head with a triangular face, large faceted compound eyes, delicate antennae, wise and calm",
  human: "an awakened human starseed: the same human face with a radiant golden aura, subtle light codes on the skin and starlight in the eyes",
  grey: "a Zeta Grey: smooth grey skin, an enlarged cranium, very large black almond eyes, a small nose and mouth, gentle expression",
  nordic: "a Nordic: tall, fair and luminous skin, platinum hair, clear sapphire eyes, calm noble features",
  tall_white: "a Tall White: very pale white skin, elongated face and neck, pale lilac eyes, ethereal silver garments",
  yahyel: "a Yahyel human-grey hybrid: soft grey-lavender skin, slightly enlarged eyes, a gentle face between human and grey",
  essassani: "an Essassani: delicate pale-pink skin, large expressive almond eyes, a small refined face, a playful joyful look",
  hybrid: "a human-alien hybrid: recognisably human with enlarged luminous eyes, subtle iridescent patches on the skin, cosmic light in the iris",
  blue_avian: "a Blue Avian: vivid royal-blue feathers framing a bird-like face, a small graceful beak, wise indigo eyes, a crest of light",
  felinoid: "a Felinoid: sleek short fur, feline ears and nose, emerald slit-pupil eyes, elegant whiskers",
  draconian: "a Draconian: dark crimson dragon scales, swept-back horns, burning yellow slit eyes, a regal and imposing presence",
  insectoid: "an Insectoid hive-being: a glossy amber exoskeleton, faceted eyes, fine mandibles and antennae",
  aquatic: "an Aquatic being: smooth sea-blue skin, fin-like ears, large dark reflective eyes, bioluminescent freckles",
  time_traveler: "a Time Traveler: the face lit by shifting chronal light, one eye glowing teal, faint clockwork and timeline glyphs on the skin",
  interdimensional: "an Interdimensional being: translucent violet-indigo skin with fractal light patterns, eyes like portals, edges dissolving into light",
  anunnaki: "an Anunnaki elder: tall regal bronze skin, a braided dark beard or hair, intense golden eyes, an ornate golden crown with Sumerian motifs",
  hathor: "a Hathor ascended master: warm golden skin, large gentle ears, kind deep eyes, surrounded by a halo of sound-light",
  venusian: "a Venusian: radiant rose-tinted skin, flawless luminous features, starlit eyes, a delicate jewelled circlet",
  agarthan: "an Agarthan of inner Earth: teal-tinted skin, glowing crystal flecks on the cheeks, luminous jade eyes, a crystal third eye",
  lemurian: "a Lemurian: soft sea-green skin, gentle heart-centred face, tropical flowers woven into the hair, calm turquoise eyes",
  atlantean: "an Atlantean priest-scientist: deep-blue skin traced with glowing circuit-like crystal lines, an aquamarine diadem, luminous eyes",
  starseed: "a Starseed: the person's own face filled with constellations and soft cosmic light, star-flecked eyes and a glowing aura",
};

function cors(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return { "Access-Control-Allow-Origin": allow, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
}

async function sb(path: string, init: RequestInit & { key?: string; jwt?: string } = {}) {
  const { key = ANON, jwt, ...rest } = init;
  return fetch(`${SB_URL}${path}`, { ...rest, headers: { apikey: key, Authorization: `Bearer ${jwt ?? key}`, ...(rest.headers ?? {}) } });
}

function sniff(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

function promptFor(species: string, aura: string) {
  return [
    `Transform the person in this photo into ${LOOKS[species]}.`,
    "Keep their identity clearly recognisable: same face shape, expression, pose, framing and hairstyle silhouette, as if this person were born of that lineage.",
    `Add a soft glowing aura in ${aura} around the head and shoulders, against a deep-space background with distant stars and nebula light.`,
    "Cinematic, high-detail digital portrait, head and shoulders, centred, tasteful and friendly. No text, no logos, no watermark.",
  ].join(" ");
}

const json = (body: unknown, status: number, headers: Record<string, string>) => new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (req) => {
  const headers = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "method" }, 405, headers);
  if (!OPENAI_KEY) return json({ error: "unavailable" }, 503, headers);

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const who = jwt ? await sb("/auth/v1/user", { jwt }) : null;
  if (!who || !who.ok) return json({ error: "auth" }, 401, headers);
  const uid = String((await who.json()).id ?? "");
  if (!/^[0-9a-f-]{36}$/.test(uid)) return json({ error: "auth" }, 401, headers);

  let form: FormData;
  try { form = await req.formData(); } catch { return json({ error: "bad request" }, 400, headers); }
  const species = String(form.get("species") ?? "");
  const auraRaw = String(form.get("aura") ?? "");
  const aura = /^#[0-9a-f]{6}$/i.test(auraRaw) ? auraRaw : "#d3f82b";
  const consent = form.get("consent") === "self";
  const file = form.get("photo");
  if (!LOOKS[species]) return json({ error: "invalid species" }, 400, headers);
  if (!consent) return json({ error: "consent" }, 400, headers);
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_BYTES) return json({ error: "photo must be under 8 MB" }, 400, headers);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniff(bytes);
  if (!mime) return json({ error: "photo must be JPEG, PNG or WebP" }, 400, headers);

  // Claim a job (cap, kill switch, active account, species) — throws PT429 / PT503 / 42501.
  const claim = await sb("/rest/v1/rpc/portrait_claim", { method: "POST", key: SERVICE, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ _uid: uid, _species: species }) });
  if (!claim.ok) {
    const e = await claim.json().catch(() => ({}));
    const code = String((e as { code?: string }).code ?? "");
    if (code === "PT429") return json({ error: "daily_limit" }, 429, headers);
    if (code === "PT503") return json({ error: "unavailable" }, 503, headers);
    return json({ error: "not_allowed" }, 403, headers);
  }
  const jobId = String(await claim.json());
  const finish = (url: string | null, error: string | null) =>
    sb("/rest/v1/rpc/portrait_finish", { method: "POST", key: SERVICE, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ _id: jobId, _url: url, _error: error }) });

  try {
    // Try the configured image model, then gpt-image-2 if that name is not available on the account.
    let ai: Response | null = null;
    for (const m of [...new Set([MODEL, "gpt-image-2"])]) {
      const body = new FormData();
      body.append("model", m);
      body.append("prompt", promptFor(species, aura));
      body.append("image", new Blob([bytes], { type: mime }), `photo.${mime.split("/")[1]}`);
      body.append("size", "1024x1024");
      body.append("quality", "high");
      body.append("output_format", "png");
      ai = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${OPENAI_KEY}` }, body, signal: AbortSignal.timeout(140_000) });
      if (ai.ok || !(ai.status === 404 || (ai.status === 400 && /model/i.test(await ai.clone().text().catch(() => ""))))) break;
    }
    if (!ai) throw new Error("no response");
    if (!ai.ok) {
      const detail = await ai.text().catch(() => "");
      // Safety-system refusals come back as 400 with a moderation code; surface that kindly.
      const refused = ai.status === 400 && /moderation|safety/i.test(detail);
      await finish(null, refused ? "refused by safety system" : `provider ${ai.status}`);
      return json({ error: refused ? "photo_refused" : "generation_failed" }, refused ? 422 : 502, headers);
    }
    const out = await ai.json();
    const b64 = out?.data?.[0]?.b64_json;
    if (typeof b64 !== "string") { await finish(null, "empty result"); return json({ error: "generation_failed" }, 502, headers); }
    const png = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

    const path = `${uid}/portrait-${jobId}.png`;
    const up = await sb(`/storage/v1/object/profile-images/${path}`, {
      method: "POST", key: SERVICE, headers: { "Content-Type": "image/png", "Cache-Control": "max-age=31536000", "x-upsert": "false" }, body: png,
    });
    if (!up.ok) { await finish(null, "storage"); return json({ error: "generation_failed" }, 502, headers); }
    const url = `${SB_URL}/storage/v1/object/public/profile-images/${path}`;
    await finish(url, null);
    return json({ id: jobId, url, species }, 200, headers);
  } catch (_e) {
    await finish(null, "timeout or network");
    return json({ error: "generation_failed" }, 502, headers);
  }
});
