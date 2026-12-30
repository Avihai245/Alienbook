// species-portrait — turns a photo a signed-in being uploads of themselves into a portrait of their lineage
// (Reptilian, Pleiadian, Zeta Grey, …) with OpenAI GPT Image, and stores only the result.
// Security: JWT required; the job is claimed through public.portrait_claim (service_role only), which enforces the
// kill switch features.portraits, an active account, a valid species and the daily cap. JPEG/PNG/WebP only, 8 MB
// max, magic bytes checked. The uploaded photo is never written anywhere: it goes straight to the model.
// Result: profile-images/<uid>/<kind>-<job>.jpg (public URL). Generation runs in the background (EdgeRuntime.waitUntil);
// the call returns 202 with the job id at once and the client follows portrait_jobs. kind=scene places the being's
// current portrait (from our own storage only) into a preset scene.
// Secrets: OPENAI_API_KEY (required), OPENAI_IMAGE_MODEL (optional, default gpt-image-2.5-sunburst), ALLOWED_ORIGINS.
import { FORMATS, KITS, VIBES } from "./kits.ts";
import { FACES, NEW_FACE, WORLDS } from "./worlds.ts";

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

// The transformation. Image 1 is the being's own photo, image 2 our reference portrait of the lineage. The result is a full
// character that looks like it was filmed, built on the person's proportions, but no longer recognisable as them: people use
// it so that their real face stays private.
function promptFor(species: string, aura: string, hasRef: boolean) {
  const [wardrobe, set] = WORLDS[species];
  return [
    `Image 1 is a photo of a person. Transform this person completely into ${FACES[species] ?? LOOKS[species]}, and show the whole character.`,
    hasRef ? "Image 2 is the reference for this kind of being: match its anatomy, skin, scales, fur or feathers, eye type and materials." : "",
    NEW_FACE.has(species)
      ? "Use the photo only for the build, the apparent age and the gender presentation. Do not use the face in it at all: this is a different individual with a different head shape, jaw, chin, eye shape and spacing, nose, lips and cheeks. Do not repeat the person's smile, look or head tilt; the mouth is closed and calm."
      : "Let the person echo only faintly, as proportion and presence: how wide or long the head is, the spacing and tilt of the eyes, the build, the apparent age and gender presentation, the angle and mood of the expression.",
    "Everything else is new. Someone who knows this person must not recognise them: replace the brow, nose, mouth, cheeks, ears, eyes and skin with the being's own anatomy, and remove the person's hairline, hairstyle, eyebrows, moustache and beard completely. Carry over no birthmarks, scars, tattoos, jewellery, glasses, clothes, logos, readable text or background. It is a true being, never a human in make-up, face paint, a mask or a costume.",
    `One single character, standing, three-quarter view, from the top of the head to the middle of the thighs, fully clothed in ${wardrobe}. The head is upright, horizontally centred, about one quarter of the height of the frame, with a little space above it, looking at the camera; hands visible and anatomically consistent.`,
    "It must look real: a living creature photographed on a film set, believable weight and volume, real skin, scale, fur or feather micro-detail with pores and small imperfections, subsurface light, moist eyes with catchlights, real fabric and metal, 50mm lens.",
    `The place is real too: ${set}. This light falls on the skin and clothes and shapes the whole body, with a strong rim light; the background is slightly out of focus. A faint ${aura} accent in the haze.`,
    "Not an illustration, not a cartoon, not a game render, no plastic skin. No text, no logos, no watermark, no frame.",
  ].filter(Boolean).join(" ");
}

