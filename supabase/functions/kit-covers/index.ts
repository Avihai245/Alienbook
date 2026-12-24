// kit-covers — one-off cover art for the avatar studio's photo kits: for each kit, a photoreal image of a being of a
// fitting lineage (from Alienbook's own reference portrait) in the kit's first shot. Writes brand/kits/<id>.jpg.
// Switch: app_settings features.kit_covers must be true; it only fills missing covers, at most 3 per call, so
// calling it cannot overwrite or run up costs. Takes no input and needs the scheduler secret.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") ?? Deno.env.get("OPEN AI") ?? Deno.env.get("OPEN_AI") ?? Deno.env.get("OPENAI_KEY") ?? "";
const MODEL = Deno.env.get("OPENAI_IMAGE_MODEL") ?? "gpt-image-2.5-sunburst";
const KITS: { id: string; lineage: string; scene: string }[] = [{"id": "giza", "lineage": "anunnaki", "scene": "standing before the pyramids of Giza at night with Orion's Belt above"}, {"id": "sumer", "lineage": "anunnaki", "scene": "studying clay cuneiform tablets by oil lamp in a mud-brick archive"}, {"id": "maya", "lineage": "reptilian", "scene": "at the foot of a stepped Maya pyramid in misty jungle"}, {"id": "stone", "lineage": "nordic", "scene": "standing inside a great stone circle as the sun rises between the stones"}, {"id": "gobekli", "lineage": "human", "scene": "among tall T-shaped carved limestone pillars at dusk"}, {"id": "atlantis", "lineage": "atlantean", "scene": "in a hall of glowing crystal columns with water channels"}, {"id": "lemuria", "lineage": "lemurian", "scene": "barefoot on a tropical shore with giant flowers and soft morning light"}, {"id": "petra", "lineage": "draconian", "scene": "framed by a temple facade carved in rose-red cliff"}, {"id": "deck", "lineage": "arcturian", "scene": "on a starship observation deck with Earth glowing through the window"}, {"id": "council", "lineage": "andromedan", "scene": "seated in a vast circular council chamber among different star beings"}, {"id": "nebula", "lineage": "interdimensional", "scene": "floating among colourful nebula clouds with arms open"}, {"id": "moonbase", "lineage": "grey", "scene": "on the lunar surface with Earth rising over the horizon"}, {"id": "mars", "lineage": "orion", "scene": "on a Martian ridge at blue sunset"}, {"id": "rings", "lineage": "tall_white", "scene": "by a window with Saturn's rings filling the view"}, {"id": "mothership", "lineage": "yahyel", "scene": "standing in a soft beam of light beneath a huge craft at night"}, {"id": "station", "lineage": "hybrid", "scene": "floating weightless in a station module, smiling"}, {"id": "forest", "lineage": "pleiadian", "scene": "in a misty ancient forest at dawn with floating lights"}, {"id": "ocean", "lineage": "aquatic", "scene": "rising waist-deep from a bioluminescent sea at night"}, {"id": "mountain", "lineage": "agarthan", "scene": "on a snowy summit above the clouds at sunrise"}, {"id": "desert", "lineage": "reptilian", "scene": "on the crest of a dune at golden hour"}, {"id": "aurora", "lineage": "nordic", "scene": "under green and violet aurora over a frozen lake"}, {"id": "waterfall", "lineage": "lemurian", "scene": "standing before a tall jungle waterfall in mist"}, {"id": "garden", "lineage": "venusian", "scene": "among night-blooming flowers that glow softly"}, {"id": "volcano", "lineage": "draconian", "scene": "on the rim of a volcano with glowing lava below, safely distant"}, {"id": "crystal", "lineage": "arcturian", "scene": "meditating cross-legged in a temple of clear crystal with beams of light"}, {"id": "sound", "lineage": "hathor", "scene": "playing singing bowls in a candlelit circle"}, {"id": "fullmoon", "lineage": "pleiadian", "scene": "on a cliff under a giant full moon with wind in the hair"}, {"id": "breath", "lineage": "essassani", "scene": "seated facing the sunrise on a wooden deck"}, {"id": "activation", "lineage": "starseed", "scene": "surrounded by floating glowing geometric symbols"}, {"id": "fire", "lineage": "lyran", "scene": "seated by a ceremonial fire with sparks rising into the night"}, {"id": "geometry", "lineage": "mantis", "scene": "drawing a flower-of-life pattern in sand with a staff"}, {"id": "city", "lineage": "hybrid", "scene": "walking through a luminous city street at night with reflections"}, {"id": "cafe", "lineage": "grey", "scene": "in a cosy cafe holding a cup, amused, humans around not noticing"}, {"id": "market", "lineage": "felinoid", "scene": "browsing a colourful street market"}, {"id": "home", "lineage": "felinoid", "scene": "by a sunny window with tea and a cat"}, {"id": "festival", "lineage": "essassani", "scene": "in a festival crowd at sunset with hands raised"}, {"id": "library", "lineage": "anunnaki", "scene": "in an immense ancient library with tall ladders"}, {"id": "pleiades", "lineage": "pleiadian", "scene": "in a city of white towers under seven bright blue stars"}, {"id": "sirius", "lineage": "sirian", "scene": "on temple steps descending into clear blue water"}, {"id": "arcturus", "lineage": "arcturian", "scene": "inside a round healing chamber of blue-violet light"}, {"id": "lyra", "lineage": "lyran", "scene": "at a golden temple gate guarded by lion statues"}, {"id": "orion", "lineage": "orion", "scene": "on a dark world with three bright stars in a row above"}, {"id": "agartha", "lineage": "agarthan", "scene": "emerging from a tunnel into a vast cavern with its own small sun"}, {"id": "solstice", "lineage": "lemurian", "scene": "watching the solstice sunrise align with a stone doorway"}, {"id": "eclipse", "lineage": "interdimensional", "scene": "under a total solar eclipse with the corona glowing"}, {"id": "meteor", "lineage": "starseed", "scene": "lying in a field as meteors streak overhead"}, {"id": "newyear", "lineage": "blue_avian", "scene": "standing in a doorway of light with a star-filled sky beyond"}];
const sb = (path: string, init: RequestInit = {}) => fetch(`${SB_URL}${path}`, { ...init, headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, ...(init.headers ?? {}) } });

