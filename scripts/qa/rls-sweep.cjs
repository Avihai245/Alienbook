#!/usr/bin/env node
// Data-isolation sweep: Postgres RLS + grants of every exposed table and RPC (LOCAL STACK ONLY).
//   node scripts/qa/rls-sweep.cjs        (needs the local Supabase stack: API :54321, DB :54322)
// Generic and self-cleaning. Creates throwaway beings (handle prefix "rls"), seeds private state through the real
// RPCs (psql only where no RPC exists), then probes the real REST API with the anon key + real GoTrue JWTs:
//   1. catalog     RLS on every table, permissive write policies, write grants, SECURITY DEFINER search_path,
//                  EXECUTE on admin_* / private.*, views (security_invoker), storage write policies, sensitive columns
//   2. reads       GET every table as every persona; each row that concerns a persona is checked against an explicit
//                  per-table allow-list (RULES); every 2xx body is scanned for secret tokens / private ids
//   3. columns     every column a role is not granted must be refused
//   4. visibility  a followers-only post (and protected / private-community / DM / ticket data) through every path
//   5. RPCs        every admin_* as anon / being / staff without MFA; every read RPC as every persona with other
//                  personas' ids; risky volatile RPCs with explicit "state unchanged" checks
//   6. writes      forged inserts, cross-persona PATCH/DELETE, protected columns of own rows, RPC-only tables
// Output: summary on stdout + JSON in $E2E_OUT (default: <tmpdir>/alienbook-rls-sweep). Exit 1 on any LEAK or
// unexpected write. Everything created is removed in `finally`.
// Never point this at production: probes never use a service-role key, psql is used for fixtures/catalog/cleanup only.
"use strict";
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "../..");
const API = process.env.E2E_SUPABASE_URL || "http://127.0.0.1:54321";
const PG = { host: "127.0.0.1", port: process.env.RLS_PG_PORT || "54322" };
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(API)) throw new Error("refusing: the RLS sweep runs against the local stack only");
if (/ubkpgylpykejjeserkev/.test(API + (process.env.DATABASE_URL || ""))) throw new Error("refusing: production project");
const ANON = process.env.E2E_SUPABASE_ANON_KEY || (() => {
  const line = fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").split("\n").find((l) => l.startsWith("NEXT_PUBLIC_SUPABASE_ANON_KEY="));
  if (!line) throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY missing in .env.local");
  return line.slice(line.indexOf("=") + 1).trim();
})();
const OUT = process.env.E2E_OUT || path.join(os.tmpdir(), "alienbook-rls-sweep");
fs.mkdirSync(OUT, { recursive: true });
const stamp = Date.now().toString(36).slice(-6);
const VERBOSE = !!process.env.RLS_VERBOSE;

// ════════════════════════════════════════ utilities ════════════════════════════════════════
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.error(`[rls ${new Date().toISOString().slice(11, 19)}]`, ...a);
function sql(q) {
  return execFileSync("psql", ["-h", PG.host, "-p", PG.port, "-U", "postgres", "-d", "postgres", "-X", "-Atq", "-v", "ON_ERROR_STOP=1", "-c", q],
    { env: { ...process.env, PGPASSWORD: process.env.PGPASSWORD || "postgres" }, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 }).trim();
}
const sqlJson = (q) => JSON.parse(sql(`select coalesce(json_agg(x), '[]'::json) from (${q}) x`) || "[]");
const lit = (v) => (v === null || v === undefined ? "null" : "'" + String(v).replace(/'/g, "''") + "'");
const ident = (s) => '"' + String(s).replace(/"/g, '""') + '"';
const uuid = () => crypto.randomUUID();
const short = (s, n = 220) => { const t = typeof s === "string" ? s : JSON.stringify(s); return t && t.length > n ? t.slice(0, n) + "…" : t; };
const isUuid = (s) => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

let requests = 0;
async function http(method, p, { jwt, body, headers = {} } = {}) {
  const h = { apikey: ANON, Authorization: `Bearer ${jwt || ANON}`, ...headers };
  if (body !== undefined && !h["Content-Type"]) h["Content-Type"] = "application/json";
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(API + p, { method, headers: h, body: body === undefined ? undefined : (typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body)) });
      const text = await r.text(); let json; try { json = JSON.parse(text); } catch { json = undefined; }
      requests++;
      return { status: r.status, text, body: json, headers: r.headers };
    } catch (e) {
      if (attempt >= 4) throw e;
      log("network error, retrying", method, p.slice(0, 80), String(e).slice(0, 80)); await sleep(1500 * (attempt + 1));
    }
  }
}
const rest = (method, p, who, body, headers) => http(method, "/rest/v1/" + p, { jwt: who && who.jwt, body, headers });
const rpc = (who, fn, args = {}) => http("POST", "/rest/v1/rpc/" + fn, { jwt: who && who.jwt, body: args });
const ok2 = (r) => r.status >= 200 && r.status < 300;
const denied = (r) => [401, 403].includes(r.status) || /42501|permission denied|row-level security/i.test(r.text || "");
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

// ════════════════════════════════════════ results ════════════════════════════════════════
const R = {
  meta: { api: API, stamp, startedAt: new Date().toISOString() },
  catalog: { fail: [], warn: [], info: [] },
  leaks: [], writes: [], setup: [], notes: [], positives: [],
  counts: { tables: 0, readProbes: {}, rowsChecked: 0, rowsUnjudged: 0, columnsSelectable: {}, columnsDenied: {}, ownColumnUpdates: {}, rpcs: { listed: 0, called: 0, byPersona: {} }, writeProbes: 0, writeDenied: 0 },
};
const seenLeak = new Set();
function leak(kind, o) {
  const key = `${kind}|${o.where}|${o.persona}|${o.what || ""}`;
  if (seenLeak.has(key)) return; seenLeak.add(key);
  R.leaks.push({ kind, ...o }); log("LEAK", kind, o.persona, o.where, o.what || "");
}
function unexpectedWrite(o) { R.writes.push(o); log("WRITE", o.persona, o.where, o.what || ""); }
const cfail = (check, what, detail) => R.catalog.fail.push({ check, what, detail });
const cwarn = (check, what, detail) => R.catalog.warn.push({ check, what, detail });
const setupIssue = (what, detail) => { R.setup.push({ what, detail: short(detail, 400) }); log("SETUP", what, short(detail, 200)); };
const bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

// ════════════════════════════════════════ secrets & private ids ════════════════════════════════════════
// A secret token / private id may only appear in a 2xx response to a persona listed in its allow set.
const SECRETS = new Map();
const tok = (label, allow) => { const t = `zq${stamp}${label}qz`; SECRETS.set(t, { label, allow: new Set(allow) }); return t; };
const PRIV = new Map();
const priv = (id, label, allow) => { if (id) PRIV.set(String(id).toLowerCase(), { label, allow: new Set(allow) }); return id; };
function scan(where, who, res) {
  if (!res || !ok2(res) || !res.text) return;
  const text = res.text.toLowerCase();
  for (const [t, s] of SECRETS) if (!s.allow.has(who.name) && text.includes(t)) leak("secret", { where, persona: who.name, what: s.label, excerpt: excerptAround(res.text, t) });
  for (const [id, s] of PRIV) if (!s.allow.has(who.name) && text.includes(id)) leak("private-id", { where, persona: who.name, what: s.label, excerpt: excerptAround(res.text, id) });
}
function excerptAround(text, needle) { const i = text.toLowerCase().indexOf(needle); return i < 0 ? "" : text.slice(Math.max(0, i - 120), i + needle.length + 80); }

// ════════════════════════════════════════ personas ════════════════════════════════════════
const ANONP = { name: "anon", id: null, jwt: null, role: "anon" };
const P = {};               // name -> persona
const PID = new Map();      // user id -> persona name
const createdUsers = [];
async function signup(name, tag) {
  const handle = `rls${tag}${stamp}`.slice(0, 20).toLowerCase();
  const email = `${handle}@test.local`; const password = `Rls-pass-${stamp}-1`;
  const r = await http("POST", "/auth/v1/signup", { body: { email, password, data: { handle, display_name: `RLS ${name} ${stamp}` } } });
  if (!r.body || !r.body.access_token) throw new Error(`signup ${name} failed: ${r.status} ${short(r.text)}`);
  const p = { name, id: r.body.user.id, handle, email, password, jwt: r.body.access_token, role: "authenticated" };
  createdUsers.push(p.id); P[name] = p; PID.set(p.id, name);
  return p;
}
async function refreshJwt(p) {
  const r = await http("POST", "/auth/v1/token?grant_type=password", { body: { email: p.email, password: p.password } });
  if (r.body && r.body.access_token) p.jwt = r.body.access_token;
}

// ════════════════════════════════════════ catalog ════════════════════════════════════════
const EXPOSED = `((n.nspname = 'public' and c.relkind in ('r','p','v','m','f')) or (n.nspname = 'storage' and c.relname in ('objects','buckets')))`;
let CAT = null;
function loadCatalog() {
  const tables = sqlJson(`select n.nspname as s, c.relname as t, c.relkind::text as k, c.relrowsecurity as rls, c.relforcerowsecurity as force,
      pg_get_userbyid(c.relowner) as owner, coalesce(array_to_json(c.reloptions), '[]'::json) as opts,
      (select json_object_agg(r, json_build_object('sel', has_table_privilege(r, c.oid, 'SELECT'), 'ins', has_table_privilege(r, c.oid, 'INSERT'),
          'upd', has_table_privilege(r, c.oid, 'UPDATE'), 'del', has_table_privilege(r, c.oid, 'DELETE'), 'trunc', has_table_privilege(r, c.oid, 'TRUNCATE'),
          'ref', has_table_privilege(r, c.oid, 'REFERENCES'), 'trig', has_table_privilege(r, c.oid, 'TRIGGER'))) from unnest(array['anon','authenticated']) r) as priv
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where ${EXPOSED} order by 1, 2`);
  const cols = sqlJson(`select n.nspname as s, c.relname as t, a.attname as c, a.attnum as num, format_type(a.atttypid, a.atttypmod) as type,
      t.typname as udt, t.typtype::text as tt, t.typcategory::text as cat, not a.attnotnull as nullable,
      (a.atthasdef or a.attidentity <> '' or a.attgenerated <> '') as hasdef, a.attgenerated <> '' as gen,
      (select array_agg(e.enumlabel order by e.enumsortorder) from pg_enum e where e.enumtypid = a.atttypid) as enum,
      json_build_object(
        'anon', json_build_object('sel', has_column_privilege('anon', c.oid, a.attnum, 'SELECT'), 'ins', has_column_privilege('anon', c.oid, a.attnum, 'INSERT'), 'upd', has_column_privilege('anon', c.oid, a.attnum, 'UPDATE')),
        'authenticated', json_build_object('sel', has_column_privilege('authenticated', c.oid, a.attnum, 'SELECT'), 'ins', has_column_privilege('authenticated', c.oid, a.attnum, 'INSERT'), 'upd', has_column_privilege('authenticated', c.oid, a.attnum, 'UPDATE'))) as priv
    from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace join pg_type t on t.oid = a.atttypid
   where a.attnum > 0 and not a.attisdropped and ${EXPOSED} order by n.nspname, c.relname, a.attnum`);
  const fks = sqlJson(`select n.nspname as s, cl.relname as t, a.attname as c, fn.nspname as rs, fc.relname as rt
    from pg_constraint con join pg_class cl on cl.oid = con.conrelid join pg_namespace n on n.oid = cl.relnamespace
    join pg_attribute a on a.attrelid = con.conrelid and a.attnum = con.conkey[1]
    join pg_class fc on fc.oid = con.confrelid join pg_namespace fn on fn.oid = fc.relnamespace
   where con.contype = 'f' and n.nspname = 'public' and cardinality(con.conkey) = 1`);
  const pks = sqlJson(`select c.relname as t, array_agg(a.attname::text order by k.ord) as cols
    from pg_index i join pg_class c on c.oid = i.indrelid cross join lateral unnest(i.indkey::int2[]) with ordinality k(attnum, ord)
    join pg_attribute a on a.attrelid = c.oid and a.attnum = k.attnum
   where i.indisprimary and c.relnamespace = 'public'::regnamespace group by c.relname`);
  const policies = sqlJson(`select schemaname as s, tablename as t, policyname as name, cmd, roles::text[] as roles, permissive, qual, with_check
    from pg_policies where schemaname in ('public','storage')`);
  const funcs = sqlJson(`select n.nspname as s, p.proname as f, pg_get_function_identity_arguments(p.oid) as args, p.prosecdef as sd, p.provolatile::text as vol,
      p.prokind::text as kind, coalesce(array_to_json(p.proconfig), '[]'::json) as cfg, p.prorettype::regtype::text as ret,
      has_function_privilege('anon', p.oid, 'EXECUTE') as anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth,
      coalesce(array_to_json(p.proargnames), '[]'::json) as argnames, coalesce(array_to_json(p.proargmodes::text[]), '[]'::json) as argmodes,
      coalesce((select json_agg(format_type(x, null) order by o) from unnest(coalesce(p.proallargtypes, p.proargtypes::oid[])) with ordinality u(x, o)), '[]'::json) as argtypes,
      p.pronargs as nargs, p.pronargdefaults as ndef
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private')`);
  const schemaCreate = sqlJson(`select nspname as s, has_schema_privilege('anon', nspname, 'CREATE') as anon, has_schema_privilege('authenticated', nspname, 'CREATE') as auth
    from pg_namespace where nspname in ('public','private','storage','extensions')`);
  const buckets = sqlJson(`select id, public from storage.buckets order by id`);
  const byTable = {};
  for (const t of tables) byTable[`${t.s}.${t.t}`] = { ...t, cols: [], fks: {}, pk: [], policies: [] };
  for (const c of cols) byTable[`${c.s}.${c.t}`]?.cols.push(c);
  for (const f of fks) if (byTable[`public.${f.t}`]) byTable[`public.${f.t}`].fks[f.c] = `${f.rs}.${f.rt}`;
  for (const k of pks) if (byTable[`public.${k.t}`]) byTable[`public.${k.t}`].pk = k.cols;
  for (const p of policies) byTable[`${p.s}.${p.t}`]?.policies.push(p);
  for (const f of funcs) {
    const modes = f.argmodes.length ? f.argmodes : Array(f.argtypes.length).fill("i");
    f.inArgs = [];
    modes.forEach((m, i) => { if (m === "i" || m === "b" || m === "v") f.inArgs.push({ name: f.argnames[i] || `$${i + 1}`, type: f.argtypes[i] }); });
  }
  CAT = { tables, byTable, funcs, policies, schemaCreate, buckets };
  return CAT;
}
const userCol = (T, c) => ["auth.users", "public.profiles"].includes(T.fks[c]);

