// narrate: records a text with an ElevenLabs studio voice, once, for everyone.
//   POST {ref}                    a member pressed Listen on a brief ("wire:<id>", "timeline:<id>", ...). The text comes from
//                                 public.briefs, never from the caller, and a daily budget applies.
//   POST {key, title, lede?, body, question?}   staff record a lesson or a document that ships with the site.
// Answers {status}: ready · making (202, someone else is on it) · limit (429) · wait (503) · no_credits (402).
// The MP3 goes to the public academy-audio bucket and its row to public.lesson_audio, with the second at which each part
// starts, so the page can mark the part being read. A text is recorded again only when it changed (or, for staff, when
// the voice changed).
// Secrets: ELEVENLABS_API_KEY (required), ELEVENLABS_VOICE_ID, ELEVENLABS_MODEL, ELEVENLABS_BASE_URL, ALLOWED_ORIGINS.
import { fingerprint, parts, perform, startTimes, type Piece } from "./script.ts";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const XI_KEY = Deno.env.get("ELEVENLABS_API_KEY") ?? "";
const XI = Deno.env.get("ELEVENLABS_BASE_URL") || "https://api.elevenlabs.io/v1";
const VOICE = Deno.env.get("ELEVENLABS_VOICE_ID") || "oJUpLOe3yEYTEIjO6ddh"; // "Leo Ashcraft, Late-Night Radio Host"
// Best first. A model the account cannot use is skipped.
const MODELS = [...new Set([Deno.env.get("ELEVENLABS_MODEL"), "eleven_v4", "eleven_v3", "eleven_multilingual_v2"].filter(Boolean) as string[])];
const PUBLIC_URL = Deno.env.get("SUPABASE_PUBLIC_URL") || SB_URL;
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
// Same rule as the admin console: an admin role, MFA, and only authenticators another admin approved (admin_session()).
async function isAdmin(jwt: string): Promise<boolean> {
  const r = await sb("/rest/v1/rpc/admin_session", { key: ANON, jwt, method: "POST", body: "{}" }).catch(() => null);
  const s = r?.ok ? await r.json().catch(() => null) : null;
  return s?.mfa_ok === true && Array.isArray(s.roles) && s.roles.some((x: string) => x === "super_admin" || x === "admin");
}

type Sound = { audio: Uint8Array<ArrayBuffer>; starts: number[]; duration: number };
/** 128 kbit/s MP3: 16,000 bytes a second. Used when the service sends no character times. */
const lengthOf = (a: Uint8Array) => a.length / 16000;
async function speak(ps: ReturnType<typeof parts>): Promise<Sound | "no_credits" | null> {
  for (const model_id of MODELS) {
    const tagged = /_v[34]/.test(model_id), { text, offsets } = perform(ps, tagged);
    if (model_id === "eleven_v3" && text.length > 5000) continue;
    const r = await fetch(`${XI}/text-to-speech/${VOICE}/with-timestamps?output_format=mp3_44100_128`, {
      method: "POST", headers: { "xi-api-key": XI_KEY, "Content-Type": "application/json" }, signal: AbortSignal.timeout(130_000),
      body: JSON.stringify({ text, model_id, voice_settings: tagged ? { stability: 0.5, similarity_boost: 0.75 } : { stability: 0.5, similarity_boost: 0.8, style: 0.2, use_speaker_boost: true } }),
    });
    if (!r.ok) {
      const why = (await r.text().catch(() => "")).slice(0, 300);
      console.error("narrate", model_id, r.status, why);
      if (/quota_exceeded|insufficient|credits/i.test(why) || r.status === 402) return "no_credits";
      if (r.status === 401 || r.status === 429 || r.status >= 500) return null;
      continue; // this model does not take the request: try the next one
    }
    const out = await r.json();
    const audio = Uint8Array.from(atob(String(out.audio_base64 ?? "")), (c) => c.charCodeAt(0));
    if (!audio.length) return null;
    const ends: number[] = out.alignment?.character_end_times_seconds ?? [];
    const duration = +Math.max(1, ends[ends.length - 1] ?? lengthOf(audio)).toFixed(2);
    return { audio, duration, starts: startTimes(offsets, text.length, out.alignment?.character_start_times_seconds, duration) };
  }
  return null;
}

