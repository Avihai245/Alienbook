#!/usr/bin/env node
// Runs the `membership` Edge Function end to end against the LOCAL stack: checkout, webhook, plan change, cancellation,
// account deletion. Stripe is played by this script: every call is first validated by stripe-mock (Stripe's own mock
// server, which refuses unknown parameters), then answered from a small in-memory state. No real Stripe account, no network.
//   docker run -d --rm --name stripe-mock -p 12111:12111 stripe/stripe-mock
//   supabase functions serve membership --no-verify-jwt --env-file <file with the three values below>
//     STRIPE_SECRET_KEY=sk_live_local  STRIPE_WEBHOOK_SECRET=whsec_local  STRIPE_API_BASE=http://<host seen from docker>:12112
//   E2E_SUPABASE_ANON_KEY=… node scripts/qa/membership-flow.mjs [--serve]     (--serve: keep playing Stripe, for the browser)
import http from "node:http";
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const API = process.env.E2E_SUPABASE_URL || "http://127.0.0.1:54321", ANON = process.env.E2E_SUPABASE_ANON_KEY, MOCK = process.env.STRIPE_MOCK || "http://127.0.0.1:12111";
const DB = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres", SECRET = "whsec_local";
if (!/127\.0\.0\.1|localhost/.test(API) || !/127\.0\.0\.1|localhost/.test(DB)) throw new Error("local stack only");
const sql = (q) => execFileSync("psql", [DB, "-X", "-Atq", "-v", "ON_ERROR_STOP=1", "-c", q], { encoding: "utf8" }).trim();

// ── Stripe ──
const S = { products: new Set(), prices: [], customers: 0, configs: [], sessions: [], subs: new Map(), calls: [] };
const DAY = 86400, now = () => Math.floor(Date.now() / 1000);
const answer = (method, path, p) => {
  const id = path.split("/").pop();
  if (path === "prices" && method === "GET") return { data: S.prices.filter((x) => [...p.entries()].some(([k, v]) => k.startsWith("lookup_keys") && v === x.lookup_key)) };
  if (path === "prices") { const x = { id: `price_${S.prices.length + 1}`, lookup_key: p.get("lookup_key"), metadata: { tier: p.get("metadata[tier]") }, recurring: { interval: p.get("recurring[interval]") }, unit_amount: +p.get("unit_amount") }; S.prices.push(x); return x; }
  if (path === "products") { if (S.products.has(p.get("id"))) return [400, { error: { code: "resource_already_exists", message: "exists" } }]; S.products.add(p.get("id")); return { id: p.get("id") }; }
  if (path === "customers") return { id: `cus_local${Date.now()}${++S.customers}` };
  if (path === "billing_portal/configurations" && method === "GET") return { data: S.configs };
  if (path === "billing_portal/configurations") { const c = { id: `bpc_${S.configs.length + 1}`, metadata: { alienbook: p.get("metadata[alienbook]") } }; S.configs.push(c); return c; }
  if (path === "billing_portal/sessions") { S.last = p; return { url: `http://127.0.0.1:12112/portal` }; }
  if (path === "checkout/sessions" && method === "GET") return { data: S.sessions.filter((s) => s.status === "open" && s.customer === p.get("customer")) };
  if (path === "checkout/sessions") { const s = { id: `cs_${S.sessions.length + 1}`, status: "open", customer: p.get("customer"), price: p.get("line_items[0][price]"), success: p.get("success_url") }; S.sessions.push(s); return { ...s, url: `http://127.0.0.1:12112/pay/${s.id}` }; }
  if (/^checkout\/sessions\/.+\/expire$/.test(path)) { S.sessions.find((s) => path.includes(s.id + "/")).status = "expired"; return {}; }
  if (path.startsWith("subscriptions/")) { const s = S.subs.get(id); if (!s) return [404, { error: { code: "resource_missing", message: "none" } }]; if (method === "DELETE") s.status = "canceled"; return s; }
  return [500, { error: { message: `not played: ${method} ${path}` } }];
};
const server = http.createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const u = new URL(req.url, "http://x");
  if (u.pathname.startsWith("/pay/")) { const s = S.sessions.find((x) => u.pathname.endsWith(x.id)); await pay(s); res.writeHead(303, { location: s.success }); return res.end(); }
  const path = u.pathname.replace("/v1/", "");
  const m = await fetch(MOCK + req.url, { method: req.method, headers: { authorization: "Bearer sk_test_123", "content-type": "application/x-www-form-urlencoded" }, body: req.method === "POST" ? body : undefined });
  const checked = m.status === 400 ? [400, await m.json()] : null;
  if (checked) { S.calls.push(`REFUSED ${req.method} ${path}: ${checked[1].error.message}`); console.error(S.calls.at(-1)); }
  const a = checked ?? answer(req.method, path, new URLSearchParams(req.method === "POST" ? body : u.search));
  const [status, out] = Array.isArray(a) ? a : [200, a];
  res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(out));
});
async function event(type, object, { secret = SECRET, livemode = true, at = now() } = {}) {
  const raw = JSON.stringify({ id: "evt_1", type, livemode, data: { object } });
  const r = await fetch(`${API}/functions/v1/membership`, { method: "POST", headers: { "stripe-signature": `t=${at},v1=${createHmac("sha256", secret).update(`${at}.${raw}`).digest("hex")}` }, body: raw });
  return { status: r.status, text: await r.text() };
}
async function pay(session) {
  session.status = "complete";
  const id = `sub_local${Date.now()}${S.subs.size}`;
  S.subs.set(id, { id, object: "subscription", customer: session.customer, status: "active", cancel_at: null, items: { data: [{ id: "si_1", current_period_end: now() + 30 * DAY, price: S.prices.find((x) => x.id === session.price) }] } });
  return { id, ...(await event("customer.subscription.created", S.subs.get(id))) };
}

