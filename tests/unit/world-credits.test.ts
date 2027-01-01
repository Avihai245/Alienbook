import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

// The Edge Function runs in Deno. Here it runs in Node with its database and Stripe played by this file.
type Call = { url: string; body: string };
const calls: Call[] = [], rpc: Record<string, unknown> = {}, stripe: Record<string, unknown> = {};
let handler: (r: Request) => Promise<Response>;
const env: Record<string, string> = { SUPABASE_URL: "http://db.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service", STRIPE_SECRET_KEY: "sk_live_x", STRIPE_WEBHOOK_SECRET: "whsec_x", STRIPE_API_BASE: "http://stripe.test" };

test.before(async () => {
  (globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => env[k] }, serve: (f: typeof handler) => { handler = f; } };
  globalThis.fetch = (async (u: string | URL, o: RequestInit = {}) => {
    const url = String(u), body = String(o.body ?? ""); calls.push({ url, body });
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: "uid-1" });
    const fn = /rpc\/(\w+)$/.exec(url)?.[1]; if (fn) return Response.json(rpc[fn] ?? null);
    const path = url.replace("http://stripe.test/v1/", "").split("?")[0]; return path in stripe ? Response.json(stripe[path]) : Response.json({ error: { message: path } }, { status: 404 });
  }) as typeof fetch;
  const js = ts.transpileModule(readFileSync("supabase/functions/membership/index.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const file = join(mkdtempSync(join(tmpdir(), "fn-")), "index.mjs"); writeFileSync(file, js); await import(pathToFileURL(file).href);
  rpc.membership_billing = { sales: "off", admin: false, active: true, email: "a@x.test", handle: "a", tier: null, billing: { livemode: true, customer_id: "cus_1", subscription_id: null }, plans: [] };
});
const ask = (body: unknown) => handler(new Request("http://fn.test", { method: "POST", headers: { Authorization: "Bearer t", origin: "https://alienbook.io" }, body: JSON.stringify(body) }));
const event = (type: string, object: unknown, livemode = true) => {
  const raw = JSON.stringify({ type, livemode, data: { object } }), t = Math.floor(Date.now() / 1000), v1 = createHmac("sha256", "whsec_x").update(`${t}.${raw}`).digest("hex");
  return handler(new Request("http://fn.test", { method: "POST", headers: { "stripe-signature": `t=${t},v1=${v1}` }, body: raw }));
};
const sent = (part: string) => calls.filter((c) => c.url.includes(part));

test("a pack opens Stripe with the database's price, not the browser's", async () => {
  calls.length = 0; rpc.world_order = { id: "o-1", name: "Bag", credits: 28000, cents: 499, currency: "usd" }; stripe["checkout/sessions"] = { url: "https://checkout.test/1" };
  const r = await ask({ action: "credits", pack: "bag", cents: 1 }); assert.deepEqual(await r.json(), { url: "https://checkout.test/1" });
  const p = new URLSearchParams(sent("checkout/sessions")[0].body); assert.equal(p.get("mode"), "payment"); assert.equal(p.get("line_items[0][price_data][unit_amount]"), "499"); assert.equal(p.get("metadata[world_order]"), "o-1"); assert.equal(p.get("success_url"), "https://alienbook.io/every-world?credits=paid");
});
test("what the database refuses never reaches Stripe", async () => {
  for (const [e, status] of [["not_on_sale", 403], ["age", 403], ["cap", 403], ["unavailable", 503], ["pack", 400]] as const) { calls.length = 0; rpc.world_order = { error: e }; const r = await ask({ action: "credits", pack: "bag" }); assert.equal(r.status, status); assert.equal(((await r.json()) as { error: string }).error, e); assert.equal(sent("stripe.test").length, 0); }
});
test("only a session that Stripe itself calls paid gives credits", async () => {
  const object = { id: "cs_1", object: "checkout.session", mode: "payment", payment_status: "paid" }, session = { id: "cs_1", mode: "payment", payment_status: "unpaid", payment_intent: "pi_1", amount_total: 499, currency: "usd", metadata: { world_order: "o-1" } };
  calls.length = 0; stripe["checkout/sessions/cs_1"] = session; assert.equal(await (await event("checkout.session.completed", object)).text(), "nothing to do"); assert.equal(sent("world_paid").length, 0);
  stripe["checkout/sessions/cs_1"] = { ...session, payment_status: "paid" }; rpc.world_paid = "ok"; assert.equal(await (await event("checkout.session.completed", object)).text(), "ok");
  assert.deepEqual(JSON.parse(sent("world_paid")[0].body), { _order: "o-1", _intent: "pi_1", _cents: 499, _currency: "usd", _livemode: true });
  calls.length = 0; await event("checkout.session.completed", object, false); assert.equal(sent("world_paid").length, 0);
});
test("a refund and a dispute take the credits back", async () => {
  rpc.world_refunded = "ok"; stripe["charges/ch_1"] = { payment_intent: "pi_1", amount: 499, amount_refunded: 200, disputed: false }; calls.length = 0;
  await event("charge.refunded", { id: "ch_1", object: "charge" }); assert.deepEqual(JSON.parse(sent("world_refunded")[0].body), { _intent: "pi_1", _cents: 200 });
  stripe["charges/ch_1"] = { payment_intent: "pi_1", amount: 499, amount_refunded: 0, disputed: true }; calls.length = 0;
  await event("charge.dispute.created", { id: "dp_1", object: "dispute", charge: "ch_1" }); assert.deepEqual(JSON.parse(sent("world_refunded")[0].body), { _intent: "pi_1", _cents: 499 });
});
test("a forged message does nothing", async () => {
  calls.length = 0; const r = await handler(new Request("http://fn.test", { method: "POST", headers: { "stripe-signature": `t=${Math.floor(Date.now() / 1000)},v1=${"0".repeat(64)}` }, body: "{}" })); assert.equal(r.status, 400); assert.equal(calls.length, 0);
});
