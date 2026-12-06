// studio — Admin Content Studio. Fills Alienbook with lifelike demo content made by OpenAI, always posted by demo
// beings (profiles.is_demo, labelled "Demo" everywhere) with zero engagement counters — nothing pretends to be a
// real person or real activity.
//   action "post":        writes a caption in the voice of a demo being + generates a matching image → transmission
//   action "beam_asset":  generates a vertical 2:3 image + a short on-screen script for a Beam (the admin's browser
//                         renders it into a video)
//   action "beam_publish": publishes a rendered Beam video for a demo being
// Admin-only (super_admin/admin, MFA when required). Secrets: OPENAI_API_KEY, OPENAI_TEXT_MODEL, OPENAI_IMAGE_MODEL.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") ?? Deno.env.get("OPEN AI") ?? Deno.env.get("OPEN_AI") ?? Deno.env.get("OPENAI_KEY") ?? "";
const TEXT_MODEL = Deno.env.get("OPENAI_TEXT_MODEL") ?? "gpt-6-luna";
const IMAGE_MODEL = Deno.env.get("OPENAI_IMAGE_MODEL") ?? "gpt-image-2.5-sunburst";
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://alienbook.io,https://www.alienbook.io,http://localhost:3000").split(",").map((s) => s.trim());
const FREQS = ["StarMessage", "Mission", "Activation", "EarthReport", "CosmicArt"];

// What demo beings post about: lore, practice, wonder and daily life of a cosmic community.
const THEMES = [
  "a sunrise meditation on a crystal ridge of their home world", "a message of encouragement for beings feeling out of place on Earth",
  "the Pleiades rising before dawn and what the 'lost sister' story means", "a grounding ritual with bare feet on wet sand",
  "a lucid dream they had last night", "a sound-healing session with singing bowls", "a sacred-geometry drawing they made today",
  "a Sumerian tablet story about Enki and the flood", "a whale song recording that moved them", "a full-moon gathering of their tribe",
  "an ancient temple aligned to the solstice", "their first day volunteering in an Earth community garden", "a lesson from the Hermetic law of rhythm",
  "a portal-like nebula seen through a backyard telescope", "a recipe for a cosmic herbal tea", "gratitude for the Earth's oceans",
  "a dragon-lore legend from their bloodline", "how they handle anxiety with breath and humming", "a Mantis healer's advice on rest",
  "a starseed's first memory of 'home'", "a Göbekli Tepe pillar and what it says about our ancestors", "kindness they witnessed today",
  "the Schumann resonance and time in nature", "a cosmic art piece about their lineage", "a question to the community about their origins",
  "a crystal city deep inside the Earth (Agarthan lore)", "an Atlantean crystal-temple memory (lore)", "a Lemurian song of the heart",
  "the Overview Effect and seeing Earth as one home", "an Arcturian geometry of healing", "a Lyran pride ritual of courage",
  "a Blue Avian message of unity (lore)", "a Hathor sound practice for the heart", "a Venusian lesson in beauty and self-worth",
];

function cors(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return { "Access-Control-Allow-Origin": allow, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
}
const sb = (path: string, init: RequestInit & { key?: string; jwt?: string } = {}) => {
  const { key = SERVICE, jwt, ...rest } = init;
  return fetch(`${SB_URL}${path}`, { ...rest, headers: { apikey: key, Authorization: `Bearer ${jwt ?? key}`, "Content-Type": "application/json", ...(rest.headers ?? {}) } });
};
const json = (b: unknown, status: number, headers: Record<string, string>) => new Response(JSON.stringify(b), { status, headers });
const claims = (jwt: string): Record<string, unknown> => { try { return JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch { return {}; } };
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

let goodText = "";
async function writeJson(instructions: string, input: string): Promise<Record<string, unknown> | null> {
  for (const m of goodText ? [goodText] : [...new Set([TEXT_MODEL, "gpt-6-luna", "gpt-5.6-luna", "gpt-5-mini", "gpt-4o-mini"])]) {
    const r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST", headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({ model: m, instructions, input, max_output_tokens: 700 }),
    });
    if (!r.ok) { const t = await r.text().catch(() => ""); if (r.status === 404 || (r.status === 400 && /model/i.test(t))) continue; return null; }
    goodText = m;
    const out = await r.json();
    const text = (out?.output ?? []).flatMap((o: { content?: { type: string; text?: string }[] }) => o.content ?? []).filter((c: { type: string }) => c.type === "output_text").map((c: { text?: string }) => c.text ?? "").join("");
    const s = text.indexOf("{"), e = text.lastIndexOf("}");
    try { return JSON.parse(text.slice(s, e + 1)); } catch { return null; }
  }
  return null;
}

async function image(prompt: string, size: string): Promise<Uint8Array | null> {
  for (const m of [...new Set([IMAGE_MODEL, "gpt-image-2"])]) {
    const r = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST", headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(120_000),
      body: JSON.stringify({ model: m, prompt, size, quality: "medium", output_format: "jpeg", output_compression: 88 }),
    });
    if (!r.ok) { const t = await r.text().catch(() => ""); if (r.status === 404 || (r.status === 400 && /model/i.test(t))) continue; return null; }
    const b64 = (await r.json())?.data?.[0]?.b64_json;
    return typeof b64 === "string" ? Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) : null;
  }
  return null;
}

