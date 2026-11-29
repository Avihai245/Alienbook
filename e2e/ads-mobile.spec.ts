// Campaign builder on a phone (390 × 844, touch): every step of the five-step flow is usable and fits the screen
// (no horizontal scroll, the Continue/Back buttons are never covered by the bottom navigation), the ad image uploads,
// the live Sponsored preview follows what is typed, and the database holds exactly what was entered.
// LOCAL STACK ONLY — creates a throwaway being and business and removes them.
import { test, expect, type Page } from "@playwright/test";
import { deflateSync } from "node:zlib";
import { API, ANON } from "./helpers";
import { cleanupUsers, jwtOf, lit, newUser, rpc, sql, stamp, uiSignIn, type QaUser } from "./qa-helpers";

test.describe.configure({ timeout: 900_000 });
test.use({ actionTimeout: 90_000, navigationTimeout: 180_000 });

let adv: QaUser; let biz = ""; let protWas = "{}";
const NAME = `Phone campaign ${stamp}`, HEADLINE = `Phone ad ${stamp}`, BODY = "Made on a phone.", LINK = `https://example.com/phone-${stamp}`;

function png(): Buffer {   // a real 64×34 PNG
  const crc = (b: Buffer) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const w = 64, h = 34, ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc(h * (1 + w * 3)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([x * 4, y * 7, 200], y * (1 + w * 3) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
async function fits(page: Page, step: string) {
  await page.waitForTimeout(300);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over, `horizontal scroll on step "${step}"`).toBeLessThanOrEqual(1);
}
/** Tap a button the way a person on a phone would: it must be reachable (scrolled into view) and not covered. */
async function tap(page: Page, name: string) {
  const b = page.getByRole("button", { name, exact: true });
  await b.scrollIntoViewIfNeeded();
  await b.click({ trial: true });                      // fails if another element (e.g. the bottom bar) covers it
  await b.click();
}

test.beforeAll(async () => {
  adv = await newUser("adm");
  biz = (await rpc<{ id: string }>(adv.jwt, "business_create", { _name: `Phone Biz ${stamp}`, _details: {} })).body.id;
  expect(biz).toBeTruthy();
  // a fresh local stack has fewer than 20 eligible beings: let the reach rule pass for this run (restored in afterAll)
  protWas = sql("select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)::text from app_settings where key = 'ads.min_audience'");
  sql("update app_settings set value = '0' where key = 'ads.min_audience'");
});
test.afterAll(async () => {
  try { sql(`update app_settings a set value = p.value from jsonb_each(${lit(protWas)}::jsonb) p where a.key = p.key`); } catch (e) { console.warn("restore failed", String(e).slice(0, 200)); }
  if (biz) {
    try {
      sql(`begin; set local session_replication_role = replica;
        delete from ad_targeting where campaign_id in (select id from ad_campaigns where business_id = ${lit(biz)}); delete from ad_creatives where business_id = ${lit(biz)};
        delete from ad_campaigns where business_id = ${lit(biz)}; delete from ad_audiences where business_id = ${lit(biz)}; delete from ad_accounts where business_id = ${lit(biz)};
        delete from business_invitations where business_id = ${lit(biz)}; delete from business_members where business_id = ${lit(biz)}; delete from businesses where id = ${lit(biz)};
        delete from notifications where type = 'business' and entity_id = ${lit(biz)}; commit;`);
    } catch (e) { console.warn("business cleanup failed", String(e).slice(0, 300)); }
  }
  // the uploaded ad image: through the Storage API as its owner (direct deletes from storage tables are refused)
  if (adv) {
    const names = sql(`select name from storage.objects where bucket_id = 'post-media' and owner_id::text = ${lit(adv.id)}`).split("\n").filter(Boolean);
    if (names.length) {
      try {
        const jwt = await jwtOf(adv);
        await fetch(`${API}/storage/v1/object/post-media`, { method: "DELETE", headers: { apikey: ANON, Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: names }) });
      } catch (e) { console.warn("storage cleanup failed", String(e).slice(0, 200)); }
    }
  }
  cleanupUsers();
});

test("campaign builder at 390 px: all five steps, image upload, live preview, submit — and the database matches", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route("https://example.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>advertiser site</title>" }));
  const page = await ctx.newPage();
  try { await uiSignIn(page, adv); } catch { await uiSignIn(page, adv); }
  // from the advertiser home to the new-campaign flow by tapping, like a person
  await page.goto(`/business/${biz}`);
  await expect(page.getByRole("heading", { name: "Overview" }).first()).toBeVisible({ timeout: 120_000 });
  await fits(page, "overview");
  await page.getByRole("link", { name: "New campaign" }).first().click();
  await expect(page.getByRole("heading", { name: "New campaign" })).toBeVisible({ timeout: 120_000 });

  // 1 objective
  await fits(page, "objective");
  await page.getByLabel("Campaign name").fill(NAME);
  await page.getByRole("radio", { name: /Traffic/ }).click();
  await expect(page.getByRole("radio", { name: /Traffic/ })).toHaveAttribute("aria-checked", "true");
  await tap(page, "Continue");
  // 2 audience
  await expect(page.getByTestId("reach").or(page.getByTestId("reach-below-minimum"))).toBeVisible({ timeout: 60_000 });
  await fits(page, "audience");
  const lyran = page.getByRole("checkbox", { name: "Lyran Pride" });
  await lyran.scrollIntoViewIfNeeded(); await lyran.click();
  await expect(lyran).toHaveAttribute("aria-checked", "true");
  await tap(page, "Continue");
  // 3 budget
  await page.getByLabel("Daily budget (USD)").fill("3.00");
  await page.getByLabel("Bid per click (USD)").fill("0.40");
  await expect(page.getByText("up to 7 clicks / day", { exact: true })).toBeVisible();
  await fits(page, "budget");
  await tap(page, "Back");                                                          // Back keeps what was chosen
  await expect(page.getByRole("checkbox", { name: "Lyran Pride" })).toHaveAttribute("aria-checked", "true");
  await tap(page, "Continue");
  await expect(page.getByLabel("Bid per click (USD)")).toHaveValue("0.40");
  await tap(page, "Continue");
  // 4 ad + live preview + image
  const preview = page.getByTestId("ad-preview");
  await page.getByLabel("Headline").fill(HEADLINE);
  await page.getByLabel("Text (optional)").fill(BODY);
  await page.getByLabel(/^Link/).fill(LINK);
  await page.getByLabel("Button").selectOption("Learn more");
  await page.getByLabel("Ad image").setInputFiles({ name: "phone.png", mimeType: "image/png", buffer: png() });
  await expect(preview.getByText(HEADLINE)).toBeVisible();
  await expect(preview.getByText("Sponsored", { exact: true })).toBeVisible();
  await expect(preview.locator("img")).toHaveAttribute("src", /\/storage\/v1\/object\/public\/post-media\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.png$/, { timeout: 90_000 });
  await expect.poll(() => preview.locator("img").evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth), { timeout: 30_000 }).toBe(64);
  await fits(page, "ad");
  await tap(page, "Continue");
  // 5 review & submit
  await expect(page.getByText("Traffic — pay per click")).toBeVisible();
  await expect(page.locator("[data-sponsored]", { hasText: HEADLINE })).toBeVisible();
  await fits(page, "review");
  await tap(page, "Submit for review");
  await page.waitForURL(/\/campaigns\/[0-9a-f-]{36}$/, { timeout: 120_000 });
  const cid = page.url().split("/").pop()!;
  await expect(page.getByRole("heading", { name: NAME })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText("In review").first()).toBeVisible();
  await fits(page, "campaign");

  // the database holds exactly what was entered on the phone
  expect(sql(`select objective || '|' || status || '|' || daily_budget_cents || '|' || bid_cpc_cents from ad_campaigns where id = ${lit(cid)}`)).toBe("traffic|active|300|40");
  expect(sql(`select array_to_string(species::text[], ',') from ad_targeting where campaign_id = ${lit(cid)}`)).toBe("lyran");
  expect(sql(`select review_status || '|' || headline || '|' || destination_url || '|' || cta_label || '|' || (media_url is not null) from ad_creatives where campaign_id = ${lit(cid)}`))
    .toBe(`pending|${HEADLINE}|${LINK}|Learn more|true`);
  await ctx.close();
});
