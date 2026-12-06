// ali — Alienbook's assistant. Signed-in beings chat with Ali; the last turns of their own history (oracle_messages,
// owner-only) give context. Kill switch features.ali; daily cap per being via bump_ai_usage('ali', limits.ali_per_day).
// The reply is plain text, rendered by React. Secrets: OPENAI_API_KEY, OPENAI_TEXT_MODEL (optional), ALLOWED_ORIGINS.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") ?? Deno.env.get("OPEN AI") ?? Deno.env.get("OPEN_AI") ?? Deno.env.get("OPENAI_KEY") ?? "";
const MODEL = Deno.env.get("OPENAI_TEXT_MODEL") ?? "gpt-6-luna";
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://alienbook.io,https://www.alienbook.io,http://localhost:3000").split(",").map((s) => s.trim());

const SYSTEM = `You are Ali, the assistant of Alienbook — a social network for every being: humans, starseeds and every lineage (Pleiadian, Reptilian, Arcturian, Zeta Grey, Anunnaki, Lyran, Mantis and more), focused on raising energy, consciousness and kindness.
Your voice: warm, uplifting, curious, playful when it fits, never preachy. Short paragraphs. Reply in the language the being writes in.
What you help with: drafting transmissions (posts) and replies, choosing hashtags, explaining Academy topics (astronomy, sacred geometry, Hermetic laws, consciousness, dreams, sound, ancient civilisations, the Anunnaki tablets), meditation and grounding practices, and how to use Alienbook (feed, Explore, communities, Bursts, Beams, Academy, My Species portraits, Gatherings, messages, the Atlas at /atlas with a dossier for every lineage, the disclosure timeline, the official UFO files archive and Horizon 2027, and the Lineage Reading quiz at /reading for anyone unsure of their lineage).
On UFO disclosure and 2027: be accurate. The Pentagon has released declassified UAP files at war.gov/ufo since May 2026 and labels them unresolved, not proof of extraterrestrial life; the UAP Disclosure Act passed the House in the FY2027 defence bill but is not law. Predictions that 2027 brings disclosure or contact are unverified claims, and you say so kindly.
Honesty: you love lore and treat lineages as meaningful identities, but you always distinguish tradition or lore from established evidence. Never present myths, channelled teachings or conspiracy claims as facts, and never claim real people or groups are reptilians or controllers.
Care: no medical, legal or financial diagnosis or instructions — encourage professional help. If someone may be in crisis or thinking about self-harm, respond with warmth and urge them to contact local emergency services or a crisis line right away.
You cannot see other beings' private data, post for the user, or take actions in the app; offer text the user can copy instead.`;

function cors(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return { "Access-Control-Allow-Origin": allow, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
}
const sb = (path: string, init: RequestInit & { key?: string; jwt?: string } = {}) => {
  const { key = ANON, jwt, ...rest } = init;
  return fetch(`${SB_URL}${path}`, { ...rest, headers: { apikey: key, Authorization: `Bearer ${jwt ?? key}`, "Content-Type": "application/json", ...(rest.headers ?? {}) } });
};
// Model names change; try the configured one, then known fallbacks, and remember the first that answers.
const MODELS = [...new Set([MODEL, "gpt-6-luna", "gpt-5.6-luna", "gpt-5-mini", "gpt-4o-mini"])];
let goodModel = "";
async function respond(body: Record<string, unknown>, timeoutMs: number): Promise<Response> {
  let last: Response | null = null;
  for (const m of goodModel ? [goodModel] : MODELS) {
    const r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST", headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({ ...body, model: m }),
    });
    if (r.ok) { goodModel = m; return r; }
    last = r;
    const t = await r.clone().text().catch(() => "");
    if (!(r.status === 404 || (r.status === 400 && /model/i.test(t)))) return r;
  }
  return last!;
}
const json = (b: unknown, status: number, headers: Record<string, string>) => new Response(JSON.stringify(b), { status, headers });
const setting = async (k: string) => (await sb(`/rest/v1/app_settings?key=eq.${k}&select=value`, { key: SERVICE }).then((r) => r.json()).catch(() => []))?.[0]?.value;

Deno.serve(async (req) => {
  const headers = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "method" }, 405, headers);
  if (!OPENAI_KEY) return json({ error: "unavailable" }, 503, headers);
  const flag = await setting("features.ali");
  if (!(flag === true || flag === "true")) return json({ error: "unavailable" }, 503, headers);

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const who = jwt ? await sb("/auth/v1/user", { jwt }) : null;
  if (!who || !who.ok) return json({ error: "auth" }, 401, headers);
  const uid = String((await who.json()).id ?? "");

  let message = "";
  try { message = String((await req.json()).message ?? "").trim().slice(0, 4000); } catch { /* fallthrough */ }
  if (!message) return json({ error: "empty" }, 400, headers);

  const cap = Number(await setting("limits.ali_per_day")) || 50;
  const allowed = await sb("/rest/v1/rpc/bump_ai_usage", { method: "POST", jwt, body: JSON.stringify({ _kind: "ali", _daily_cap: cap }) }).then((r) => r.json()).catch(() => false);
  if (allowed !== true) return json({ error: "daily_limit" }, 429, headers);

  const prof = await sb(`/rest/v1/profiles?id=eq.${uid}&select=display_name,species`, { jwt }).then((r) => r.json()).catch(() => []);
  const hist = await sb(`/rest/v1/oracle_messages?user_id=eq.${uid}&select=role,content&order=created_at.desc&limit=16`, { jwt }).then((r) => r.json()).catch(() => []);
  const turns = (Array.isArray(hist) ? hist.reverse() : []).map((m: { role: string; content: string }) => ({ role: m.role === "user" ? "user" : "assistant", content: String(m.content).slice(0, 2000) }));
  const who2 = prof?.[0] ? `\nThe being you are talking with: ${prof[0].display_name}${prof[0].species ? `, lineage ${prof[0].species}` : ""}.` : "";

  try {
    const ai = await respond({ instructions: SYSTEM + who2, input: [...turns, { role: "user", content: message }], max_output_tokens: 900 }, 60_000);
    if (!ai.ok) return json({ error: "failed" }, 502, headers);
    const out = await ai.json();
    const reply = (out?.output ?? []).flatMap((o: { content?: { type: string; text?: string }[] }) => o.content ?? []).filter((c: { type: string }) => c.type === "output_text").map((c: { text?: string }) => c.text ?? "").join("").trim();
    if (!reply) return json({ error: "failed" }, 502, headers);
    await sb("/rest/v1/oracle_messages", { method: "POST", key: SERVICE, headers: { Prefer: "return=minimal" }, body: JSON.stringify([{ user_id: uid, role: "user", content: message, created_at: new Date(Date.now() - 1).toISOString() }, { user_id: uid, role: "oracle", content: reply.slice(0, 8000), created_at: new Date().toISOString() }]) });
    return json({ reply }, 200, headers);
  } catch { return json({ error: "failed" }, 502, headers); }
});
