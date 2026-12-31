// membership — paid plans through Stripe. One function, two callers:
//   the site, with the member's token:
//     { action: "checkout", tier, interval }  → { url } of Stripe Checkout (or of the plan change, for a member)
//     { action: "portal" }                    → { url } of the billing portal (card, invoices, change plan, cancel)
//     { action: "cancel_now" }                → ends the subscription at once; called before an account is deleted
//     { action: "credits", pack }             → { url } of Stripe Checkout for a pack of Every World credits, paid once
//   Stripe, with a signature: webhook events. The event is only a hint: the subscription is read again from Stripe and
//     written with membership_sync(), so late, repeated and reordered events all end in the right state.
// Deploy with verify_jwt OFF (Stripe has no token); the member's token is checked here instead.
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET. Optional: ALLOWED_ORIGINS, STRIPE_API_BASE (tests).
// Products, prices and the portal settings are created in Stripe on first use, from private.membership_plans.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const KEY = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
const API = Deno.env.get("STRIPE_API_BASE") ?? "https://api.stripe.com";
const VERSION = "2026-12-16.endive";
const LIVE = /^(sk|rk)_live_/.test(KEY);
const ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://alienbook.io,https://www.alienbook.io,http://localhost:3000").split(",").map((s) => s.trim());

type Interval = "month" | "year";
type Plan = { tier: string; name: string; currency: string; month: number; year: number };
type Billing = {
  sales: "off" | "test" | "open"; admin: boolean; active: boolean; email: string | null; handle: string | null; tier: string | null;
  billing: { livemode: boolean; customer_id: string; subscription_id: string | null } | null; plans: Plan[];
};
type Subscription = {
  id: string; customer: string; status: string; cancel_at: number | null; cancel_at_period_end?: boolean; current_period_end?: number;
  items: { data: { id: string; current_period_end?: number; price: { lookup_key: string | null; metadata: Record<string, string>; recurring: { interval: string } | null } }[] };
};

class StripeError extends Error { constructor(public status: number, public code: string, message: string) { super(message); } }
class Refused extends Error { constructor(public status: number, public code: string) { super(code); } }

/** Stripe's form encoding: nested objects and arrays become a[b][0]=c. */
function form(v: unknown, prefix = "", out = new URLSearchParams()): URLSearchParams {
  if (v === undefined || v === null) return out;
  if (typeof v === "object") for (const [k, x] of Object.entries(v)) form(x, prefix ? `${prefix}[${k}]` : k, out);
  else out.append(prefix, String(v));
  return out;
}
async function stripe<T>(method: "GET" | "POST" | "DELETE", path: string, params?: unknown, idempotency?: string): Promise<T> {
  const q = params ? form(params).toString() : "";
  const r = await fetch(`${API}/v1/${path}${method !== "POST" && q ? `?${q}` : ""}`, {
    method, signal: AbortSignal.timeout(20_000), body: method === "POST" ? q : undefined,
    headers: { Authorization: `Bearer ${KEY}`, "Stripe-Version": VERSION, "Content-Type": "application/x-www-form-urlencoded", ...(idempotency ? { "Idempotency-Key": idempotency } : {}) },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new StripeError(r.status, body?.error?.code ?? body?.error?.type ?? "unknown", body?.error?.message ?? `Stripe answered ${r.status}`);
  return body as T;
}
async function db<T>(fn: string, args: unknown): Promise<T> {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}

// ── what exists in Stripe ────────────────────────────────────────────────
// The amount is part of the key: a new price in the database makes a new Stripe price, and current members keep theirs.
const lookup = (p: Plan, i: Interval) => `alienbook_${p.tier}_${i}_${p[i]}_${p.currency}`;
const productId = (p: Plan) => `alienbook_${p.tier}`;

async function prices(plans: Plan[]): Promise<Map<string, string>> {
  const keys = plans.flatMap((p) => [lookup(p, "month"), lookup(p, "year")]);
  const have = new Map((await stripe<{ data: { id: string; lookup_key: string }[] }>("GET", "prices", { lookup_keys: keys, active: true, limit: 100 })).data.map((x) => [x.lookup_key, x.id]));
  for (const p of plans) {
    const missing = (["month", "year"] as Interval[]).filter((i) => !have.has(lookup(p, i)));
    if (!missing.length) continue;
    await stripe("POST", "products", { id: productId(p), name: `Alienbook ${p.name}`, metadata: { tier: p.tier } })
      .catch((e) => { if (!(e instanceof StripeError && e.code === "resource_already_exists")) throw e; });
    for (const i of missing) {
      const made = await stripe<{ id: string }>("POST", "prices", {
        product: productId(p), currency: p.currency, unit_amount: p[i], recurring: { interval: i }, lookup_key: lookup(p, i), metadata: { tier: p.tier },
      }, `price-${lookup(p, i)}`);
      have.set(lookup(p, i), made.id);
    }
  }
  return have;
}

/** The billing portal: change plan (charged or credited at once), cancel at the end of the paid period, card, invoices. */
async function portalConfig(plans: Plan[], price: Map<string, string>, site: string): Promise<string> {
  const ids = plans.flatMap((p) => [price.get(lookup(p, "month"))!, price.get(lookup(p, "year"))!]);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`1|${site}|${ids.join()}`)));
  const tag = [...digest.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const list = await stripe<{ data: { id: string; metadata: Record<string, string> }[] }>("GET", "billing_portal/configurations", { active: true, limit: 100 });
  const found = list.data.find((c) => c.metadata?.alienbook === tag);
  if (found) return found.id;
  return (await stripe<{ id: string }>("POST", "billing_portal/configurations", {
    business_profile: { headline: "Alienbook membership", privacy_policy_url: `${site}/legal/privacy`, terms_of_service_url: `${site}/legal/terms` },
    features: {
      customer_update: { enabled: true, allowed_updates: ["email", "address", "tax_id"] },
      invoice_history: { enabled: true }, payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end", cancellation_reason: { enabled: true, options: ["too_expensive", "missing_features", "unused", "other"] } },
      subscription_update: {
        enabled: true, default_allowed_updates: ["price"], proration_behavior: "always_invoice",
        products: plans.map((p) => ({ product: productId(p), prices: [price.get(lookup(p, "month")), price.get(lookup(p, "year"))] })),
      },
    },
    metadata: { alienbook: tag },
  }, `portal-${tag}`)).id;
}

