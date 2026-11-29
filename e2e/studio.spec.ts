// Being Studio (/studio): the three actions that leave the page — post the staged being to the feed, use it as the
// profile picture, download it — work end to end and the database matches. LOCAL STACK ONLY — self-cleaning.
import { test, expect } from "@playwright/test";
import { API, ANON } from "./helpers";
import { cleanupUsers, jwtOf, lit, newUser, sql, uiSignIn, type QaUser } from "./qa-helpers";

test.describe.configure({ timeout: 600_000 });
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 });
let me: QaUser;

test.beforeAll(async () => { me = await newUser("stu"); });
test.afterAll(async () => {
  // uploaded files through the Storage API as their owner (direct deletes from storage tables are refused)
  const byBucket = sql(`select bucket_id || '|' || name from storage.objects where owner_id::text = ${lit(me.id)}`).split("\n").filter(Boolean);
  if (byBucket.length) {
    const jwt = await jwtOf(me);
    for (const bucket of [...new Set(byBucket.map((r) => r.split("|")[0]))]) {
      const names = byBucket.filter((r) => r.startsWith(bucket + "|")).map((r) => r.slice(bucket.length + 1));
      await fetch(`${API}/storage/v1/object/${bucket}`, { method: "DELETE", headers: { apikey: ANON, Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: names }) }).catch(() => undefined);
    }
  }
  try { sql(`delete from transmissions where author_id = ${lit(me.id)}`); } catch { /* none */ }
  cleanupUsers();
});

test("studio: download a JPEG, use it as the profile picture, post it to the feed", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  try { await uiSignIn(page, me); } catch { await uiSignIn(page, me); }
  await page.goto("/studio");
  const main = page.locator("main");
  await expect(main.getByRole("button", { name: "Download", exact: true })).toBeEnabled({ timeout: 120_000 });
  await main.getByRole("button", { name: "Lyran", exact: true }).click();                 // a filter, as a person would pick one

  // download
  const [dl] = await Promise.all([page.waitForEvent("download"), main.getByRole("button", { name: "Download", exact: true }).click()]);
  expect(dl.suggestedFilename()).toBe("alienbook-being.jpg");
  const file = await dl.path();
  expect(file).toBeTruthy();

  // profile picture
  await main.getByRole("button", { name: "Use as profile", exact: true }).click();
  await expect(page.getByText("Profile picture updated")).toBeVisible({ timeout: 90_000 });
  await expect.poll(() => sql(`select coalesce(avatar_url, '') from profiles where id = ${lit(me.id)}`), { timeout: 30_000 }).toMatch(/\/storage\/v1\/object\/public\/[^/]+\/[0-9a-f-]{36}\//);

  // post to the feed → opens the new post, which shows the image
  const caption = `Studio post ${Date.now().toString(36)}`;
  await main.getByPlaceholder("Add a caption (optional)").fill(caption);
  await main.getByRole("button", { name: /Post to your feed/ }).click();
  await page.waitForURL(/\/post\/[0-9a-f-]{36}$/, { timeout: 120_000 });
  const pid = page.url().split("/").pop()!;
  await expect(page.locator("main").getByText(caption).first()).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => page.locator("main article img").first().evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0).catch(() => false), { timeout: 60_000 }).toBe(true);
  expect(sql(`select post_type || '|' || content || '|' || coalesce(array_length(media_urls, 1), 0) from transmissions where id = ${lit(pid)} and author_id = ${lit(me.id)}`))
    .toBe(`image|${caption}|1`);
  await ctx.close();
});