const rpc = async (fn: string, args: unknown) => {
  const r = await sb(`/rest/v1/rpc/${fn}`, { method: "POST", body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  return r.status === 204 ? null : await r.json().catch(() => null);
};

async function make(key: string, piece: Piece, uid: string | null): Promise<string> {
  const ps = parts(piece), chars = perform(ps, true).text.length;
  if (ps.length < 2 || chars > 12000) return "bad request";
  const _hash = await fingerprint(ps), who = { _key: key, _hash, _voice: VOICE };
  const say = String(await rpc("narration_claim", { ...who, _chars: chars, _uid: uid }));
  if (say !== "make") return say;
  let kept = false;
  try {
    const sound = await speak(ps);
    if (sound === "no_credits") return sound;
    if (!sound) return "failed";
    const path = `${key.replace(/[^a-zA-Z0-9_-]/g, "-")}-${_hash.slice(0, 12)}-${Date.now().toString(36)}.mp3`;
    const up = await sb(`/storage/v1/object/academy-audio/${path}`, { method: "POST", headers: { "Content-Type": "audio/mpeg", "Cache-Control": "max-age=31536000" }, body: sound.audio });
    if (!up.ok) return "failed";
    await rpc("narration_finish", { ...who, _audio: `${PUBLIC_URL}/storage/v1/object/public/academy-audio/${path}`, _starts: sound.starts, _duration: sound.duration });
    kept = true;
    return "ready";
  } finally {
    if (!kept) await rpc("narration_finish", who).catch(() => undefined);
  }
}

const CODE: Record<string, number> = { ready: 200, making: 202, limit: 429, wait: 503, no_credits: 402, failed: 502, "bad request": 400 };
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

Deno.serve(async (req) => {
  const headers = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "method" }, 405, headers);
  if (!XI_KEY) return json({ error: "unavailable" }, 503, headers);

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const who = jwt ? await sb("/auth/v1/user", { key: ANON, jwt }) : null;
  const uid = who?.ok ? String((await who.json().catch(() => ({}))).id ?? "") : "";
  if (!uid) return json({ error: "auth" }, 401, headers);
  const b = await req.json().catch(() => ({})) as Record<string, unknown>;

  let key = "", piece: Piece, member: string | null = null;
  if (b.ref !== undefined) {
    key = str(b.ref, 200); member = uid;
    if (!/^(wire|archive|timeline|lesson):[a-zA-Z0-9:._-]{1,180}$/.test(key)) return json({ error: "bad request" }, 400, headers);
    const rows = await sb(`/rest/v1/briefs?ref=eq.${encodeURIComponent(key)}&status=eq.done&select=kind,title,summary,body,question`).then((r) => r.json()).catch(() => []);
    const f = Array.isArray(rows) ? rows[0] : null;
    if (!f?.body) return json({ error: "not found" }, 404, headers);
    // A lesson page shows neither the summary nor the question of its brief, so the voice leaves them out too.
    piece = f.kind === "lesson" ? { title: f.title, body: f.body } : { title: f.title, lede: f.summary, body: f.body, question: f.question };
  } else {
    if (!(await isAdmin(jwt))) return json({ error: "forbidden" }, 403, headers);
    key = str(b.key, 200);
    if (!/^([a-z0-9]{2,12}|reading:[a-z0-9-]{1,80})$/.test(key)) return json({ error: "bad request" }, 400, headers);
    piece = { title: str(b.title, 300), lede: str(b.lede, 2000) || null, body: str(b.body, 12000), question: str(b.question, 500) || null };
  }
  // The recording goes on when the listener leaves: it is paid for, and the next one gets it at once.
  const work = make(key, piece, member).catch((e) => { console.error("narrate", String(e)); return "failed"; });
  (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(work);
  const status = await work;
  return json({ key, status }, CODE[status] ?? 502, headers);
});