// ── the member's requests ────────────────────────────────────────────────
const isLive = (s: string) => s === "active" || s === "trialing" || s === "past_due";
const getSub = (id: string) => stripe<Subscription>("GET", `subscriptions/${encodeURIComponent(id)}`);

async function customer(uid: string, b: Billing): Promise<string> {
  if (b.billing && b.billing.livemode === LIVE) return b.billing.customer_id;
  const c = await stripe<{ id: string }>("POST", "customers", { email: b.email, metadata: { user_id: uid, handle: b.handle } }, `customer-${LIVE}-${uid}`);
  await db("membership_set_customer", { _uid: uid, _customer: c.id, _livemode: LIVE });
  return c.id;
}
/** The subscription the member has now, if it is still running. */
async function current(b: Billing): Promise<Subscription | null> {
  if (!b.billing?.subscription_id || b.billing.livemode !== LIVE) return null;
  const s = await getSub(b.billing.subscription_id).catch((e) => { if (e instanceof StripeError && e.status === 404) return null; throw e; });
  return s && isLive(s.status) ? s : null;
}
function mayBuy(b: Billing) {
  if (b.sales === "off") throw new Refused(403, "not_on_sale");
  // Test cards must never buy a real membership: outside test sales only a live key sells, and test sales are for admins.
  if (b.sales === "test" && !b.admin) throw new Refused(403, "not_on_sale");
  if (b.sales === "open" && !LIVE) throw new Refused(503, "unavailable");
  if (!b.active) throw new Refused(403, "account");
}

