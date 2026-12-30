// Avatar studio (/avatar): with or without a photo. The image model itself is not called: the portrait function is
// answered here and its job row is written by hand, exactly as the function would. LOCAL STACK ONLY, self-cleaning.
import { test, expect } from "@playwright/test";
import { ANON, API } from "./helpers";
import { PNG_1PX, cleanupUsers, lit, newUser, noHorizontalScroll, sql, uiSignIn, type QaUser } from "./qa-helpers";

// The made-up https address of the finished character is not the local storage address the page may read from.
test.use({ bypassCSP: true });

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

test("@mobile with my photo: become a being, leave, come back to the finished character, and use its face", async ({ page }) => {
  await uiSignIn(page, me);
  await page.goto("/avatar");
  await expect(page.getByRole("heading", { name: "Become your being" })).toBeVisible();
  await page.getByLabel("Choose a photo of you").setInputFiles(photo);
  await expect(page.getByRole("heading", { name: "Who do you become?" })).toBeVisible();
  await page.getByRole("button", { name: "Greys", exact: true }).click();
  await page.getByRole("button", { name: "Tall White", exact: true }).click();
  await expect(page.getByText("Very pale, with a long face and pale lilac eyes")).toBeVisible();
  await page.getByRole("button", { name: "Turn me into Tall White" }).click();
  await expect(page.getByRole("heading", { name: "Ready to transform" })).toBeVisible();
  expect(profile()).toBe("tall_white|");

  const job = crypto.randomUUID();
  // finished characters have https addresses; the test serves the file itself
  const made = `https://127.0.0.1/storage/v1/object/public/profile-images/${me.id}/portrait-${job}.png`;
  await page.route(made, (r) => r.fulfill({ contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" }, body: PNG_1PX }));
  await page.route("**/functions/v1/species-portrait", async (r) => {
    sql(`insert into portrait_jobs (id, user_id, species) values (${lit(job)}, ${lit(me.id)}, 'tall_white')`);
    await r.fulfill({ status: 202, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify({ id: job, status: "pending" }) });
  });
  const start = page.getByRole("button", { name: "Transform me" });
  await expect(start).toBeDisabled();                       // only after confirming it is a photo of oneself
  await page.getByRole("checkbox").check();
  await start.click();
  await expect(page.getByRole("status").filter({ hasText: "Reading the shape of your face" })).toBeVisible();
  await expect(page.getByText("Creating your Tall White portrait")).toBeVisible();   // the job has started

  // leave while it runs; the finished character is there on return, although the photo is not kept
  await page.reload();
  await expect(page.getByRole("heading", { name: "Becoming Tall White" })).toBeVisible();
  sql(`update portrait_jobs set status = 'done', image_url = ${lit(made)}, finished_at = now() where id = ${lit(job)}`);
  await expect(page.getByRole("heading", { name: "This is you, Tall White" })).toBeVisible();
  await expect(page.getByAltText("You as Tall White")).toBeVisible();
  await expect(page.getByText("2 of 3 left today")).toBeVisible();
  await noHorizontalScroll(page);
  await page.getByRole("button", { name: "This is me" }).click();
  await expect.poll(profile).toMatch(new RegExp(`^tall_white\\|.*/profile-images/${me.id}/(?!portrait-)`));   // the head, as an own file
});

test("without a photo: choose a being and use its finished portrait", async ({ page }) => {
  await page.route("**/brand/lineages/*.jpg", (r) => r.fulfill({ contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" }, body: PNG_1PX }));
  await uiSignIn(page, me);
  await page.goto("/avatar");
  await page.getByRole("button", { name: "Without a photo" }).click();
  await page.getByRole("button", { name: "Best known", exact: true }).click();
  await page.getByRole("button", { name: "Lyran", exact: true }).click();
  await page.getByRole("button", { name: "Continue as Lyran" }).click();
  await page.getByRole("button", { name: "Use this picture" }).click();
  await expect.poll(profile).toMatch(new RegExp(`^lyran\\|.*/profile-images/${me.id}/`));
  await noHorizontalScroll(page);
});
