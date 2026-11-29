// Business / Ads lifecycle in a real browser with three beings + staff. LOCAL STACK ONLY.
//   advertiser opens a business and builds a campaign → staff (carol, MFA) grants credit and approves the ad →
//   another being sees the Sponsored card → impression and click are recorded → advertiser sees results and the
//   ledger charge → pause stops delivery → the statement shows the spend.
// Second test: the advertiser area at 390 px and the staff console views. Third: real parallel serving cannot overspend.
// Self-cleaning: beings are deleted afterwards; the test businesses (ledger included) are removed as the
// database owner with triggers off — possible only on a local stack, never through the API.
import { createHmac } from "node:crypto";
import { mkdirSync } from "node:fs";
import { test, expect, type Browser, type Page } from "@playwright/test";
import { cleanupUsers, lit, newUser, noHorizontalScroll, rpc, sql, stamp, uiSignIn, type QaUser } from "./qa-helpers";

test.describe.configure({ timeout: 1_500_000, mode: "serial" });
test.use({ actionTimeout: 90_000, navigationTimeout: 120_000 });

const SHOTS = process.env.E2E_SHOTS_DIR || "/tmp/claude-0/-home-user-Alienbook/15fb86f3-03f3-547f-a13d-3a054c13686e/scratchpad/business-ads/shots";
const CAROL = { email: "carol@test.local", password: "Test-pass-carol-123" };
const BIZ = `QA Starlight ${stamp}`;
const CAMPAIGN = `QA launch ${stamp}`;
const HEADLINE = `Tea under the Pleiades ${stamp}`;
const LINK = `https://example.com/qa-${stamp}`;

let adv: QaUser, viewer: QaUser, mate: QaUser;
let protWas = "";
let adsWasOn = "false";
let carolJwt = "";
const businesses: string[] = [];
let done: { biz: string; campaign: string } | null = null;

function totp(secret: string) {
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase()) bits += alpha.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", key).update(ctr).digest(); const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
async function open(browser: Browser, u: { email: string; password: string }, width = 1440) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 } });
  const page = await ctx.newPage();
  try { await uiSignIn(page, u); } catch {                                      // a click before hydration on a busy dev server is lost: try once more
    await uiSignIn(page, u);
  }
  return { ctx, page };
}
/** page.goto that survives the dev server dropping a connection while it recompiles (shared, busy machine). */
async function go(page: Page, url: string) {
  for (let i = 0; ; i++) {
    try { return await page.goto(url, { waitUntil: "domcontentloaded", timeout: 180_000 }); } catch (e) {
      if (i >= 2 || !/ERR_CONNECTION_(RESET|REFUSED)|ERR_EMPTY_RESPONSE|ECONNRESET/.test(String(e))) throw e;
      await page.waitForTimeout(5_000);
    }
  }
}
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
async function eventually<T>(fn: () => T | Promise<T>, ok: (v: T) => boolean, ms = 30_000): Promise<T> {
  const end = Date.now() + ms; let v = await fn();
  while (!ok(v) && Date.now() < end) { await new Promise((r) => setTimeout(r, 500)); v = await fn(); }
  return v;
}
const jwtIn = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("alienbook-auth") ?? "{}").access_token as string);