// Scenes: the being's own lineage portrait placed into a moment worth posting. Server-side so prompts can't be injected.
const SCENES: Record<string, string> = {
  giza: "standing before the pyramids of Giza at night, Orion's Belt bright above, warm torchlight on the sand",
  starship: "on the observation deck of a starship, Earth glowing blue through the great window behind",
  ocean: "rising waist-deep from a bioluminescent ocean at night, glowing waves around",
  temple: "meditating cross-legged in a temple of clear crystal, beams of light falling from above",
  council: "seated at a vast galactic council chamber among many different star beings, soft light",
  forest: "in an ancient misty forest at dawn with floating lights between the trees",
  cosmos: "floating in deep space among colourful nebulae and stars, arms open",
  city: "walking through a luminous futuristic city of light at night, reflections on the street",
  moon: "standing on a cliff under a giant full moon, wind in the hair, stars everywhere",
  stage: "on stage at a sound-healing gathering, singing bowls glowing, an audience of beings",
};

/** "giza" (single scene) or "giza.1" (shot 1 of the giza kit) to the scene description, or null. */
function sceneText(scene: string): string | null {
  const m = scene.match(/^([a-z]{2,20})\.([0-2])$/);
  if (m) return KITS.find((k) => k.id === m[1])?.shots[Number(m[2])]?.[1] ?? null;
  return SCENES[scene] ?? null;
}

