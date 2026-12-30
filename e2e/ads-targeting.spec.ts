// Ads end to end through the real UI and the real feed. LOCAL STACK ONLY (writes to Postgres directly).
//   1. setup        two businesses and a five-role team through the UI (invite by handle → accept); one viewer switches
//                   personalised ads off in Settings; fixtures for every targeting dimension
//   2. targeting    six campaigns through the 5-step flow (lineage, community, hashtags, location, a saved audience from
//                   /audiences, all combined); the estimated reach equals private.ad_audience_size (rounded to 10) and a
//                   too-small audience shows the below-minimum message instead of a number
//   3. delivery     one campaign live at a time: matched established viewers see the Sponsored card, non-matching, opted-out,
//                   brand-new and team viewers do not; pause/resume; Why am I seeing this (true reasons only), Hide, Report
//   4. ad model     awareness = CPM (each counted impression costs bid/1000, clicks free) vs traffic = CPC (impressions free,
//                   one billable click per viewer/campaign/day); results page, billing ledger/balance and DB agree; a zero
//                   balance stops delivery
//   5. budget       a spent daily budget stops delivery
//   6. roles        every Business Manager button for owner, admin, advertiser, analyst and finance (allowed → effect,
//                   not allowed → absent or refused with a clear message), then everyone but the owner leaves
// Fixtures use the handle prefix "adt". Viewers are made "established" (ads.min_viewer_age_hours) by back-dating their profiles;
// 40 "pool" beings created in SQL (they never sign in) let targeted audiences clear the real ads.min_audience (20), so neither
// protection setting is changed. Only features.ads is switched on, and restored in afterAll. Everything is deleted afterwards.
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { test, expect, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { API, ANON } from "./helpers";
import { lit, post, rpc, sql, stamp, uiSignIn, type QaUser } from "./qa-helpers";

test.describe.configure({ timeout: 1_800_000, mode: "serial" });
test.use({ actionTimeout: 90_000, navigationTimeout: 180_000 });

const S = stamp;
const CAROL = { email: "carol@test.local", password: "Test-pass-carol-123" };
const BIZ_A = `adt Targeting ${S}`;
const BIZ_B = `adt Model ${S}`;
const T1 = `adt${S}`;                  // hashtag used in PUBLIC posts by the matched beings
const T2 = `adtf${S}`;                 // hashtag used only in followers-only posts
const LOC = `nova adt${S}`;            // targeted location (profiles say "Nova Adt<stamp>, Lisbon")
const COMMUNITY = `adt Circle ${S}`;
const SAVED = `adt Lisbon Lyrans ${S}`;
const LINEAGE = "Lyran Pride";         // the UI name of the 'lyran' lineage

type Tgt = { sp?: string[]; co?: string[]; ha?: string[]; lo?: string[] };
type Camp = { name: string; headline: string; id: string; ad: string };
const camp = (k: string): Camp => ({ name: `adt ${k} ${S}`, headline: `adt ${k} ad ${S}`, id: "", ad: "" });
const A = { lineage: camp("Lineage"), community: camp("Community"), hashtag: camp("Hashtag"), location: camp("Location"), saved: camp("Saved"), combined: camp("Combined"), budget: camp("Budget") };
const B = { cpm: camp("Awareness"), cpc: camp("Traffic") };

let adsWas = "false";
let carolJwt = "";
let bizA = "", bizB = "", community = "";
const createdUsers: string[] = [];
const businesses: string[] = [];
const contexts: BrowserContext[] = [];
const u: Record<string, QaUser> = {};
const P: Record<string, Page> = {};
const ready = { setup: false, targeting: false, delivery: false, model: false };

// ── small helpers ────────────────────────────────────────────────────────
/** A real 64×34 PNG for the ad image upload. */
function png(): Buffer {
  const crc = (b: Buffer) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const w = 64, h = 34, ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc(h * (1 + w * 3)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([x * 4, y * 7, 200], y * (1 + w * 3) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const PNG = png();

/** Sign up a fresh being through GoTrue (autoconfirm on the local stack): handle adt<key><stamp>, marked as a test account. */
async function being(key: string): Promise<QaUser> {
  const handle = `adt${key}${S}`.toLowerCase();
  const v = { email: `${handle}@test.local`, password: `Adt-pass-${S}-1`, handle, name: `adt ${key} ${S}` };
  for (let i = 0; ; i++) {
    const r = await fetch(`${API}/auth/v1/signup`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: v.email, password: v.password, data: { handle, display_name: v.name } }) });
    const j = (await r.json()) as { access_token?: string; user?: { id: string } };
    if (j.access_token && j.user) {
      createdUsers.push(j.user.id);
      sql(`update profiles set is_test = true, onboarding_complete = true where id = ${lit(j.user.id)}`);
      return { ...v, id: j.user.id, jwt: j.access_token };
    }
    if (i >= 3 || r.status !== 429) throw new Error(`signup failed: ${r.status} ${JSON.stringify(j)}`);
    await new Promise((res) => setTimeout(res, 30_000));            // shared stack: GoTrue's per-IP rate limit
  }
}
/** The SQL suite's concurrency section restores the features.ads value it read when it started; on a shared stack that
 *  can switch delivery off in the middle of this run, so every feed visit re-asserts it (idempotent, restored in afterAll). */
const adsOn = () => sql(`update app_settings set value = 'true' where key = 'features.ads' and value <> 'true'::jsonb`);

/** page.goto that survives the dev server dropping a connection while it recompiles (shared, busy machine), and waits until
 *  the signed-in app has hydrated: until then the server-rendered shell shows the guest "Join Alienbook" button and a spinner.
 *  On this loaded machine hydration occasionally stalls past a minute while other agents make the dev server compile; one
 *  reload gets it going again (test-only flakiness — a real lost session would keep the guest card and fail here). */
async function go(page: Page, url: string) {
  for (let i = 0; ; i++) {
    try {
      const r = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 180_000 });
      try { await expect(page.getByRole("button", { name: "Join Alienbook" })).toHaveCount(0, { timeout: 90_000 }); } catch (e) {
        if (i >= 2) throw e;
        continue;
      }
      return r;
    } catch (e) {
      if (i >= 2 || !/ERR_CONNECTION_(RESET|REFUSED)|ERR_EMPTY_RESPONSE|ECONNRESET|ERR_ABORTED|frame was detached/.test(String(e))) throw e;
      await page.waitForTimeout(5_000);
    }
  }
}
async function eventually<T>(fn: () => T | Promise<T>, ok: (v: T) => boolean, ms = 45_000): Promise<T> {
  const end = Date.now() + ms; let v = await fn();
  while (!ok(v) && Date.now() < end) { await new Promise((r) => setTimeout(r, 500)); v = await fn(); }
  return v;
}
const jwtIn = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("alienbook-auth") ?? "{}").access_token as string);
async function open(browser: Browser, who: { email: string; password: string }) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  contexts.push(ctx);
  // advertisers' https links open in a new tab; answer them locally instead of going to the internet
  await ctx.route("https://example.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>advertiser site</title>" }));
  const page = await ctx.newPage();
  try { await uiSignIn(page, who); } catch { await uiSignIn(page, who); }   // a click before hydration on a busy dev server is lost
  return page;
}
async function close(key: string) { const p = P[key]; delete P[key]; if (p) await p.context().close().catch(() => undefined); }
const dbArr = (a: string[] | undefined, t: "text" | "uuid") => (a?.length ? `array[${a.map(lit).join(",")}]::${t}[]` : `'{}'::${t}[]`);
const csv = (q: string) => sql(q).split("\n").filter(Boolean);
/** A dialog moves focus inside itself (its first field, else its first button) 30 ms after opening; type only after that, as
 *  a person would — keys typed before it could land elsewhere. */
const settled = (dlg: Locator) => expect.poll(() => dlg.evaluate((d) => d.contains(document.activeElement) && document.activeElement !== d), { timeout: 15_000 }).toBe(true);

function totp(secret: string) {
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase()) bits += alpha.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", key).update(ctr).digest(); const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
/** Staff steps need aal2: answer the console's MFA step with carol's authenticator (as e2e/business-ads.spec.ts does). */
async function carolConsole(browser: Browser) {
  const page = await open(browser, CAROL);
  await go(page, "/admin/ads");
  const code = page.locator("#mfa-code");
  const queue = page.getByRole("heading", { name: "Ad review" });
  await expect(code.or(queue).or(page.getByRole("button", { name: /Set up authenticator/ })).first()).toBeVisible({ timeout: 120_000 });
  if (!(await queue.isVisible())) {
    if (!(await code.isVisible())) await page.getByRole("button", { name: /Set up authenticator/ }).click();
    await expect(code).toBeVisible({ timeout: 60_000 });
    const secret = await eventually(() => sql(`select f.secret from auth.mfa_factors f join auth.users u on u.id = f.user_id where u.email = ${lit(CAROL.email)} order by (f.status = 'verified') desc, f.created_at desc limit 1`), (s) => s.length > 0);
    await code.fill(totp(secret));
    await page.getByRole("button", { name: "Verify", exact: true }).click();
    sql(`insert into private.staff_factor_approvals (factor_id, user_id) select f.id, f.user_id from auth.mfa_factors f join auth.users u on u.id = f.user_id where u.email = ${lit(CAROL.email)} and f.status = 'verified' on conflict do nothing`);
    await expect(queue).toBeVisible({ timeout: 120_000 });
  }
  P.carol = page;
}
/** A staff RPC with carol's aal2 session (the console page keeps it refreshed). */
async function staff<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  carolJwt = await jwtIn(P.carol);
  const r = await rpc<T>(carolJwt, fn, args);
  expect(r.status, `${fn} ${JSON.stringify(r.body)}`).toBe(200);
  return r.body;
}
const approve = (c: Camp) => staff("admin_ads_review_decide", { _ad: c.ad, _decision: "approved", _reason: null });

// ── reach ──────────────────────────────────────────────────────────────
/** What the database says the flow must show: the rounded private.ad_audience_size, or "below" under ads.min_audience. */
function dbReach(biz: string, t: Tgt): number | "below" {
  const [n, min, r] = sql(`select x.n || '|' || private.setting_int('ads.min_audience', 20) || '|' || (round(x.n / 10.0) * 10)::int
    from (select private.ad_audience_size(${lit(biz)}, ${dbArr(t.sp, "text")}, ${dbArr(t.co, "uuid")}, ${dbArr(t.ha, "text")}, ${dbArr(t.lo, "text")}) as n) x`).split("|").map(Number);
  return n < min ? "below" : r;
}
async function uiReach(scope: Page | Locator): Promise<number | "below" | null> {
  if (await scope.getByTestId("reach-below-minimum").isVisible()) return "below";
  const r = scope.getByTestId("reach");
  if (!(await r.isVisible())) return null;
  const t = await r.innerText();
  return /^\d/.test(t) ? Number(t.split(" ")[0].replace(/,/g, "")) : null;
}
async function expectReach(scope: Page | Locator, biz: string, t: Tgt) {
  // both sides are re-read on every poll: the estimate is debounced, and the population can move on a shared stack
  await expect.poll(async () => { const ui = await uiReach(scope); const db = dbReach(biz, t); return ui === db ? "equal" : `ui ${ui} / db ${db}`; }, { timeout: 60_000 }).toBe("equal");
}