/** Staff console needs aal2: answer the console's MFA step with carol's authenticator (secret read from the local DB). */
async function carolConsole(browser: Browser) {
  const { ctx, page } = await open(browser, CAROL);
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
    // a newly enrolled staff authenticator needs approval (same row the super admin would create)
    sql(`insert into private.staff_factor_approvals (factor_id, user_id) select f.id, f.user_id from auth.mfa_factors f join auth.users u on u.id = f.user_id where u.email = ${lit(CAROL.email)} and f.status = 'verified' on conflict do nothing`);
    await expect(queue).toBeVisible({ timeout: 120_000 });
  }
  carolJwt = await jwtIn(page);
  return { ctx, page };
}

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  adv = await newUser("adv"); viewer = await newUser("vw"); mate = await newUser("tm");
  adsWasOn = sql("select value::text from app_settings where key = 'features.ads'");
  sql("update app_settings set value = 'true' where key = 'features.ads'");
  // test beings are minutes old and the audiences tiny: relax the 000800 protections for this run (restored in afterAll)
  protWas = sql("select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)::text from app_settings where key in ('ads.min_audience', 'ads.min_viewer_age_hours')");
  sql("update app_settings set value = '0' where key in ('ads.min_audience', 'ads.min_viewer_age_hours')");
});
test.afterAll(() => {
  sql(`update app_settings set value = ${lit(adsWasOn || "false")}::jsonb where key = 'features.ads'`);
  if (protWas) sql(`update app_settings s set value = o.value from jsonb_each(${lit(protWas)}::jsonb) o where s.key = o.key`);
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
  cleanupUsers();
});