async function checkout(uid: string, b: Billing, tier: string, interval: Interval, site: string): Promise<string> {
  mayBuy(b);
  const plan = b.plans.find((p) => p.tier === tier);
  if (!plan) throw new Refused(400, "plan");
  const price = await prices(b.plans);
  const target = price.get(lookup(plan, interval))!;
  const sub = await current(b);
  if (sub) {
    // Already a member: confirm the change on Stripe's page. A second checkout would charge twice.
    const s = await stripe<{ url: string }>("POST", "billing_portal/sessions", {
      customer: sub.customer, configuration: await portalConfig(b.plans, price, site), return_url: `${site}/membership`,
      flow_data: { type: "subscription_update_confirm", subscription_update_confirm: { subscription: sub.id, items: [{ id: sub.items.data[0].id, price: target, quantity: 1 }] },
        after_completion: { type: "redirect", redirect: { return_url: `${site}/membership?changed=1` } } },
    });
    return s.url;
  }
  const cus = await customer(uid, b);
  // One open checkout at a time, so two tabs cannot both pay.
  const open = await stripe<{ data: { id: string }[] }>("GET", "checkout/sessions", { customer: cus, status: "open", limit: 20 });
  for (const s of open.data) await stripe("POST", `checkout/sessions/${s.id}/expire`).catch(() => null);
  const s = await stripe<{ url: string }>("POST", "checkout/sessions", {
    mode: "subscription", customer: cus, client_reference_id: uid, line_items: [{ price: target, quantity: 1 }],
    allow_promotion_codes: true, billing_address_collection: "auto",
    success_url: `${site}/membership?welcome=1`, cancel_url: `${site}/membership`,
    subscription_data: { metadata: { user_id: uid }, description: `Alienbook ${plan.name}` },
  });
  return s.url;
}

async function portal(b: Billing, site: string): Promise<string> {
  if (!b.billing || b.billing.livemode !== LIVE) throw new Refused(404, "no_membership");
  const s = await stripe<{ url: string }>("POST", "billing_portal/sessions", {
    customer: b.billing.customer_id, configuration: await portalConfig(b.plans, await prices(b.plans), site), return_url: `${site}/membership`,
  });
  return s.url;
}

async function cancelNow(b: Billing): Promise<void> {
  const sub = await current(b);
  if (sub) await sync(await stripe<Subscription>("DELETE", `subscriptions/${sub.id}`));
}

// ── credits for the game Every World ─────────────────────────────────────
type Order = { error?: string; id: string; name: string; credits: number; cents: number; currency: string };
/** The database makes the order and knows its price; Stripe is told the order, and says later that it is paid. */
async function credits(uid: string, b: Billing, pack: string, site: string): Promise<string> {
  const o = await db<Order>("world_order", { _uid: uid, _pack: pack, _livemode: LIVE });
  if (o.error) throw new Refused(o.error === "unavailable" ? 503 : o.error === "pack" ? 400 : 403, o.error);
  const what = `${o.credits.toLocaleString("en-US")} credits for Every World`, meta = { world_order: o.id };
  const s = await stripe<{ url: string }>("POST", "checkout/sessions", {
    mode: "payment", customer: await customer(uid, b), client_reference_id: uid, metadata: meta, payment_intent_data: { metadata: meta, description: `Alienbook: ${what}` },
    line_items: [{ quantity: 1, price_data: { currency: o.currency, unit_amount: o.cents, product_data: { name: what, description: "Used inside the game only. No cash value." } } }],
    invoice_creation: { enabled: true }, billing_address_collection: "auto", success_url: `${site}/every-world?credits=paid`, cancel_url: `${site}/every-world?credits=back`,
  }, `world-${o.id}`);
  return s.url;
}
type Session = { id: string; mode: string; payment_status: string; payment_intent: string | null; amount_total: number; currency: string; metadata: Record<string, string> | null };
async function creditsPaid(id: string): Promise<string> {
  const s = await stripe<Session>("GET", `checkout/sessions/${encodeURIComponent(id)}`), order = s.metadata?.world_order;
  if (!order || s.mode !== "payment" || s.payment_status !== "paid") return "nothing to do";
  const state = await db<string>("world_paid", { _order: order, _intent: s.payment_intent, _cents: s.amount_total, _currency: s.currency, _livemode: LIVE });
  if (state !== "ok" && state !== "again") console.error("membership: a paid order of credits was not given, look at it in Stripe", state, s.id);
  return state;
}
/** Money that went back, by us or through a bank, takes the credits with it. */
async function creditsBack(charge: string): Promise<string> {
  const c = await stripe<{ payment_intent: string | null; amount: number; amount_refunded: number; disputed: boolean }>("GET", `charges/${encodeURIComponent(charge)}`);
  if (!c.payment_intent || !(c.disputed || c.amount_refunded)) return "nothing to do";
  return await db<string>("world_refunded", { _intent: c.payment_intent, _cents: c.disputed ? c.amount : c.amount_refunded });
}