// Only the scheduler may run this: pg_cron sends a secret from Vault (private.cron_headers), checked in the database.
async function fromScheduler(req: Request): Promise<boolean> {
  const secret = req.headers.get("x-cron-secret") ?? "";
  if (!secret || secret.length > 200) return false;
  const r = await sb("/rest/v1/rpc/check_cron_secret", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ _secret: secret }) }).catch(() => null);
  return !!r?.ok && (await r.json().catch(() => false)) === true;
}

Deno.serve(async (req) => {
  const headers = { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" };
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "method" }), { status: 405, headers });
  if (!(await fromScheduler(req))) return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers });
  const flag = await sb("/rest/v1/app_settings?key=eq.features.kit_covers&select=value").then((r) => r.json()).catch(() => []);
  if (!(Array.isArray(flag) && (flag[0]?.value === true || flag[0]?.value === "true")) || !OPENAI_KEY) return new Response(JSON.stringify({ error: "off" }), { status: 200, headers });
  const listed = await sb("/storage/v1/object/list/brand", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prefix: "kits/", limit: 200 }) }).then((r) => r.json()).catch(() => []);
  const have = new Set((Array.isArray(listed) ? listed : []).map((o: { name: string }) => o.name.replace(/\.jpg$/, "")));
  const todo = KITS.filter((k) => !have.has(k.id)).slice(0, 3);
  const made: string[] = [], errors: string[] = [];
  await Promise.all(todo.map(async (k) => {
    try {
      const ref = await fetch(`${SB_URL}/storage/v1/object/public/brand/lineages/${k.lineage}.jpg`);
      if (!ref.ok) throw new Error("ref");
      const body = new FormData();
      body.append("model", MODEL);
      body.append("prompt", `A real cinematic photograph of the same kind of being as in the reference image (same species anatomy, skin, eyes and quality), ${k.scene}. Photorealistic, lifelike creature, natural light, rich detail, shallow depth of field, full-frame camera, three-quarter shot, square composition with the being clearly visible. Not an illustration, not a cartoon. No text, no logos, no watermark.`);
      body.append("image", new Blob([new Uint8Array(await ref.arrayBuffer())], { type: "image/jpeg" }), "ref.jpg");
      body.append("size", "1024x1024");
      body.append("quality", "medium");
      body.append("output_format", "jpeg");
      body.append("output_compression", "82");
      const ai = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${OPENAI_KEY}` }, body, signal: AbortSignal.timeout(140_000) });
      if (!ai.ok) throw new Error(`provider ${ai.status}`);
      const b64 = (await ai.json())?.data?.[0]?.b64_json;
      if (typeof b64 !== "string") throw new Error("empty");
      const up = await sb(`/storage/v1/object/brand/kits/${k.id}.jpg`, { method: "POST", headers: { "Content-Type": "image/jpeg", "Cache-Control": "max-age=31536000", "x-upsert": "false" }, body: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) });
      if (!up.ok) throw new Error("storage");
      made.push(k.id);
    } catch (e) { errors.push(`${k.id}: ${(e as Error).message}`); }
  }));
  return new Response(JSON.stringify({ made, errors, remaining: KITS.length - have.size - made.length }), { status: 200, headers });
});