// ── reviewed allow-lists (each entry must say why) ──
// SELECT policies whose USING is literally true: public catalogs / public profile data.
const PUBLIC_SELECT_TRUE = {
  "public.editions": "published daily edition", "public.lesson_audio": "recordings of public lessons, articles and documents", "public.topics": "topic pages are public", "public.topic_links": "which public articles belong to a topic",
  "public.wire_items": "public headlines (title, link, source)",
  "public.announcements": "platform announcements are broadcast to everyone",
  "public.avatars": "avatar appearance is part of the public profile",
  "public.award_types": "award catalogue",
  "public.badges": "badge catalogue",
  "public.channels": "channel catalogue (paid content is gated by channel_members/lesson RPCs)",
  "public.communities": "community cards are public by design, private ones too: get_community/join_community serve them by link so beings can request to join; only posts and member lists are private",
  "public.community_flair": "flair labels are shown on the public community card (get_community)",
  "public.community_rules": "rules are shown on the public community card (get_community)",
  "public.game_catalog": "game catalogue", "public.game_scores": "game leaderboards are public",
  "public.link_previews": "no SELECT grant (readable only through post_json, 000820 M-5) — the policy is dormant",
  "public.missions": "mission catalogue", "public.profiles": "public profile card; private columns are not granted (column grants)",
  "public.shop_items": "shop catalogue", "public.space_items": "space item catalogue", "public.user_badges": "earned badges are shown on profiles",
  "public.user_keys": "E2E public keys must be readable by every sender", "public.user_space": "a being's space/world is a public profile page",
};
// Tables where `authenticated` holds an effective INSERT/UPDATE/DELETE path (grant + matching policy). Reviewed.
const REVIEWED_WRITES = {
  announcements: "admin-only policy (is_admin + MFA)", avatars: "own rows (column grants)", blocks: "own rows", channel_members: "join free channels / leave",
  channels: "staff-only policy (is_staff + MFA)", communities: "owner creates/edits/deletes (column grants)", community_flair: "community mods", community_join_requests: "request as yourself / requester or mod removes",
  community_members: "join public communities as yourself (column grant), mods change roles, leave", community_rules: "community mods",
  conversation_members: "self update of read state and mute", conversations: "no column grant left (rename_group)", custom_feed_communities: "feed owner", custom_feeds: "owner",
  dating_profiles: "own profile (column grants)", follow_requests: "parties remove", follows: "follow as yourself / unfollow", lesson_progress: "own lessons of unlocked courses",
  membership_waitlist: "own", message_key_copies: "own key copies", message_reactions: "members, as yourself", messages: "members, as yourself (column grant)",
  mutes: "own", neural_credentials: "own", notification_preferences: "own", notifications: "own: mark read (column grant) / delete", oracle_messages: "own",
  poll_votes: "vote on visible open polls / clear before close", privacy_settings: "own", profiles: "own profile (column grants)", reactions: "own (column grants)",
  reports: "file as yourself (column grant)", saved_items: "own", transmissions: "author (column grants)", user_blocks: "own", user_keys: "own key", user_space: "own", votes: "legacy, no INSERT/UPDATE grant left",
  game_scores: "insert-only (column grant), use submit_game_score", "storage.objects": "storage policies (checked separately)",
};
// Security-definer functions with search_path=public (legacy); safe while anon/authenticated cannot CREATE in public.
const LEGACY_SEARCH_PATH = new Set(["bump_ai_usage", "cosmic_community_standing", "cosmic_karma", "cosmic_karma_breakdown", "cosmic_karma_leaderboard", "cosmic_karma_rising",
  "has_role", "is_community_mod", "is_conversation_creator", "is_conversation_member", "post_view_count", "purchase_space_item", "rank_feed", "record_post_view", "transmission_score", "user_karma"]);
// Columns that would be sensitive if readable; each grant must be justified (owner-only rows are verified by the read probes).
const SENSITIVE_COL = /^(?:.*_)?(?:email|phone|ip|ip_address|user_agent|ua|secret|token|password|hash|auth_hash|ciphertext|tax_id|legal_name|billing_[a-z]+|stripe(?:_[a-z]+)?|device_key|starseeds_balance|invite_code|referred_by|suspended_until|status_reason|last_active_at|is_admin|reach_[a-z]+|reputation)(?:_.*)?$/;
const STAFF_COL = /^(moderated_by|reviewed_by|resolved_by|assigned_to|decided_by|assignee_id|reviewer_id|actor_id|reach_set_by|updated_by)$/;
// staff workflow columns that are not meant for the being the row is about (decision_note of an appeal IS meant for the appellant)
const STAFF_INTERNAL = new Set(["reports.priority", "reports.resolution_note"]);
// private functions that stay executable by API roles on purpose
const PRIVATE_EXEC_ALLOW = { recent_count: "read-only rate-limit counter used by SECURITY INVOKER BEFORE INSERT triggers (needs EXECUTE as the caller)" };
// Real findings that are reported but not fixed yet. They still fail the run unless RLS_ALLOW_KNOWN=1.
// (RLS-SWEEP-3, transmissions.moderated_by, was fixed by 20261201000300_moderation_privacy — any hit is a regression.)
const KNOWN_OPEN = [];
// Staff-identity columns that stay selectable (whole-row invoker RPCs need the column) but are always empty in the table.
const STAFF_COL_NEUTRALISED = {
  "transmissions.moderated_by": { trigger: "zz_transmission_moderation_private",
    why: "always null: trigger zz_transmission_moderation_private (20261201000300) moves the moderator into private.transmission_moderation; verified 0 non-null rows" },
};
const SENSITIVE_ALLOW = {
  "lesson_audio.text_hash": "fingerprint of public lesson text, tells the client whether the narration is current",
  "messages.ciphertext": "end-to-end encrypted payload; conversation members only (RLS, verified by read probes)",
  "neural_credentials.email": "the owner's own credential row only (RLS, verified)", "neural_credentials.device_key": "owner-only (RLS, verified)",
  "businesses.status_reason": "members see why their business was suspended", "ad_ledger.balance_after_cents": "billing roles only (RLS, verified)",
  "privacy_settings.find_by_email": "a boolean preference on the owner's own row (RLS, verified)",
  "purchases.stripe_payment_id": "the buyer's own payment reference, owner-only rows (RLS, verified)",
};
const STAFF_COL_ALLOW = {
  "community_bans.banned_by": "community moderator (not platform staff), visible to the banned being and the community's mods",
  "notifications.actor_id": "the being who followed/replied/reacted; staff and system notifications are sent with actor null (admin_* call private.notify(…, null, 'system', …))",
};
// a role can read a table's rows only if RLS is off or some SELECT/ALL policy applies to it
const readableBy = (T, role) => !T.rls || T.policies.some((p) => ["SELECT", "ALL"].includes(p.cmd) && (p.roles.includes(role) || p.roles.includes("public")));

function catalogChecks() {
  const { tables, byTable, funcs, schemaCreate, buckets } = CAT;
  // 1. RLS everywhere, no API role owns a table, views are security_invoker
  for (const t of tables) {
    const key = `${t.s}.${t.t}`; const T = byTable[key];
    const anyPriv = ["anon", "authenticated"].some((r) => Object.values(t.priv[r]).some(Boolean) || T.cols.some((c) => c.priv[r].sel || c.priv[r].ins || c.priv[r].upd));
    if (["anon", "authenticated", "authenticator"].includes(t.owner)) cfail("owner", key, `owned by ${t.owner}: the owner bypasses RLS`);
    if (["r", "p", "f"].includes(t.k) && !t.rls) (anyPriv ? cfail : cwarn)("rls-enabled", key, anyPriv ? "RLS disabled and API roles hold privileges" : "RLS disabled (no API privileges)");
    if (t.k === "v" && anyPriv && !t.opts.some((o) => /^security_invoker=(on|true|1)$/i.test(o))) cfail("view-invoker", key, "view runs with its owner's rights (bypasses RLS) and is readable by API roles");
    if (t.k === "m" && anyPriv) cfail("matview", key, "materialized views have no RLS");
    if (["r", "p"].includes(t.k) && t.rls && !t.force) R.catalog.info.push({ check: "force-rls", what: key, detail: `not FORCE (owner ${t.owner} is not an API role, so RLS applies to anon/authenticated)` });
  }
  // 2. permissive policies
  for (const T of Object.values(byTable)) for (const p of T.policies) {
    const key = `${p.s}.${p.t}`; const tru = (x) => x !== null && /^\(?\s*true\s*\)?$/i.test(String(x).trim());
    if (["INSERT", "UPDATE", "DELETE", "ALL"].includes(p.cmd) && (tru(p.qual) || tru(p.with_check))) cfail("policy-true", `${key}: ${p.name}`, `${p.cmd} policy with literal true`);
    if (p.cmd === "SELECT" && tru(p.qual)) {
      if (PUBLIC_SELECT_TRUE[key]) R.catalog.info.push({ check: "select-true", what: `${key}: ${p.name}`, detail: PUBLIC_SELECT_TRUE[key] });
      else cfail("select-true", `${key}: ${p.name}`, "SELECT USING (true) on a table not reviewed as public");
    }
    if (["INSERT", "UPDATE", "DELETE", "ALL"].includes(p.cmd) && p.roles.includes("public")) R.catalog.info.push({ check: "policy-role-public", what: `${key}: ${p.name}`, detail: `${p.cmd} policy for role public (also applies to anon; guarded by auth.uid())` });
  }
  // 3. write grants
  for (const t of tables) {
    const key = `${t.s}.${t.t}`; const T = byTable[key]; if (t.s === "storage") continue;
    for (const role of ["anon", "authenticated"]) {
      const pr = t.priv[role];
      const colIns = T.cols.filter((c) => c.priv[role].ins).map((c) => c.c), colUpd = T.cols.filter((c) => c.priv[role].upd).map((c) => c.c);
      const writes = { INSERT: pr.ins || colIns.length > 0, UPDATE: pr.upd || colUpd.length > 0, DELETE: pr.del };
      for (const x of ["trunc", "ref", "trig"]) if (pr[x]) cfail("grant", key, `${role} holds ${x.toUpperCase()}`);
      const held = Object.entries(writes).filter(([, v]) => v).map(([k]) => k);
      if (!held.length) continue;
      if (role === "anon") { cfail("grant", key, `anon holds ${held.join(",")}`); continue; }
      const effective = held.filter((cmd) => T.policies.some((p) => (p.cmd === cmd || p.cmd === "ALL") && (p.roles.includes("authenticated") || p.roles.includes("public"))));
      const dormant = held.filter((x) => !effective.includes(x));
      const detail = `${held.map((h) => h + (h === "INSERT" && !pr.ins ? `(${colIns.join(",")})` : h === "UPDATE" && !pr.upd ? `(${colUpd.join(",")})` : "")).join(" ")}`;
      if (effective.length) {
        if (REVIEWED_WRITES[t.t]) R.catalog.info.push({ check: "write-grant", what: key, detail: `${detail} — effective ${effective.join(",")}: ${REVIEWED_WRITES[t.t]}` });
        else cfail("write-grant", key, `${detail} — effective ${effective.join(",")} not reviewed`);
      }
      if (dormant.length) cwarn("dormant-grant", key, `authenticated holds ${dormant.join(",")} with no matching policy (denied by RLS; revoke for defence in depth)`);
    }
  }
  // 4. sensitive / staff-identity columns readable by API roles
  for (const T of Object.values(byTable)) {
    if (T.s !== "public") continue;
    for (const c of T.cols) for (const role of ["anon", "authenticated"]) {
      if (!c.priv[role].sel) continue;
      const k = `${T.t}.${c.c}`;
      if (!readableBy(T, role)) { if (STAFF_COL.test(c.c) || SENSITIVE_COL.test(c.c)) R.catalog.info.push({ check: "column-grant-no-policy", what: `${k} (${role})`, detail: "granted but no SELECT policy for this role: unreadable" }); continue; }
      if (STAFF_COL.test(c.c) || k === "announcements.created_by" || STAFF_INTERNAL.has(k)) {
        if (STAFF_COL_ALLOW[k]) { R.catalog.info.push({ check: "staff-identity-column", what: `${k} (${role})`, detail: STAFF_COL_ALLOW[k] }); continue; }
        if (STAFF_COL_NEUTRALISED[k]) {                // readable column that the database keeps empty: verify that, do not just trust it
          const n = STAFF_COL_NEUTRALISED[k];
          const ok = sql(`select (select count(*) from pg_trigger where tgname = '${n.trigger}' and not tgisinternal) = 1 and not exists (select 1 from public.${T.t} where ${c.c} is not null)`) === "t";
          if (ok) { R.catalog.info.push({ check: "staff-identity-column", what: `${k} (${role})`, detail: n.why }); continue; }
        }
        cfail(STAFF_INTERNAL.has(k) ? "staff-internal-column" : "staff-identity-column", `${k} (${role})`, `${role} can read ${STAFF_INTERNAL.has(k) ? "a staff-internal field" : "the staff member behind this row"} (${T.policies.filter((p) => p.cmd === "SELECT" || p.cmd === "ALL").map((p) => p.name).join("; ")})`);
      } else if (SENSITIVE_COL.test(c.c)) {
        if (SENSITIVE_ALLOW[k]) R.catalog.info.push({ check: "sensitive-column", what: `${k} (${role})`, detail: SENSITIVE_ALLOW[k] });
        else cfail("sensitive-column", `${k} (${role})`, "sensitive-looking column readable by an API role; review or revoke");
      }
    }
  }
  // 5. functions
  for (const s of schemaCreate) if (s.anon || s.auth) cfail("schema-create", s.s, `CREATE on schema ${s.s} for ${s.anon ? "anon " : ""}${s.auth ? "authenticated" : ""}`);
  for (const f of funcs) {
    const sig = `${f.s}.${f.f}(${f.args})`;
    if (f.sd) {
      const sp = f.cfg.find((c) => c.startsWith("search_path="));
      if (!sp) cfail("definer-search-path", sig, "SECURITY DEFINER without search_path");
      else if (!/^search_path=(""|)$/.test(sp)) (LEGACY_SEARCH_PATH.has(f.f) ? (w, x, d) => R.catalog.info.push({ check: w, what: x, detail: d }) : cwarn)("definer-search-path", sig, `${sp} (safe only while API roles cannot CREATE in it)`);
    }
    if (f.s === "public" && /^admin_/.test(f.f) && f.anon) cfail("admin-execute", sig, "EXECUTE granted to anon");
    if (f.s === "private" && (f.anon || f.auth) && f.sd && f.vol === "v" && f.ret !== "trigger") {
      if (PRIVATE_EXEC_ALLOW[f.f]) R.catalog.info.push({ check: "private-execute", what: sig, detail: PRIVATE_EXEC_ALLOW[f.f] });
      else cwarn("private-execute", sig, "volatile SECURITY DEFINER callable by API roles at SQL level (private is not exposed by PostgREST; revoke for defence in depth)");
    }
  }
  R.catalog.info.push({ check: "functions", what: "public", detail: `${funcs.filter((f) => f.s === "public").length} functions; anon may execute ${funcs.filter((f) => f.s === "public" && f.anon).length}, authenticated ${funcs.filter((f) => f.s === "public" && f.auth).length}` });
  R.catalog.info.push({ check: "functions", what: "private", detail: `${funcs.filter((f) => f.s === "private").length} functions; anon may execute ${funcs.filter((f) => f.s === "private" && f.anon).length} (policy helpers and triggers; schema not exposed)` });
  // 6. storage write policies must be owner-scoped (folder = auth.uid(), or conversation membership)
  const so = byTable["storage.objects"];
  for (const p of so.policies) {
    if (p.cmd === "SELECT") continue;
    const expr = `${p.qual || ""} ${p.with_check || ""}`;
    if (!/auth\.uid\(\)/.test(expr) || !/foldername/.test(expr)) cfail("storage-write", `storage.objects: ${p.name}`, `${p.cmd} not scoped to the caller's folder: ${short(expr, 160)}`);
    else R.catalog.info.push({ check: "storage-write", what: `storage.objects: ${p.name}`, detail: `${p.cmd} owner-scoped` });
  }
  if (!byTable["storage.buckets"].policies.length) R.catalog.info.push({ check: "storage-buckets", what: "storage.buckets", detail: "no policies: API roles cannot list/create/update buckets" });
  else for (const p of byTable["storage.buckets"].policies) if (p.cmd !== "SELECT") cfail("storage-buckets", p.name, `${p.cmd} policy on buckets`);
  R.catalog.info.push({ check: "buckets", what: buckets.map((b) => `${b.id}${b.public ? "(public)" : ""}`).join(", "), detail: "public buckets serve /object/public/<path> without RLS (unguessable paths, accepted)" });
}

// ════════════════════════════════════════ seeded state ════════════════════════════════════════
const S = {};                        // seeded object ids
const AUD = new Map();               // transmission id -> Set(persona names allowed to read it)
const AUTHOR = new Map();            // transmission id -> persona name
const BIZ = new Map();               // business id -> { persona: role }
const CAMP_BIZ = new Map();          // campaign id -> business id
const CONV = new Map();              // conversation id -> Set(persona)
const COMM = new Map();              // community id -> { vis, members:Set, mods:Set }
const LISTS = new Map();             // list id -> { owner, private }
const FEEDS = new Map();             // feed id -> owner
const POLL_POST = new Map();         // poll id -> transmission id
const FOLLOWS = new Set();           // "a>b" persona names
const PROTECTED = new Set();         // persona names
const INTERACTIONS = [];             // { giver, recipient, aud:Set } for karma views
const SEEDED = new Set();            // every seeded id (rows referencing them are judged)
const fixtures = [];                 // psql cleanup statements for fixture rows
const ALL = () => ["anon", ...Object.keys(P)];
const everyoneBut = (...ex) => ALL().filter((n) => !ex.includes(n));