test("business lifecycle: create → fund → review → sponsored in feed → results → ledger → pause → statement", async ({ browser }) => {
  // ── 1. advertiser: onboarding ──────────────────────────────────────
  const A = await open(browser, adv);
  await go(A.page, "/ads");                                                   // the old entry point redirects into the Business area
  await A.page.waitForURL(/\/business$/, { timeout: 120_000 });
  await expect(A.page.getByRole("heading", { name: "Open a business account" })).toBeVisible({ timeout: 120_000 });
  await shot(A.page, "01-onboarding-1440");
  await A.page.getByLabel("Business name").fill(BIZ);
  await A.page.getByLabel("Legal name (optional)").fill(`${BIZ} Ltd`);
  await A.page.getByLabel("Billing email (optional)").fill("billing@example.com");
  await A.page.getByRole("button", { name: "Create business" }).click();
  await A.page.waitForURL(/\/business\/[0-9a-f-]{36}$/, { timeout: 120_000 });
  const biz = A.page.url().split("/").pop()!;
  businesses.push(biz);
  await expect(A.page.getByRole("heading", { name: BIZ })).toBeVisible({ timeout: 120_000 });
  await expect(A.page.getByText("No campaigns yet")).toBeVisible();
  await shot(A.page, "02-overview-empty-1440");

  // ── 2. advertiser: campaign flow ───────────────────────────────────
  await A.page.getByRole("link", { name: "Create your first campaign" }).click();
  await expect(A.page.getByRole("heading", { name: "New campaign" })).toBeVisible({ timeout: 120_000 });
  await A.page.getByLabel("Campaign name").fill(CAMPAIGN);
  await A.page.getByRole("radio", { name: /Traffic/ }).click();
  await shot(A.page, "03-flow-objective-1440");
  await A.page.getByRole("button", { name: "Continue" }).click();
  const reach = A.page.getByTestId("reach");
  await expect(reach).toBeVisible({ timeout: 60_000 });
  const everyone = Number((await reach.innerText()).split(" ")[0].replace(/,/g, ""));
  // estimated reach = real established viewers minus the advertiser's own team, rounded to 10 (k-anonymity, 000800)
  const bizId = sql(`select business_id from business_members where user_id = ${lit(adv.id)} order by created_at desc limit 1`);
  const est = (sp: string) => Number(sql(`select (round(private.ad_audience_size(${lit(bizId)}, ${sp}, '{}', '{}', '{}') / 10.0) * 10)::int`));
  expect(everyone).toBe(est("'{}'"));
  await A.page.getByRole("checkbox", { name: /Pleiad/ }).click();
  const pleiad = est("array['pleiadian']");
  await expect.poll(async () => { const t = await reach.innerText(); return /^\d/.test(t) ? Number(t.split(" ")[0].replace(/,/g, "")) : 0; }, { timeout: 30_000 }).toBe(pleiad);
  await shot(A.page, "04-flow-audience-1440");
  await A.page.getByRole("checkbox", { name: /Pleiad/ }).click();              // back to everyone so the fresh viewer is in the audience
  await A.page.getByRole("button", { name: "Continue" }).click();
  await A.page.getByLabel("Daily budget (USD)").fill("20");
  await A.page.getByLabel("Bid per click (USD)").fill("0.50");
  await expect(A.page.getByText("up to 40 clicks / day")).toBeVisible();
  await shot(A.page, "05-flow-budget-1440");
  await A.page.getByRole("button", { name: "Continue" }).click();
  await A.page.getByLabel("Headline").fill(HEADLINE);
  await A.page.getByLabel("Text (optional)").fill("Small-batch blends for late-night stargazers.");
  await A.page.getByLabel(/^Link/).fill(LINK);
  await A.page.getByLabel("Button").selectOption("Shop now");
  const preview = A.page.getByTestId("ad-preview");
  await expect(preview.getByText(HEADLINE)).toBeVisible();
  await expect(preview.getByText("Sponsored", { exact: true })).toBeVisible();
  await expect(preview.getByText("Shop now")).toBeVisible();
  await shot(A.page, "06-flow-ad-preview-1440");
  await A.page.getByRole("button", { name: "Continue" }).click();
  await expect(A.page.getByText("Traffic — pay per click")).toBeVisible();
  await shot(A.page, "07-flow-review-1440");
  await A.page.getByRole("button", { name: "Submit for review" }).click();
  await A.page.waitForURL(/\/campaigns\/[0-9a-f-]{36}$/, { timeout: 120_000 });
  const campaign = A.page.url().split("/").pop()!;
  await expect(A.page.getByText("In review").first()).toBeVisible({ timeout: 120_000 });
  await shot(A.page, "08-campaign-in-review-1440");
  const adId = sql(`select id from ad_creatives where campaign_id = ${lit(campaign)}`);

  // nothing is served before funding and approval, whatever the client sends
  expect((await rpc<unknown[]>(viewer.jwt, "get_feed_ads", { _limit: 3 })).body).toEqual([]);
  expect((await rpc<boolean>(viewer.jwt, "record_ad_impression", { _ad: adId })).body).toBe(false);

  // ── 3. team: invite by handle, accept, role limits ────────────────
  await go(A.page, `/business/${biz}/team`);
  await A.page.getByLabel("Handle").fill(`@${mate.handle}`);
  await A.page.getByLabel("Role", { exact: true }).selectOption("analyst");
  await A.page.getByRole("button", { name: "Send invitation" }).click();
  await expect(A.page.getByText("Invited as Analyst")).toBeVisible({ timeout: 60_000 });
  await shot(A.page, "09-team-1440");
  const M = await open(browser, mate);
  await go(M.page, "/business");
  await expect(M.page.getByText(BIZ)).toBeVisible({ timeout: 120_000 });
  await M.page.getByRole("button", { name: "Accept" }).click();
  await M.page.waitForURL(new RegExp(`/business/${biz}$`), { timeout: 120_000 });
  await expect(M.page.getByRole("link", { name: "Campaigns" }).first()).toBeVisible({ timeout: 120_000 });
  await expect(M.page.getByRole("link", { name: "Billing" })).toHaveCount(0);  // analysts have no billing tab…
  await go(M.page, `/business/${biz}/billing`);
  await expect(M.page.getByText("Billing is limited to owners, admins and finance")).toBeVisible({ timeout: 120_000 });
  expect((await rpc(mate.jwt, "business_billing", { _business: biz })).status).toBe(403);   // …and the database agrees
  expect((await rpc(mate.jwt, "ad_set_paused", { _campaign: campaign, _paused: true })).status).toBe(403);
  await M.ctx.close();

  // ── 4. staff: MFA → grant credit → approve ─────────────────────────
  const C = await carolConsole(browser);
  const row = C.page.locator("li", { hasText: HEADLINE }).first();
  await expect(row).toBeVisible({ timeout: 120_000 });
  await shot(C.page, "10-admin-review-queue-1440");
  await row.getByRole("button", { name: BIZ }).click();
  const drawer = C.page.getByRole("dialog", { name: BIZ });
  await expect(drawer.getByRole("button", { name: "Grant credit" })).toBeVisible({ timeout: 120_000 });
  await drawer.getByRole("button", { name: "Grant credit" }).click();
  const dlg = C.page.getByRole("alertdialog", { name: "Grant promotional credit" });
  await dlg.getByLabel("Amount in USD").fill("25");
  await dlg.getByLabel(/^Reason/).fill("QA launch credit");
  await dlg.getByRole("button", { name: "Grant credit" }).click();
  await expect(drawer.getByText("Promotional credit · QA launch credit")).toBeVisible({ timeout: 60_000 });
  await shot(C.page, "11-admin-advertiser-credit-1440");
  await drawer.getByRole("button", { name: "Close" }).click();
  await row.getByRole("button", { name: "Approve", exact: true }).click();
  await C.page.getByRole("alertdialog", { name: "Approve this ad?" }).getByRole("button", { name: "Approve", exact: true }).click();
  await expect(C.page.locator("li", { hasText: HEADLINE })).toHaveCount(0, { timeout: 60_000 });
  expect(sql(`select review_status from ad_creatives where id = ${lit(adId)}`)).toBe("approved");
  expect(Number(sql(`select count(*) from admin_audit_log where action in ('ad_review_approved', 'ad_balance_credit') and (target_id = ${lit(adId)} or target_id = ${lit(biz)})`))).toBe(2);
  await go(C.page, "/admin/revenue");
  await expect(C.page.getByRole("heading", { name: "Ad revenue" })).toBeVisible({ timeout: 120_000 });
  await expect(C.page.getByText("No payment provider is connected.")).toBeVisible();

  // ── 5. viewer: Sponsored card in the feed, impression, click ──────
  const V = await open(browser, viewer);
  const sponsored = V.page.locator("[data-sponsored]", { hasText: HEADLINE });
  await expect(sponsored).toBeVisible({ timeout: 120_000 });
  await expect(sponsored.getByText("Sponsored", { exact: true })).toBeVisible();
  await expect(sponsored.getByText(BIZ)).toBeVisible();
  // placed between organic posts: it is the 4th card, organic posts before and after it
  const order = await V.page.evaluate(() => Array.from(document.querySelectorAll("main article")).map((a) => (a.hasAttribute("data-sponsored") ? "ad" : "post")));
  expect(order.indexOf("ad")).toBe(3);
  expect(order.filter((x) => x === "ad").length).toBeLessThanOrEqual(3);
  await sponsored.scrollIntoViewIfNeeded();
  await shot(V.page, "12-feed-sponsored-dark-1440");
  const impressions = await eventually(() => Number(sql(`select count(*) from ad_impressions where campaign_id = ${lit(campaign)} and user_id = ${lit(viewer.id)}`)), (n) => n === 1);
  expect(impressions).toBe(1);
  await sponsored.getByRole("button", { name: "Ad options" }).click();
  await V.page.getByRole("menuitem", { name: "Why am I seeing this?" }).click();
  await expect(V.page.getByRole("dialog", { name: "Why you're seeing this ad" }).getByText("This advertiser is reaching beings across Alienbook")).toBeVisible({ timeout: 30_000 });
  await shot(V.page, "13-feed-why-1440");
  await V.page.getByRole("dialog", { name: "Why you're seeing this ad" }).getByRole("button", { name: "Close" }).click();
  await V.ctx.route("https://example.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>advertiser site</title>" }));
  const [popup] = await Promise.all([V.ctx.waitForEvent("page"), sponsored.getByRole("link", { name: new RegExp(HEADLINE) }).click()]);
  expect(popup.url()).toBe(LINK);
  await popup.close();
  const clicks = await eventually(() => Number(sql(`select count(*) from ad_clicks where campaign_id = ${lit(campaign)} and user_id = ${lit(viewer.id)} and billable`)), (n) => n === 1);
  expect(clicks).toBe(1);
  // abuse from the same client: repeats are not counted, the advertiser cannot click its own ad
  expect((await rpc<boolean>(viewer.jwt, "record_ad_impression", { _ad: adId })).body).toBe(false);
  expect((await rpc<{ counted: boolean }>(viewer.jwt, "record_ad_click", { _ad: adId })).body.counted).toBe(false);
  expect((await rpc<{ ok: boolean }>(adv.jwt, "record_ad_click", { _ad: adId })).body.ok).toBe(false);
  expect((await rpc<unknown[]>(adv.jwt, "get_feed_ads", { _limit: 3 })).body).toEqual([]);
  expect((await rpc(null, "get_feed_ads", { _limit: 3 })).status).toBeGreaterThanOrEqual(400);
  expect(sql(`select impressions || '/' || clicks || '/' || spent_mc from ad_campaigns where id = ${lit(campaign)}`)).toBe("1/1/50000");
  // light theme + phone
  await V.page.evaluate(() => { localStorage.setItem("alienbook_theme", "light"); document.documentElement.setAttribute("data-theme", "light"); });
  await shot(V.page, "14-feed-sponsored-light-1440");
  const V2 = await open(browser, viewer, 390);
  const s390 = V2.page.locator("[data-sponsored]", { hasText: HEADLINE });
  await expect(s390).toBeVisible({ timeout: 120_000 });
  await s390.scrollIntoViewIfNeeded();
  await noHorizontalScroll(V2.page);
  await shot(V2.page, "15-feed-sponsored-390");
  await V2.ctx.close();

  // ── 6. advertiser: results, ledger charge, statement ──────────────
  await go(A.page, `/business/${biz}/campaigns/${campaign}`);
  await expect(A.page.getByText("Approved", { exact: true })).toBeVisible({ timeout: 120_000 });
  // the phone visit above may legitimately add a 2nd impression (outside the 30 s duplicate window, under the cap of 3/day)
  const imps = Number(sql(`select impressions from ad_campaigns where id = ${lit(campaign)}`));
  expect(imps).toBeGreaterThanOrEqual(1);
  expect(imps).toBeLessThanOrEqual(2);
  expect(Number(sql(`select count(*) from ad_impressions where campaign_id = ${lit(campaign)}`))).toBe(imps);
  await expect(A.page.getByText(`${imps} impression${imps === 1 ? "" : "s"} · 1 click · CTR ${(100 / imps).toFixed(2)}% · $0.50`)).toBeVisible({ timeout: 60_000 });
  await expect(A.page.getByRole("heading", { name: "Impressions", exact: true })).toBeVisible();
  await shot(A.page, "16-campaign-results-1440");
  await go(A.page, `/business/${biz}/billing`);
  await expect(A.page.getByTestId("balance")).toHaveText("$24.50", { timeout: 120_000 });
  const ledger = A.page.getByTestId("ledger");
  await expect(ledger.getByText(`Ad delivery · ${CAMPAIGN}`)).toBeVisible({ timeout: 60_000 });
  await expect(ledger.getByText("−$0.50")).toBeVisible();
  await expect(ledger.getByText("+$25.00")).toBeVisible();
  await shot(A.page, "17-billing-ledger-1440");
  await A.page.getByRole("button", { name: "Add funds" }).click();
  await expect(A.page.getByText("Card payments are not connected yet")).toBeVisible();
  await shot(A.page, "18-billing-add-funds-1440");
  await A.page.getByRole("dialog", { name: "Add funds" }).getByRole("button", { name: "Close" }).last().click();

  // ── 7. pause stops delivery, resume restores it ────────────────────
  await go(A.page, `/business/${biz}/campaigns`);
  await expect(A.page.getByRole("link", { name: CAMPAIGN })).toBeVisible({ timeout: 120_000 });
  await shot(A.page, "19-campaigns-table-1440");
  await A.page.getByRole("button", { name: `Pause ${CAMPAIGN}` }).click();
  await expect(A.page.getByRole("button", { name: `Resume ${CAMPAIGN}` })).toBeVisible({ timeout: 60_000 });
  sql(`update ad_impressions set created_at = created_at - interval '10 minutes' where campaign_id = ${lit(campaign)}`);   // outside the duplicate window
  expect((await rpc<unknown[]>(viewer.jwt, "get_feed_ads", { _limit: 3 })).body).toEqual([]);
  expect((await rpc<boolean>(viewer.jwt, "record_ad_impression", { _ad: adId })).body).toBe(false);
  await V.page.reload();
  await expect(V.page.locator("main article").nth(4)).toBeVisible({ timeout: 120_000 });
  await expect(V.page.locator("[data-sponsored]", { hasText: HEADLINE })).toHaveCount(0);
  await A.page.getByRole("button", { name: `Resume ${CAMPAIGN}` }).click();
  await expect(A.page.getByRole("button", { name: `Pause ${CAMPAIGN}` })).toBeVisible({ timeout: 60_000 });
  expect((await rpc<{ ad_id: string }[]>(viewer.jwt, "get_feed_ads", { _limit: 3 })).body.map((a) => a.ad_id)).toContain(adId);

  // ── 8. statement (printable) shows the spend ───────────────────────
  await go(A.page, `/business/${biz}/billing`);
  await A.page.getByRole("link", { name: "View statement" }).click();
  const inv = A.page.getByTestId("invoice");
  await expect(inv.getByText(`Ad delivery · ${CAMPAIGN}`)).toBeVisible({ timeout: 120_000 });
  await expect(A.page.getByTestId("invoice-total")).toHaveText("$0.50");
  await expect(inv.getByText(`${BIZ} Ltd`)).toBeVisible();
  await shot(A.page, "20-statement-1440");
  // closing the month issues the numbered invoice with the same total (run here as the scheduler would at month end)
  sql(`select private.ad_issue_invoices(${lit(biz)}, (date_trunc('month', now() at time zone 'utc') + interval '1 month')::date)`);
  await A.page.reload();
  await expect(inv.getByText(/No\. AB-\d{6}-\d{6}/)).toBeVisible({ timeout: 120_000 });
  await expect(A.page.getByTestId("invoice-total")).toHaveText("$0.50");
  await shot(A.page, "21-invoice-issued-1440");
  done = { biz, campaign };
  await Promise.all([A.ctx.close(), V.ctx.close(), C.ctx.close()]);
});