// ── the 5-step campaign flow ───────────────────────────────────────────
type Flow = {
  c: Camp; biz: string; bizName: string; objective: "awareness" | "traffic"; t: Tgt; audience?: (p: Page) => Promise<void>; describe: string;
  daily: string; bid: string; buys: string; body: string; link: string; cta: string; image?: boolean; walk?: boolean; saveAudienceAs?: string;
};
async function newCampaign(page: Page, f: Flow) {
  await go(page, `/business/${f.biz}/campaigns/new`);
  await expect(page.getByRole("heading", { name: "New campaign" })).toBeVisible({ timeout: 120_000 });
  const cont = page.getByRole("button", { name: "Continue" }), back = page.getByRole("button", { name: "Back" });
  const steps = page.getByRole("list", { name: "Steps" });
  const reachBox = page.getByTestId("reach").or(page.getByTestId("reach-below-minimum"));
  // ── 1 objective
  if (f.walk) {
    await expect(page.getByText("Give the campaign a name.")).toBeVisible();
    await expect(cont).toBeDisabled();
    await expect(back).toHaveCount(0);
    await expect(steps.getByRole("button", { name: "Audience" })).toBeDisabled();       // later steps stay locked while one is invalid
  }
  await page.getByLabel("Campaign name").fill(f.c.name);
  const radio = page.getByRole("radio", { name: f.objective === "traffic" ? /Traffic/ : /Awareness/ });
  await radio.click();
  await expect(radio).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("radio", { name: f.objective === "traffic" ? /Awareness/ : /Traffic/ })).toHaveAttribute("aria-checked", "false");
  await cont.click();
  // ── 2 audience (+ estimated reach)
  await expect(reachBox).toBeVisible({ timeout: 60_000 });
  if (f.walk) {
    await expectReach(page, f.biz, {});                                                   // "everyone" first
    await back.click();
    await expect(page.getByLabel("Campaign name")).toHaveValue(f.c.name);
    await cont.click();
    await expect(reachBox).toBeVisible({ timeout: 60_000 });
  }
  if (f.audience) await f.audience(page);
  await expectReach(page, f.biz, f.t);
  if (f.saveAudienceAs) await page.getByLabel("Save this audience for later (optional)").fill(f.saveAudienceAs);
  await cont.click();
  // ── 3 budget & schedule
  const bidLabel = f.objective === "traffic" ? "Bid per click (USD)" : "Bid per 1,000 impressions (USD)";
  await page.getByLabel("Daily budget (USD)").fill(f.daily);
  await page.getByLabel(bidLabel).fill(f.bid);
  await expect(page.getByText(f.buys, { exact: true })).toBeVisible();
  if (f.walk) {
    await page.getByLabel("Daily budget (USD)").fill("0.50");
    await expect(page.getByText("The daily budget must be at least $1.00.")).toBeVisible();
    await expect(cont).toBeDisabled();
    await page.getByLabel("Daily budget (USD)").fill(f.daily);
    await expect(cont).toBeEnabled();
    await back.click();
    await expectReach(page, f.biz, f.t);                                                  // the audience is kept
    await cont.click();
    await expect(page.getByLabel(bidLabel)).toHaveValue(f.bid);
  }
  await cont.click();
  // ── 4 ad with live preview
  const preview = page.getByTestId("ad-preview");
  if (f.walk) { await expect(page.getByText("Add a headline.")).toBeVisible(); await expect(cont).toBeDisabled(); }
  await page.getByLabel("Headline").fill(f.c.headline);
  await page.getByLabel("Text (optional)").fill(f.body);
  await page.getByLabel(/^Link/).fill("example.com/no-scheme");
  await expect(page.getByText("The link must start with https:// (or / for a page on Alienbook).")).toBeVisible();
  await page.getByLabel(/^Link/).fill(f.link);
  await page.getByLabel("Button").selectOption(f.cta);
  await expect(preview.getByText(f.c.headline)).toBeVisible();
  await expect(preview.getByText(f.body)).toBeVisible();
  await expect(preview.getByText("Sponsored", { exact: true })).toBeVisible();
  await expect(preview.getByText(f.bizName, { exact: true })).toBeVisible();
  await expect(preview.getByText(f.cta, { exact: true })).toBeVisible();
  if (f.image) {
    await page.getByLabel("Ad image").setInputFiles({ name: "adt.png", mimeType: "image/png", buffer: PNG });
    const img = preview.locator("img");
    await expect(img).toHaveAttribute("src", /\/storage\/v1\/object\/public\/post-media\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.png$/, { timeout: 90_000 });
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth), { timeout: 30_000 }).toBe(64);
    await expect(page.getByRole("button", { name: "Replace image" })).toBeVisible();
  }
  if (f.walk) {
    await back.click();
    await expect(page.getByLabel(bidLabel)).toHaveValue(f.bid);
    await cont.click();
    await expect(page.getByLabel("Headline")).toHaveValue(f.c.headline);
  }
  await cont.click();
  // ── 5 review & submit
  await expect(page.getByText(f.objective === "traffic" ? "Traffic — pay per click" : "Awareness — pay per 1,000 impressions")).toBeVisible();
  await expect(page.getByText(f.describe, { exact: true })).toBeVisible();
  await expectReach(page, f.biz, f.t);
  await expect(page.locator("[data-sponsored]", { hasText: f.c.headline })).toBeVisible();
  if (f.walk) {
    await back.click();
    await expect(page.getByLabel("Headline")).toHaveValue(f.c.headline);
    await steps.getByRole("button", { name: "Audience" }).click();                        // the step list jumps to a finished step…
    await expectReach(page, f.biz, f.t);
    await steps.getByRole("button", { name: "Review" }).click();                          // …and forward again
    await expect(page.getByText(f.describe, { exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Submit for review" }).click();
  await page.waitForURL(/\/campaigns\/[0-9a-f-]{36}$/, { timeout: 120_000 });
  f.c.id = page.url().split("/").pop()!;
  await expect(page.getByRole("heading", { name: f.c.name })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText("In review").first()).toBeVisible();
  f.c.ad = sql(`select id from ad_creatives where campaign_id = ${lit(f.c.id)}`);
  // the database holds exactly what the flow showed
  const cents = (s: string) => Math.round(Number(s) * 100);
  expect(sql(`select objective || '|' || status || '|' || daily_budget_cents || '|' || case when objective = 'traffic' then bid_cpc_cents else bid_cpm_cents end from ad_campaigns where id = ${lit(f.c.id)}`))
    .toBe(`${f.objective}|active|${cents(f.daily)}|${cents(f.bid)}`);
  const sorted = (a?: string[]) => [...(a ?? [])].sort().join(",");
  expect(sql(`select array_to_string(array(select unnest(species::text[]) order by 1), ',') || '|' || array_to_string(array(select unnest(communities::text[]) order by 1), ',') || '|' ||
              array_to_string(array(select unnest(hashtags) order by 1), ',') || '|' || array_to_string(array(select unnest(locations) order by 1), ',') from ad_targeting where campaign_id = ${lit(f.c.id)}`))
    .toBe([sorted(f.t.sp), sorted(f.t.co), sorted(f.t.ha), sorted(f.t.lo)].join("|"));
  expect(sql(`select review_status || '|' || headline || '|' || coalesce(destination_url, in_app_target) || '|' || cta_label || '|' || (media_url is not null) from ad_creatives where id = ${lit(f.c.ad)}`))
    .toBe(`pending|${f.c.headline}|${f.link}|${f.cta}|${!!f.image}`);
}

// ── the feed ───────────────────────────────────────────────────────────
type FeedAdRow = { ad_id: string; campaign_id: string; advertiser: string; headline: string };
/** Open /feed as this viewer and return what get_feed_ads answered (the same response FeedView renders). */
async function feed(page: Page): Promise<FeedAdRow[]> {
  adsOn();
  for (let attempt = 0; ; attempt++) {
    const resp = page.waitForResponse((r) => r.url().includes("/rest/v1/rpc/get_feed_ads") && r.request().method() === "POST", { timeout: 180_000 });
    try {
      await go(page, "/feed");
      const body = (await (await resp).json()) as FeedAdRow[];
      // an ad slot exists only once there are organic posts around it (before the 4th card)
      await expect(page.locator("main article:not([data-sponsored])").nth(4)).toBeVisible({ timeout: 120_000 });
      return body;
    } catch (e) {
      resp.catch(() => undefined);
      if (attempt >= 1) throw e;
    }
  }
}
const card = (page: Page, c: Camp) => page.locator("[data-sponsored]", { hasText: c.headline });
const eligible = (viewer: string, c: Camp) => Number(sql(`select count(*) from private.ad_eligible(${lit(viewer)}, 5, null, ${lit(c.ad)})`));
const impressionsOf = (viewer: string, c: Camp) => Number(sql(`select count(*) from ad_impressions where campaign_id = ${lit(c.id)} and user_id = ${lit(viewer)}`));

/** The viewer is served this campaign: DB eligibility, the RPC answer and a visible Sponsored card with the advertiser's name. */
async function served(key: string, c: Camp, advertiser: string, opts: { impression?: boolean } = {}) {
  const v = u[key], page = P[key];
  expect(eligible(v.id, c), `${key} is eligible for ${c.name}`).toBe(1);
  const before = impressionsOf(v.id, c);
  const ads = await feed(page);
  expect(ads.map((a) => a.ad_id), `${key} gets ${c.name}`).toContain(c.ad);
  const k = card(page, c);
  await expect(k).toBeVisible({ timeout: 60_000 });
  await expect(k.getByText("Sponsored", { exact: true })).toBeVisible();
  await expect(k.getByText(advertiser, { exact: true })).toBeVisible();
  await expect(k).toHaveAttribute("aria-label", `Sponsored by ${advertiser}`);
  if (opts.impression !== false) {
    await k.scrollIntoViewIfNeeded();                     // half the card visible for a second = one impression
    expect(await eventually(() => impressionsOf(v.id, c), (n) => n > before), `impression of ${c.name} by ${key}`).toBeGreaterThan(before);
  }
  return k;
}
async function notServed(key: string, c: Camp) {
  const v = u[key], page = P[key];
  expect(eligible(v.id, c), `${key} is not eligible for ${c.name}`).toBe(0);
  const ads = await feed(page);
  expect(ads.map((a) => a.ad_id), `${key} must not get ${c.name}`).not.toContain(c.ad);
  await expect(card(page, c)).toHaveCount(0);
}
async function why(key: string, c: Camp): Promise<string[]> {
  const page = P[key];
  const k = card(page, c);
  await k.getByRole("button", { name: "Ad options" }).click();
  await page.getByRole("menuitem", { name: "Why am I seeing this?" }).click();
  const dlg = page.getByRole("dialog", { name: "Why you're seeing this ad" });
  await expect(dlg.locator("li").first()).toBeVisible({ timeout: 30_000 });
  const reasons = (await dlg.locator("li").allInnerTexts()).map((s) => s.trim());
  await dlg.getByRole("button", { name: "Close" }).click();
  await expect(dlg).toHaveCount(0);
  return reasons;
}
async function clickAd(key: string, c: Camp, link: string) {
  const page = P[key];
  const [tab] = await Promise.all([page.context().waitForEvent("page"), card(page, c).getByRole("link", { name: new RegExp(c.headline) }).click()]);
  expect(tab.url()).toBe(link);
  await tab.close();
}
const results = (c: Camp) => sql(`select impressions || '/' || clicks || '/' || spent_mc from ad_campaigns where id = ${lit(c.id)}`);

async function pauseInList(page: Page, biz: string, c: Camp) {
  await go(page, `/business/${biz}/campaigns`);
  await page.getByRole("button", { name: `Pause ${c.name}` }).click();
  await expect(page.getByRole("button", { name: `Resume ${c.name}` })).toBeVisible({ timeout: 60_000 });
  expect(sql(`select status from ad_campaigns where id = ${lit(c.id)}`)).toBe("paused");
}
async function pill(page: Page, biz: string, c: Camp, label: string) {
  await go(page, `/business/${biz}/campaigns`);
  const row = page.locator("tr", { has: page.getByRole("link", { name: c.name, exact: true }) });
  await expect(row.getByText(label, { exact: true })).toBeVisible({ timeout: 60_000 });
}

// ── fixtures / cleanup ─────────────────────────────────────────────────
test.beforeAll(async () => {
  adsWas = sql("select value::text from app_settings where key = 'features.ads'") || "false";
  adsOn();
});
test.afterAll(async () => {
  for (const c of contexts) await c.close().catch(() => undefined);
  try { sql(`update app_settings set value = ${lit(adsWas)}::jsonb where key = 'features.ads'`); } catch (e) { console.warn("restoring features.ads failed", String(e).slice(0, 200)); }
  for (const b of businesses) {
    try {
      sql(`begin; set local session_replication_role = replica;
        delete from ad_invoice_lines where business_id = ${lit(b)}; delete from ad_invoices where business_id = ${lit(b)}; delete from ad_ledger where business_id = ${lit(b)};
        delete from ad_daily_stats where business_id = ${lit(b)}; delete from ad_reports where creative_id in (select id from ad_creatives where business_id = ${lit(b)});
        delete from ad_hidden where campaign_id in (select id from ad_campaigns where business_id = ${lit(b)});
        delete from ad_impressions where campaign_id in (select id from ad_campaigns where business_id = ${lit(b)}); delete from ad_clicks where campaign_id in (select id from ad_campaigns where business_id = ${lit(b)});
        delete from ad_targeting where campaign_id in (select id from ad_campaigns where business_id = ${lit(b)}); delete from ad_creatives where business_id = ${lit(b)};
        delete from ad_campaigns where business_id = ${lit(b)}; delete from ad_audiences where business_id = ${lit(b)}; delete from ad_accounts where business_id = ${lit(b)};
        delete from business_invitations where business_id = ${lit(b)}; delete from business_members where business_id = ${lit(b)}; delete from businesses where id = ${lit(b)};
        delete from notifications where type = 'business' and entity_id = ${lit(b)}; commit;`);
    } catch (e) { console.warn("business cleanup failed", b, String(e).slice(0, 300)); }
  }
  if (createdUsers.length) {
    const ids = `array[${createdUsers.map(lit).join(",")}]::uuid[]`;
    try { if (community) sql(`delete from community_members where community_id = ${lit(community)}; delete from communities where id = ${lit(community)}`); } catch (e) { console.warn("community cleanup failed", String(e).slice(0, 200)); }
    try { sql(`delete from transmissions where author_id = any (${ids})`); } catch (e) { console.warn("posts cleanup failed", String(e).slice(0, 200)); }
    // uploaded ad images: through the Storage API as their owner (falls back to the metadata rows on a local stack)
    if (u.own) {
      const names = csv(`select name from storage.objects where bucket_id = 'post-media' and owner_id::text = ${lit(u.own.id)}`);
      if (names.length) {
        try {
          const t = await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: u.own.email, password: u.own.password }) }).then((r) => r.json()) as { access_token: string };
          await fetch(`${API}/storage/v1/object/post-media`, { method: "DELETE", headers: { apikey: ANON, Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: names }) });
        } catch (e) { console.warn("storage cleanup failed", String(e).slice(0, 200)); }
      }
    }
    for (const id of createdUsers.splice(0)) { try { sql(`delete from auth.users where id = ${lit(id)}`); } catch (e) { console.warn("user cleanup failed", id, String(e).slice(0, 300)); } }
  }
});