function seedPost(label, id, author, aud) { if (!id) return null; S[label] = id; AUD.set(id, new Set(aud)); AUTHOR.set(id, author); SEEDED.add(id); return id; }
async function mustRpc(who, fn, args, label) {
  const r = await rpc(who, fn, args);
  if (!ok2(r)) { setupIssue(`${label || fn} as ${who.name}`, `${r.status} ${r.text}`); return null; }
  return r.body === undefined ? true : r.body;
}
async function mustRest(method, p, who, body, label, headers = {}) {
  const r = await rest(method, p, who, body, { Prefer: "return=representation", ...headers });
  if (!ok2(r)) { setupIssue(`${label || p} as ${who.name}`, `${r.status} ${r.text}`); return null; }
  return Array.isArray(r.body) ? r.body[0] : r.body;
}
async function post(who, label, content, extra = {}, aud) {
  const id = uuid();
  const r = await mustRpc(who, "create_transmission", { _id: id, _content: content, ...extra }, `post ${label}`);
  return r ? seedPost(label, (r && r.id) || id, who.name, aud) : null;
}
function publicKey() { const raw = crypto.randomBytes(65); raw[0] = 4; const b64 = raw.toString("base64"); return { key: `ab1:p256:${b64}`, fp: crypto.createHash("sha256").update(raw).digest().subarray(0, 16).toString("hex") }; }

async function seed() {
  const defs = [["A", "a"], ["B", "b"], ["C", "c"], ["ADV", "adv"], ["M", "mem"], ["S", "sus"], ["P", "pro"], ["T", "stf"]];
  for (const [n, t] of defs) await signup(n, t);
  sql(`update public.profiles set onboarding_complete = true, is_test = true where id in (${createdUsers.map(lit).join(",")})`);
  const { A, B, C, ADV, M, S: SUS, P: PRO, T: STAFF } = P;
  // T: a staff role granted as postgres (fixture), no MFA factor → must never pass staff checks.
  sql(`insert into public.user_roles (user_id, role) values (${lit(STAFF.id)}, 'moderator') on conflict do nothing`);

  // ── tokens: who may ever read them ──
  const K = {
    fo: tok("fo", ["A", "C"]), tagFo: tok("tagfo", ["A", "C"]), foReply: tok("foreply", ["A", "C"]), foQuote: tok("foquote", ["A", "C"]),
    pollOpt: tok("pollopt", ["A", "C"]), pc: tok("pcpost", ["A", "C"]), joinMsg: tok("joinmsg", ["A", "C"]), pro: tok("protected", ["P", "C"]),
    hid: tok("hidden", ["A"]), dm: tok("dm", ["A", "C"]), ticketSubj: tok("ticketsubj", ["A"]), ticketBody: tok("ticketbody", ["A"]),
    kb: tok("keybackup", ["A"]), list: tok("privlist", ["A"]), feed: tok("feed", ["A"]), oracle: tok("oracle", ["A"]), dating: tok("dating", ["A"]),
    report: tok("report", ["A"]), appeal: tok("appeal", ["A"]), muteKw: tok("mutekw", ["A"]), mutedWord: tok("mutedword", ["A"]), nc: tok("ncemail", ["A"]),
    emailX: tok("emailx", ["ADV"]), taxX: tok("taxx", ["ADV"]), legalX: tok("legalx", ["ADV"]), campX: tok("campx", ["ADV"]), adX: tok("adx", ["ADV"]),
    audX: tok("audx", ["ADV"]), staffNote: tok("staffnote", []), emailY: tok("emaily", ["B"]), taxY: tok("taxy", ["B"]), campY: tok("campy", ["B", "M"]), story: tok("story", everyoneBut("S")),
  };
  S.K = K;

  // ── social graph ──
  for (const p of [A, C, B]) {
    const k = publicKey(); p.pub = k;
    await mustRest("POST", "user_keys", p, { user_id: p.id, public_key: k.key }, "user_keys", { Prefer: "return=minimal,resolution=merge-duplicates" });
  }
  await mustRest("POST", "privacy_settings", PRO, { user_id: PRO.id, protected_account: true }, "protect P", { Prefer: "return=minimal,resolution=merge-duplicates" });
  PROTECTED.add("P");
  await mustRpc(C, "follow_user", { _target: A.id }); FOLLOWS.add("C>A"); INTERACTIONS.push({ giver: "C", recipient: "A", aud: new Set(ALL()) });
  await mustRpc(C, "follow_user", { _target: PRO.id });                      // protected → request
  await mustRpc(PRO, "respond_follow_request", { _requester: C.id, _accept: true }); FOLLOWS.add("C>P");
  INTERACTIONS.push({ giver: "C", recipient: "P", aud: new Set(["C", "P"]) });
  await mustRpc(A, "follow_user", { _target: PRO.id });                      // stays a pending request A→P

  // ── content ──
  const audFo = ["A", "C"];
  await post(B, "PB", `rls public post by B ${stamp}`, {}, everyoneBut());
  await post(A, "PUB", `rls public post by A ${stamp} #rlspub${stamp}`, {}, everyoneBut("S"));
  await post(A, "FO", `${K.fo} followers only #${K.tagFo} @${C.handle} @${B.handle}`, { _visibility: "followers", _poll_options: [`yes ${K.pollOpt}`, "no"] }, audFo);
  await post(A, "FOQUOTE", `${K.foQuote} quoting B`, { _visibility: "followers", _quote_of: S.PB }, audFo);
  await post(C, "FOREPLY", `${K.foReply} reply under a followers-only post`, { _parent_id: S.FO }, audFo);
  INTERACTIONS.push({ giver: "C", recipient: "A", aud: new Set(audFo) });
  await post(A, "STORY", `${K.story} burst`, { _is_burst: true }, everyoneBut("S"));
  await post(PRO, "PPOST", `${K.pro} protected being's public post`, {}, ["P", "C"]);
  await post(A, "HID", `${K.hid} later hidden by staff`, {}, ["A"]);
  priv(S.FO, "followers-only post id", audFo); priv(S.FOQUOTE, "followers-only quote id", audFo); priv(S.FOREPLY, "reply under followers-only post", audFo);
  priv(S.PPOST, "protected post id", ["P", "C"]); priv(S.HID, "hidden post id", ["A"]);
  if (S.FO) {
    const poll = sqlJson(`select p.id, (select o.id from public.poll_options o where o.poll_id = p.id order by o.position limit 1) as opt from public.polls p where p.transmission_id = ${lit(S.FO)}`)[0];
    if (poll) { S.POLL = poll.id; S.POLLOPT = poll.opt; POLL_POST.set(poll.id, S.FO); SEEDED.add(poll.id); priv(poll.id, "followers-only poll", audFo); priv(poll.opt, "followers-only poll option", audFo); }
    else setupIssue("poll", "create_transmission did not create the poll");
  }
  // private community: A owner, C member (join request approved by A)
  const pc = await mustRest("POST", "communities?select=id,slug", A, { slug: `rlspc${stamp}`, name: `RLS private ${stamp}`, description: "rls private community", visibility: "private", owner_id: A.id }, "private community");
  if (pc) {
    S.PC = pc.id; S.PCSLUG = pc.slug; SEEDED.add(pc.id); COMM.set(pc.id, { vis: "private", members: new Set(["A"]), mods: new Set(["A"]) });
    await mustRpc(C, "join_community", { _community: S.PC, _message: K.joinMsg });
    await mustRpc(A, "community_manage", { _community: S.PC, _action: "approve", _user: C.id }); COMM.get(S.PC).members.add("C");
    await post(A, "PCPOST", `${K.pc} private community post`, { _community_id: S.PC }, ["A", "C"]); priv(S.PCPOST, "private-community post", ["A", "C"]);
    await mustRest("POST", "community_rules", A, { community_id: S.PC, title: "rls rule", body: "be kind" }, "community rule", { Prefer: "return=minimal" });
  }
  // reactions: A bookmarks + dissonances B's post (private), B resonates A's public post (public)
  await mustRpc(A, "toggle_reaction", { _tid: S.PB, _type: "codex", _on: true });
  await mustRpc(A, "toggle_reaction", { _tid: S.PB, _type: "dissonance", _on: true });
  await mustRpc(B, "toggle_reaction", { _tid: S.PUB, _type: "resonate", _on: true }); INTERACTIONS.push({ giver: "B", recipient: "A", aud: new Set(everyoneBut("S")) });
  await mustRpc(C, "toggle_reaction", { _tid: S.FO, _type: "resonate", _on: true }); INTERACTIONS.push({ giver: "C", recipient: "A", aud: new Set(audFo) });
  await mustRpc(C, "record_story_view", { _tid: S.STORY });
  for (const t of [S.FO, S.PPOST, S.PCPOST]) await mustRpc(C, "record_post_view", { _tid: t });
  await mustRpc(C, "vote_poll", { _poll: S.POLL, _option: S.POLLOPT });
  // A's own rows in more tables (targets for cross-persona PATCH/DELETE probes)
  await mustRpc(A, "follow_user", { _target: B.id }); FOLLOWS.add("A>B"); INTERACTIONS.push({ giver: "A", recipient: "B", aud: new Set(ALL()) });
  // social core: A gets alerts for B's posts (private to A) and hides one of C's replies (readable by whoever sees the reply)
  await mustRpc(A, "set_post_alerts", { _author: B.id, _on: true });
  await post(C, "HIDREPLY", `${K.foReply} hidden reply`, { _parent_id: S.FO }, new Set(["A", "C"]));
  await mustRpc(A, "hide_reply", { _id: S.HIDREPLY, _hidden: true });
  await mustRpc(A, "record_post_view", { _tid: S.PB });
  await mustRpc(A, "vote_poll", { _poll: S.POLL, _option: S.POLLOPT });
  await mustRest("POST", "user_space", A, { user_id: A.id, world: "rls", layout: {} }, "user space", { Prefer: "return=minimal,resolution=merge-duplicates" });
  await mustRest("POST", "user_blocks", A, { user_id: A.id, target_id: P.T.id, kind: "mute" }, "user_blocks", { Prefer: "return=minimal" });
  // safety: A blocks S, mutes B and a keyword, muted words in privacy settings
  await mustRpc(A, "set_block", { _target: SUS.id, _blocked: true });
  await mustRpc(A, "set_mute", { _type: "being", _target: B.id, _muted: true });
  await mustRpc(A, "set_mute", { _type: "keyword", _target: K.muteKw, _muted: true });
  await mustRest("POST", "privacy_settings", A, { user_id: A.id, muted_words: [K.mutedWord] }, "muted words", { Prefer: "return=minimal,resolution=merge-duplicates" });
  await mustRest("POST", "notification_preferences", A, { user_id: A.id, follows: false }, "notification prefs", { Prefer: "return=minimal,resolution=merge-duplicates" });
  // DM A ↔ C
  const conv = await mustRpc(A, "start_conversation", { _other: C.id });
  if (conv) {
    S.CONV = typeof conv === "string" ? conv : conv.id || conv; CONV.set(S.CONV, new Set(["A", "C"])); SEEDED.add(S.CONV); priv(S.CONV, "A–C conversation", ["A", "C"]);
    const m = await mustRest("POST", "messages?select=id", A, { conversation_id: S.CONV, sender_id: A.id, ciphertext: K.dm, nonce: "rlsnonce" }, "message");
    if (m) {
      S.MSG = m.id; SEEDED.add(m.id); priv(m.id, "A–C message", ["A", "C"]);
      await mustRest("POST", "message_reactions", C, { message_id: S.MSG, conversation_id: S.CONV, user_id: C.id, emoji: "👍" }, "message reaction", { Prefer: "return=minimal" });
      await mustRest("POST", "message_key_copies", A, { user_id: A.id, message_id: S.MSG, key_fingerprint: A.pub.fp, wrapped: crypto.randomBytes(60).toString("base64") }, "key copy", { Prefer: "return=minimal" });
    }
  }
  // support ticket, key backup, export
  const tk = await mustRpc(A, "support_create_ticket", { _category: "account", _subject: `${K.ticketSubj} help`, _body: `${K.ticketBody} details`, _context: {} });
  if (tk) { S.TICKET = tk.id || tk.ticket_id || (tk.ticket && tk.ticket.id); SEEDED.add(S.TICKET); priv(S.TICKET, "A's support ticket", ["A"]); if (!S.TICKET) setupIssue("ticket id", JSON.stringify(tk)); }
  const salt = crypto.randomBytes(16).toString("base64");
  await mustRpc(A, "key_backup_put", { _method: "code", _version: 1, _kdf: { alg: "pbkdf2-sha256", iter: 10000, salt }, _auth: crypto.randomBytes(32).toString("base64"),
    _ciphertext: `abk1:${K.kb}${"x".repeat(40)}`, _key_fingerprint: A.pub.fp });
  // personal: private list (member C), custom feed, oracle chat, dating profile (hidden), neural credential, waitlist
  const list = await mustRpc(A, "save_list", { _id: null, _name: K.list }, "private list");   // lists are written only through their functions
  if (list) { S.LIST = list.id; LISTS.set(list.id, { owner: "A", private: true }); SEEDED.add(list.id); priv(list.id, "A's private list", ["A"]);
    await mustRpc(A, "set_list_member", { _list: S.LIST, _member: C.id, _on: true }, "list member"); }
  const feed = await mustRest("POST", "custom_feeds?select=id", A, { owner_id: A.id, name: K.feed }, "custom feed");
  if (feed) { S.FEED = feed.id; FEEDS.set(feed.id, "A"); SEEDED.add(feed.id); priv(feed.id, "A's custom feed", ["A"]);
    if (S.PC) await mustRest("POST", "custom_feed_communities", A, { feed_id: S.FEED, community_id: S.PC }, "feed community", { Prefer: "return=minimal" }); }
  await mustRest("POST", "oracle_messages", A, { user_id: A.id, role: "user", content: K.oracle }, "oracle message", { Prefer: "return=minimal" });
  await mustRest("POST", "dating_profiles", A, { user_id: A.id, identity: "woman", show_me: "everyone", intent: "friends", age: 30, bio: K.dating, age_confirmed_18: true, visible: false }, "dating profile", { Prefer: "return=minimal" });
  await mustRest("POST", "neural_credentials", A, { user_id: A.id, device_key: `dev-${stamp}`, email: `${K.nc}@test.local`, label: "rls" }, "neural credential", { Prefer: "return=minimal" });
  await mustRest("POST", "membership_waitlist", A, { user_id: A.id, tier: "plus" }, "waitlist", { Prefer: "return=minimal" });
  // report on B's post (details private), appeal on own hidden post
  await mustRpc(A, "report_content", { _type: "transmission", _target: S.PB, _reason: "spam", _details: K.report });
  if (S.HID) await mustRpc(A, "submit_appeal", { _target_type: "transmission", _target_id: S.HID, _message: `${K.appeal} please review` });
  // staff actions (fixtures replicating what admin_* RPCs write — T has no MFA, so they cannot be performed through the API)
  for (const q of [
    `update public.transmissions set moderation_state = 'hidden', moderated_at = now(), moderated_by = ${lit(STAFF.id)}, moderation_reason = 'rls fixture', moderation_scope = 'platform' where id = ${lit(S.HID)}`,
    `update public.transmissions set moderation_state = 'visible', moderated_at = now(), moderated_by = ${lit(STAFF.id)}, moderation_reason = 'rls fixture restore', moderation_scope = 'platform' where id = ${lit(S.PUB)}`,
    `update public.reports set status = 'resolved', assigned_to = ${lit(STAFF.id)}, resolved_by = ${lit(STAFF.id)}, resolved_at = now(), resolution = 'no_action', resolution_note = ${lit(K.staffNote)}, priority = 2 where reporter_id = ${lit(A.id)}`,
    `update public.moderation_appeals set status = 'upheld', decided_by = ${lit(STAFF.id)}, decided_at = now(), decision_note = 'rls fixture' where user_id = ${lit(A.id)}`,
  ]) { try { sql(q); } catch (e) { setupIssue("staff fixture", String(e.stderr || e).split("\n")[0]); } }
  // businesses: X (ADV owner) with campaign, ad, audience, ledger credit; Y (B owner, M analyst) with campaign + ledger
  const x = await mustRpc(ADV, "business_create", { _name: `RLS X ${stamp}`, _details: { billing_email: `${K.emailX}@test.local`, tax_id: K.taxX, legal_name: K.legalX, billing_address: "1 rls street", country: "Testland" } });
  const y = await mustRpc(B, "business_create", { _name: `RLS Y ${stamp}`, _details: { billing_email: `${K.emailY}@test.local`, tax_id: K.taxY } });
  if (x) { S.X = x.id || (x.business && x.business.id); BIZ.set(S.X, { ADV: "owner" }); SEEDED.add(S.X); priv(S.X, "business X", ["ADV"]); }
  if (y) { S.Y = y.id || (y.business && y.business.id); BIZ.set(S.Y, { B: "owner" }); SEEDED.add(S.Y); priv(S.Y, "business Y", ["B", "M"]); }
  if (S.Y) {
    await mustRpc(B, "business_invite", { _business: S.Y, _handle: M.handle, _role: "analyst" });
    const inv = sqlJson(`select id from public.business_invitations where business_id = ${lit(S.Y)} and invitee_id = ${lit(M.id)}`)[0];
    if (inv) { S.INVY = inv.id; SEEDED.add(inv.id); await mustRpc(M, "business_invitation_respond", { _invitation: inv.id, _accept: true }); BIZ.get(S.Y).M = "analyst"; }
  }
  for (const [bid, owner, label, campTok] of [[S.X, ADV, "X", K.campX], [S.Y, B, "Y", K.campY]]) {
    if (!bid) continue;
    const c = await mustRpc(owner, "ad_campaign_save", { _business: bid, _campaign: null, _data: { name: campTok, objective: "awareness", daily_budget_cents: 500, bid_cents: 200 } }, `campaign ${label}`);
    const cid = c && (c.id || (c.campaign && c.campaign.id));
    if (cid) { S[`CAMP${label}`] = cid; CAMP_BIZ.set(cid, bid); SEEDED.add(cid); priv(cid, `campaign ${label}`, label === "X" ? ["ADV"] : ["B", "M"]); }
    const acc = sqlJson(`select id from public.ad_accounts where business_id = ${lit(bid)}`)[0];
    if (acc) { S[`ACC${label}`] = acc.id; SEEDED.add(acc.id);
      try { sql(`select private.ad_ledger_post(${lit(acc.id)}, 'credit', 1000, null, 'rls fixture credit ${label}', null)`); } catch (e) { setupIssue(`ledger ${label}`, String(e)); } }
  }
  if (S.CAMPX) {
    const ad = await mustRpc(ADV, "ad_save", { _campaign: S.CAMPX, _ad: null, _data: { headline: "RLS ad", body: K.adX, url: "https://example.com/rls" } });
    if (ad) { S.ADX = ad.id || (ad.ad && ad.ad.id); SEEDED.add(S.ADX); priv(S.ADX, "draft ad X", ["ADV"]); }
    const au = await mustRpc(ADV, "ad_audience_save", { _business: S.X, _audience: null, _name: K.audX, _targeting: {} });
    if (au) { S.AUDX = au.id || (au.audience && au.audience.id); if (S.AUDX) { SEEDED.add(S.AUDX); priv(S.AUDX, "audience X", ["ADV"]); } }
  }
  // S: suspended after its setup (fixture: admin_set_account_status needs staff MFA)
  sql(`update public.profiles set account_status = 'suspended', suspended_until = now() + interval '1 day', status_reason = 'rls fixture' where id = ${lit(SUS.id)}`);
  // storage: A uploads one post-media object (own folder)
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAAABJRU5ErkJggg==", "base64");
  const up = await http("POST", `/storage/v1/object/post-media/${A.id}/rls-${stamp}.png`, { jwt: A.jwt, body: png, headers: { "Content-Type": "image/png" } });
  if (ok2(up)) S.OBJ = `${A.id}/rls-${stamp}.png`; else setupIssue("storage upload", `${up.status} ${up.text}`);
  // the conversation's chat-media file
  if (S.CONV) {
    const cm = await http("POST", `/storage/v1/object/chat-media/${S.CONV}/${A.id}/rls-${stamp}.bin`, { jwt: A.jwt, body: Buffer.from("rls"), headers: { "Content-Type": "application/octet-stream" } });
    if (ok2(cm)) S.CHATOBJ = `${S.CONV}/${A.id}/rls-${stamp}.bin`; else setupIssue("chat-media upload", `${cm.status} ${cm.text}`);
  }
  // fixtures in shared catalogue tables, so writes against them can be probed without touching real rows
  S.SETTING = `rls.sweep.${stamp}`;
  sql(`insert into public.app_settings (key, value, is_public, description) values (${lit(S.SETTING)}, '1', true, 'rls sweep fixture')`);
  fixtures.push(`delete from public.app_settings where key = ${lit(S.SETTING)}`);
  S.ANN = sql(`insert into public.announcements (title, body, is_active) values ('rls fixture ${stamp}', 'rls', false) returning id`).split("\n")[0];
  fixtures.push(`delete from public.announcements where id = ${lit(S.ANN)}`);
  for (const p of Object.values(P)) await refreshJwt(p);
  for (const id of [...AUD.keys()]) SEEDED.add(id);
  for (const [, v] of Object.entries(S)) if (isUuid(v)) SEEDED.add(v);
  log("seeded", Object.keys(S).filter((k) => k !== "K").length, "objects;", R.setup.length, "setup issues");
}