// ── Stripe's events ──────────────────────────────────────────────────────
async function sync(sub: Subscription): Promise<string> {
  const item = sub.items.data[0];
  const iso = (t?: number | null) => (t ? new Date(t * 1000).toISOString() : null);
  const end = item?.current_period_end ?? sub.current_period_end ?? null;
  const state = await db<string>("membership_sync", {
    _customer: sub.customer, _subscription: sub.id, _tier: item?.price.metadata?.tier ?? item?.price.lookup_key?.split("_")[1] ?? "", _status: sub.status,
    _period_end: iso(end), _cancel_at: iso(sub.cancel_at ?? (sub.cancel_at_period_end ? end : null)), _interval: item?.price.recurring?.interval === "year" ? "year" : "month",
  });
  if (state === "orphan" && isLive(sub.status)) {
    await stripe("DELETE", `subscriptions/${sub.id}`);        // the account is gone: never charge it again
    console.error("membership: cancelled a subscription without an account", sub.id);
  } else if (state === "duplicate") console.error("membership: second live subscription for one member, refund it in Stripe", sub.id);
  return state;
}

/** Stripe-Signature: t=<seconds>,v1=<hmac>[,v1=…]; signed text is "<t>.<raw body>", at most 5 minutes old. */
async function signed(raw: string, header: string): Promise<boolean> {
  if (!WEBHOOK_SECRET) return false;
  const parts = header.split(",").map((p) => p.split("=") as [string, string]);
  const t = Number(parts.find(([k]) => k === "t")?.[1]);
  if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(WEBHOOK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  for (const [k, v] of parts) {
    if (k !== "v1" || !/^[0-9a-f]{64}$/.test(v ?? "")) continue;
    const mac = Uint8Array.from(v.match(/../g)!, (h) => parseInt(h, 16));
    if (await crypto.subtle.verify("HMAC", key, mac, new TextEncoder().encode(`${t}.${raw}`))) return true;
  }
  return false;
}

async function webhook(req: Request, signature: string): Promise<Response> {
  const raw = await req.text();
  if (!(await signed(raw, signature))) return new Response("bad signature", { status: 400 });
  const event = JSON.parse(raw) as { type: string; livemode: boolean; data: { object: { id: string; object: string; subscription?: string | null; mode?: string; charge?: string | null; parent?: { subscription_details?: { subscription?: string } } } } };
  if (event.livemode !== LIVE) return new Response("other mode", { status: 200 });
  const o = event.data.object;
  if (o.object === "checkout.session" && o.mode === "payment") return new Response(await creditsPaid(o.id), { status: 200 });
  if (o.object === "charge") return new Response(await creditsBack(o.id), { status: 200 });
  if (o.object === "dispute") return new Response(o.charge ? await creditsBack(o.charge) : "nothing to do", { status: 200 });
  const id = o.object === "subscription" ? o.id : o.object === "invoice" ? o.parent?.subscription_details?.subscription ?? o.subscription : o.object === "checkout.session" ? o.subscription : null;
  if (!id) return new Response("nothing to do", { status: 200 });
  // An error answers 500, and Stripe sends the event again later.
  return new Response(await sync(await getSub(id)), { status: 200 });
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  const site = ORIGINS.includes(origin) ? origin : ORIGINS[0];
  const headers = { "Access-Control-Allow-Origin": site, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin", "Content-Type": "application/json" };
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers });
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const signature = req.headers.get("stripe-signature");
    if (signature) return KEY ? await webhook(req, signature) : json({ error: "unavailable" }, 503);

    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const who = jwt ? await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${jwt}` } }) : null;
    const uid = who?.ok ? ((await who.json()) as { id?: string }).id : undefined;
    if (!uid) return json({ error: "auth" }, 401);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const b = await db<Billing>("membership_billing", { _uid: uid });
    if (body.action === "cancel_now" && !b.billing?.subscription_id) return json({ ok: true });   // never paid: nothing to end
    if (!KEY) return json({ error: "unavailable" }, 503);
    if (body.action === "checkout") return json({ url: await checkout(uid, b, String(body.tier ?? ""), body.interval === "year" ? "year" : "month", site) });
    if (body.action === "credits") return json({ url: await credits(uid, b, String(body.pack ?? ""), site) });
    if (body.action === "portal") return json({ url: await portal(b, site) });
    if (body.action === "cancel_now") { await cancelNow(b); return json({ ok: true }); }
    return json({ error: "action" }, 400);
  } catch (e) {
    if (e instanceof Refused) return json({ error: e.code }, e.status);
    console.error("membership:", e instanceof StripeError ? `${e.status} ${e.code} ${e.message}` : e instanceof Error ? e.message : "error");
    return json({ error: "failed" }, 500);
  }
});