function scenePrompt(species: string, scene: string, aura: string, vibe: string) {
  return [
    `A real photograph of this exact character from the reference image, ${LOOKS[species]}, keeping the same face, features and identity.`,
    `They are ${sceneText(scene)}.`,
    VIBES[vibe] ? `Look: ${VIBES[vibe]}.` : "",
    `Looks like a living being photographed on location: true-to-life skin and materials, natural light, real depth of field, full-frame camera, 35mm lens, rich detail, vertical composition, three-quarter or full figure. A faint ${aura} glow around them.`,
    "Not an illustration, not CGI, not a cartoon. No text, no logos, no watermark.",
  ].filter(Boolean).join(" ");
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
  const kind = form.get("kind") === "scene" ? "scene" : "portrait";
  const scene = String(form.get("scene") ?? "");
  const consent = form.get("consent") === "self";
  const file = form.get("photo");
  if (!LOOKS[species]) return json({ error: "invalid species" }, 400, headers);
  if (kind === "scene" && !sceneText(scene)) return json({ error: "invalid scene" }, 400, headers);
  const vibe = String(form.get("vibe") ?? "");
  const format = FORMATS[String(form.get("format") ?? "")] ? String(form.get("format")) : "portrait";
  let bytes: Uint8Array;
  if (file instanceof File && file.size > 0) {
    if (!consent) return json({ error: "consent" }, 400, headers);
    if (file.size > MAX_BYTES) return json({ error: "photo must be under 8 MB" }, 400, headers);
    bytes = new Uint8Array(await file.arrayBuffer());
  } else if (kind === "scene") {
    // Use the being's current picture, but only when it lives in our own storage (no fetching arbitrary URLs).
    const pr = await sb(`/rest/v1/profiles?id=eq.${uid}&select=avatar_url`, { key: SERVICE });
    const avatar = String(((await pr.json().catch(() => []))[0] ?? {}).avatar_url ?? "");
    if (!avatar.startsWith(`${SB_URL}/storage/v1/object/public/`)) return json({ error: "need_portrait" }, 400, headers);
    const img = await fetch(avatar).catch(() => null);
    if (!img || !img.ok) return json({ error: "need_portrait" }, 400, headers);
    bytes = new Uint8Array(await img.arrayBuffer());
    if (bytes.length > MAX_BYTES) return json({ error: "need_portrait" }, 400, headers);
  } else return json({ error: "photo must be under 8 MB" }, 400, headers);
  const mime = sniff(bytes);
  if (!mime) return json({ error: "photo must be JPEG, PNG or WebP" }, 400, headers);

  // Claim a job (cap, kill switch, active account, species) — throws PT429 / PT503 / 42501.
  const claim = await sb("/rest/v1/rpc/portrait_claim", { method: "POST", key: SERVICE, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ _uid: uid, _species: species, _kind: kind }) });
  if (!claim.ok) {
    const e = await claim.json().catch(() => ({}));
    const code = String((e as { code?: string }).code ?? "");
    if (code === "PT429") return json({ error: "daily_limit" }, 429, headers);
    if (code === "PT402") return json({ error: "credits" }, 402, headers);
    if (code === "PT503") return json({ error: "unavailable" }, 503, headers);
    return json({ error: "not_allowed" }, 403, headers);
  }
  const jobId = String(await claim.json());
  const finish = (url: string | null, error: string | null) =>
    sb("/rest/v1/rpc/portrait_finish", { method: "POST", key: SERVICE, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ _id: jobId, _url: url, _error: error }) });

  if (kind === "scene") await sb(`/rest/v1/portrait_jobs?id=eq.${jobId}`, { method: "PATCH", key: SERVICE, headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ kind, scene }) });

  // Generate in the background so the caller gets an answer at once and can keep using the app; the client
  // follows the job in portrait_jobs (own rows readable under RLS).
  const work = async () => {
    try {
      let ai: Response | null = null;
      // Portraits are guided by our own reference portrait of the lineage (public brand bucket).
      let ref: Uint8Array | null = null;
      if (kind === "portrait") {
        const rr = await fetch(`${SB_URL}/storage/v1/object/public/brand/lineages/${species}.jpg`).catch(() => null);
        if (rr && rr.ok) ref = new Uint8Array(await rr.arrayBuffer());
      }
      const call = (m: string, fidelity: boolean) => {
        const body = new FormData();
        body.append("model", m);
        body.append("prompt", kind === "scene" ? scenePrompt(species, scene, aura, vibe) : promptFor(species, aura, !!ref));
        body.append("image[]", new Blob([bytes], { type: mime }), `photo.${mime.split("/")[1]}`);
        if (ref) body.append("image[]", new Blob([ref], { type: "image/jpeg" }), "lineage.jpg");
        body.append("size", kind === "scene" ? FORMATS[format].size : "1024x1536");
        body.append("quality", "high");
        if (fidelity && kind === "scene") body.append("input_fidelity", "high");
        body.append("output_format", "jpeg");
        body.append("output_compression", "90");
        return fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${OPENAI_KEY}` }, body, signal: AbortSignal.timeout(300_000) });
      };
      for (const m of [...new Set([MODEL, "gpt-image-2"])]) {
        ai = await call(m, true);
        let t = ai.ok ? "" : await ai.clone().text().catch(() => "");
        if (ai.status === 400 && /input_fidelity/i.test(t)) { ai = await call(m, false); t = ai.ok ? "" : await ai.clone().text().catch(() => ""); }
        if (ai.ok || !(ai.status === 404 || (ai.status === 400 && /model/i.test(t)))) break;
      }
      if (!ai) throw new Error("no response");
      if (!ai.ok) {
        const detail = await ai.text().catch(() => "");
        const refused = ai.status === 400 && /moderation|safety/i.test(detail);
        await finish(null, refused ? "refused by safety system" : `provider ${ai.status}`);
        return;
      }
      const out = await ai.json();
      const b64 = out?.data?.[0]?.b64_json;
      if (typeof b64 !== "string") { await finish(null, "empty result"); return; }
      const img = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const path = `${uid}/${kind}-${jobId}.jpg`;
      const up = await sb(`/storage/v1/object/profile-images/${path}`, {
        method: "POST", key: SERVICE, headers: { "Content-Type": "image/jpeg", "Cache-Control": "max-age=31536000", "x-upsert": "false" }, body: img,
      });
      if (!up.ok) { await finish(null, "storage"); return; }
      await finish(`${SB_URL}/storage/v1/object/public/profile-images/${path}`, null);
    } catch (_e) {
      await finish(null, "timeout or network");
    }
  };
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(work()); else await work();
  return json({ id: jobId, status: "pending", kind, species }, 202, headers);
});