// Split from the lifecycle so each part has its own time budget on a busy shared machine.
test("advertiser area at 390 px, light theme, staff console views", async ({ browser }) => {
  test.skip(!done, "needs the business from the lifecycle test");
  const { biz, campaign } = done!;
  // ── 9. phone: the advertiser area at 390 px ────────────────────────
  const P = await open(browser, adv, 390);
  for (const [path, name, ready] of [[``, "overview", "Overview"], [`/campaigns`, "campaigns", "Campaigns"], [`/campaigns/${campaign}`, "campaign", "Results by day"], [`/billing`, "billing", "Ledger"], [`/team`, "team", "Team"], [`/audiences`, "audiences", "Saved audiences"]] as const) {
    await go(P.page, `/business/${biz}${path}`);
    await expect(P.page.getByRole("heading", { name: ready, exact: true }).first()).toBeVisible({ timeout: 120_000 });
    await P.page.waitForTimeout(600);
    await noHorizontalScroll(P.page);
    await shot(P.page, `22-${name}-390`);
  }
  await go(P.page, `/business/${biz}/campaigns/new`);
  await expect(P.page.getByLabel("Campaign name")).toBeVisible({ timeout: 120_000 });
  await noHorizontalScroll(P.page);
  await shot(P.page, "22-flow-390");
  const A = P;                                                                  // same session, desktop width
  await A.page.setViewportSize({ width: 1440, height: 900 });
  await go(A.page, `/business/${biz}`);
  await expect(A.page.getByRole("heading", { name: "Impressions by day" })).toBeVisible({ timeout: 120_000 });
  await shot(A.page, "23-overview-1440");
  await A.page.evaluate(() => { localStorage.setItem("alienbook_theme", "light"); document.documentElement.setAttribute("data-theme", "light"); });
  await shot(A.page, "24-overview-light-1440");
  const C = await carolConsole(browser);
  await C.page.setViewportSize({ width: 390, height: 844 });
  await go(C.page, "/admin/ads");
  await expect(C.page.getByRole("heading", { name: "Ad review" })).toBeVisible({ timeout: 120_000 });
  await noHorizontalScroll(C.page);
  await shot(C.page, "25-admin-ads-390");
  await C.page.setViewportSize({ width: 1440, height: 900 });
  await go(C.page, "/admin/revenue");
  await C.page.getByLabel("Include test businesses").check();
  await expect(C.page.getByRole("cell", { name: BIZ })).toBeVisible({ timeout: 120_000 });
  await shot(C.page, "26-admin-revenue-1440");
  await Promise.all([A.ctx.close(), C.ctx.close()]);
});

