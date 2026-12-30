// The lens camera, with Chromium's built-in fake camera (a test pattern, no face): record → story, photo → feed, video from
// the library → reel, and the "Try it" link that brings the next person. Local stack only; removes its own users.
//   E2E_SUPABASE_ANON_KEY=… npx playwright test e2e/lens.spec.ts --project=desktop --trace off
import { test, expect, type Page } from "@playwright/test";
import { cleanupUsers, lit, newUser, noHorizontalScroll, rpc, sql, stamp, uiSignIn, type QaUser } from "./qa-helpers";

test.describe.configure({ timeout: 180_000 });
test.use({
  viewport: { width: 390, height: 844 }, permissions: ["camera", "microphone"],
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
});
let A: QaUser, B: QaUser;
test.beforeAll(async () => { A = await newUser("la"); B = await newUser("lb"); expect((await rpc(B.jwt, "follow_user", { _target: A.id })).status).toBe(200); });
test.afterAll(() => cleanupUsers());

const live = async (page: Page) => { await expect(page.getByText("Starting your camera…")).toBeHidden({ timeout: 30_000 }); await expect(page.getByText("Waking the lens…")).toBeHidden({ timeout: 60_000 }); };
const row = (text: string) => sql(`select is_burst::text || '|' || post_type || '|' || (expires_at is not null)::text || '|' || (media_urls[1] ~ '\\.(mp4|webm|jpg)$')::text from transmissions where author_id = ${lit(A.id)} and content like ${lit(text + "%")}`);

test("a video with a lens becomes a story, and whoever sees it can try the lens", async ({ page, browser }) => {
  await uiSignIn(page, A);
  await page.goto("/lens/abduction"); await live(page); await noHorizontalScroll(page);
  await page.getByRole("button", { name: "Start recording" }).click();
  await expect(page.getByRole("timer")).toBeVisible(); await page.waitForTimeout(2500);
  await page.getByRole("button", { name: "Stop recording" }).click();
  await page.getByLabel("Caption").fill(`Lens story ${stamp}`);
  await page.getByRole("button", { name: "Add to your story" }).click();
  await expect(page.getByText("Your story is up")).toBeVisible({ timeout: 60_000 });
  expect(row(`Lens story ${stamp}`)).toBe("true|video|true|true");

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), b = await ctx.newPage();
  await uiSignIn(b, B); await b.goto("/feed");
  await b.getByRole("region", { name: "Stories" }).getByRole("button", { name: new RegExp(`Stories by @${A.handle}`) }).click();
  const v = b.getByTestId("story-viewer");
  await v.getByRole("button", { name: "Pause" }).click();
  await expect(v.locator("p:not(.sr-only)", { hasText: `Lens story ${stamp}` })).toHaveText(`Lens story ${stamp}`);      // without the hashtag
  await v.getByRole("link", { name: /Abduction.*Try it/ }).click();
  await expect(b).toHaveURL(/\/lens\/abduction/);
  await ctx.close();
});

test("a photo goes to the feed; a video from the library goes to Reels", async ({ page }) => {
  await uiSignIn(page, A);
  await page.goto("/lens"); await live(page);
  await page.getByRole("button", { name: "Take a photo" }).click();
  await page.getByLabel("Caption").fill(`Lens photo ${stamp}`);
  await page.getByRole("radio", { name: /Feed/ }).click();
  await expect(page.getByRole("radio", { name: /Reel/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page).toHaveURL(/\/post\//, { timeout: 60_000 });
  expect(row(`Lens photo ${stamp}`)).toBe("false|image|false|true");

  // a clip made with the camera, saved, and brought back from the library with a lens on it
  await page.goto("/lens/evidence"); await live(page);
  await page.getByRole("button", { name: "Start recording" }).click(); await page.waitForTimeout(2000); await page.getByRole("button", { name: "Stop recording" }).click();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save" }).click()]);
  const file = test.info().outputPath(dl.suggestedFilename()); await dl.saveAs(file);
  await page.getByRole("button", { name: "Take another" }).click(); await live(page);
  await page.locator('input[type="file"]').setInputFiles(file);
  await page.getByRole("button", { name: "Use this lens" }).click();
  await page.getByLabel("Caption").fill(`Lens reel ${stamp}`, { timeout: 60_000 });
  await page.getByRole("radio", { name: /Reel/ }).click();
  await page.getByRole("button", { name: "Share reel" }).click();
  await expect(page).toHaveURL(/\/beams/, { timeout: 60_000 });
  expect(row(`Lens reel ${stamp}`)).toBe("false|beam|false|true");
  const reel = page.getByRole("region", { name: `Reel by ${A.name}` }).filter({ hasText: `Lens reel ${stamp}` });
  await expect(reel.getByRole("link", { name: /Evidence.*Try it/ })).toBeVisible({ timeout: 30_000 });
});

test("no camera: the page says so and still takes a photo or video from the device", async ({ page }) => {
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError")); });
  await page.goto("/lens/universe");
  await expect(page.getByText("The camera is off for Alienbook")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Choose a photo or video" })).toBeVisible();
});