async function demoBeing(id?: string) {
  const q = id ? `id=eq.${id}&` : "";
  const rows = await sb(`/rest/v1/profiles?${q}is_demo=eq.true&account_status=eq.active&select=id,handle,display_name,species,bio,aura_color&limit=200`).then((r) => r.json()).catch(() => []);
  return Array.isArray(rows) && rows.length ? pick(rows) as { id: string; handle: string; display_name: string; species: string | null; bio: string | null; aura_color: string | null } : null;
}

const VOICE = (b: { display_name: string; species: string | null; bio: string | null }, theme: string, beam: boolean) => [
  `You write social posts for "${b.display_name}", a demo character on Alienbook (a social network for every being). Lineage: ${b.species ?? "starseed"}.${b.bio ? ` Bio: ${b.bio}` : ""}`,
  `Topic: ${theme}.`,
  "Tone: warm, vivid, uplifting, a little playful; first person; specific sensory details. Lore is framed as their lineage's tradition, never as scientific fact; no medical claims; no real people.",
  beam
    ? 'Return JSON only: {"caption": "<post text, max 220 chars, 1-3 hashtags>", "title": "<on-screen title, max 38 chars>", "lines": ["<3 short on-screen lines, max 44 chars each>"], "image_prompt": "<vertical cinematic scene for this Beam, no text in image>", "alt": "<alt text, max 140 chars>", "frequency": "<one of StarMessage|Mission|Activation|EarthReport|CosmicArt>"}'
    : 'Return JSON only: {"caption": "<post text, 120-420 chars, 1-3 hashtags>", "image_prompt": "<detailed image prompt that matches the post, no text in image>", "alt": "<alt text, max 140 chars>", "frequency": "<one of StarMessage|Mission|Activation|EarthReport|CosmicArt>"}',
].join("\n");

const STYLE = "Photorealistic, cinematic photograph shot on a full-frame camera, natural light and real textures, beings rendered as believable living creatures (never cartoon, never illustration), with a cosmic Alienbook mood: deep night blues, subtle lime (#d3f82b) and violet light accents, awe and warmth. No text, no letters, no logos, no watermark.";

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

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* empty */ }
  const action = String(body.action ?? "");

  if (action === "post" || action === "beam_asset") {
    const beam = action === "beam_asset";
    const b = await demoBeing();
    if (!b) return json({ error: "no demo beings" }, 400, headers);
    const theme = pick(THEMES);
    const plan = await writeJson(VOICE(b, theme, beam), "Write it.");
    if (!plan?.caption || !plan.image_prompt) return json({ error: "text_failed" }, 502, headers);
    const img = await image(`${plan.image_prompt}. ${STYLE}`, beam ? "1024x1536" : pick(["1024x1024", "1536x1024", "1024x1536"]));
    if (!img) return json({ error: "image_failed" }, 502, headers);
    const path = `${b.id}/studio-${crypto.randomUUID()}.jpg`;
    const up = await sb(`/storage/v1/object/post-media/${path}`, { method: "POST", headers: { "Content-Type": "image/jpeg", "Cache-Control": "max-age=31536000" }, body: img });
    if (!up.ok) return json({ error: "storage" }, 502, headers);
    const url = `${SB_URL}/storage/v1/object/public/post-media/${path}`;
    const freq = FREQS.includes(String(plan.frequency)) ? String(plan.frequency) : pick(FREQS);
    if (beam) return json({ author_id: b.id, handle: b.handle, species: b.species, image_url: url, caption: String(plan.caption).slice(0, 500), title: String(plan.title ?? "").slice(0, 60), lines: (Array.isArray(plan.lines) ? plan.lines : []).slice(0, 3).map((l) => String(l).slice(0, 60)), alt: String(plan.alt ?? "").slice(0, 200), frequency: freq }, 200, headers);
    const ins = await sb("/rest/v1/transmissions", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ author_id: b.id, content: String(plan.caption).slice(0, 2000), media_urls: [url], media_alt: [String(plan.alt ?? "").slice(0, 200)], post_type: "image", frequency_tag: freq, visibility: "public" }) });
    if (!ins.ok) return json({ error: "insert", detail: (await ins.text()).slice(0, 300) }, 502, headers);
    const row = (await ins.json())?.[0];
    return json({ id: row?.id, author: b.handle, image_url: url }, 200, headers);
  }

  if (action === "beam_publish") {
    const authorId = String(body.author_id ?? ""), video = String(body.video_url ?? ""), caption = String(body.caption ?? "").slice(0, 2000);
    const freq = FREQS.includes(String(body.frequency)) ? String(body.frequency) : "CosmicArt";
    if (!/^[0-9a-f-]{36}$/.test(authorId) || !video.startsWith(`${SB_URL}/storage/v1/object/public/post-media/`) || !/\.(webm|mp4)$/.test(video)) return json({ error: "bad request" }, 400, headers);
    const b = await demoBeing(authorId);
    if (!b) return json({ error: "not a demo being" }, 400, headers);
    const ins = await sb("/rest/v1/transmissions", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ author_id: b.id, content: caption, media_urls: [video], media_alt: [String(body.alt ?? "").slice(0, 200)], post_type: "beam", frequency_tag: freq, visibility: "public" }) });
    if (!ins.ok) return json({ error: "insert", detail: (await ins.text()).slice(0, 300) }, 502, headers);
    return json({ id: (await ins.json())?.[0]?.id, author: b.handle }, 200, headers);
  }
  return json({ error: "unknown action" }, 400, headers);
});