// ── members ──
async function member(name) {
  const email = `${name}@test.local`, password = "Test-pass-member-123";
  sql(`delete from auth.users where email = '${email}'`);
  const h = { apikey: ANON, "Content-Type": "application/json" };
  let r = await (await fetch(`${API}/auth/v1/signup`, { method: "POST", headers: h, body: JSON.stringify({ email, password, data: { handle: name, display_name: name } }) })).json();
  if (!r.access_token) { sql(`update auth.users set email_confirmed_at = now() where email = '${email}'`); r = await (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", headers: h, body: JSON.stringify({ email, password }) })).json(); }
  assert.ok(r.access_token, JSON.stringify(r));
  sql(`update public.profiles set onboarding_complete = true where id = '${r.user.id}'`);
  const post = async (path, body) => { const x = await fetch(API + path, { method: "POST", headers: { ...h, Authorization: `Bearer ${r.access_token}`, origin: "http://localhost:3000" }, body: JSON.stringify(body) }); const t = await x.text(); return { status: x.status, body: t ? JSON.parse(t) : null }; };
  return { id: r.user.id, fn: (b) => post("/functions/v1/membership", b), rpc: async (f, a = {}) => (await post(`/rest/v1/rpc/${f}`, a)).body };
}
const sales = (v) => sql(`update public.app_settings set value = '"${v}"' where key = 'membership.sales'`);
let n = 0; const ok = (name, cond, detail) => { assert.ok(cond, `${name}: ${JSON.stringify(detail)}`); n++; console.log("✓", name); };

server.listen(12112, "0.0.0.0", async () => {
  if (process.argv.includes("--serve")) { sales("open"); console.log("playing Stripe on :12112, sales open"); return; }
  try {
    const a = await member("mflow1");
    sales("off");
    let r = await a.fn({ action: "checkout", tier: "plus" }); ok("sales off: refused", r.status === 403 && r.body.error === "not_on_sale", r);
    sales("test");
    r = await a.fn({ action: "checkout", tier: "plus" }); ok("test sales: members refused", r.status === 403, r);
    sales("open");
    r = await fetch(`${API}/functions/v1/membership`, { method: "POST", body: "{}" }); ok("guest refused", r.status === 401, r.status);
    r = await a.fn({ action: "checkout", tier: "gold" }); ok("unknown plan refused", r.status === 400, r);
    r = await a.fn({ action: "portal" }); ok("no membership, no portal", r.status === 404, r);
    r = await a.fn({ action: "checkout", tier: "plus", interval: "month" }); ok("checkout opens", r.status === 200 && r.body.url.includes("/pay/"), r);
    ok("price is the plan's", S.prices.find((p) => p.id === S.sessions[0].price).unit_amount === 499, S.prices);
    await a.fn({ action: "checkout", tier: "premium", interval: "year" });
    ok("a second checkout closes the first", S.sessions[0].status === "expired" && S.sessions[1].status === "open" && S.sessions[0].customer === S.sessions[1].customer, S.sessions);
    ok("nothing given before payment", (await a.rpc("my_membership")).tier === null);
    const p = await pay(S.sessions[1]); ok("paid", p.status === 200 && p.text === "ok", p);
    let m = await a.rpc("my_membership"); ok("Premium is on", m.tier === "premium" && m.managed, m);
    const sub = S.subs.get(p.id);
    ok("forged signature refused", (await event("customer.subscription.updated", sub, { secret: "x" })).status === 400);
    ok("old signature refused", (await event("customer.subscription.updated", sub, { at: now() - 900 })).status === 400);
    ok("test event ignored by the live site", (await event("customer.subscription.deleted", { ...sub, status: "canceled" }, { livemode: false })).text === "other mode");
    ok("the event's own content is not trusted", (await event("customer.subscription.deleted", { ...sub, status: "canceled" })).text === "ok" && (await a.rpc("my_membership")).tier === "premium");
    r = await a.fn({ action: "checkout", tier: "authority", interval: "month" });
    ok("a member changes plan, never buys twice", r.body.url?.endsWith("/portal") && S.last.get("flow_data[subscription_update_confirm][subscription]") === sub.id && S.sessions.length === 2, r);
    sub.items.data[0].price = S.prices.find((x) => x.metadata.tier === "authority"); await event("customer.subscription.updated", sub);
    ok("plan changed", (await a.rpc("my_membership")).tier === "authority");
    r = await a.fn({ action: "portal" }); ok("portal opens, one configuration", r.status === 200 && S.configs.length === 1, r);
    sub.cancel_at_period_end = true; await event("customer.subscription.updated", sub);
    m = await a.rpc("my_membership"); ok("cancelled: access until the end of the period", m.tier === "authority" && !!m.cancel_at, m);
    await event("invoice.paid", { id: "in_1", object: "invoice", parent: { subscription_details: { subscription: sub.id } } });
    r = await a.fn({ action: "cancel_now" }); ok("ended at once", r.body.ok && sub.status === "canceled" && (await a.rpc("my_membership")).tier === null, r);
    // an account deleted without telling Stripe
    const b = await member("mflow2"); await b.fn({ action: "checkout", tier: "plus" }); const q = await pay(S.sessions.at(-1));
    sql(`delete from auth.users where id = '${b.id}'`);
    const o = await event("invoice.upcoming", { id: "in_2", object: "invoice", parent: { subscription_details: { subscription: q.id } } });
    ok("no account: the subscription is cancelled", o.text === "orphan" && S.subs.get(q.id).status === "canceled", o);
    ok("Stripe accepted every call", !S.calls.length, S.calls);
    console.log(`${n} passed`);
  } catch (e) { console.error("✗", e.message); process.exitCode = 1; }
  finally { sales("off"); sql("delete from private.membership_billing where user_id in (select id from auth.users where email like 'mflow%') or user_id not in (select id from auth.users)"); sql("delete from auth.users where email like 'mflow%@test.local'"); server.close(); server.closeAllConnections(); }
});