test("parallel serving cannot overspend: 10 simultaneous impressions against a balance that covers 3", async ({ browser }) => {
  if (!carolJwt) { const C = await carolConsole(browser); await C.ctx.close(); }
  const owner = await newUser("cc");
  const biz = (await rpc<{ id: string }>(owner.jwt, "business_create", { _name: `QA Race ${stamp}`, _details: {} })).body.id;
  businesses.push(biz);
  // CPM of $1,000 → exactly $1.00 per impression; balance $3.00; daily budget far above it, burst allowance 10% of $100 = $10
  const camp = (await rpc<{ id: string }>(owner.jwt, "ad_campaign_save", { _business: biz, _campaign: null, _data: { name: "race", objective: "awareness", daily_budget_cents: 10000, bid_cents: 100000 } })).body.id;
  const ad = (await rpc<{ id: string }>(owner.jwt, "ad_save", { _campaign: camp, _ad: null, _data: { headline: `Race ${stamp}`, url: "/explore" } })).body.id;
  expect((await rpc(owner.jwt, "ad_submit_for_review", { _campaign: camp })).status).toBe(200);
  expect((await rpc(carolJwt, "admin_ads_adjust_balance", { _business: biz, _kind: "credit", _amount_cents: 300, _reason: "race test credit" })).status).toBe(200);
  expect((await rpc(carolJwt, "admin_ads_review_decide", { _ad: ad, _decision: "approved", _reason: null })).status).toBe(200);
  const viewers: QaUser[] = [];
  for (let i = 0; i < 10; i++) viewers.push(await newUser(`r${i}`));
  const results = await Promise.all(viewers.map((v) => rpc<boolean>(v.jwt, "record_ad_impression", { _ad: ad })));
  expect(results.every((r) => r.status === 200)).toBe(true);
  expect(results.filter((r) => r.body === true).length).toBe(3);
  expect(sql(`select a.balance_cents || '/' || a.unbilled_mc || '/' || a.spent_mc || '/' || c.impressions || '/' || (select count(*) from ad_impressions i where i.campaign_id = c.id)
                from ad_accounts a join ad_campaigns c on c.account_id = a.id where c.id = ${lit(camp)}`)).toBe("300/300000/300000/3/3");
  // settlement posts exactly the balance; nothing is left and nothing went negative
  const bill = (await rpc<{ balance_cents: number; available_cents: number; pending_cents: number }>(owner.jwt, "business_billing", { _business: biz })).body;
  expect([bill.balance_cents, Number(bill.available_cents), Number(bill.pending_cents)]).toEqual([0, 0, 0]);
  expect(sql(`select string_agg(kind || ':' || amount_cents || ':' || balance_after_cents, ',' order by id) from ad_ledger where business_id = ${lit(biz)}`)).toBe("credit:300:300,charge:-300:0");
  expect((await rpc<boolean>(viewers[9].jwt, "record_ad_impression", { _ad: ad })).body).toBe(false);
  expect((await rpc<{ delivery: string }[]>(owner.jwt, "business_campaigns", { _business: biz })).body[0].delivery).toBe("no_funds");
});
