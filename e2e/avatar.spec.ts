// Avatar studio (/avatar): choose a being, then a picture. The image model itself is not called: the portrait function is
// answered here and its job row is written by hand, exactly as the function would. LOCAL STACK ONLY, self-cleaning.
import { test, expect } from "@playwright/test";
import { ANON, API } from "./helpers";
import { PNG_1PX, cleanupUsers, lit, newUser, noHorizontalScroll, sql, uiSignIn, type QaUser } from "./qa-helpers";

let me: QaUser;
let before = "";
test.beforeAll(async () => {
  before = sql("select value::text from app_settings where key = 'features.portraits'");
  sql("update app_settings set value = 'true' where key = 'features.portraits'");
  me = await newUser("ava");
});
test.afterAll(() => { sql(`update app_settings set value = ${lit(before)}::jsonb where key = 'features.portraits'`); cleanupUsers(); });

const photo = { name: "me.png", mimeType: "image/png", buffer: PNG_1PX };
const profile = () => sql(`select coalesce(species::text, '') || '|' || coalesce(avatar_url, '') from profiles where id = ${lit(me.id)}`);

test("@mobile choose a being, turn a photo into it, come back to a finished portrait, use an own photo", async ({ page }) => {
  await uiSignIn(page, me);
  await page.goto("/avatar");
  await page.getByRole("button", { name: "Greys", exact: true }).click();
  await page.getByRole("button", { name: "Tall White", exact: true }).click();
  await expect(page.getByText("Very pale, with a long face and pale lilac eyes")).toBeVisible();
  await page.getByRole("button", { name: "Continue as Tall White" }).click();
  await expect(page.getByRole("heading", { name: "Choose your picture" })).toBeVisible();
  expect(profile()).toBe("tall_white|");

  // Me as Tall White
  const job = crypto.randomUUID();
  // finished portraits have https addresses; the file itself must exist in the member's own folder
  const file = `${me.id}/portrait-${job}.png`;
  const made = `https://127.0.0.1/storage/v1/object/public/profile-images/${file}`;
  await fetch(`${API}/storage/v1/object/profile-images/${file}`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${me.jwt}`, "Content-Type": "image/png" }, body: new Uint8Array(PNG_1PX) });
  await page.route("**/functions/v1/species-portrait", async (r) => {
    sql(`insert into portrait_jobs (id, user_id, species) values (${lit(job)}, ${lit(me.id)}, 'tall_white')`);
    await r.fulfill({ status: 202, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify({ id: job, status: "pending" }) });
  });
  await page.getByRole("button", { name: /^Me as Tall White/ }).click();
  await page.locator('input[type=file][accept*="heic"]').setInputFiles(photo);
  const start = page.getByRole("button", { name: "Turn me into Tall White" });
  await expect(start).toBeDisabled();                       // only after confirming it is a photo of oneself
  await page.getByRole("checkbox").check();
  await start.click();
  await expect(page.getByRole("status").filter({ hasText: "Reading your features" })).toBeVisible();

  await expect(page.getByText("Creating your Tall White portrait")).toBeVisible();   // the job has started

  // leave while it runs; the finished portrait is there on return, although the original photo is not kept
  await page.reload();
  sql(`update portrait_jobs set status = 'done', image_url = ${lit(made)}, finished_at = now() where id = ${lit(job)}`);
  await page.getByRole("button", { name: /Picture$/ }).click();
  await page.getByRole("button", { name: /^Me as Tall White/ }).click();
  await expect(page.getByAltText("Your Tall White portrait")).toBeAttached();
  await expect(page.getByText("2 of 3 left today")).toBeVisible();
  await page.getByRole("button", { name: "Make this my profile picture" }).click();
  await expect.poll(profile).toBe(`tall_white|${made}`);

  // an own photo, as it is
  await page.getByRole("button", { name: /Picture$/ }).click();
  await page.locator('input[aria-label="Choose a photo"]').setInputFiles(photo);
  await page.getByRole("button", { name: "Use this picture" }).click();
  await expect.poll(profile).toMatch(new RegExp(`/profile-images/${me.id}/(?!portrait-)`));
  await noHorizontalScroll(page);
});
