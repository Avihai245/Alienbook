// narrate — renders one Academy lesson with an ElevenLabs studio voice (admins only, run once per lesson from
// Admin → Automation). Uses the with-timestamps endpoint so the reader can highlight the paragraph being read:
// each paragraph's start time is taken from the character alignment. The MP3 goes to the public academy-audio
// bucket and its metadata to public.lesson_audio. A lesson is re-rendered only when its text changed.
// Secrets: ELEVENLABS_API_KEY (required), ELEVENLABS_VOICE_ID (optional), ELEVENLABS_MODEL (optional), ALLOWED_ORIGINS.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const XI_KEY = Deno.env.get("ELEVENLABS_API_KEY") ?? "";
const VOICE = Deno.env.get("ELEVENLABS_VOICE_ID") ?? "UrHwYe995WqRWGlA4spv"; // "Simone – Calm, Warm Narrator"
const MODEL = Deno.env.get("ELEVENLABS_MODEL") ?? "eleven_multilingual_v2";
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://alienbook.io,https://www.alienbook.io,http://localhost:3000").split(",").map((s) => s.trim());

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
async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** What the voice reads for one block: headings without their marker, emphasis without asterisks. */
const spoken = (p: string) => p.replace(/^## /, "").replace(/\*([^*]+)\*/g, "$1").trim();

Deno.serve(async (req) => {
  const headers = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "method" }, 405, headers);
  if (!XI_KEY) return json({ error: "unavailable" }, 503, headers);

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const who = jwt ? await sb("/auth/v1/user", { key: ANON, jwt }) : null;
  if (!who || !who.ok) return json({ error: "auth" }, 401, headers);
  const uid = String((await who.json()).id ?? "");
  const roles = await sb(`/rest/v1/user_roles?user_id=eq.${uid}&select=role`).then((r) => r.json()).catch(() => []);
  const isAdmin = Array.isArray(roles) && roles.some((r: { role: string }) => r.role === "super_admin" || r.role === "admin");
  const mfa = await sb("/rest/v1/app_settings?key=eq.security.require_staff_mfa&select=value").then((r) => r.json()).catch(() => []);
  const needAal2 = !Array.isArray(mfa) || !mfa.length || mfa[0].value === true || mfa[0].value === "true";
  if (!isAdmin || (needAal2 && claims(jwt).aal !== "aal2")) return json({ error: "forbidden" }, 403, headers);

  let key = "", paras: string[] = [];
  try { const b = await req.json(); key = String(b.lesson_key ?? ""); paras = Array.isArray(b.paragraphs) ? b.paragraphs.map(String) : []; } catch { /* fallthrough */ }
  if (!/^[a-z0-9]{2,12}$/.test(key) || !paras.length || paras.length > 80) return json({ error: "bad request" }, 400, headers);
  const blocks = paras.map(spoken);
  const text = blocks.join("\n\n");
  if (text.length > 9000) return json({ error: "too long" }, 400, headers);
  const hash = await sha256(`${VOICE}|${MODEL}|${text}`);
  const existing = await sb(`/rest/v1/lesson_audio?lesson_key=eq.${key}&select=text_hash`).then((r) => r.json()).catch(() => []);
  if (Array.isArray(existing) && existing[0]?.text_hash === hash) return json({ lesson_key: key, skipped: true }, 200, headers);

  const xi = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}/with-timestamps?output_format=mp3_44100_128`, {
    method: "POST", headers: { "xi-api-key": XI_KEY, "Content-Type": "application/json" }, signal: AbortSignal.timeout(140_000),
    body: JSON.stringify({ text, model_id: MODEL, voice_settings: { stability: 0.55, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true } }),
  });
  if (!xi.ok) return json({ error: "provider", status: xi.status, detail: (await xi.text().catch(() => "")).slice(0, 300) }, 502, headers);
  const out = await xi.json();
  const audio = Uint8Array.from(atob(String(out.audio_base64 ?? "")), (c) => c.charCodeAt(0));
  const starts: number[] = out.alignment?.character_start_times_seconds ?? [];
  const ends: number[] = out.alignment?.character_end_times_seconds ?? [];
  if (!audio.length || !starts.length) return json({ error: "empty" }, 502, headers);

  // Paragraph i starts at the character offset where its text begins in the joined string.
  const paraStarts: number[] = [];
  let offset = 0;
  for (const b of blocks) { paraStarts.push(+(starts[Math.min(offset, starts.length - 1)] ?? 0).toFixed(2)); offset += b.length + 2; }
  const duration = +(ends[ends.length - 1] ?? starts[starts.length - 1] ?? 1).toFixed(2);

  const path = `${key}-${hash.slice(0, 12)}.mp3`;
  const up = await sb(`/storage/v1/object/academy-audio/${path}`, { method: "POST", headers: { "Content-Type": "audio/mpeg", "Cache-Control": "max-age=31536000", "x-upsert": "true" }, body: audio });
  if (!up.ok) return json({ error: "storage" }, 502, headers);
  const url = `${SB_URL}/storage/v1/object/public/academy-audio/${path}`;
  const row = { lesson_key: key, text_hash: hash, audio_url: url, para_starts: paraStarts, duration_s: Math.max(duration, 1), voice_id: VOICE, created_at: new Date().toISOString() };
  const ins = await sb("/rest/v1/lesson_audio", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(row) });
  if (!ins.ok) return json({ error: "db" }, 502, headers);
  return json({ lesson_key: key, url, duration_s: row.duration_s }, 200, headers);
});