// ═════════════════════════════════════════════════════════════════════════
test("setup: two businesses and a five-role team through the UI, opt-out in Settings, targeting fixtures", async ({ browser }) => {
  for (const k of ["own", "adm", "adv", "ana", "fin", "vm", "vp", "vo", "vx", "vn"]) u[k] = await being(k);
  // 40 pool beings that never sign in: established, Lyran 1..27, community 1..22, public #T1 1..21, located at LOC 1..25
  sql(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
       select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', 'adtpool' || i || '${S}@test.local', '', now() - interval '3 days',
              '{"provider":"email","providers":["email"]}', jsonb_build_object('handle', 'adtp${S}' || i, 'display_name', 'adt pool ' || i), now() - interval '3 days', now()
         from generate_series(1, 40) i`);
  const pool = csv(`select id || '|' || substring(handle from 'adtp${S}(\\d+)$') from profiles where handle like 'adtp${S}%'`).map((r) => { const [id, i] = r.split("|"); return { id, i: Number(i) }; });
  expect(pool.length).toBe(40);
  createdUsers.push(...pool.map((p) => p.id));
  sql(`update profiles p set is_test = true, onboarding_complete = true, created_at = now() - interval '72 hours',
         species = (case when x.i <= 27 then 'lyran' else 'arcturian' end)::species_type, location = case when x.i <= 25 then 'Nova Adt${S}, Lisbon' else 'Elsewhere' end
       from (select id, substring(handle from 'adtp${S}(\\d+)$')::int as i from profiles where handle like 'adtp${S}%') x where x.id = p.id`);
  // signed-in viewers (+ the analyst and the owner) are established: confirmed email (autoconfirm) and 72 h old; vn stays brand-new
  const est = ["own", "ana", "vm", "vp", "vo", "vx"].map((k) => lit(u[k].id)).join(",");
  sql(`update profiles set created_at = now() - interval '72 hours' where id in (${est})`);
  const attrs: Record<string, [string, string]> = { vm: ["lyran", `Nova Adt${S}, Lisbon`], vp: ["lyran", `Nova Adt${S}`], vo: ["mantis", "Porto"], vx: ["lyran", `Nova Adt${S}, Lisbon`], ana: ["lyran", `Nova Adt${S}, Lisbon`], vn: ["lyran", `Nova Adt${S}, Lisbon`] };
  for (const [k, [sp, loc]] of Object.entries(attrs)) sql(`update profiles set species = ${lit(sp)}::species_type, location = ${lit(loc)} where id = ${lit(u[k].id)}`);
  // a public community (owned by vm) with pool 1..22, vx, ana, vn as members
  community = sql(`insert into communities (slug, name, description, visibility, owner_id, status) values (${lit(`adt-circle-${S}`)}, ${lit(COMMUNITY)}, 'adt targeting fixture', 'public', ${lit(u.vm.id)}, 'active') returning id`);
  sql(`insert into community_members (community_id, user_id, role) select ${lit(community)}, id, 'member' from unnest(array[${[...pool.filter((p) => p.i <= 22).map((p) => p.id), u.vx.id, u.ana.id, u.vn.id].map(lit).join(",")}]::uuid[]) id on conflict do nothing`);
  // hashtags: public #T1 by vm, vx, ana, vn and pool 1..21; followers-only only: #T2 by vm, #T1 and #T2 by vo
  sql(`insert into transmissions (author_id, content, visibility) select id, ${lit(`adt pool signal #${T1}`)}, 'public' from unnest(array[${pool.filter((p) => p.i <= 21).map((p) => lit(p.id)).join(",")}]::uuid[]) id`);
  await post(u.vm, `Tea under the stars #${T1}`);
  await post(u.vm, `just for my followers #${T2}`, { visibility: "followers" });
  for (const k of ["vx", "ana", "vn"]) await post(u[k], `signal from ${k} #${T1}`);
  await post(u.vo, `followers only #${T1} #${T2}`, { visibility: "followers" });
  expect(sql(`select string_agg(x, ',' order by x) from (select (private.ad_public_hashtag_user(${lit(u.vm.id)}, array[${lit(T1)}]))::text || (private.ad_public_hashtag_user(${lit(u.vo.id)}, array[${lit(T1)}, ${lit(T2)}]))::text as x) s`)).toBe("truefalse");
  expect(sql(`select string_agg(k || '=' || private.ad_viewer_established(id)::text, ',' order by k) from (values ('vm', ${lit(u.vm.id)}::uuid), ('vn', ${lit(u.vn.id)}::uuid)) v(k, id)`)).toBe("vm=true,vn=false");

  // ── owner opens business A (first business: onboarding form) and B ("New business") through the UI
  P.own = await open(browser, u.own);
  await go(P.own, "/business");
  await expect(P.own.getByRole("heading", { name: "Open a business account" })).toBeVisible({ timeout: 120_000 });
  await P.own.getByLabel("Business name").fill(BIZ_A);
  await P.own.getByLabel("Legal name (optional)").fill(`${BIZ_A} Ltd`);
  await P.own.getByLabel("Billing email (optional)").fill("billing@example.com");
  await P.own.getByRole("button", { name: "Create business" }).click();
  await P.own.waitForURL(/\/business\/[0-9a-f-]{36}$/, { timeout: 120_000 });
  bizA = P.own.url().split("/").pop()!; businesses.push(bizA);
  await expect(P.own.getByRole("heading", { name: BIZ_A })).toBeVisible({ timeout: 120_000 });
  await go(P.own, "/business");
  await P.own.getByRole("button", { name: "New business" }).click();
  await P.own.getByLabel("Business name").fill(BIZ_B);
  await P.own.getByRole("button", { name: "Create business" }).click();
  await P.own.waitForURL((url) => /\/business\/[0-9a-f-]{36}$/.test(url.pathname) && !url.pathname.endsWith(bizA), { timeout: 120_000 });
  bizB = P.own.url().split("/").pop()!; businesses.push(bizB);
  await expect(P.own.getByRole("heading", { name: BIZ_B })).toBeVisible({ timeout: 120_000 });
  expect(sql(`select string_agg(b.name || ':' || m.role || ':' || b.is_test, ',' order by b.name) from businesses b join business_members m on m.business_id = b.id where m.user_id = ${lit(u.own.id)}`))
    .toBe(`${BIZ_B}:owner:true,${BIZ_A}:owner:true`.split(",").sort().join(","));
  await go(P.own, "/business");
  for (const n of [BIZ_A, BIZ_B]) await expect(P.own.getByText(n, { exact: true })).toBeVisible({ timeout: 60_000 });

  // ── team of A: invite by handle (each role), accept as the invitee
  await go(P.own, `/business/${bizA}/team`);
  for (const [k, role] of [["adm", "Admin"], ["adv", "Advertiser"], ["ana", "Analyst"], ["fin", "Finance"]] as const) {
    await P.own.getByLabel("Handle").fill(`@${u[k].handle}`);
    await P.own.getByLabel("Role", { exact: true }).selectOption({ label: role });
    await P.own.getByRole("button", { name: "Send invitation" }).click();
    const inv = P.own.getByRole("list", { name: "Pending invitations" }).locator("li", { hasText: `@${u[k].handle}` });
    await expect(inv.getByText(`Invited as ${role}`)).toBeVisible({ timeout: 60_000 });
    await expect(P.own.getByLabel("Handle")).toHaveValue("");
  }
  // an unknown handle is refused with a clear message
  await P.own.getByLabel("Handle").fill(`@adtnobody${S}`);
  await P.own.getByRole("button", { name: "Send invitation" }).click();
  await expect(P.own.getByRole("alert").filter({ hasText: "no being with that handle can be invited" })).toBeVisible({ timeout: 60_000 });
  for (const [k, role] of [["adm", "Admin"], ["adv", "Advertiser"], ["ana", "Analyst"], ["fin", "Finance"]] as const) {
    const page = await open(browser, u[k]);
    await go(page, "/business");
    const inv = page.locator("li", { hasText: BIZ_A }).filter({ has: page.getByRole("button", { name: "Accept" }) });
    await expect(inv.getByText(new RegExp(`As ${role} · invited by @${u.own.handle}`))).toBeVisible({ timeout: 120_000 });
    await inv.getByRole("button", { name: "Accept" }).click();
    await page.waitForURL(new RegExp(`/business/${bizA}$`), { timeout: 120_000 });
    await expect(page.getByText(role, { exact: true }).first()).toBeVisible({ timeout: 120_000 });     // role pill in the header
    if (k === "ana") P.ana = page; else await page.context().close();
  }
  expect(sql(`select string_agg(p.handle || ':' || m.role, ',' order by m.role) from business_members m join profiles p on p.id = m.user_id where m.business_id = ${lit(bizA)}`))
    .toBe([`${u.adm.handle}:admin`, `${u.adv.handle}:advertiser`, `${u.ana.handle}:analyst`, `${u.fin.handle}:finance`, `${u.own.handle}:owner`].join(","));
  await go(P.own, `/business/${bizA}/team`);
  await expect(P.own.getByRole("list", { name: "Pending invitations" })).toHaveCount(0, { timeout: 60_000 });

  // ── vx switches personalised ads off in Settings › Privacy
  P.vx = await open(browser, u.vx);
  await go(P.vx, "/settings/privacy");
  const sw = P.vx.getByRole("switch", { name: "Personalized ads" });
  await expect(sw).toHaveAttribute("aria-checked", "true", { timeout: 120_000 });
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await expect(P.vx.getByText("Personalized ads are off")).toBeVisible();
  expect(await eventually(() => sql(`select personalized_ads::text from privacy_settings where user_id = ${lit(u.vx.id)}`), (v) => v === "false")).toBe("false");
  await P.vx.reload();
  await expect(P.vx.getByRole("switch", { name: "Personalized ads" })).toHaveAttribute("aria-checked", "false", { timeout: 120_000 });
  for (const k of ["vm", "vp", "vo", "vn"]) P[k] = await open(browser, u[k]);
  await carolConsole(browser);
  ready.setup = true;
});

test("targeting: six campaigns through the 5-step flow; estimated reach equals the audience size, small audiences are withheld", async () => {
  test.skip(!ready.setup, "needs the setup");
  const page = P.own;
  const base = { biz: bizA, bizName: BIZ_A, objective: "awareness" as const, daily: "5.00", bid: "1.00", buys: "up to 5,000 impressions / day", cta: "Learn more" };
  const lineage = async (p: Page) => { const b = p.getByRole("checkbox", { name: LINEAGE }); await b.click(); await expect(b).toHaveAttribute("aria-checked", "true"); };
  const place = async (p: Page) => { await p.getByLabel("Locations").fill(LOC); await p.getByLabel("Locations").press("Enter"); await expect(p.getByText(LOC, { exact: true })).toBeVisible(); };
  const tag = async (p: Page, t: string) => { await p.getByLabel("Hashtags").fill(`#${t}`); await p.getByLabel("Hashtags").press("Enter"); await expect(p.getByText(`#${t}`, { exact: true })).toBeVisible(); };
  const circle = async (p: Page) => {
    await p.getByRole("combobox", { name: "Communities" }).fill(COMMUNITY);   // (the nav also has a "Communities" link)
    await p.getByRole("option").getByRole("button", { name: new RegExp(COMMUNITY) }).click();
    await expect(p.getByText(COMMUNITY, { exact: true })).toBeVisible();        // chip with the community's name
  };

  // lineage — this one also walks Back/Continue and the step list on every step
  await newCampaign(page, { ...base, c: A.lineage, t: { sp: ["lyran"] }, audience: lineage, describe: LINEAGE, body: "For the pride.", link: `https://example.com/adt-lineage-${S}`, image: true, walk: true });
  // community (search → pick)
  await newCampaign(page, { ...base, c: A.community, t: { co: [community] }, audience: circle, describe: "1 community", body: "Circle up.", link: `https://example.com/adt-community-${S}`, cta: "Join" });
  // hashtags: a tag used only in followers-only posts reaches nobody (below the minimum), the public one does
  await newCampaign(page, { ...base, c: A.hashtag, t: { ha: [T2, T1] }, describe: `#${T2} #${T1}`, body: "Tagged.", link: `https://example.com/adt-hashtag-${S}`, cta: "See more",
    audience: async (p) => {
      await tag(p, T2);
      await expect(p.getByTestId("reach-below-minimum")).toHaveText("Fewer than 20 beings", { timeout: 60_000 });
      await expect(p.getByText("Widen the audience to at least 20 beings to submit this campaign.")).toBeVisible();
      await expect(p.getByTestId("reach")).toHaveCount(0);
      expect(dbReach(bizA, { ha: [T2] })).toBe("below");
      expect(Number(sql(`select private.ad_audience_size(${lit(bizA)}, '{}', '{}', array[${lit(T2)}], '{}')`))).toBe(0);   // vm and vo used it, followers-only
      await tag(p, T1);
    } });
  // location
  await newCampaign(page, { ...base, c: A.location, t: { lo: [LOC] }, audience: place, describe: `in ${LOC}`, body: "Nearby.", link: `https://example.com/adt-location-${S}`, cta: "Visit" });

  // saved audience: created on /business/[id]/audiences, then picked in the flow
  await go(page, `/business/${bizA}/audiences`);
  await expect(page.getByRole("heading", { name: "Saved audiences" })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText("No saved audiences")).toBeVisible();
  await page.getByRole("button", { name: "New audience" }).click();
  const modal = page.getByRole("dialog", { name: "New audience" });
  await settled(modal);
  await expect(modal.getByRole("button", { name: "Save audience" })).toBeDisabled();       // a name is required
  // typed key by key like a person: the dialog must keep focus in the field (it used to jump to Close after one character)
  await modal.getByLabel("Name").pressSequentially(SAVED, { delay: 20 });
  await expect(modal.getByLabel("Name")).toHaveValue(SAVED);
  await lineage(page);
  await place(page);
  await expectReach(modal, bizA, { sp: ["lyran"], lo: [LOC] });
  await modal.getByRole("button", { name: "Save audience" }).click();
  await expect(modal).toHaveCount(0, { timeout: 60_000 });
  await expect(page.getByText(SAVED, { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(new RegExp(`${LINEAGE} · in ${LOC} · updated`))).toBeVisible();
  expect(sql(`select array_to_string(species::text[], ',') || '|' || array_to_string(locations, ',') from ad_audiences where business_id = ${lit(bizA)} and name = ${lit(SAVED)}`)).toBe(`lyran|${LOC}`);
  await newCampaign(page, { ...base, c: A.saved, t: { sp: ["lyran"], lo: [LOC] }, describe: `${LINEAGE} · in ${LOC}`, body: "Saved for you.", link: `https://example.com/adt-saved-${S}`, cta: "Sign up",
    audience: async (p) => {
      await p.getByLabel("Start from a saved audience").selectOption({ label: SAVED });
      await expect(p.getByRole("checkbox", { name: LINEAGE })).toHaveAttribute("aria-checked", "true");
      await expect(p.getByText(LOC, { exact: true })).toBeVisible();
    } });
  // all four combined (AND across dimensions); also saves the combination from inside the flow
  await newCampaign(page, { ...base, c: A.combined, t: { sp: ["lyran"], co: [community], ha: [T1], lo: [LOC] }, describe: `${LINEAGE} · 1 community · #${T1} · in ${LOC}`,
    body: "Everything aligned.", link: `https://example.com/adt-combined-${S}`, cta: "Shop now", image: true, saveAudienceAs: `adt Combined audience ${S}`,
    audience: async (p) => { await lineage(p); await circle(p); await tag(p, T1); await place(p); } });
  expect(sql(`select count(*) from ad_audiences where business_id = ${lit(bizA)} and name = ${lit(`adt Combined audience ${S}`)} and cardinality(communities) = 1 and hashtags = array[${lit(T1)}]`)).toBe("1");

  // the stored audience sizes clear the real minimum (k-anonymity) — and the flow said so
  for (const c of [A.lineage, A.community, A.hashtag, A.location, A.saved, A.combined])
    expect(Number(sql(`select audience_size from ad_targeting where campaign_id = ${lit(c.id)}`)), c.name).toBeGreaterThanOrEqual(20);
  // the list shows all six in review
  await go(page, `/business/${bizA}/campaigns`);
  for (const c of [A.lineage, A.community, A.hashtag, A.location, A.saved, A.combined]) {
    const row = page.locator("tr", { has: page.getByRole("link", { name: c.name, exact: true }) });
    await expect(row.getByText("In review", { exact: true })).toBeVisible({ timeout: 60_000 });
  }
  ready.targeting = true;
});

test("delivery: matched established viewers only — not other, opted-out, brand-new or team viewers; pause/resume; why, hide, report", async () => {
  test.skip(!ready.targeting, "needs the targeting campaigns");
  await staff("admin_ads_adjust_balance", { _business: bizA, _kind: "credit", _amount_cents: 500, _reason: `adt targeting credit ${S}` });
  // who must (✓) and must not (✗) get each campaign. vx matches everything but opted out; ana matches everything but is on the team;
  // vn matches everything but is brand-new; vo posted the hashtags only to followers.
  const matrix: [Camp, string[], string[]][] = [
    [A.lineage, ["vm", "vp"], ["vo", "vx", "ana", "vn"]],
    [A.community, ["vm"], ["vp", "vo", "vx", "ana"]],
    [A.hashtag, ["vm"], ["vp", "vo", "vx", "ana"]],
    [A.location, ["vm", "vp"], ["vo", "vx", "ana"]],
    [A.saved, ["vm", "vp"], ["vo", "vx", "ana"]],
    [A.combined, ["vm"], ["vp", "vo", "vx", "ana", "vn"]],
  ];
  for (const [c, yes, no] of matrix) {
    await approve(c);
    expect(sql(`select review_status from ad_creatives where id = ${lit(c.ad)}`)).toBe("approved");
    await pill(P.own, bizA, c, "Delivering");
    await Promise.all([...yes.map((k) => served(k, c, BIZ_A)), ...no.map((k) => notServed(k, c))]);

    if (c === A.lineage) {
      // only true reasons: vm is Lyran (and also in the community, posted the tag, lives there — none of that is claimed here)
      expect(await why("vm", c)).toEqual(["Your lineage is Lyran"]);
      expect((await rpc<{ reasons: string[] }>(await jwtIn(P.vm), "ad_why", { _ad: c.ad })).body.reasons).toEqual(["Your lineage is Lyran"]);
      // pause on the campaign page → not served; resume → served again
      await go(P.own, `/business/${bizA}/campaigns/${c.id}`);
      await expect(P.own.getByText("Delivering", { exact: true }).first()).toBeVisible({ timeout: 120_000 });
      await P.own.getByRole("button", { name: "Pause", exact: true }).click();
      await expect(P.own.getByRole("button", { name: "Resume", exact: true })).toBeVisible({ timeout: 60_000 });
      await expect(P.own.getByText("Paused", { exact: true }).first()).toBeVisible();
      expect(sql(`select status from ad_campaigns where id = ${lit(c.id)}`)).toBe("paused");
      await notServed("vm", c);
      await P.own.getByRole("button", { name: "Resume", exact: true }).click();
      await expect(P.own.getByRole("button", { name: "Pause", exact: true })).toBeVisible({ timeout: 60_000 });
      expect(sql(`select status from ad_campaigns where id = ${lit(c.id)}`)).toBe("active");
      await served("vm", c, BIZ_A, { impression: false });
      // the served card shows the uploaded image from our own storage
      const img = card(P.vm, c).locator("img");
      await expect(img).toHaveAttribute("src", /\/storage\/v1\/object\/public\/post-media\//);
      await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth), { timeout: 30_000 }).toBe(64);
    }
    if (c === A.hashtag) {
      // vm used #T2 too — but only followers-only; the reason given is the public tag that actually matched
      expect(await why("vm", c)).toEqual([`You recently posted with #${T1}`]);
    }
    if (c === A.location) {
      // Hide ad: gone now, and stays gone after a reload
      const k = card(P.vp, c);
      await k.getByRole("button", { name: "Ad options" }).click();
      await P.vp.getByRole("menuitem", { name: "Hide ad" }).click();
      await expect(P.vp.getByText("Ad hidden. You won't see this campaign again.")).toBeVisible();
      await expect(card(P.vp, c)).toHaveCount(0);
      expect(sql(`select count(*) from ad_hidden where user_id = ${lit(u.vp.id)} and campaign_id = ${lit(c.id)}`)).toBe("1");
      await notServed("vp", c);
      await served("vm", c, BIZ_A, { impression: false });                                // hiding is per viewer
    }
    if (c === A.saved) {
      // Report ad: reason dialog → hidden for the reporter → in the staff reports queue
      const k = card(P.vp, c);
      await k.getByRole("button", { name: "Ad options" }).click();
      await P.vp.getByRole("menuitem", { name: "Report ad" }).click();
      const dlg = P.vp.getByRole("dialog", { name: "Report this ad" });
      await settled(dlg);
      await dlg.getByRole("radio", { name: "Scam or fraud" }).check();
      await dlg.getByLabel("Details (optional)").pressSequentially(`adt report ${S}`, { delay: 20 });
      await expect(dlg.getByLabel("Details (optional)")).toHaveValue(`adt report ${S}`);
      await dlg.getByRole("button", { name: "Send report" }).click();
      await expect(dlg).toHaveCount(0, { timeout: 60_000 });
      await expect(P.vp.getByText("Thanks — our team will review this ad")).toBeVisible();
      await expect(card(P.vp, c)).toHaveCount(0);
      expect(sql(`select reason || '|' || details || '|' || status from ad_reports where creative_id = ${lit(c.ad)} and reporter_id = ${lit(u.vp.id)}`)).toBe(`scam|adt report ${S}|open`);
      await notServed("vp", c);
      const reports = await staff<{ reason: string; details: string; ad: { id: string; headline: string }; business: { name: string } }[]>("admin_ads_reports", { _status: "open" });
      expect(reports.find((r) => r.ad.id === c.ad)).toMatchObject({ reason: "scam", details: `adt report ${S}`, ad: { headline: c.headline }, business: { name: BIZ_A } });
      await served("vm", c, BIZ_A, { impression: false });                                // one report does not take the ad down for others
    }
    if (c === A.combined) {
      expect(await why("vm", c)).toEqual(["Your lineage is Lyran", `You are a member of ${COMMUNITY}`, `You recently posted with #${T1}`, "The location on your profile matches"]);
      const img = card(P.vm, c).locator("img");
      await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth), { timeout: 30_000 }).toBe(64);
    }
    await pauseInList(P.own, bizA, c);
    await notServed("vm", c);
  }
  // the owner (established, on both teams) is never served anything; vn (new account) is never served even untargeted ads
  expect(Number(sql(`select count(*) from private.ad_eligible(${lit(u.own.id)}, 5, null, null)`))).toBe(0);
  expect(sql(`select count(*) from ad_impressions where user_id in (${["own", "ana", "vn", "vo", "vx"].map((k) => lit(u[k].id)).join(",")}) and campaign_id in (select id from ad_campaigns where business_id = ${lit(bizA)})`)).toBe("0");
  ready.delivery = true;
});