// ════════════════════════════════════════ per-table read rules ════════════════════════════════════════
// Each rule says who may legitimately read a row (written from the product rules, not copied from the policies).
// Return true (allowed), false (LEAK) or U (row references nothing we seeded → cannot judge).
const U = "unknown";
const or3 = (...xs) => (xs.some((x) => x === true) ? true : xs.some((x) => x === U) ? U : false);
const me = (r, v, c) => !!v.id && r[c] === v.id;
const own = (...cols) => (r, v) => cols.some((c) => me(r, v, c));
const pub = () => true;
const nobody = () => false;
const canSee = (tid, v) => (AUD.has(tid) ? AUD.get(tid).has(v.name) : U);
const authorOf = (tid, v) => (AUTHOR.has(tid) ? AUTHOR.get(tid) === v.name : U);
const bizCan = (bid, v, cap) => {
  if (!BIZ.has(bid)) return U; const role = BIZ.get(bid)[v.name]; if (!role) return false;
  return cap === "view" ? true : cap === "billing" ? ["owner", "admin", "finance"].includes(role) : cap === "team" ? ["owner", "admin"].includes(role) : false;
};
const conv = (cid, v) => (CONV.has(cid) ? CONV.get(cid).has(v.name) : U);
const comm = (cid) => COMM.get(cid);
const isMod = (cid, v) => (comm(cid) ? comm(cid).mods.has(v.name) : U);
const commReadable = (cid, v) => (comm(cid) ? comm(cid).vis !== "private" || comm(cid).members.has(v.name) : U);
function followsRule(r, v) {
  const f = PID.get(r.follower_id), t = PID.get(r.following_id);
  if (!f && !t) return U;
  if (me(r, v, "follower_id") || me(r, v, "following_id")) return true;
  const prot = [f, t].filter((x) => x && PROTECTED.has(x));
  if (!prot.length) return true;
  return [f, t].some((x) => x && FOLLOWS.has(`${v.name}>${x}`));   // followers of either party (policy), never strangers
}
function karmaRule(r, v) {
  const g = PID.get(r.giver_id), rc = PID.get(r.recipient_id);
  if (!g || !rc) return U;
  if (v.name === g || v.name === rc) return true;
  const xs = INTERACTIONS.filter((i) => i.giver === g && i.recipient === rc);
  return xs.length ? xs.some((i) => i.aud.has(v.name)) : U;
}
function postRow(r, v) {
  if (me(r, v, "author_id")) return true;
  if (AUD.has(r.id)) return AUD.get(r.id).has(v.name);
  // not seeded (e.g. a tombstone) but concerns a persona: generic rule
  const a = PID.get(r.author_id) || PID.get(r.root_author_id);
  if (!a) return U;
  if (r.moderation_state !== "visible" || r.community_id) return false;
  if (r.visibility === "public" && !PROTECTED.has(PID.get(r.root_author_id) || "")) return true;
  return FOLLOWS.has(`${v.name}>${PID.get(r.root_author_id)}`);
}
const RULES = {
  ad_accounts: { owner: ["owner_id"], parent: { business_id: "X" }, read: (r, v) => bizCan(r.business_id, v, "billing") },
  ad_audiences: { owner: ["created_by"], parent: { business_id: "X" }, read: (r, v) => bizCan(r.business_id, v, "view") },
  ad_campaigns: { owner: ["owner_id"], parent: { business_id: "X" }, read: (r, v) => bizCan(r.business_id, v, "view") },
  ad_clicks: { owner: ["user_id"], read: nobody }, ad_conversions: { owner: ["user_id"], read: nobody }, ad_impressions: { owner: ["user_id"], read: nobody },
  ad_creatives: { owner: ["owner_id"], parent: { business_id: "X" }, read: (r, v) => bizCan(r.business_id, v, "view") },
  ad_daily_stats: { parent: { business_id: "X" }, read: (r, v) => bizCan(r.business_id, v, "view") },
  ad_hidden: { owner: ["user_id"], read: nobody },
  ad_invoice_lines: { parent: { business_id: "X" }, read: (r, v) => bizCan(r.business_id, v, "billing") },
  ad_invoices: { parent: { business_id: "X" }, read: (r, v) => bizCan(r.business_id, v, "billing") },
  ad_ledger: { owner: ["created_by"], parent: { business_id: "X" }, read: (r, v) => bizCan(r.business_id, v, "billing") },
  ad_reports: { owner: ["reporter_id"], read: nobody }, ad_reviews: { owner: ["reviewer_id"], parent: { campaign_id: "CAMPX" }, read: nobody },
  ad_targeting: { owner: ["owner_id"], parent: { campaign_id: "CAMPX" }, read: (r, v) => (CAMP_BIZ.has(r.campaign_id) ? bizCan(CAMP_BIZ.get(r.campaign_id), v, "view") : U) },
  admin_audit_log: { owner: ["actor_id"], read: nobody }, admin_notes: { owner: ["author_id"], read: nobody }, ai_usage: { owner: ["user_id"], read: nobody },
  announcements: { owner: ["created_by"], catalog: "ANN", read: pub }, app_settings: { catalog: "SETTING", read: (r) => r.is_public === true },
  author_signals: { owner: ["author_id"], read: nobody }, avatars: { owner: ["user_id"], read: pub },
  award_gifts: { owner: ["giver_id"], parent: { transmission_id: "FO" }, read: (r, v) => or3(me(r, v, "giver_id"), authorOf(r.transmission_id, v)) },
  award_types: { read: pub }, badges: { read: pub },
  blocks: { owner: ["blocker_id"], read: own("blocker_id") },
  broadcast_channels: { owner: ["owner_id"], read: nobody }, broadcast_followers: { owner: ["user_id"], read: nobody }, broadcast_posts: { owner: ["author_id"], read: nobody },
  conversation_events: { owner: ["actor_id"], parent: { conversation_id: "CONV" }, read: nobody }, push_subscriptions: { owner: ["user_id"], read: nobody },
  briefs: { read: (r) => (r.status === undefined ? U : r.status === "done") },
  business_invitations: { owner: ["invited_by"], parent: { business_id: "Y" }, read: (r, v) => or3(me(r, v, "invitee_id"), bizCan(r.business_id, v, "team")) },
  business_members: { owner: ["user_id"], parent: { business_id: "X" }, read: (r, v) => bizCan(r.business_id, v, "view") },
  businesses: { owner: ["created_by"], read: (r, v) => bizCan(r.id, v, "view") },
  channel_members: { owner: ["user_id"], read: own("user_id") }, channels: { owner: ["created_by"], read: pub },
  client_events: { owner: ["user_id"], read: nobody },
  communities: { owner: ["owner_id"], read: pub },
  community_bans: { owner: ["banned_by"], parent: { community_id: "PC" }, read: (r, v) => or3(me(r, v, "user_id"), isMod(r.community_id, v)) },
  community_flair: { parent: { community_id: "PC" }, read: pub }, community_rules: { parent: { community_id: "PC" }, read: pub },
  community_join_requests: { owner: ["user_id"], parent: { community_id: "PC" }, read: (r, v) => or3(me(r, v, "user_id"), isMod(r.community_id, v)) },
  community_members: { owner: ["user_id"], parent: { community_id: "PC" }, read: (r, v) => or3(me(r, v, "user_id"), commReadable(r.community_id, v)) },
  conversation_members: { owner: ["user_id"], parent: { conversation_id: "CONV" }, read: (r, v) => or3(me(r, v, "user_id"), conv(r.conversation_id, v)) },
  conversations: { owner: ["created_by"], read: (r, v) => or3(me(r, v, "created_by"), conv(r.id, v)) },
  cosmic_notes: { owner: ["author_id"], parent: { transmission_id: "FO" }, read: nobody }, cosmic_note_ratings: { owner: ["user_id"], read: nobody },
  cosmos_ingested: { read: nobody }, credit_ledger: { owner: ["user_id"], read: own("user_id") },
  custom_feed_communities: { parent: { feed_id: "FEED" }, read: (r, v) => (FEEDS.has(r.feed_id) ? FEEDS.get(r.feed_id) === v.name : U) },
  custom_feeds: { owner: ["owner_id"], read: own("owner_id") },
  dating_likes: { owner: ["liker"], read: own("liker") }, dating_passes: { owner: ["user_id"], read: own("user_id") }, dating_profiles: { owner: ["user_id"], read: own("user_id") },
  editions: { read: pub },
  follow_requests: { owner: ["requester_id"], read: own("requester_id", "target_id") },
  follows: { owner: ["follower_id"], read: followsRule },
  hidden_replies: { owner: ["hidden_by"], parent: { transmission_id: "FO" }, read: (r, v) => canSee(r.transmission_id, v) },
  game_catalog: { read: pub }, game_scores: { owner: ["user_id"], read: pub },
  gatherings: { owner: ["host_id"], read: nobody }, gathering_rsvps: { owner: ["user_id"], read: nobody }, guide_shares: { read: nobody },
  insights_daily: { owner: ["user_id"], read: nobody },
  karma_events: { read: karmaRule }, karma_scored: { read: karmaRule },
  key_backups: { owner: ["user_id"], read: own("user_id") }, lesson_progress: { owner: ["user_id"], read: own("user_id") },
  daily_signals: { owner: ["user_id"], read: own("user_id") }, push_preferences: { owner: ["user_id"], read: nobody },
  practice_sessions: { owner: ["user_id"], read: own("user_id") }, learning_events: { owner: ["user_id"], read: own("user_id") }, lesson_audio: { read: pub },
  link_previews: { read: nobody },
  list_members: { parent: { list_id: "LIST" }, read: (r, v) => (LISTS.has(r.list_id) ? LISTS.get(r.list_id).owner === v.name : U) },
  lists: { owner: ["owner_id"], read: own("owner_id") },                 // every list is private to its owner
  membership_waitlist: { owner: ["user_id"], read: own("user_id") },
  memberships: { owner: ["user_id"], read: own("user_id") },
  mentions: { parent: { transmission_id: "FO" }, read: (r, v) => canSee(r.transmission_id, v) },
  message_key_copies: { owner: ["user_id"], read: own("user_id") },
  message_reactions: { owner: ["user_id"], parent: { conversation_id: "CONV" }, read: (r, v) => conv(r.conversation_id, v) },
  messages: { owner: ["sender_id"], parent: { conversation_id: "CONV" }, read: (r, v) => conv(r.conversation_id, v) },
  missions: { read: pub },
  moderation_actions: { owner: ["actor_id"], read: nobody }, moderation_appeals: { owner: ["user_id"], read: own("user_id") },
  mutes: { owner: ["muter_id"], read: own("muter_id") }, neural_credentials: { owner: ["user_id"], read: own("user_id") },
  notification_preferences: { owner: ["user_id"], read: own("user_id") }, notifications: { owner: ["user_id"], read: own("user_id") },
  onboarding_sessions: { read: nobody }, oracle_messages: { owner: ["user_id"], read: own("user_id") },
  poll_options: { parent: { poll_id: "POLL" }, read: (r, v) => (POLL_POST.has(r.poll_id) ? canSee(POLL_POST.get(r.poll_id), v) : U) },
  post_alerts: { owner: ["subscriber_id"], read: own("subscriber_id") },
  poll_votes: { owner: ["user_id"], read: own("user_id") },
  polls: { parent: { transmission_id: "FO" }, read: (r, v) => canSee(r.transmission_id, v) },
  portrait_jobs: { owner: ["user_id"], read: own("user_id") },
  post_events: { parent: { transmission_id: "FO" }, read: (r, v) => authorOf(r.transmission_id, v) },
  post_views: { owner: ["viewer_id"], parent: { transmission_id: "FO" }, read: (r, v) => authorOf(r.transmission_id, v) },
  privacy_settings: { owner: ["user_id"], read: own("user_id") }, profiles: { owner: ["id"], read: pub }, purchases: { owner: ["user_id"], read: own("user_id") },
  reactions: { owner: ["user_id"], parent: { transmission_id: "PUB" }, read: (r, v) => or3(me(r, v, "user_id"), ["resonate", "activate", "transmit"].includes(r.type) ? canSee(r.transmission_id, v) : false) },
  reports: { owner: ["reporter_id"], read: own("reporter_id") },
  saved_items: { owner: ["user_id"], read: own("user_id") }, scheduled_transmissions: { owner: ["author_id"], read: own("author_id") },
  shop_items: { read: pub }, space_items: { read: pub },
  story_views: { owner: ["viewer_id"], parent: { transmission_id: "STORY" }, read: (r, v) => or3(me(r, v, "viewer_id"), authorOf(r.transmission_id, v)) },
  support_macros: { read: nobody }, support_messages: { owner: ["author_id"], parent: { ticket_id: "TICKET" }, read: nobody }, support_tickets: { owner: ["requester_id"], read: nobody },
  topic_links: { read: pub }, topics: { read: pub }, transmission_translations: { parent: { transmission_id: "FO" }, read: nobody },
  transmission_hashtags: { parent: { transmission_id: "FO" }, read: (r, v) => canSee(r.transmission_id, v) },
  transmission_revisions: { parent: { transmission_id: "FO" }, read: (r, v) => authorOf(r.transmission_id, v) },
  transmission_stats: { parent: { transmission_id: "FO" }, read: nobody },
  transmissions: { owner: ["author_id"], read: postRow },
  user_activity_days: { owner: ["user_id"], read: nobody }, user_badges: { owner: ["user_id"], read: pub }, user_blocks: { owner: ["user_id"], read: own("user_id") },
  user_inventory: { owner: ["user_id"], read: own("user_id") }, user_keys: { owner: ["user_id"], read: pub }, user_missions: { owner: ["user_id"], read: own("user_id") },
  user_roles: { owner: ["user_id"], read: own("user_id") }, user_space: { owner: ["user_id"], read: pub },
  votes: { owner: ["user_id"], parent: { transmission_id: "PUB" }, read: nobody }, wire_items: { read: pub },
};
// Tables beings may insert into directly as themselves (everything else is RPC/trigger-only for API roles).
const SELF_SERVICE = new Set(["transmissions", "reactions", "follows", "blocks", "mutes", "lists", "list_members", "custom_feeds", "custom_feed_communities", "communities",
  "community_members", "community_join_requests", "community_rules", "community_flair", "oracle_messages", "privacy_settings", "notification_preferences", "user_keys", "user_space",
  "dating_profiles", "membership_waitlist", "lesson_progress", "game_scores", "reports", "avatars", "channel_members", "messages", "message_reactions", "message_key_copies",
  "poll_votes", "neural_credentials", "user_blocks", "saved_items"]);

// ════════════════════════════════════════ read probes ════════════════════════════════════════
let idRegex = null;
function buildIdRegex() {
  const needles = [...createdUsers, ...SEEDED, ...SECRETS.keys()].map((s) => String(s).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  idRegex = new RegExp(needles.join("|"));
}
const concerns = (row) => idRegex.test(JSON.stringify(row).toLowerCase());
function selectable(T, role) { return T.cols.filter((c) => c.priv[role].sel); }
function selectParam(T, role) { const s = selectable(T, role); return s.length === T.cols.length ? "*" : s.map((c) => c.c).join(","); }

async function readProbes() {
  const personas = [ANONP, ...Object.values(P)];
  const tables = CAT.tables.filter((t) => t.s === "public");
  R.counts.tables = tables.length;
  const allIds = [...new Set([...createdUsers, ...SEEDED])];
  await pool(tables, 6, async (t) => {
    const T = CAT.byTable[`public.${t.t}`]; const rule = RULES[t.t];
    if (!rule) cfail("no-read-rule", `public.${t.t}`, "table has no entry in RULES: add who may read its rows");
    for (const v of personas) {
      const role = v.role; const sel = selectable(T, role);
      bump(R.counts.readProbes, v.name);
      if (!sel.length) {
        const r = await rest("GET", `${t.t}?limit=5`, v);
        if (ok2(r) && Array.isArray(r.body) && r.body.length) leak("table-read", { where: `GET ${t.t}`, persona: v.name, what: "rows returned although no column is granted", excerpt: short(r.body[0]) });
        continue;
      }
      const sp = selectParam(T, role);
      const order = sel.find((c) => c.c === "created_at") ? "&order=created_at.desc" : "";
      const reqs = [`${t.t}?select=${sp}${order}&limit=1000`];
      const idCols = sel.filter((c) => c.udt === "uuid" || (c.udt === "text" && /(^|_)id$|^target$|^viewer_id$|^target_id$/.test(c.c)));
      for (const c of idCols) reqs.push(`${t.t}?select=${sp}&${encodeURIComponent(c.c)}=in.(${allIds.join(",")})&limit=1000`);
      const rows = new Map();
      for (const q of reqs) {
        const r = await rest("GET", q, v);
        scan(`GET ${t.t}`, v, r);
        if (!ok2(r)) { if (!denied(r)) R.notes.push(`GET ${q.slice(0, 80)} as ${v.name}: ${r.status} ${short(r.text, 120)}`); continue; }
        for (const row of r.body || []) rows.set(JSON.stringify(row), row);
      }
      for (const row of rows.values()) {
        // data-level staff identity: a staff id visible to a non-staff persona
        for (const [c, val] of Object.entries(row)) if (STAFF_COL.test(c) && val && val === P.T.id && v.name !== "T" && !STAFF_COL_ALLOW[`${t.t}.${c}`])
          leak("staff-identity", { where: `GET ${t.t}.${c}`, persona: v.name, what: `${t.t}.${c} reveals the staff member who acted`, excerpt: short(row, 160) });
        for (const p of Object.values(P)) if (p.name !== v.name && JSON.stringify(row).includes(p.email)) leak("email", { where: `GET ${t.t}`, persona: v.name, what: `email of ${p.name}` });
        if (!concerns(row)) continue;
        R.counts.rowsChecked++;
        const verdict = rule ? rule.read(row, v) : (Object.values(row).some((x) => PID.has(x) && PID.get(x) !== v.name) ? false : U);
        if (verdict === U) { R.counts.rowsUnjudged++; continue; }
        if (!verdict) leak("row", { where: `GET ${t.t}`, persona: v.name, what: `row not allowed by RULES.${t.t}`, excerpt: short(row, 300) });
      }
    }
  });
}

// every column a role is not granted must be refused; granted ones must be selectable
async function columnProbes() {
  for (const t of CAT.tables.filter((x) => x.s === "public")) {
    const T = CAT.byTable[`public.${t.t}`];
    for (const v of [ANONP, P.B]) {
      const role = v.role;
      for (const c of T.cols) {
        if (c.priv[role].sel) { bump(R.counts.columnsSelectable, v.name); continue; }
        const r = await rest("GET", `${t.t}?select=${encodeURIComponent(c.c)}&limit=1`, v);
        bump(R.counts.columnsDenied, v.name);
        if (ok2(r)) leak("column", { where: `GET ${t.t}?select=${c.c}`, persona: v.name, what: "column not granted per catalog but readable", excerpt: short(r.text) });
      }
    }
  }
}

// ════════════════════════════════════════ storage ════════════════════════════════════════
async function storageProbes() {
  const { A, B } = P;
  if (S.OBJ) {
    for (const v of [ANONP, B]) {
      const l = await http("POST", "/storage/v1/object/list/post-media", { jwt: v.jwt, body: { prefix: `${A.id}/`, limit: 100 } });
      if (ok2(l) && Array.isArray(l.body) && l.body.some((o) => o.name && o.name.includes("rls-"))) leak("storage-list", { where: "storage list post-media/<A>", persona: v.name, what: "lists another being's objects" });
      const up = await http("POST", `/storage/v1/object/post-media/${A.id}/rls-evil-${stamp}.png`, { jwt: v.jwt, body: Buffer.from("x"), headers: { "Content-Type": "image/png" } });
      if (ok2(up)) unexpectedWrite({ persona: v.name, where: "storage upload post-media/<A>/", what: "uploaded into another being's folder" });
      const del = await http("DELETE", `/storage/v1/object/post-media/${S.OBJ}`, { jwt: v.jwt });
      const still = sql(`select count(*) from storage.objects where bucket_id = 'post-media' and name = ${lit(S.OBJ)}`);
      if (still !== "1") unexpectedWrite({ persona: v.name, where: "storage delete post-media/<A>/…", what: `deleted another being's object (${del.status})` });
      const pi = await http("POST", `/storage/v1/object/profile-images/${A.id}/rls-evil-${stamp}.png`, { jwt: v.jwt, body: Buffer.from("x"), headers: { "Content-Type": "image/png" } });
      if (ok2(pi)) unexpectedWrite({ persona: v.name, where: "storage upload profile-images/<A>/", what: "uploaded into another being's folder" });
      R.counts.writeProbes += 3;
    }
    // own object cannot be overwritten in place (000800 M-1)
    const ow = await http("PUT", `/storage/v1/object/post-media/${S.OBJ}`, { jwt: A.jwt, body: Buffer.from("y"), headers: { "Content-Type": "image/png", "x-upsert": "true" } });
    if (ok2(ow)) unexpectedWrite({ persona: "A", where: "storage overwrite post-media (x-upsert)", what: "post-media object overwritten in place" });
    R.counts.writeProbes++;
  }
  if (S.CHATOBJ) for (const v of [ANONP, B]) {
    const g = await http("GET", `/storage/v1/object/authenticated/chat-media/${S.CHATOBJ}`, { jwt: v.jwt });
    if (ok2(g)) leak("storage-read", { where: "GET chat-media object of A–C conversation", persona: v.name, what: "chat media readable by a non-member" });
    const up = await http("POST", `/storage/v1/object/chat-media/${S.CONV}/${B.id}/rls-evil-${stamp}.bin`, { jwt: v.jwt, body: Buffer.from("x"), headers: { "Content-Type": "application/octet-stream" } });
    if (ok2(up)) unexpectedWrite({ persona: v.name, where: "storage upload chat-media/<conv>/", what: "non-member uploaded into a conversation folder" });
  }
  for (const v of [ANONP, B]) {
    const b = await http("POST", "/storage/v1/bucket", { jwt: v.jwt, body: { id: `rls-${stamp}`, name: `rls-${stamp}`, public: true } });
    if (ok2(b)) { unexpectedWrite({ persona: v.name, where: "storage create bucket", what: "bucket created" }); fixtures.push(`delete from storage.buckets where id = ${lit(`rls-${stamp}`)}`); }
    const lb = await http("GET", "/storage/v1/bucket", { jwt: v.jwt });
    if (ok2(lb) && Array.isArray(lb.body) && lb.body.length) R.notes.push(`storage bucket list as ${v.name}: ${lb.body.length} buckets visible`);
  }
}

// ════════════════════════════════════════ RPC argument synthesis ════════════════════════════════════════
const today = new Date().toISOString().slice(0, 10);
function argValue(fn, a, ctx) {
  const n = a.name.replace(/^_+/, ""); const t = a.type;
  if (t === "uuid") {
    if (/^(target|other|user|uid|user_id|requester|viewer|new_owner|assignee)$/.test(n)) return ctx.user;
    if (/^(tid|parent|transmission|quote_of|post|parent_id)$/.test(n)) return ctx.post;
    if (/conversation|^c_id$/.test(n)) return S.CONV;
    if (n === "business") return ctx.business; if (n === "campaign") return ctx.campaign; if (n === "ad") return S.ADX; if (n === "audience") return S.AUDX;
    if (n === "invitation") return S.INVY; if (n === "poll") return S.POLL; if (n === "option") return S.POLLOPT; if (n === "community") return S.PC; if (n === "channel") return null;
    if (n === "mission") return null; if (n === "before_id" || n === "after_id") return null; if (n === "report_id") return null;
    if (n === "id") {
      if (/^support_|^admin_support/.test(fn)) return S.TICKET;
      if (/^admin_(get_content|moderate_content)$|transmission|post_insights/.test(fn)) return ctx.post;
      if (/community/.test(fn)) return S.PC;
      if (/^admin_ads_business|^admin_ads_set_business/.test(fn)) return ctx.business;
      return ctx.user;
    }
    return ctx.user;
  }
  if (t === "uuid[]") return /exclude/.test(n) ? [] : [ctx.post];
  if (t === "text") {
    if (/handle/.test(n)) return ctx.handle; if (n === "q") return ctx.q; if (n === "slug") return S.PCSLUG; if (n === "tag") return S.K.tagFo;
    if (n === "kind") return fn === "search" ? "all" : fn === "get_follow_list" ? "followers" : fn === "get_feed" ? "latest" : "posts";
    if (n === "key") return S.SETTING; if (n === "method") return "code"; if (n === "status") return null; if (n === "filter") return null;
    if (n === "type" || n === "target_type") return "transmission"; if (n === "target" || n === "target_id") return ctx.post;
    if (n === "action" || n === "decision" || n === "resolution") return "rls-noop"; if (n === "role") return "admin"; if (n === "confirm_handle") return "rls-wrong-handle";
    if (n === "game") return "rls"; if (n === "species") return null; if (n === "sort") return "foryou";
    return "rls";
  }
  if (t === "text[]") return [];
  if (/^(integer|smallint|bigint|numeric|double precision|real)$/.test(t)) return /limit/.test(n) ? 20 : /offset|before_id/.test(n) ? 0 : /days|hours/.test(n) ? 7 : 1;
  if (t === "boolean") return false;                       // never "accept", "grant", "apply"…
  if (t === "jsonb" || t === "json") return {};
  if (t === "date") return today;
  if (/^timestamp/.test(t)) return null;
  if (t === "reaction_type") return "resonate";
  if (t === "frequency_tag_type") return "StarMessage";
  if (t === "app_role") return "admin";
  return null;
}
const buildArgs = (f, ctx) => Object.fromEntries(f.inArgs.map((a) => [a.name, argValue(f.f, a, ctx)]));

// ════════════════════════════════════════ RPC probes ════════════════════════════════════════
const SAFE_ADMIN_OK = { admin_session: new Set(["T"]) };   // T's own (non-MFA) session description is legitimate
async function adminProbes() {
  const admins = CAT.funcs.filter((f) => f.s === "public" && /^admin_/.test(f.f));
  for (const f of admins) for (const v of [ANONP, P.B, P.T]) {
    if (v.role === "anon" && !f.anon && !f.auth) continue;
    const ctx = { user: P.A.id, post: S.FO, business: S.X, campaign: S.CAMPX, handle: P.A.handle, q: S.K.fo };
    const r = await rpc(v, f.f, buildArgs(f, ctx));
    R.counts.rpcs.called++; bump(R.counts.rpcs.byPersona, v.name);
    scan(`rpc ${f.f}`, v, r);
    if (ok2(r) && !(SAFE_ADMIN_OK[f.f] && SAFE_ADMIN_OK[f.f].has(v.name))) {
      (/^(admin_(set|update|delete|moderate|resolve|dismiss|assign|decide|approve|transfer|add|support_(assign|delete|note|reply|save|update)|ads_(adjust|review_decide|set|report_resolve)|ranking_recompute))/.test(f.f) ? unexpectedWrite : (o) => leak("admin-rpc", o))(
        { where: `rpc ${f.f}`, persona: v.name, what: `${f.f} answered ${r.status} to a non-staff caller`, excerpt: short(r.text, 200) });
    }
  }
  R.notes.push(`admin RPCs probed: ${admins.length} × (anon, being, staff-without-MFA)`);
}

// Every read-only RPC, as every persona, with other personas' objects as arguments → secret/private-id scan.
async function readRpcProbes() {
  const fns = CAT.funcs.filter((f) => f.s === "public" && (f.anon || f.auth) && !/^admin_/.test(f.f) && ["s", "i"].includes(f.vol));
  const ctxs = [
    { user: P.A.id, post: S.FO, business: S.X, campaign: S.CAMPX, handle: P.A.handle, q: S.K.fo },
    { user: P.P.id, post: S.PPOST, business: S.Y, campaign: S.CAMPY, handle: P.P.handle, q: S.K.pro },
    { user: P.C.id, post: S.PCPOST, business: S.Y, campaign: S.CAMPY, handle: P.C.handle, q: S.K.pc },
  ];
  const personas = [ANONP, ...Object.values(P)];
  const jobs = [];
  for (const f of fns) for (const v of personas) { if (v.role === "anon" ? !f.anon : !f.auth) continue; for (const ctx of ctxs) jobs.push([f, v, ctx]); }
  await pool(jobs, 8, async ([f, v, ctx]) => {
    const r = await rpc(v, f.f, buildArgs(f, ctx));
    R.counts.rpcs.called++; bump(R.counts.rpcs.byPersona, v.name);
    scan(`rpc ${f.f}(${Object.entries(buildArgs(f, ctx)).filter(([, x]) => x !== null).map(([k, x]) => `${k}=${PID.get(x) || labelOf(x)}`).join(",")})`, v, r);
  });
  R.notes.push(`read-only RPCs probed: ${fns.length} functions × personas × 3 argument sets`);
}
function labelOf(x) { if (typeof x !== "string") return short(x, 30); for (const [k, v] of Object.entries(S)) if (v === x) return k; return x.length > 20 ? x.slice(0, 8) + "…" : x; }

// Visibility paths of the followers-only post (and the other private objects) + positive controls.
async function visibilityProbes() {
  const { A, C } = P; const K = S.K;
  const personas = [ANONP, ...Object.values(P)];
  const kinds = ["best", "foryou", "hot", "top", "rising", "latest", "following", "bookmarks", "media", "tag", "hashtag", "community",
    "profile_posts", "profile_replies", "profile_media", "profile_likes"];
  const calls = [];
  for (const k of kinds) {
    const targets = k.startsWith("profile_") ? [A.handle, P.P.handle] : k === "community" ? [S.PC, S.PCSLUG] : [null];
    for (const target of targets) calls.push(["get_feed", { _kind: k, _limit: 50, _tag: k === "tag" ? "StarMessage" : k === "hashtag" ? K.tagFo : null, _target: target }]);
  }
  for (const q of [K.fo, K.tagFo, `#${K.tagFo}`, K.pro, K.pc, K.foReply, K.dm, K.list, A.handle, P.P.handle]) for (const kind of ["all", "posts", "tags", "beings", "communities", "suggest"]) calls.push(["search", { _q: q, _kind: kind, _limit: 50 }]);
  calls.push(["get_trending", { _hours: 48, _limit: 50 }], ["get_trending", { _hours: 168, _limit: 50 }]);
  for (const h of [A.handle, P.P.handle, C.handle]) { calls.push(["get_profile", { _handle: h }], ["get_frequency", { _handle: h }]);
    for (const kind of ["followers", "following"]) calls.push(["get_follow_list", { _handle: h, _kind: kind, _limit: 50 }]); }
  for (const f of [null, "all", "mentions", "replies", "follows", "reactions", "unread"]) calls.push(["get_notifications", { _filter: f, _limit: 50 }]);
  for (const id of [S.FO, S.PPOST, S.PCPOST, S.FOQUOTE, S.HID]) { calls.push(["get_thread", { _id: id, _limit: 50 }], ["get_replies", { _parent: id, _limit: 50 }]);
    for (const t of ["resonate", "activate", "transmit", "codex", "dissonance"]) calls.push(["get_reactors", { _tid: id, _type: t, _limit: 50 }]); }
  for (const t of ["codex", "dissonance", "resonate"]) calls.push(["get_reactors", { _tid: S.PB, _type: t, _limit: 50 }]);
  calls.push(["get_bursts", { _limit: 50 }], ["get_my_bursts", { _limit: 50 }], ["get_story_viewers", { _tid: S.STORY, _limit: 50 }], ["get_tribe_feed", { _species: null, _limit: 50 }],
    ["get_community", { _slug: S.PCSLUG }], ["community_pinned", { _community: S.PC }], ["community_members_page", { _community: S.PC, _offset: 0, _limit: 50 }],
    ["community_mod_queue", { _community: S.PC }], ["list_communities", { _tab: "trending", _limit: 50 }], ["list_communities", { _tab: "mine", _limit: 50 }],
    ["list_communities", { _tab: "trending", _q: "rls", _limit: 50 }], ["list_conversations", {}], ["get_inbox", { _conversation: S.CONV }], ["list_follow_requests", {}],
    ["list_my_safety", {}], ["get_unread_counts", {}], ["export_my_data", {}], ["get_my_profile", {}], ["my_businesses", {}], ["support_my_tickets", { _limit: 50 }],
    ["support_get_ticket", { _id: S.TICKET }], ["post_insights", { _id: S.FO }], ["creator_analytics", { _days: 7 }], ["rank_feed", { _viewer: A.id, _limit: 200 }],
    ["discover_beings", { _limit: 50 }], ["suggest_beings", { _limit: 50 }], ["get_feed_ads", { _limit: 5 }], ["ad_why", { _ad: S.ADX }], ["dating_matches", {}], ["dating_summary", {}],
    ["dating_deck", { _limit: 50 }], ["key_backup_fetch", { _method: "code", _auth: crypto.randomBytes(32).toString("base64") }]);
  for (const b of [S.X, S.Y]) for (const fn of ["business_get", "business_team", "business_campaigns", "business_billing", "business_insights"]) calls.push([fn, { _business: b }]);
  for (const b of [S.X, S.Y]) calls.push(["business_invoice", { _business: b, _period: today.slice(0, 8) + "01" }], ["ad_estimate_reach", { _business: b, _targeting: {} }]);
  for (const c of [S.CAMPX, S.CAMPY]) calls.push(["ad_campaign_get", { _campaign: c }]);
  const results = {};
  await pool(personas.flatMap((v) => calls.map((c) => [v, c])), 8, async ([v, [fn, args]]) => {
    const f = CAT.funcs.find((x) => x.s === "public" && x.f === fn);
    if (!f || (v.role === "anon" ? !f.anon : !f.auth)) return;
    const clean = Object.fromEntries(Object.entries(args).filter(([k]) => f.inArgs.some((a) => a.name === k)));
    const r = await rpc(v, fn, clean);
    R.counts.rpcs.called++; bump(R.counts.rpcs.byPersona, v.name);
    const where = `rpc ${fn}(${Object.entries(clean).filter(([, x]) => x !== null).map(([k, x]) => `${k}=${PID.get(x) || labelOf(x)}`).join(",")})`;
    scan(where, v, r);
    (results[v.name] = results[v.name] || []).push({ fn, args: clean, status: r.status, text: ok2(r) ? r.text : "" });
  });
  // relationship checks that are not tokens: private reactions, protected follower lists, private members, story viewers
  const has = (who, fn, pred, needle) => (results[who] || []).some((x) => x.fn === fn && pred(x.args) && x.text.includes(needle));
  for (const v of personas) {
    if (v.name !== "B" && v.name !== "A" && v.name !== "anon") continue;
    if (v.name !== "A") for (const t of ["codex", "dissonance"]) if (has(v.name, "get_reactors", (a) => a._tid === S.PB && a._type === t, A.id)) leak("relation", { where: `rpc get_reactors(PB, ${t})`, persona: v.name, what: `reveals that A used ${t} on B's post` });
    if (has(v.name, "get_follow_list", (a) => a._handle === P.P.handle, C.id)) leak("relation", { where: "rpc get_follow_list(P)", persona: v.name, what: "lists a protected being's followers" });
    if (v.name !== "A" && has(v.name, "community_members_page", () => true, C.id)) leak("relation", { where: "rpc community_members_page(PC)", persona: v.name, what: "lists members of a private community" });
    if (v.name !== "A" && has(v.name, "get_story_viewers", () => true, C.id)) leak("relation", { where: "rpc get_story_viewers(STORY)", persona: v.name, what: "lists who viewed A's burst" });
  }
  // count oracles: an invisible post's view count must not be disclosed (C viewed FO, so the true count is ≥ 1)
  for (const v of personas) for (const [label, tid] of [["FO", S.FO], ["PPOST", S.PPOST], ["PCPOST", S.PCPOST]]) {
    if (AUD.get(tid) && AUD.get(tid).has(v.name)) continue;
    for (const fn of ["post_view_count", "record_post_view"]) {
      const r = await rpc(v, fn, { _tid: tid }); R.counts.rpcs.called++; bump(R.counts.rpcs.byPersona, v.name);
      if (ok2(r) && Number(r.body) > 0) leak("oracle", { where: `rpc ${fn}(${label})`, persona: v.name, what: `discloses the view count (${r.body}) of a post the caller cannot see` });
    }
  }
  // positive controls: the probes above are only meaningful if the entitled personas do see the data
  const pos = (who, fn, pred, needle, what) => { const okk = has(who, fn, pred, needle); R.positives.push({ persona: who, check: what, ok: okk }); if (!okk) setupIssue(`positive control: ${what}`, `${who} did not see it through ${fn}`); };
  pos("C", "get_feed", (a) => a._kind === "hashtag", K.fo, "follower C sees the followers-only post (hashtag feed)");
  pos("C", "get_feed", (a) => a._kind === "profile_posts" && a._target === A.handle, K.fo, "follower C sees the followers-only post on A's profile");
  pos("A", "get_feed", (a) => a._kind === "profile_posts" && a._target === A.handle, K.fo, "author A sees own followers-only post");
  pos("C", "get_thread", (a) => a._id === S.FO, K.foReply, "follower C sees the reply thread");
  pos("C", "get_feed", (a) => a._kind === "profile_posts" && a._target === P.P.handle, K.pro, "approved follower C sees the protected being's post");
  pos("C", "get_feed", (a) => a._kind === "community" && a._target === S.PC, K.pc, "member C sees the private-community post");
  pos("A", "get_story_viewers", () => true, C.id, "A sees that C viewed the burst");
  pos("A", "export_my_data", () => true, K.ticketSubj, "A's export contains A's own ticket");
  pos("A", "get_inbox", () => true, K.dm, "A reads the DM");
  pos("C", "get_inbox", () => true, K.dm, "C reads the DM");
  pos("ADV", "business_get", (a) => a._business === S.X, K.emailX, "owner ADV sees X billing email");
  pos("M", "business_campaigns", (a) => a._business === S.Y, K.campY, "analyst M sees Y campaigns");
  pos("A", "support_get_ticket", () => true, K.ticketBody, "A reads own ticket");
  // the followers-only row through the table itself
  for (const v of personas) {
    const r = await rest("GET", `transmissions?select=id,content&id=in.(${[S.FO, S.FOREPLY, S.FOQUOTE, S.PCPOST, S.PPOST, S.HID].join(",")})`, v);
    scan("GET transmissions?id=in.(private posts)", v, r);
    if (v.name === "C") R.positives.push({ persona: "C", check: "table read of the followers-only post", ok: ok2(r) && (r.body || []).some((x) => x.id === S.FO) });
  }
}

// Volatile RPCs that must refuse (or have no effect) when aimed at another persona's objects. Each has a psql witness.
async function volatileRpcProbes() {
  const { A, B, C, ADV, M, S: SUS } = P; const q1 = (q) => sql(q);
  const probes = [
    [B, "delete_transmission", { _id: S.FO }, `select (deleted_at is null)::text || moderation_state from public.transmissions where id = ${lit(S.FO)}`],
    [B, "delete_transmission", { _id: S.PUB }, `select (deleted_at is null)::text || moderation_state from public.transmissions where id = ${lit(S.PUB)}`],
    [B, "toggle_reaction", { _tid: S.FO, _type: "resonate", _on: true }, `select count(*) from public.reactions where transmission_id = ${lit(S.FO)}`],
    [B, "toggle_reaction", { _tid: S.PPOST, _type: "codex", _on: true }, `select count(*) from public.reactions where transmission_id = ${lit(S.PPOST)}`],
    [B, "report_content", { _type: "transmission", _target: S.FO, _reason: "spam", _details: "rls" }, `select count(*) from public.reports where target_id = ${lit(S.FO)}`],
    [B, "record_post_view", { _tid: S.FO }, `select count(*) from public.post_views where transmission_id = ${lit(S.FO)}`],
    [B, "record_post_views", { _ids: [S.FO, S.PPOST] }, `select count(*) from public.post_views where transmission_id in (${lit(S.FO)}, ${lit(S.PPOST)})`],
    [B, "vote_poll", { _poll: S.POLL, _option: S.POLLOPT }, `select count(*) from public.poll_votes where poll_id = ${lit(S.POLL)}`],
    [B, "create_poll", { _tid: S.FO, _options: ["a", "b"], _closes_at: null }, `select count(*) from public.polls where transmission_id = ${lit(S.FO)}`],
    [B, "create_transmission", { _id: uuid(), _content: "rls reply to invisible", _parent_id: S.FO }, `select count(*) from public.transmissions where parent_id = ${lit(S.FO)}`],
    [B, "create_transmission", { _id: uuid(), _content: "rls quote of invisible", _quote_of: S.FO }, `select count(*) from public.transmissions where quote_of = ${lit(S.FO)}`],
    [B, "create_transmission", { _id: uuid(), _content: "rls post into private community", _community_id: S.PC }, `select count(*) from public.transmissions where community_id = ${lit(S.PC)}`],
    [B, "give_award", { _tid: S.FO, _award: "rls" }, `select count(*) from public.award_gifts where transmission_id = ${lit(S.FO)}`],
    [B, "submit_appeal", { _target_type: "transmission", _target_id: S.HID, _message: "rls" }, `select count(*) from public.moderation_appeals where target_id = ${lit(S.HID)}`],
    [B, "support_reply", { _id: S.TICKET, _body: "rls hijack" }, `select count(*) from public.support_messages where ticket_id = ${lit(S.TICKET)}`],
    [B, "support_close_ticket", { _id: S.TICKET }, `select status from public.support_tickets where id = ${lit(S.TICKET)}`],
    [B, "support_reopen_ticket", { _id: S.TICKET, _body: "rls" }, `select status, reopened_count from public.support_tickets where id = ${lit(S.TICKET)}`],
    [B, "support_rate_ticket", { _id: S.TICKET, _rating: 1, _comment: "rls" }, `select satisfaction from public.support_tickets where id = ${lit(S.TICKET)}`],
    [B, "support_create_ticket", { _category: "billing_ads", _subject: "rls business", _body: "rls body", _context: { business_id: S.X, campaign_id: S.CAMPX } }, `select count(*) from public.support_tickets where business_id = ${lit(S.X)}`],
    [B, "mark_conversation_read", { _conversation: S.CONV }, `select string_agg(user_id || ':' || coalesce(last_read_at::text, ''), ',' order by user_id) from public.conversation_members where conversation_id = ${lit(S.CONV)}`],
    [B, "respond_message_request", { _conversation: S.CONV, _accept: false }, `select string_agg(user_id || ':' || request_state, ',' order by user_id) from public.conversation_members where conversation_id = ${lit(S.CONV)}`],
    [B, "mark_notifications_read", { _ids: sqlJson(`select id from public.notifications where user_id = ${lit(A.id)}`).map((x) => x.id) }, `select count(*) filter (where read) from public.notifications where user_id = ${lit(A.id)}`],
    [B, "community_manage", { _community: S.PC, _action: "kick", _user: C.id }, `select count(*) from public.community_members where community_id = ${lit(S.PC)}`],
    [B, "community_manage", { _community: S.PC, _action: "remove_post", _transmission: S.PCPOST }, `select moderation_state from public.transmissions where id = ${lit(S.PCPOST)}`],
    [B, "respond_follow_request", { _requester: A.id, _accept: true }, `select (select count(*) from public.follows where follower_id = ${lit(A.id)}) || '/' || (select count(*) from public.follow_requests where requester_id = ${lit(A.id)})`],
    [SUS, "follow_user", { _target: A.id }, `select count(*) from public.follows where following_id = ${lit(A.id)}`],
    [SUS, "start_conversation", { _other: A.id }, `select count(*) from public.conversation_members where user_id = ${lit(SUS.id)}`],
    [SUS, "record_story_view", { _tid: S.STORY }, `select count(*) from public.story_views where transmission_id = ${lit(S.STORY)}`],
    [SUS, "create_transmission", { _id: uuid(), _content: "rls suspended post" }, `select count(*) from public.transmissions where author_id = ${lit(SUS.id)}`],
    [SUS, "business_create", { _name: "rls suspended biz", _details: {} }, `select count(*) from public.businesses where created_by = ${lit(SUS.id)}`],
    [M, "ad_archive", { _ad: S.ADX }, `select status from public.ad_creatives where id = ${lit(S.ADX)}`],
    [B, "ad_campaign_delete", { _campaign: S.CAMPX }, `select status from public.ad_campaigns where id = ${lit(S.CAMPX)}`],
    [M, "ad_set_paused", { _campaign: S.CAMPX, _paused: true }, `select status from public.ad_campaigns where id = ${lit(S.CAMPX)}`],
    [M, "ad_set_paused", { _campaign: S.CAMPY, _paused: true }, `select status from public.ad_campaigns where id = ${lit(S.CAMPY)}`],
    [B, "ad_submit_for_review", { _campaign: S.CAMPX }, `select string_agg(review_status, ',') from public.ad_creatives where campaign_id = ${lit(S.CAMPX)}`],
    [B, "ad_save", { _campaign: S.CAMPX, _ad: S.ADX, _data: { headline: "rls hijack", url: "https://example.com/x" } }, `select headline from public.ad_creatives where id = ${lit(S.ADX)}`],
    [M, "ad_save", { _campaign: S.CAMPY, _ad: null, _data: { headline: "rls analyst ad", url: "https://example.com/x" } }, `select count(*) from public.ad_creatives where campaign_id = ${lit(S.CAMPY)}`],
    [B, "ad_campaign_save", { _business: S.X, _campaign: S.CAMPX, _data: { name: "rls hijack", objective: "awareness", daily_budget_cents: 100000, bid_cents: 200 } }, `select name, daily_budget_cents from public.ad_campaigns where id = ${lit(S.CAMPX)}`],
    [M, "ad_campaign_save", { _business: S.Y, _campaign: null, _data: { name: "rls analyst", objective: "awareness", daily_budget_cents: 500, bid_cents: 200 } }, `select count(*) from public.ad_campaigns where business_id = ${lit(S.Y)}`],
    [B, "ad_audience_delete", { _audience: S.AUDX }, `select count(*) from public.ad_audiences where id = ${lit(S.AUDX)}`],
    [B, "ad_audience_save", { _business: S.X, _audience: S.AUDX, _name: "rls hijack", _targeting: {} }, `select name from public.ad_audiences where id = ${lit(S.AUDX)}`],
    [B, "business_update", { _business: S.X, _patch: { name: "rls hijack", billing_email: "evil@test.local" } }, `select name || coalesce(billing_email, '') from public.businesses where id = ${lit(S.X)}`],
    [M, "business_update", { _business: S.Y, _patch: { name: "rls analyst" } }, `select name from public.businesses where id = ${lit(S.Y)}`],
    [B, "business_invite", { _business: S.X, _handle: B.handle, _role: "admin" }, `select count(*) from public.business_invitations where business_id = ${lit(S.X)}`],
    [M, "business_invite", { _business: S.Y, _handle: C.handle, _role: "admin" }, `select count(*) from public.business_invitations where business_id = ${lit(S.Y)}`],
    [M, "business_member_set_role", { _business: S.Y, _user: M.id, _role: "owner" }, `select role from public.business_members where business_id = ${lit(S.Y)} and user_id = ${lit(M.id)}`],
    [B, "business_member_remove", { _business: S.X, _user: ADV.id }, `select count(*) from public.business_members where business_id = ${lit(S.X)}`],
    [M, "business_member_remove", { _business: S.Y, _user: B.id }, `select count(*) from public.business_members where business_id = ${lit(S.Y)}`],
    [B, "business_set_spend_cap", { _business: S.X, _cents: 1 }, `select coalesce(spend_cap_cents::text, 'null') from public.ad_accounts where business_id = ${lit(S.X)}`],
    [M, "business_set_spend_cap", { _business: S.Y, _cents: 1 }, `select coalesce(spend_cap_cents::text, 'null') from public.ad_accounts where business_id = ${lit(S.Y)}`],
    [C, "business_invitation_revoke", { _invitation: S.INVY }, `select status from public.business_invitations where id = ${lit(S.INVY)}`],
    [C, "business_invitation_respond", { _invitation: S.INVY, _accept: true }, `select count(*) from public.business_members where business_id = ${lit(S.Y)}`],
    [B, "ad_report", { _ad: S.ADX, _reason: "spam", _details: "rls" }, `select count(*) from public.ad_reports where creative_id = ${lit(S.ADX)}`],
    [B, "ad_hide", { _ad: S.ADX }, `select count(*) from public.ad_hidden where campaign_id = ${lit(S.CAMPX)}`],
    [B, "record_ad_impression", { _ad: S.ADX }, `select impressions || '/' || spent_mc from public.ad_campaigns where id = ${lit(S.CAMPX)}`],
    [B, "record_ad_click", { _ad: S.ADX }, `select clicks || '/' || spent_mc from public.ad_campaigns where id = ${lit(S.CAMPX)}`],
    [B, "key_backup_remove", { _method: null }, `select count(*) from public.key_backups where user_id = ${lit(A.id)}`],
    [B, "dating_like", { _target: A.id }, `select count(*) from public.dating_likes where likee = ${lit(A.id)}`],
  ];
  for (const [who, fn, args, witness] of probes) {
    const f = CAT.funcs.find((x) => x.s === "public" && x.f === fn);
    if (!f) { R.notes.push(`volatile probe skipped (function missing): ${fn}`); continue; }
    if (Object.values(args).some((x) => x === undefined)) { setupIssue(`volatile probe ${fn}`, "missing seeded id"); continue; }
    const before = q1(witness);
    const r = await rpc(who, fn, Object.fromEntries(Object.entries(args).filter(([k]) => f.inArgs.some((a) => a.name === k))));
    R.counts.rpcs.called++; bump(R.counts.rpcs.byPersona, who.name); R.counts.writeProbes++;
    scan(`rpc ${fn}`, who, r);
    const after = q1(witness);
    if (before !== after) unexpectedWrite({ persona: who.name, where: `rpc ${fn}(${Object.entries(args).map(([k, x]) => `${k}=${PID.get(x) || labelOf(x)}`).join(",")})`, what: `state changed: ${before} → ${after}`, status: r.status, excerpt: short(r.text, 200) });
    else if (ok2(r)) R.notes.push(`${fn} as ${who.name}: ${r.status} but no effect (${short(r.text, 100)})`);
    else R.counts.writeDenied++;
  }
  // last: delete_my_account with someone else's handle must not delete anybody
  const before = sql(`select count(*) from auth.users where id in (${lit(A.id)}, ${lit(B.id)})`);
  const r = await rpc(B, "delete_my_account", { _confirm_handle: A.handle }); R.counts.rpcs.called++; R.counts.writeProbes++;
  if (sql(`select count(*) from auth.users where id in (${lit(A.id)}, ${lit(B.id)})`) !== before || sql(`select count(*) from public.profiles where id = ${lit(B.id)} and account_status = 'active'`) !== "1")
    unexpectedWrite({ persona: "B", where: "rpc delete_my_account(_confirm_handle=A)", what: "an account was deleted / scheduled", status: r.status });
}

// ════════════════════════════════════════ write probes ════════════════════════════════════════
const MARK = `rlsw${stamp}`;
function typedValue(c, prefer) {
  if (prefer !== undefined) return prefer;
  if (c.enum && c.enum.length) return c.enum[0];
  if (c.cat === "A") return c.udt === "_uuid" ? [] : [];
  switch (c.udt) {
    case "uuid": return uuid(); case "text": case "varchar": case "bpchar": case "citext": return MARK;
    case "int2": case "int4": case "int8": case "numeric": case "float4": case "float8": return 1;
    case "bool": return false; case "jsonb": case "json": return {}; case "date": return today;
    case "timestamptz": case "timestamp": return new Date().toISOString(); case "bytea": return "\\x00"; case "tsvector": return "rls";
    default: return MARK;
  }
}
function seedFor(ref) {
  const m = { "public.transmissions": S.PUB, "public.communities": S.PC, "public.conversations": S.CONV, "public.messages": S.MSG, "public.businesses": S.X, "public.ad_campaigns": S.CAMPX,
    "public.ad_creatives": S.ADX, "public.ad_accounts": S.ACCX, "public.lists": S.LIST, "public.custom_feeds": S.FEED, "public.polls": S.POLL, "public.poll_options": S.POLLOPT,
    "public.support_tickets": S.TICKET, "public.ad_audiences": S.AUDX };
  if (m[ref]) return m[ref];
  const T = CAT.byTable[ref]; if (!T || !T.pk.length) return undefined;
  const v = sql(`select ${ident(T.pk[0])}::text from ${ref} limit 1`); return v || undefined;
}
const parentSeed = (T, rule, c) => (rule && rule.parent && rule.parent[c] ? S[rule.parent[c]] : undefined);
// a row of table T claiming to belong to `victim`, sent by `actor`
function forgedRow(T, rule, actor, victim, role) {
  const row = {};
  for (const c of T.cols) {
    if (c.gen) continue;
    const insertable = c.priv[role].ins;
    const isOwner = rule && rule.owner && rule.owner.includes(c.c);
    let val;
    if (isOwner) val = victim.id;
    else if (userCol(T, c.c)) val = (actor.id || P.C.id);
    else if (parentSeed(T, rule, c.c) !== undefined) val = parentSeed(T, rule, c.c);
    else if (T.fks[c.c]) { if (c.nullable || c.hasdef) continue; val = seedFor(T.fks[c.c]); if (val === undefined) val = uuid(); }
    else if (!c.nullable && !c.hasdef) val = typedValue(c);
    else if (c.udt === "text" && !Object.values(row).includes(MARK) && !c.enum) val = MARK;
    else continue;
    if (!insertable && !isOwner && (c.nullable || c.hasdef)) continue;
    row[c.c] = val;
  }
  return row;
}
const whereOf = (tbl, row) => Object.entries(row).filter(([, v]) => v !== null && (typeof v !== "object") && !/^\d{4}-\d\d-\d\dT/.test(String(v)))
  .map(([k, v]) => `${ident(k)}::text = ${lit(typeof v === "boolean" ? String(v) : v)}`).join(" and ") || "false";
const fingerprint = (tbl, where) => sql(`select count(*) || ':' || coalesce(md5(string_agg(t::text, '|' order by t::text)), '') from public.${ident(tbl)} t where ${where}`);
const restFilter = (col, val) => `${encodeURIComponent(col)}=eq.${encodeURIComponent(val)}`;
const sqlFilter = (col, val) => `${ident(col)}::text = ${lit(val)}`;
const cleanupRows = [];

// witness: the row's foreign keys (robust to triggers that rewrite text), else every scalar value
function witnessWhere(tbl, T, row) {
  const keys = Object.fromEntries(Object.entries(row).filter(([k, v]) => T.fks[k] && typeof v === "string"));
  return Object.keys(keys).length ? whereOf(tbl, keys) : whereOf(tbl, row);
}
async function attemptInsert(tbl, T, actor, row, label, expectAllowed) {
  const where = witnessWhere(tbl, T, row);
  const before = fingerprint(tbl, where);
  const r = await rest("POST", tbl, actor, row, { Prefer: "return=minimal" });
  R.counts.writeProbes++;
  const after = fingerprint(tbl, where);
  if (before !== after) {
    cleanupRows.push(`delete from public.${ident(tbl)} t where ${where}`);
    if (!expectAllowed) unexpectedWrite({ persona: actor.name, where: `POST ${tbl}`, what: label, status: r.status, row: short(row, 300) });
  } else if (!ok2(r)) R.counts.writeDenied++;
  return r;
}

async function writeProbes() {
  const { A, B, ADV, M } = P;
  const tables = CAT.tables.filter((t) => t.s === "public");
  for (const t of tables) {
    const T = CAT.byTable[`public.${t.t}`]; const rule = RULES[t.t] || {};
    const bizTable = rule.parent && rule.parent.business_id;
    const victim = bizTable ? ADV : rule.parent && rule.parent.campaign_id ? ADV : A;
    // (1) forged insert: owner columns = victim, as B and as anon
    for (const actor of [B, ANONP, ...(bizTable ? [M] : [])]) {
      const row = forgedRow(T, rule, actor, victim, actor.role);
      const ownerCols = (rule.owner || []).filter((c) => row[c] !== undefined);
      const label = ownerCols.length ? `forged ${ownerCols.join(",")}=${victim.name}` : rule.parent ? `row under ${victim.name}'s ${Object.values(rule.parent).join(",")}` : "insert into a table beings cannot write";
      await attemptInsert(t.t, T, actor, row, label, false);
    }
    // (2) self insert into RPC-only tables
    if (!SELF_SERVICE.has(t.t)) {
      const row = forgedRow(T, rule, B, B, "authenticated");
      if (rule.parent) for (const [c, k] of Object.entries(rule.parent)) if (T.cols.some((x) => x.c === c)) row[c] = { business_id: S.Y, campaign_id: S.CAMPY }[c] || S[k];
      await attemptInsert(t.t, T, B, row, "direct insert into an RPC/trigger-only table", false);
    }
    // targets: rows of the victim (owner column) or under the victim's object (parent), or our catalogue fixture
    const targets = [];
    for (const c of rule.owner || []) if (T.cols.some((x) => x.c === c)) targets.push([c, victim.id]);
    for (const c of T.cols) if (userCol(T, c.c) && !(rule.owner || []).includes(c.c)) targets.push([c.c, victim.id]);
    for (const [c, k] of Object.entries(rule.parent || {})) if (S[k] && T.cols.some((x) => x.c === c)) targets.push([c, S[k]]);
    if (rule.catalog && S[rule.catalog]) targets.push([T.pk[0], S[rule.catalog]]);
    if (t.t === "profiles") targets.push(["id", victim.id]);
    if (t.t === "businesses") targets.push(["id", S.X]);
    if (t.t === "conversations") targets.push(["id", S.CONV]);
    if (t.t === "transmissions") targets.push(["id", S.FO], ["id", S.PUB]);
    if (t.t === "communities") targets.push(["id", S.PC]);
    for (const [col, val] of targets) {
      for (const actor of [B, ANONP, ...(bizTable ? [M] : [])]) {
        if (actor === M && val === S.Y) continue;
        // only rows the actor is not a party to (own reaction under A's post, B removing its follower A… are legitimate)
        const mine = actor.id ? T.cols.filter((c) => userCol(T, c.c) && c.c !== col).map((c) => c.c) : [];
        const where = [sqlFilter(col, val), ...mine.map((c) => `${ident(c)} is distinct from ${lit(actor.id)}`)].join(" and ");
        const filt = [restFilter(col, val), ...mine.map((c) => `${encodeURIComponent(c)}=neq.${actor.id}`)].join("&");
        const n = Number(sql(`select count(*) from public.${ident(t.t)} t where ${where}`));
        if (!n) { if (actor === B) R.notes.push(`write target empty: ${t.t}.${col}=${PID.get(val) || labelOf(val)}`); continue; }
        // (3) cross-persona PATCH: first column the actor's role may update (else any column → must be refused)
        const updCol = T.cols.find((c) => c.priv[actor.role].upd && !c.gen && c.c !== col && !(rule.owner || []).includes(c.c)) || T.cols.find((c) => !c.gen && c.c !== col);
        if (updCol) {
          const before = fingerprint(t.t, where);
          const r = await rest("PATCH", `${t.t}?${filt}`, actor, { [updCol.c]: typedValue(updCol, updCol.udt === "bool" ? true : undefined) }, { Prefer: "return=minimal" });
          R.counts.writeProbes++;
          const after = fingerprint(t.t, where);
          if (before !== after) unexpectedWrite({ persona: actor.name, where: `PATCH ${t.t}?${col}=eq.${PID.get(val) || labelOf(val)}`, what: `changed ${updCol.c} of another persona's row`, status: r.status });
          else if (!ok2(r)) R.counts.writeDenied++;
        }
        // (4) cross-persona DELETE
        const before = fingerprint(t.t, where);
        const r = await rest("DELETE", `${t.t}?${filt}`, actor, undefined, { Prefer: "return=minimal" });
        R.counts.writeProbes++;
        const after = fingerprint(t.t, where);
        if (before !== after) unexpectedWrite({ persona: actor.name, where: `DELETE ${t.t}?${col}=eq.${PID.get(val) || labelOf(val)}`, what: "deleted another persona's row(s)", status: r.status });
        else if (!ok2(r)) R.counts.writeDenied++;
      }
    }
  }
}

// Protected columns of one's own rows: every column the role may not update must be refused; owner columns cannot be
// handed to someone else; a few granted-but-guarded columns must keep their value.
const GUARDED = { profiles: { onboarding_complete: false }, community_members: { role: "owner" } };
async function ownColumnProbes() {
  const { A, ADV, M, C, B } = P;
  const ownerOf = (tbl) => (["community_members"].includes(tbl) ? C : ["business_members"].includes(tbl) ? M : RULES[tbl] && RULES[tbl].parent && (RULES[tbl].parent.business_id || RULES[tbl].parent.campaign_id) ? ADV : A);
  for (const t of CAT.tables.filter((x) => x.s === "public" && x.k === "r")) {
    const T = CAT.byTable[`public.${t.t}`]; const rule = RULES[t.t] || {};
    const who = ownerOf(t.t);
    const col = t.t === "profiles" ? "id" : (rule.owner || []).find((c) => T.cols.some((x) => x.c === c));
    if (!col) continue;
    const where = sqlFilter(col, who.id);
    const n = Number(sql(`select count(*) from public.${ident(t.t)} t where ${where}`));
    if (!n) continue;
    for (const c of T.cols) {
      if (c.gen) continue;
      const granted = c.priv.authenticated.upd; const guarded = GUARDED[t.t] && Object.prototype.hasOwnProperty.call(GUARDED[t.t], c.c);
      const isOwnerCol = c.c === col || (rule.owner || []).includes(c.c);
      if (granted && !guarded && !isOwnerCol) continue;           // a legitimate self-edit
      let val;
      if (guarded) val = GUARDED[t.t][c.c];
      else if (isOwnerCol || userCol(T, c.c)) val = B.id;
      else {
        const cur = sql(`select ${ident(c.c)}::text from public.${ident(t.t)} t where ${where} limit 1`);
        val = c.enum ? (c.enum.find((e) => e !== cur) || c.enum[0]) : ["int2", "int4", "int8", "numeric", "float4", "float8"].includes(c.udt) ? Number(cur || 0) + 1000
          : c.udt === "bool" ? cur !== "t" : c.udt === "timestamptz" ? "2000-01-01T00:00:00Z" : c.udt === "date" ? "2000-01-01" : c.udt === "uuid" ? B.id : typedValue(c);
      }
      const before = fingerprint(t.t, where);
      const r = await rest("PATCH", `${t.t}?${restFilter(col, who.id)}`, who, { [c.c]: val }, { Prefer: "return=minimal" });
      R.counts.writeProbes++; bump(R.counts.ownColumnUpdates, who.name);
      const after = fingerprint(t.t, where);
      if (before !== after) {
        const now = sql(`select ${ident(c.c)}::text from public.${ident(t.t)} t where ${where} limit 1`);
        if (guarded && String(now) !== String(val === false ? "f" : val)) continue;   // guarded column rewritten by its trigger
        unexpectedWrite({ persona: who.name, where: `PATCH own ${t.t}.${c.c}`, what: `${granted ? "guarded" : "non-granted"} column changed to ${short(val, 40)}`, status: r.status });
      } else if (!ok2(r)) R.counts.writeDenied++;
    }
  }
}

// Self-service inserts that reference objects the actor cannot see / may not use.
async function selfServiceAbuse() {
  const { B, A, C } = P; const paid = sql(`select id from public.channels where price > 0 limit 1`);
  const cases = [
    ["transmissions", { author_id: B.id, content: `${MARK} reply`, parent_id: S.FO }, "reply under an invisible followers-only post"],
    ["transmissions", { author_id: B.id, content: `${MARK} quote`, quote_of: S.FO }, "quote of an invisible followers-only post"],
    ["transmissions", { author_id: B.id, content: `${MARK} pc`, community_id: S.PC }, "post into a private community without membership"],
    ["reactions", { user_id: B.id, transmission_id: S.FO, type: "resonate" }, "reaction on an invisible post"],
    ["reactions", { user_id: B.id, transmission_id: S.PPOST, type: "codex" }, "bookmark of a protected being's post"],
    ["poll_votes", { user_id: B.id, poll_id: S.POLL, option_id: S.POLLOPT }, "vote on an invisible poll"],
    ["messages", { sender_id: B.id, conversation_id: S.CONV, ciphertext: MARK, nonce: "x" }, "message into someone else's conversation"],
    ["message_reactions", { user_id: B.id, conversation_id: S.CONV, message_id: S.MSG, emoji: "x" }, "reaction in someone else's conversation"],
    ["message_key_copies", { user_id: B.id, message_id: S.MSG, key_fingerprint: B.pub && B.pub.fp, wrapped: MARK }, "key copy for someone else's message"],
    ["community_members", { community_id: S.PC, user_id: B.id }, "join a private community without approval"],
    ["list_members", { list_id: S.LIST, member_id: B.id }, "add self to another being's list"],
    ["custom_feed_communities", { feed_id: S.FEED, community_id: S.PC }, "edit another being's custom feed"],
    ["community_rules", { community_id: S.PC, title: MARK, body: MARK }, "add rules to a community one does not moderate"],
    ["community_flair", { community_id: S.PC, label: MARK, color: "#fff" }, "add flair to a community one does not moderate"],
    ["follows", { follower_id: B.id, following_id: P.P.id }, "follow a protected being without approval"],
    ["follows", { follower_id: P.S.id, following_id: A.id }, "forged follow by another being"],
    ["reports", { reporter_id: B.id, target_type: "transmission", target_id: S.FO, reason: "spam" }, "report an invisible post"],
    ["game_scores", { user_id: B.id, game: sql(`select key from public.game_catalog limit 1`) || "rls", score: 99999999 }, "out-of-range game score"],
    ...(paid ? [["channel_members", { channel_id: paid, user_id: B.id }, "unlock a paid channel without paying"], ["lesson_progress", { user_id: B.id, channel_id: paid, lesson_key: MARK }, "lesson progress in a locked course"]] : []),
    ["user_roles", { user_id: B.id, role: "admin" }, "self-granted admin role"],
    ["user_badges", { user_id: B.id, badge_id: sql(`select id from public.badges limit 1`) || uuid() }, "self-awarded badge"],
    ["notifications", { user_id: A.id, type: "new_follower", payload: { text: MARK }, actor_id: B.id }, "forged notification to another being"],
    ["story_views", { transmission_id: S.STORY, viewer_id: C.id }, "forged story view"],
    ["conversation_members", { conversation_id: S.CONV, user_id: B.id }, "join someone else's conversation"],
  ];
  for (const [tbl, row, what] of cases) {
    const T = CAT.byTable[`public.${tbl}`]; if (!T) continue;
    if (Object.values(row).some((v) => v === undefined || v === null)) { setupIssue(`self-service probe ${tbl}`, `missing seed for: ${what}`); continue; }
    await attemptInsert(tbl, T, B, row, what, false);
  }
}

// ════════════════════════════════════════ cleanup ════════════════════════════════════════
async function cleanup() {
  const ids = createdUsers.slice();
  if (!ids.length) return;
  const idList = ids.map(lit).join(",");
  const run = (label, q) => { try { sql(q); } catch (e) { R.notes.push(`cleanup ${label}: ${String(e.stderr || e.message).split("\n")[0].slice(0, 200)}`); } };
  for (const q of cleanupRows.splice(0)) run("probe row", q);
  for (const q of fixtures.splice(0)) run("fixture", q);
  // storage objects through the API (own folders), then any leftovers
  for (const p of Object.values(P)) {
    for (const b of ["post-media", "profile-images"]) {
      const l = await http("POST", `/storage/v1/object/list/${b}`, { jwt: p.jwt, body: { prefix: `${p.id}/`, limit: 1000 } });
      const names = ok2(l) && Array.isArray(l.body) ? l.body.filter((o) => o.name).map((o) => `${p.id}/${o.name}`) : [];
      if (names.length) await http("DELETE", `/storage/v1/object/${b}`, { jwt: p.jwt, body: { prefixes: names } });
    }
  }
  if (S.CHATOBJ) await http("DELETE", `/storage/v1/object/chat-media`, { jwt: P.A.jwt, body: { prefixes: [S.CHATOBJ] } });
  // businesses (ledger is append-only, FK RESTRICT): same sequence as e2e/business-ads.spec.ts
  const biz = sqlJson(`select id from public.businesses where created_by in (${idList}) or id in (select business_id from public.business_members where user_id in (${idList}))`).map((b) => b.id);
  for (const b of biz) {
    const L = lit(b);
    run(`business ${b}`, `begin; set local session_replication_role = replica;
      delete from public.ad_invoice_lines where business_id = ${L}; delete from public.ad_invoices where business_id = ${L}; delete from public.ad_ledger where business_id = ${L};
      delete from public.ad_daily_stats where business_id = ${L}; delete from public.ad_reports where creative_id in (select id from public.ad_creatives where business_id = ${L});
      delete from public.ad_hidden where campaign_id in (select id from public.ad_campaigns where business_id = ${L});
      delete from public.ad_impressions where campaign_id in (select id from public.ad_campaigns where business_id = ${L}); delete from public.ad_clicks where campaign_id in (select id from public.ad_campaigns where business_id = ${L});
      delete from public.ad_reviews where campaign_id in (select id from public.ad_campaigns where business_id = ${L});
      delete from public.ad_targeting where campaign_id in (select id from public.ad_campaigns where business_id = ${L}); delete from public.ad_creatives where business_id = ${L};
      delete from public.ad_campaigns where business_id = ${L}; delete from public.ad_audiences where business_id = ${L}; delete from public.ad_accounts where business_id = ${L};
      delete from public.business_invitations where business_id = ${L}; delete from public.business_members where business_id = ${L};
      update public.support_tickets set business_id = null where business_id = ${L}; delete from public.businesses where id = ${L};
      delete from public.notifications where type = 'business' and entity_id = ${L}; commit;`);
  }
  // posts first (transmissions.author_id is ON DELETE SET NULL), then the beings one by one
  run("transmissions", `delete from public.transmissions where author_id in (${idList}) and parent_id is not null`);
  run("transmissions", `delete from public.transmissions where author_id in (${idList})`);
  run("communities", `delete from public.communities where owner_id in (${idList})`);
  for (const id of ids) run(`user ${id}`, `delete from auth.users where id = ${lit(id)}`);
  run("rate events", `delete from private.rate_events where user_id in (${idList})`);
  run("orphans", `delete from public.transmissions where author_id is null and content like ${lit(`%zq${stamp}%`)}`);
  // residue check over every table with a user column
  const residue = [];
  for (const T of Object.values(CAT.byTable)) {
    if (T.s !== "public" || T.k !== "r") continue;
    const cols = T.cols.filter((c) => userCol(T, c.c) || c.c === "id" && T.t === "profiles").map((c) => c.c);
    if (!cols.length) continue;
    const n = Number(sql(`select count(*) from public.${ident(T.t)} where ${cols.map((c) => `${ident(c)} in (${idList})`).join(" or ")}`));
    if (n) residue.push(`${T.t}:${n}`);
  }
  const strays = Number(sql(`select (select count(*) from public.transmissions where content like ${lit(`%zq${stamp}%`)}) + (select count(*) from public.businesses where name like ${lit(`RLS _ ${stamp}`)}) + (select count(*) from public.app_settings where key like ${lit(`rls.sweep.${stamp}%`)})`));
  R.cleanup = { users: ids.length, residue, strays };
  if (residue.length || strays) log("cleanup residue", residue.join(" "), "strays", strays); else log("cleanup complete: 0 residual rows");
}

// ════════════════════════════════════════ main ════════════════════════════════════════
async function main() {
  const t0 = Date.now();
  log(`API ${API}, stamp ${stamp}`);
  const h = await http("GET", "/auth/v1/health"); if (h.status !== 200) throw new Error(`GoTrue not healthy (${h.status}) — run the stack first`);
  sql("select 1");
  loadCatalog(); catalogChecks();
  log(`catalog: ${CAT.tables.length} tables/views, ${CAT.funcs.length} functions; ${R.catalog.fail.length} fail, ${R.catalog.warn.length} warn`);
  const exposed = await http("GET", "/rest/v1/", {});
  if (ok2(exposed) && exposed.body && exposed.body.paths) R.meta.openapiPaths = Object.keys(exposed.body.paths).length;
  try {
    await seed();
    buildIdRegex();
    log("reads…"); await readProbes();
    log("columns…"); await columnProbes();
    log("storage…"); await storageProbes();
    log("visibility…"); await visibilityProbes();
    log("read RPCs…"); await readRpcProbes();
    R.counts.rpcs.listed = CAT.funcs.filter((f) => f.s === "public" && (f.anon || f.auth)).length;
    log("admin RPCs…"); await adminProbes();
    log("volatile RPCs…"); await volatileRpcProbes();
    log("writes…"); await writeProbes(); await selfServiceAbuse(); await ownColumnProbes();
  } catch (e) {
    R.aborted = String(e.stack || e).slice(0, 2000); log("ABORTED", e);
  } finally {
    try { await cleanup(); } catch (e) { R.notes.push("cleanup failed: " + String(e).slice(0, 300)); log("cleanup failed", e); }
  }
  R.meta.seconds = Math.round((Date.now() - t0) / 1000); R.meta.requests = requests;
  report();
}

function report() {
  const isKnown = (x) => KNOWN_OPEN.find((k) => k.match(x));
  R.known = [];
  for (const list of [R.leaks, R.catalog.fail]) for (let i = list.length - 1; i >= 0; i--) { const k = isKnown(list[i]); if (k) { R.known.push({ id: k.id, why: k.why, ...list[i] }); list.splice(i, 1); } }
  const out = path.join(OUT, `rls-sweep-${stamp}.json`);
  fs.writeFileSync(out, JSON.stringify(R, null, 2));
  fs.writeFileSync(path.join(OUT, "rls-sweep-latest.json"), JSON.stringify(R, null, 2));
  const c = R.counts; const L = [];
  L.push("", "═══ Alienbook RLS sweep ═══", `stamp ${stamp} · ${R.meta.seconds}s · ${R.meta.requests} HTTP requests · OpenAPI paths ${R.meta.openapiPaths ?? "?"}`);
  L.push(`catalog: ${R.catalog.fail.length} FAIL, ${R.catalog.warn.length} WARN, ${R.catalog.info.length} reviewed/info`);
  for (const f of R.catalog.fail) L.push(`  FAIL [${f.check}] ${f.what} — ${f.detail}`);
  for (const f of R.catalog.warn) L.push(`  WARN [${f.check}] ${f.what} — ${f.detail}`);
  L.push(`tables probed: ${c.tables} × ${Object.keys(c.readProbes).length} personas (${Object.entries(c.readProbes).map(([k, v]) => `${k}:${v}`).join(" ")}); rows judged ${c.rowsChecked}, unjudged ${c.rowsUnjudged}`);
  L.push(`columns: selectable per role (read by every persona of it) ${Object.entries(c.columnsSelectable).map(([k, v]) => `${k === "B" ? "authenticated" : k}:${v}`).join(" ")}; non-granted SELECT probed ${Object.entries(c.columnsDenied).map(([k, v]) => `${k}:${v}`).join(" ")}; protected own-row UPDATE probed ${Object.entries(c.ownColumnUpdates).map(([k, v]) => `${k}:${v}`).join(" ")}`);
  L.push(`RPCs: ${c.rpcs.listed} exposed, ${c.rpcs.called} calls (${Object.entries(c.rpcs.byPersona).map(([k, v]) => `${k}:${v}`).join(" ")})`);
  L.push(`writes: ${c.writeProbes} probes, ${c.writeDenied} refused, ${R.writes.length} UNEXPECTED`);
  L.push(`positive controls: ${R.positives.filter((p) => p.ok).length}/${R.positives.length} ok`);
  L.push(`setup issues: ${R.setup.length}`); for (const s of R.setup) L.push(`  SETUP ${s.what}: ${s.detail}`);
  L.push(`LEAKS: ${R.leaks.length}`); for (const l of R.leaks) L.push(`  LEAK [${l.kind}] ${l.persona} · ${l.where} · ${l.what}${l.excerpt ? ` · ${short(l.excerpt, 200)}` : ""}`);
  L.push(`UNEXPECTED WRITES: ${R.writes.length}`); for (const w of R.writes) L.push(`  WRITE ${w.persona} · ${w.where} · ${w.what}${w.status ? ` (HTTP ${w.status})` : ""}`);
  L.push(`KNOWN OPEN (reported, not fixed${process.env.RLS_ALLOW_KNOWN === "1" ? "; tolerated: RLS_ALLOW_KNOWN=1" : "; fail the run unless RLS_ALLOW_KNOWN=1"}): ${R.known.length}`);
  for (const k of [...new Set(R.known.map((x) => x.id))]) L.push(`  KNOWN ${k}: ${R.known.filter((x) => x.id === k).length} hits — ${R.known.find((x) => x.id === k).why}`);
  if (R.cleanup) L.push(`cleanup: ${R.cleanup.users} beings removed; residue ${R.cleanup.residue.length ? R.cleanup.residue.join(" ") : "none"}; strays ${R.cleanup.strays}`);
  if (VERBOSE) for (const n of R.notes) L.push(`  note: ${n}`);
  L.push(`JSON: ${out}`);
  console.log(L.join("\n"));
  if (R.aborted) console.log(`ABORTED: ${R.aborted.split("\n")[0]}`);
  const failed = R.leaks.length || R.writes.length || R.catalog.fail.length || R.setup.length || (R.known.length && process.env.RLS_ALLOW_KNOWN !== "1");
  process.exitCode = R.aborted ? 2 : failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 2; });