test("ad model: CPM charges per impression (clicks free), CPC per first click per day (impressions free); ledger and balance; zero balance stops delivery", async () => {
  test.skip(!ready.setup, "needs the setup");
  const page = P.own;
  const cpmLink = `https://example.com/adt-cpm-${S}`, cpcLink = `https://example.com/adt-cpc-${S}`;
  await newCampaign(page, { c: B.cpm, biz: bizB, bizName: BIZ_B, objective: "awareness", t: {}, describe: "Everyone on Alienbook", daily: "20.00", bid: "10.00",
    buys: "up to 2,000 impressions / day", body: "Seen by everyone.", link: cpmLink, cta: "Learn more", image: true });
  // traffic: the bid cannot be above the daily budget
  await go(page, `/business/${bizB}/campaigns/new`);
  await page.getByLabel("Campaign name").fill(B.cpc.name);
  await page.getByRole("radio", { name: /Traffic/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Daily budget (USD)").fill("1.00");
  await page.getByLabel("Bid per click (USD)").fill("2.00");
  await expect(page.getByText("The bid cannot be higher than the daily budget.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  // daily $20: the 10 % pacing burst ($2) leaves room for the two clicks right after launch
  await newCampaign(page, { c: B.cpc, biz: bizB, bizName: BIZ_B, objective: "traffic", t: {}, describe: "Everyone on Alienbook", daily: "20.00", bid: "0.50",
    buys: "up to 40 clicks / day", body: "Click through.", link: cpcLink, cta: "Shop now" });

  // ── fund $1.05, approve the CPM campaign only
  await staff("admin_ads_adjust_balance", { _business: bizB, _kind: "credit", _amount_cents: 105, _reason: `adt model credit ${S}` });
  await approve(B.cpm);
  // CPM: every counted impression costs bid/1000 = $10.00 / 1000 = 1 cent (1000 milli-cents). Untargeted: vx (opted out of
  // personalised ads) still gets it, ana (team of A, not of B) gets it; vn (brand-new) and the owner (B's team) do not.
  const viewers = ["vm", "vp", "vo", "vx", "ana"];
  await Promise.all([...viewers.map((k) => served(k, B.cpm, BIZ_B)), notServed("vn", B.cpm), notServed("own", B.cpm)]);
  expect(sql(`select count(*) || '/' || sum(cost_mc) || '/' || min(cost_mc) || '/' || count(distinct user_id) from ad_impressions where campaign_id = ${lit(B.cpm.id)}`)).toBe("5/5000/1000/5");
  expect(results(B.cpm)).toBe("5/0/5000");
  // a click on a CPM ad is counted but free
  await clickAd("vm", B.cpm, cpmLink);
  expect(await eventually(() => sql(`select count(*) || '/' || bool_and(billable) || '/' || sum(cost_mc) from ad_clicks where campaign_id = ${lit(B.cpm.id)}`), (v) => v.startsWith("1/"))).toBe("1/true/0");
  expect(results(B.cpm)).toBe("5/1/5000");
  // results page (advertiser)
  await go(page, `/business/${bizB}/campaigns/${B.cpm.id}`);
  // a Stat card: <div class="… p-4"><p>label</p><p>value</p><p>sub</p></div> (chart cards use an h3, not a p)
  const stat = (label: string) => page.locator("div.p-4", { has: page.locator(`p:text-is("${label}")`) }).first();
  await expect(page.getByText("5 impressions · 1 click · CTR 20.00% · $0.05")).toBeVisible({ timeout: 120_000 });
  await expect(stat("Spend")).toHaveText(/^Spend\s*\$0\.05\s*\$0\.05 today · \$20\.00\/day$/);
  await expect(stat("Impressions")).toHaveText(/^Impressions\s*5\s*Reach 5 beings$/);
  await expect(stat("Clicks")).toHaveText(/^Clicks\s*1\s*CTR 20\.00%$/);
  await expect(stat("Cost per 1,000 impressions")).toHaveText(/^Cost per 1,000 impressions\s*\$10\.00\s*Bid \$10\.00$/);
  await expect(page.getByRole("heading", { name: "Impressions", exact: true })).toBeVisible();       // the daily chart has data
  // billing: opening it posts the accrued delivery to the ledger
  await go(page, `/business/${bizB}/billing`);
  await expect(page.getByTestId("balance")).toHaveText("$1.00", { timeout: 120_000 });
  const ledger = page.getByTestId("ledger");
  await expect(ledger.locator("li", { hasText: `Ad delivery · ${B.cpm.name}` }).getByText("−$0.05")).toBeVisible({ timeout: 60_000 });
  await expect(ledger.locator("li", { hasText: `Promotional credit · adt model credit ${S}` }).getByText("+$1.05")).toBeVisible();
  expect(sql(`select string_agg(kind || ':' || amount_cents || ':' || balance_after_cents, ',' order by id) from ad_ledger where business_id = ${lit(bizB)}`)).toBe("credit:105:105,charge:-5:100");

  // ── CPC: pause CPM, approve CPC
  await pauseInList(page, bizB, B.cpm);
  await approve(B.cpc);
  await served("vm", B.cpc, BIZ_B);
  expect(results(B.cpc)).toBe("1/0/0");                                                      // the impression is free
  expect(sql(`select cost_mc from ad_impressions where campaign_id = ${lit(B.cpc.id)}`)).toBe("0");
  await clickAd("vm", B.cpc, cpcLink);
  expect(await eventually(() => results(B.cpc), (v) => v === "1/1/50000")).toBe("1/1/50000");   // $0.50
  await clickAd("vm", B.cpc, cpcLink);                                                         // the same viewer clicks again the same day
  expect(await eventually(() => sql(`select count(*) from ad_clicks where campaign_id = ${lit(B.cpc.id)} and user_id = ${lit(u.vm.id)}`), (v) => v === "2")).toBe("2");
  expect(sql(`select string_agg(billable || ':' || coalesce(invalid_reason, '-') || ':' || cost_mc, ',' order by created_at) from ad_clicks where campaign_id = ${lit(B.cpc.id)} and user_id = ${lit(u.vm.id)}`))
    .toBe("true:-:50000,false:duplicate:0");
  expect(results(B.cpc)).toBe("1/1/50000");                                                   // not billed again
  await go(page, `/business/${bizB}/billing`);
  await expect(page.getByTestId("balance")).toHaveText("$0.50", { timeout: 120_000 });
  await expect(ledger.locator("li", { hasText: `Ad delivery · ${B.cpc.name}` }).getByText("−$0.50")).toBeVisible({ timeout: 60_000 });
  // a second viewer's click spends the rest of the balance
  await served("vo", B.cpc, BIZ_B);
  await clickAd("vo", B.cpc, cpcLink);
  expect(await eventually(() => results(B.cpc), (v) => v === "2/2/100000")).toBe("2/2/100000");
  // zero balance: nobody is served any more, the campaign says why
  await notServed("vp", B.cpc);
  expect((await rpc<{ id: string; delivery: string }[]>(await jwtIn(page), "business_campaigns", { _business: bizB })).body.find((x) => x.id === B.cpc.id)?.delivery).toBe("no_funds");
  await pill(page, bizB, B.cpc, "No funds");
  await expect(page.getByText("No funds — campaigns are not delivering")).toBeVisible();
  // resuming the CPM campaign does not bring delivery back without funds
  await page.getByRole("button", { name: `Resume ${B.cpm.name}` }).click();
  await expect(page.getByRole("button", { name: `Pause ${B.cpm.name}` })).toBeVisible({ timeout: 60_000 });
  await notServed("vm", B.cpm);
  await go(page, `/business/${bizB}/campaigns/${B.cpc.id}`);
  await expect(page.getByText("2 impressions · 2 clicks · CTR 100.00% · $1.00")).toBeVisible({ timeout: 120_000 });
  await expect(stat("Cost per click")).toHaveText(/^Cost per click\s*\$0\.50\s*Bid \$0\.50$/);
  await expect(stat("Spend")).toHaveText(/^Spend\s*\$1\.00\s*\$1\.00 today · \$20\.00\/day$/);
  await expect(stat("Clicks")).toHaveText(/^Clicks\s*2\s*CTR 100\.00%$/);
  await go(page, `/business/${bizB}/billing`);
  await expect(page.getByTestId("balance")).toHaveText("$0.00", { timeout: 120_000 });
  expect(sql(`select string_agg(kind || ':' || amount_cents || ':' || balance_after_cents, ',' order by id) from ad_ledger where business_id = ${lit(bizB)}`))
    .toBe("credit:105:105,charge:-5:100,charge:-50:50,charge:-50:0");
  expect(sql(`select balance_cents || '/' || unbilled_mc || '/' || spent_mc from ad_accounts where business_id = ${lit(bizB)}`)).toBe("0/0/105000");
  ready.model = true;
});

test("budget: a spent daily budget stops delivery", async () => {
  test.skip(!ready.delivery, "needs business A funded and its targeting campaigns paused");
  const page = P.own;
  // CPM $1,000 → $1.00 per impression; daily budget $1.00 = one impression a day
  await newCampaign(page, { c: A.budget, biz: bizA, bizName: BIZ_A, objective: "awareness", t: {}, describe: "Everyone on Alienbook", daily: "1.00", bid: "1000.00",
    buys: "up to 1 impression / day", body: "Once a day.", link: `https://example.com/adt-budget-${S}`, cta: "Learn more" });
  await approve(A.budget);
  await served("vm", A.budget, BIZ_A);
  expect(results(A.budget)).toBe("1/0/100000");
  await notServed("vp", A.budget);
  await pill(page, bizA, A.budget, "Daily budget spent");
  expect(sql(`select private.ad_delivery(c, a, 'active', 1, 0, 0) from ad_campaigns c join ad_accounts a on a.id = c.account_id where c.id = ${lit(A.budget.id)}`)).toBe("daily_budget");
});

test("Business Manager: every button per role (owner, admin, advertiser, analyst, finance)", async ({ browser }) => {
  test.skip(!ready.delivery, "needs business A with its team and campaigns");
  for (const k of ["vm", "vx", "vn", "vo"]) await close(k);                                        // free memory: viewers are done
  P.adm = await open(browser, u.adm); P.adv = await open(browser, u.adv); P.fin = await open(browser, u.fin);
  const roles = [["own", "Owner"], ["adm", "Admin"], ["adv", "Advertiser"], ["ana", "Analyst"], ["fin", "Finance"]] as const;
  const can = (k: string) => ({ manage: ["own", "adm", "adv"].includes(k), billing: ["own", "adm", "fin"].includes(k), team: ["own", "adm"].includes(k) });
  const month = sql(`select date_trunc('month', now() at time zone 'utc')::date`);
  const base = `/business/${bizA}`;

  for (const [k, label] of roles) {
    const page = P[k], c = can(k), jwt = await jwtIn(page);
    await test.step(`${label}: overview`, async () => {
      await go(page, base);
      await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible({ timeout: 120_000 });
      await expect(page.getByRole("heading", { name: BIZ_A })).toBeVisible();
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
      const tabs = page.getByRole("navigation", { name: "Business sections" });
      await expect(tabs.getByRole("link", { name: "Billing" })).toHaveCount(c.billing ? 1 : 0);
      for (const t of ["Overview", "Campaigns", "Audiences", "Team", "Support"]) await expect(tabs.getByRole("link", { name: t })).toBeVisible();
      await expect(tabs.getByRole("link", { name: "Support" })).toHaveAttribute("href", `/support?topic=ads&business=${bizA}`);
      // the period select reloads the results
      const req = page.waitForRequest((r) => r.url().includes("/rpc/business_insights") && (r.postData() ?? "").includes('"_days":7'));
      await page.getByLabel("Period").selectOption("7");
      await req;
      await expect(page.getByRole("heading", { name: "Impressions by day" })).toBeVisible({ timeout: 60_000 });
      await expect(page.getByRole("link", { name: "New campaign" })).toHaveCount(c.manage ? 1 : 0);
      if (c.manage) {
        await page.getByRole("link", { name: "New campaign" }).click();
        await expect(page.getByRole("heading", { name: "New campaign" })).toBeVisible({ timeout: 120_000 });
        await page.getByRole("link", { name: "Cancel" }).click();
        await page.waitForURL(new RegExp(`${base}/campaigns$`), { timeout: 60_000 });
      }
      await go(page, base);
      await page.getByRole("link", { name: "All campaigns" }).click();
      await page.waitForURL(new RegExp(`${base}/campaigns$`), { timeout: 60_000 });
      // "Switch" goes back to the list of businesses
      await page.getByRole("link", { name: "Switch" }).click();
      await page.waitForURL(/\/business$/, { timeout: 60_000 });
      await expect(page.getByText(BIZ_A, { exact: true })).toBeVisible({ timeout: 60_000 });
    });

    await test.step(`${label}: campaigns list`, async () => {
      await go(page, `${base}/campaigns`);
      await expect(page.getByRole("link", { name: A.lineage.name, exact: true })).toBeVisible({ timeout: 120_000 });
      await expect(page.getByRole("button", { name: `Resume ${A.lineage.name}` })).toHaveCount(c.manage ? 1 : 0);
      await expect(page.getByRole("button", { name: /^(Pause|Resume) / })).toHaveCount(c.manage ? 7 : 0);
      if (c.manage) {
        await page.getByRole("button", { name: `Resume ${A.lineage.name}` }).click();
        await expect(page.getByRole("button", { name: `Pause ${A.lineage.name}` })).toBeVisible({ timeout: 60_000 });
        expect(sql(`select status from ad_campaigns where id = ${lit(A.lineage.id)}`)).toBe("active");
        await page.getByRole("button", { name: `Pause ${A.lineage.name}` }).click();
        await expect(page.getByRole("button", { name: `Resume ${A.lineage.name}` })).toBeVisible({ timeout: 60_000 });
        expect(sql(`select status from ad_campaigns where id = ${lit(A.lineage.id)}`)).toBe("paused");
      } else {
        const r = await rpc(jwt, "ad_set_paused", { _campaign: A.budget.id, _paused: true });
        expect(r.status).toBe(403);
        expect(JSON.stringify(r.body)).toContain(`your role (${label.toLowerCase()}) cannot do this`);
      }
      await expect(page.getByRole("link", { name: "New campaign" })).toHaveCount(c.manage ? 1 : 0);
      await page.getByLabel("Show").selectOption("paused");
      await expect(page.locator("tbody tr")).toHaveCount(Number(sql(`select count(*) from ad_campaigns where business_id = ${lit(bizA)} and status = 'paused'`)));
      await page.getByLabel("Show").selectOption("all");
      const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
      expect(dl.suggestedFilename()).toMatch(/^campaigns-\d{4}-\d{2}-\d{2}\.csv$/);
      expect(readFileSync((await dl.path())!, "utf8")).toContain(A.combined.name);
    });

    await test.step(`${label}: campaign detail`, async () => {
      await go(page, `${base}/campaigns/${A.lineage.id}`);
      await expect(page.getByRole("heading", { name: A.lineage.name })).toBeVisible({ timeout: 120_000 });
      await expect(page.getByRole("heading", { name: "Results by day" })).toBeVisible();
      for (const b of ["Resume", "Add ad"]) await expect(page.getByRole("button", { name: b, exact: true })).toHaveCount(c.manage ? 1 : 0);
      await expect(page.getByRole("button", { name: "End", exact: true })).toHaveCount(c.manage ? 1 : 0);
      await expect(page.getByRole("link", { name: "Edit", exact: true })).toHaveCount(c.manage ? 1 : 0);
      await expect(page.getByRole("button", { name: "Edit", exact: true })).toHaveCount(c.manage ? 1 : 0);    // the ad's Edit
      await expect(page.getByRole("button", { name: "Remove", exact: true })).toHaveCount(c.manage ? 1 : 0);
      const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
      expect(dl.suggestedFilename()).toMatch(/-daily\.csv$/);
      await expect(page.getByRole("link", { name: "Contact advertiser support" })).toHaveAttribute("href", `/support?topic=ads&business=${bizA}&campaign=${A.lineage.id}`);
      if (c.manage) {
        await page.getByRole("button", { name: "Resume", exact: true }).click();
        await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible({ timeout: 60_000 });
        expect(sql(`select status from ad_campaigns where id = ${lit(A.lineage.id)}`)).toBe("active");
        await page.getByRole("button", { name: "Pause", exact: true }).click();
        await expect(page.getByRole("button", { name: "Resume", exact: true })).toBeVisible({ timeout: 60_000 });
        expect(sql(`select status from ad_campaigns where id = ${lit(A.lineage.id)}`)).toBe("paused");
        // the approved ad's Edit warns that a change sends it back to review; Cancel changes nothing
        await page.getByRole("button", { name: "Edit", exact: true }).click();
        const ed = page.getByRole("dialog", { name: "Edit ad" });
        await expect(ed.getByText("Changing this approved ad pauses it until it is reviewed again.")).toBeVisible();
        await expect(ed.getByLabel("Headline")).toHaveValue(A.lineage.headline);
        await ed.getByRole("button", { name: "Cancel" }).click();
        await expect(ed).toHaveCount(0);
        // Add ad → in review; Remove → gone
        await page.getByRole("button", { name: "Add ad", exact: true }).click();
        const add = page.getByRole("dialog", { name: "Add ad" });
        await add.getByRole("button", { name: "Save ad" }).click();
        await expect(add.getByRole("alert").filter({ hasText: "Add a headline." })).toBeVisible();
        await add.getByLabel("Headline").fill(`adt extra ${k} ${S}`);
        await add.getByLabel(/^Link/).fill(`/profile/${u.own.handle}`);
        await add.getByRole("button", { name: "Save ad" }).click();
        await expect(add).toHaveCount(0, { timeout: 60_000 });
        const li = page.locator("li", { hasText: `adt extra ${k} ${S}` }).filter({ has: page.getByRole("button", { name: "Remove" }) });
        await expect(li.getByText("In review", { exact: true })).toBeVisible({ timeout: 60_000 });
        expect(sql(`select review_status || '|' || in_app_target from ad_creatives where campaign_id = ${lit(A.lineage.id)} and headline = ${lit(`adt extra ${k} ${S}`)}`)).toBe(`pending|/profile/${u.own.handle}`);
        await li.getByRole("button", { name: "Remove" }).click();
        await page.getByRole("alertdialog", { name: "Remove this ad?" }).getByRole("button", { name: "Remove" }).click();
        await expect(page.locator("li", { hasText: `adt extra ${k} ${S}` })).toHaveCount(0, { timeout: 60_000 });
        expect(sql(`select count(*) from ad_creatives where campaign_id = ${lit(A.lineage.id)} and headline = ${lit(`adt extra ${k} ${S}`)}`)).toBe("0");
        // Edit campaign (4 steps) → Save changes
        const daily = { own: "6.00", adm: "7.00", adv: "8.00" }[k as "own" | "adm" | "adv"];
        await page.getByRole("link", { name: "Edit", exact: true }).click();
        await expect(page.getByRole("heading", { name: "Edit campaign" })).toBeVisible({ timeout: 120_000 });
        await expect(page.getByRole("list", { name: "Steps" }).getByRole("button")).toHaveCount(4);
        await expect(page.getByLabel("Campaign name")).toHaveValue(A.lineage.name);
        await page.getByRole("button", { name: "Continue" }).click();
        await expect(page.getByRole("checkbox", { name: LINEAGE })).toHaveAttribute("aria-checked", "true");
        await page.getByRole("button", { name: "Continue" }).click();
        await page.getByLabel("Daily budget (USD)").fill(daily);
        await page.getByRole("button", { name: "Continue" }).click();
        await expect(page.getByText(`$${daily} per day`)).toBeVisible();
        await page.getByRole("button", { name: "Save changes" }).click();
        await page.waitForURL(new RegExp(`/campaigns/${A.lineage.id}$`), { timeout: 120_000 });
        expect(await eventually(() => sql(`select daily_budget_cents from ad_campaigns where id = ${lit(A.lineage.id)}`), (v) => v === String(Math.round(Number(daily) * 100)))).toBe(String(Math.round(Number(daily) * 100)));
        expect(sql(`select array_to_string(species::text[], ',') from ad_targeting where campaign_id = ${lit(A.lineage.id)}`)).toBe("lyran");   // targeting kept
      } else {
        for (const path of ["/campaigns/new", `/campaigns/${A.lineage.id}/edit`]) {
          await go(page, `${base}${path}`);
          await expect(page.getByText("Your role can view campaigns but not change them")).toBeVisible({ timeout: 120_000 });
        }
        const r = await rpc(jwt, "ad_campaign_save", { _business: bizA, _campaign: null, _data: { name: "nope", objective: "awareness", daily_budget_cents: 500, bid_cents: 500 } });
        expect(r.status).toBe(403);
      }
    });

    if (c.manage) await test.step(`${label}: new campaign flow → draft → submit/delete`, async () => {
      // Save as draft from the last step, then (advertiser) submit it for review, or (owner/admin) delete it
      const d = camp(`Draft ${k}`);
      await go(page, `${base}/campaigns/new`);
      await page.getByLabel("Campaign name").fill(d.name);
      for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Continue" }).click();
      await expect(page.getByLabel("Daily budget (USD)")).toBeVisible();
      await page.getByRole("button", { name: "Back" }).click();
      await expect(page.getByTestId("reach").or(page.getByTestId("reach-below-minimum"))).toBeVisible({ timeout: 60_000 });
      for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Continue" }).click();
      await page.getByLabel("Headline").fill(d.headline);
      await page.getByLabel(/^Link/).fill(`https://example.com/adt-draft-${k}`);
      await expect(page.getByTestId("ad-preview").getByText(d.headline)).toBeVisible();
      await page.getByRole("button", { name: "Continue" }).click();
      await page.getByRole("button", { name: "Save as draft" }).click();
      await page.waitForURL(/\/campaigns\/[0-9a-f-]{36}$/, { timeout: 120_000 });
      d.id = page.url().split("/").pop()!;
      await expect(page.getByText("Draft", { exact: true }).first()).toBeVisible({ timeout: 120_000 });
      expect(sql(`select c.status || '|' || cr.review_status from ad_campaigns c join ad_creatives cr on cr.campaign_id = c.id where c.id = ${lit(d.id)}`)).toBe("draft|draft");
      if (k === "adv") {
        await page.getByRole("button", { name: "Submit for review" }).click();
        await expect(page.getByText("In review").first()).toBeVisible({ timeout: 60_000 });
        expect(sql(`select c.status || '|' || cr.review_status from ad_campaigns c join ad_creatives cr on cr.campaign_id = c.id where c.id = ${lit(d.id)}`)).toBe("active|pending");
      }
      await page.getByRole("button", { name: "Delete", exact: true }).click();
      await page.getByRole("alertdialog", { name: "Delete this campaign?" }).getByRole("button", { name: "Delete" }).click();
      await page.waitForURL(new RegExp(`${base}/campaigns$`), { timeout: 120_000 });
      expect(sql(`select count(*) from ad_campaigns where id = ${lit(d.id)}`)).toBe("0");
    });

    await test.step(`${label}: audiences`, async () => {
      await go(page, `${base}/audiences`);
      await expect(page.getByText(SAVED, { exact: true })).toBeVisible({ timeout: 120_000 });
      await expect(page.getByRole("button", { name: "New audience" })).toHaveCount(c.manage ? 1 : 0);
      await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(c.manage ? 2 : 0);
      await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(c.manage ? 2 : 0);
      if (c.manage) {
        const nm = `adt aud ${k} ${S}`;
        await page.getByRole("button", { name: "New audience" }).click();
        let dlg = page.getByRole("dialog", { name: "New audience" });
        await dlg.getByLabel("Name").fill(nm);
        await dlg.getByRole("checkbox", { name: "Mantis Healers" }).click();
        await expectReach(dlg, bizA, { sp: ["mantis"] });                                       // vo only: below the minimum
        await dlg.getByRole("button", { name: "Save audience" }).click();
        await expect(dlg).toHaveCount(0, { timeout: 60_000 });
        const row = page.locator("li", { hasText: nm });
        await expect(row.getByText(/Mantis Healers · updated/)).toBeVisible({ timeout: 60_000 });
        expect(sql(`select array_to_string(species::text[], ',') from ad_audiences where business_id = ${lit(bizA)} and name = ${lit(nm)}`)).toBe("mantis");
        await row.getByRole("button", { name: "Edit" }).click();
        dlg = page.getByRole("dialog", { name: "Edit audience" });
        await expect(dlg.getByLabel("Name")).toHaveValue(nm);
        await dlg.getByLabel("Name").fill(`${nm} v2`);
        await dlg.getByRole("checkbox", { name: LINEAGE }).click();
        await dlg.getByRole("button", { name: "Save audience" }).click();
        await expect(dlg).toHaveCount(0, { timeout: 60_000 });
        const row2 = page.locator("li", { hasText: `${nm} v2` });
        await expect(row2.getByText(/Mantis Healers, Lyran Pride · updated|Lyran Pride, Mantis Healers · updated/)).toBeVisible({ timeout: 60_000 });
        expect(sql(`select array_to_string(array(select unnest(species::text[]) order by 1), ',') from ad_audiences where business_id = ${lit(bizA)} and name = ${lit(`${nm} v2`)}`)).toBe("lyran,mantis");
        await row2.getByRole("button", { name: "Delete" }).click();
        await page.getByRole("alertdialog", { name: "Delete this audience?" }).getByRole("button", { name: "Delete" }).click();
        await expect(page.locator("li", { hasText: `${nm} v2` })).toHaveCount(0, { timeout: 60_000 });
        expect(sql(`select count(*) from ad_audiences where business_id = ${lit(bizA)} and name like ${lit(`${nm}%`)}`)).toBe("0");
      } else {
        expect((await rpc(jwt, "ad_audience_save", { _business: bizA, _audience: null, _name: "nope", _targeting: {} })).status).toBe(403);
      }
    });

    await test.step(`${label}: billing`, async () => {
      if (!c.billing) {
        await go(page, `${base}/billing`);
        await expect(page.getByText("Billing is limited to owners, admins and finance")).toBeVisible({ timeout: 120_000 });
        await expect(page.getByTestId("balance")).toHaveCount(0);
        await go(page, `${base}/billing/invoices/${month}`);
        await expect(page.getByText("Invoices are limited to owners, admins and finance")).toBeVisible({ timeout: 120_000 });
        for (const [fn, args] of [["business_billing", { _business: bizA }], ["business_set_spend_cap", { _business: bizA, _cents: 10000 }], ["business_invoice", { _business: bizA, _period: month }]] as const)
          expect((await rpc(jwt, fn, args)).status, fn).toBe(403);
        return;
      }
      await go(page, `${base}/billing`);
      const avail = Number(sql(`select balance_cents * 1000 - unbilled_mc from ad_accounts where business_id = ${lit(bizA)}`)) / 1000;
      await expect(page.getByTestId("balance")).toHaveText(`$${(avail / 100).toFixed(2)}`, { timeout: 120_000 });
      await expect(page.getByTestId("ledger").locator("li", { hasText: `Ad delivery · ${A.budget.name}` }).getByText("−$1.00")).toBeVisible();
      // Add funds: an honest dialog, no card form
      await page.getByRole("button", { name: "Add funds" }).click();
      const fund = page.getByRole("dialog", { name: "Add funds" });
      await expect(fund.getByText("Card payments are not connected yet")).toBeVisible();
      await expect(fund.locator("input")).toHaveCount(0);
      await expect(fund.getByRole("link", { name: "Contact support" })).toHaveAttribute("href", `/support?topic=billing&business=${bizA}`);
      await fund.getByRole("button", { name: "Close" }).last().click();
      await expect(fund).toHaveCount(0);
      // spend cap: invalid → message; $250 → saved; empty → removed
      await page.getByRole("button", { name: "Set a cap" }).click();
      const cap = page.getByRole("dialog", { name: "Account spend cap" });
      await settled(cap);
      await cap.getByLabel("Maximum total spend (USD)").fill("0.5");
      await cap.getByRole("button", { name: "Save" }).click();
      await expect(cap.getByText("Enter at least $1.00, or leave it empty for no cap.")).toBeVisible();
      await cap.getByLabel("Maximum total spend (USD)").fill("");
      await cap.getByLabel("Maximum total spend (USD)").pressSequentially("250", { delay: 30 });
      await expect(cap.getByLabel("Maximum total spend (USD)")).toHaveValue("250");
      await cap.getByRole("button", { name: "Save" }).click();
      await expect(cap).toHaveCount(0, { timeout: 60_000 });
      await expect(page.getByText("$250.00", { exact: true })).toBeVisible({ timeout: 60_000 });
      expect(sql(`select spend_cap_cents from ad_accounts where business_id = ${lit(bizA)}`)).toBe("25000");
      await page.getByRole("button", { name: "Change" }).click();
      await cap.getByLabel("Maximum total spend (USD)").fill("");
      await cap.getByRole("button", { name: "Save" }).click();
      await expect(cap).toHaveCount(0, { timeout: 60_000 });
      await expect(page.getByRole("button", { name: "Set a cap" })).toBeVisible({ timeout: 60_000 });
      expect(sql(`select coalesce(spend_cap_cents::text, 'none') from ad_accounts where business_id = ${lit(bizA)}`)).toBe("none");
      // billing details (business name only for owner/admin)
      await page.getByRole("button", { name: "Edit" }).click();
      const det = page.getByRole("dialog", { name: "Billing details" });
      await expect(det.getByLabel("Business name")).toHaveCount(k === "fin" ? 0 : 1);
      await expect(det.getByLabel("Legal name")).toHaveValue(`${BIZ_A} Ltd`);
      await det.getByLabel("Country").fill(`Portugal ${k}`);
      await det.getByRole("button", { name: "Save" }).click();
      await expect(det).toHaveCount(0, { timeout: 60_000 });
      await expect(page.getByText(`Portugal ${k}`, { exact: true })).toBeVisible({ timeout: 60_000 });
      expect(sql(`select country from businesses where id = ${lit(bizA)}`)).toBe(`Portugal ${k}`);
      // ledger export
      const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
      expect(readFileSync((await dl.path())!, "utf8")).toContain(`Ad delivery · ${A.budget.name}`);
      // statement: open month, printable
      await page.getByRole("link", { name: "View statement" }).click();
      await page.waitForURL(new RegExp(`/billing/invoices/${month}$`), { timeout: 120_000 });
      const inv = page.getByTestId("invoice");
      await expect(inv.getByText("Statement", { exact: true })).toBeVisible({ timeout: 120_000 });
      await expect(inv.getByText(`Ad delivery · ${A.budget.name}`)).toBeVisible();
      await expect(inv.getByText(`Portugal ${k}`)).toBeVisible();
      const charged = Number(sql(`select -coalesce(sum(amount_cents), 0) from ad_ledger where business_id = ${lit(bizA)} and kind = 'charge'`));
      await expect(page.getByTestId("invoice-total")).toHaveText(`$${(charged / 100).toFixed(2)}`);
      await page.evaluate(() => { (window as unknown as { __prints: number }).__prints = 0; window.print = () => { (window as unknown as { __prints: number }).__prints++; }; });
      await page.getByRole("button", { name: "Print or save as PDF" }).click();
      expect(await page.evaluate(() => (window as unknown as { __prints: number }).__prints)).toBe(1);
      await page.getByRole("link", { name: "Back to billing" }).click();
      await page.waitForURL(new RegExp(`${base}/billing$`), { timeout: 120_000 });
      await page.getByRole("link", { name: /Spent this month/ }).click();
      await page.waitForURL(new RegExp(`/billing/invoices/${month}$`), { timeout: 120_000 });
    });

    await test.step(`${label}: team`, async () => {
      await go(page, `${base}/team`);
      await expect(page.getByRole("heading", { name: "What each role can do" })).toBeVisible({ timeout: 120_000 });
      const ownRow = page.locator("li", { hasText: `@${u[k].handle}` });
      await expect(ownRow.getByRole("button", { name: "Leave" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Invite a being" })).toHaveCount(c.team ? 1 : 0);
      await expect(page.getByRole("combobox", { name: /^Role of @/ })).toHaveCount(k === "own" ? 4 : k === "adm" ? 3 : 0);
      await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(k === "own" ? 4 : k === "adm" ? 3 : 0);
      if (!c.team) {
        const r = await rpc(jwt, "business_invite", { _business: bizA, _handle: u.vo.handle, _role: "analyst" });
        expect(r.status).toBe(403);
        return;
      }
      const roleOptions = await page.getByLabel("Role", { exact: true }).locator("option").allInnerTexts();
      expect(roleOptions).toEqual(k === "own" ? ["Owner", "Admin", "Advertiser", "Analyst", "Finance"] : ["Admin", "Advertiser", "Analyst", "Finance"]);
      // invite → pending → withdraw
      const target = k === "own" ? u.vo : u.vp;
      await page.getByLabel("Handle").fill(target.handle);
      await page.getByLabel("Role", { exact: true }).selectOption({ label: "Advertiser" });
      await page.getByRole("button", { name: "Send invitation" }).click();
      const inv = page.getByRole("list", { name: "Pending invitations" }).locator("li", { hasText: `@${target.handle}` });
      await expect(inv.getByText("Invited as Advertiser")).toBeVisible({ timeout: 60_000 });
      await inv.getByRole("button", { name: "Withdraw" }).click();
      await expect(page.getByRole("list", { name: "Pending invitations" })).toHaveCount(0, { timeout: 60_000 });
      expect(sql(`select status from business_invitations where business_id = ${lit(bizA)} and invitee_id = ${lit(target.id)} order by created_at desc limit 1`)).toBe("revoked");
      // change a role and back
      const who = k === "own" ? u.fin : u.adv, from = k === "own" ? "finance" : "advertiser";
      const sel = page.getByRole("combobox", { name: `Role of @${who.handle}` });
      await sel.selectOption("analyst");
      await expect.poll(() => sql(`select role from business_members where business_id = ${lit(bizA)} and user_id = ${lit(who.id)}`), { timeout: 60_000 }).toBe("analyst");
      await expect(sel).toHaveValue("analyst");
      await sel.selectOption(from);
      await expect.poll(() => sql(`select role from business_members where business_id = ${lit(bizA)} and user_id = ${lit(who.id)}`), { timeout: 60_000 }).toBe(from);
      if (k === "adm") {
        // an admin cannot touch an owner, nor grant the owner role
        const ownerRow = page.locator("li", { hasText: `@${u.own.handle}` });
        await expect(ownerRow.getByText("Owner", { exact: true })).toBeVisible();
        await expect(ownerRow.getByRole("combobox")).toHaveCount(0);
        await expect(ownerRow.getByRole("button")).toHaveCount(0);
        const r = await rpc(jwt, "business_invite", { _business: bizA, _handle: u.vo.handle, _role: "owner" });
        expect(r.status).toBe(403);
        expect(JSON.stringify(r.body)).toContain("cannot grant the owner role");
      }
      if (k === "own") {
        // the last owner cannot leave
        await ownRow.getByRole("button", { name: "Leave" }).click();
        await page.getByRole("alertdialog", { name: "Leave this business?" }).getByRole("button", { name: "Leave" }).click();
        await expect(page.getByText(/a business needs at least one owner/)).toBeVisible({ timeout: 60_000 });
        expect(sql(`select role from business_members where business_id = ${lit(bizA)} and user_id = ${lit(u.own.id)}`)).toBe("owner");
        // invite → the invitee declines; invite → accepts → the owner removes them
        await page.getByLabel("Handle").fill(u.vp.handle);
        await page.getByLabel("Role", { exact: true }).selectOption({ label: "Analyst" });
        await page.getByRole("button", { name: "Send invitation" }).click();
        await expect(page.getByRole("list", { name: "Pending invitations" }).getByText("Invited as Analyst")).toBeVisible({ timeout: 60_000 });
        await go(P.vp, "/business");
        await P.vp.locator("li", { hasText: BIZ_A }).getByRole("button", { name: "Decline" }).click();
        await expect(P.vp.getByRole("button", { name: "Decline" })).toHaveCount(0, { timeout: 60_000 });
        expect(sql(`select status from business_invitations where business_id = ${lit(bizA)} and invitee_id = ${lit(u.vp.id)} order by created_at desc limit 1`)).toBe("declined");
        await go(page, `${base}/team`);
        await page.getByLabel("Handle").fill(u.vp.handle);
        await page.getByLabel("Role", { exact: true }).selectOption({ label: "Analyst" });
        await page.getByRole("button", { name: "Send invitation" }).click();
        await expect(page.getByRole("list", { name: "Pending invitations" }).getByText("Invited as Analyst")).toBeVisible({ timeout: 60_000 });
        await go(P.vp, "/business");
        await P.vp.locator("li", { hasText: BIZ_A }).getByRole("button", { name: "Accept" }).click();
        await P.vp.waitForURL(new RegExp(`/business/${bizA}$`), { timeout: 120_000 });
        await go(page, `${base}/team`);
        const vpRow = page.locator("li", { hasText: `@${u.vp.handle}` });
        await vpRow.getByRole("button", { name: "Remove" }).click();
        await page.getByRole("alertdialog", { name: `Remove @${u.vp.handle}?` }).getByRole("button", { name: "Remove" }).click();
        await expect(page.locator("li", { hasText: `@${u.vp.handle}` })).toHaveCount(0, { timeout: 60_000 });
        expect(sql(`select count(*) from business_members where business_id = ${lit(bizA)} and user_id = ${lit(u.vp.id)}`)).toBe("0");
        await go(P.vp, `/business/${bizA}`);
        await expect(P.vp.getByText("business not found")).toBeVisible({ timeout: 120_000 });   // access ends immediately
      }
    });
  }

  // finally everyone but the owner leaves (any role may leave)
  for (const [k] of roles.slice(1)) {
    const page = P[k];
    await go(page, `${base}/team`);
    await page.locator("li", { hasText: `@${u[k].handle}` }).getByRole("button", { name: "Leave" }).click();
    await page.getByRole("alertdialog", { name: "Leave this business?" }).getByRole("button", { name: "Leave" }).click();
    await page.waitForURL(/\/business$/, { timeout: 120_000 });
    expect(sql(`select count(*) from business_members where business_id = ${lit(bizA)} and user_id = ${lit(u[k].id)}`)).toBe("0");
    await expect(page.getByText(BIZ_A, { exact: true })).toHaveCount(0, { timeout: 60_000 });
  }
  expect(sql(`select string_agg(m.role, ',') from business_members m where m.business_id = ${lit(bizA)}`)).toBe("owner");

  // End: a campaign with delivery is ended (kept for reports), never deleted; nothing can restart it
  const page = P.own;
  await go(page, `${base}/campaigns/${A.community.id}`);
  await expect(page.getByRole("heading", { name: A.community.name })).toBeVisible({ timeout: 120_000 });
  await page.getByRole("button", { name: "End", exact: true }).click();
  await page.getByRole("alertdialog", { name: "End this campaign?" }).getByRole("button", { name: "End campaign" }).click();
  await expect(page.getByText("Ended", { exact: true }).first()).toBeVisible({ timeout: 60_000 });
  for (const b of ["Pause", "Resume", "End", "Add ad"]) await expect(page.getByRole("button", { name: b, exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Edit", exact: true })).toHaveCount(0);
  expect(sql(`select status from ad_campaigns where id = ${lit(A.community.id)}`)).toBe("ended");
  await go(page, `${base}/campaigns`);
  await expect(page.getByRole("button", { name: new RegExp(`(Pause|Resume) ${A.community.name}`) })).toHaveCount(0, { timeout: 60_000 });
});
