import { test, expect } from "@playwright/test";
import { collectErrors, expectNoHorizontalScroll, rest, signIn, token, users } from "./helpers";

const stamp = Date.now().toString(36);

test("guest sees the public feed with demo labels and no console errors", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/feed");
  await expect(page.locator("article").first()).toBeVisible();
  await expect(page.getByText("Guide").first()).toBeVisible();
  await expectNoHorizontalScroll(page);
  expect(errors).toEqual([]);
});

test("new being signs up and completes onboarding", async ({ page }) => {
  const handle = `e2e_${stamp}`.slice(0, 20);
  await page.goto("/auth?mode=signup");
  await page.getByLabel("Email").fill(`${handle}@test.local`);
  await page.getByLabel("Password", { exact: true }).fill("E2e-password-123");
  await page.getByLabel("Date of birth").fill("1990-05-17");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/onboarding/);
  await page.getByRole("button", { name: "Set up my account" }).click();
  await page.getByLabel("Name", { exact: true }).fill("E2E Being");
  await page.getByLabel("Username").fill(handle);
  await page.getByRole("button", { name: "Continue" }).click();
  // with the photo transformation switched on, the studio first asks: with a photo or without
  const without = page.getByRole("button", { name: "Without a photo" });
  const reptilian = page.getByRole("button", { name: "Reptilian", exact: true });
  await expect(without.or(reptilian)).toBeVisible();
  if (await without.isVisible()) await without.click();
  await reptilian.click();
  await page.getByRole("button", { name: "Continue as Reptilian" }).click();
  await page.getByRole("button", { name: "Use this picture" }).click();
  await expect(page.getByRole("heading", { name: "Find your people" })).toBeVisible();
  await page.getByRole("button", { name: "Enter Alienbook" }).click();
  await page.waitForURL(/\/feed/);
  await page.goto(`/profile/${handle}`);
  await expect(page.getByRole("heading", { level: 2, name: "E2E Being" })).toBeVisible();
});

test("post, see it as another being, reply, react, follow, notify", async ({ browser }) => {
  const a = await browser.newContext(); const b = await browser.newContext();
  const pa = await a.newPage(); const pb = await b.newPage();
  const errs = [...collectErrors(pa), ...collectErrors(pb)];
  await signIn(pa, users.alice);
  await signIn(pb, users.bob);
  const text = `E2E transmission ${stamp} #e2e${stamp}`;
  await pa.goto("/feed");
  await pa.getByLabel("What's on your mind?").click();
  await pa.getByLabel("What's on your mind?").fill(text);
  await pa.getByRole("button", { name: "Post", exact: true }).last().click();
  await expect(pa.getByText("Your post was sent")).toBeVisible();
  // bob sees it on alice's profile and on the New sort
  await pb.goto(`/profile/${users.alice.handle}`);
  const card = pb.locator("article", { hasText: text });
  await expect(card).toBeVisible();
  // react (resonate) and undo, then resonate again
  const like = card.getByRole("button", { name: /^(Like|Reacted)/ });
  await like.click(); await expect(like).toHaveAttribute("aria-pressed", "true");
  await like.click(); await expect(like).toHaveAttribute("aria-pressed", "false");
  await like.click(); await expect(like).toHaveAttribute("aria-pressed", "true");
  // bookmark into Codex
  await pb.waitForLoadState("networkidle");      // the reactions above are saved one after another
  await card.getByRole("button", { name: /Save to Bookmarks/ }).click();
  await pb.waitForLoadState("networkidle"); await pb.waitForTimeout(500);
  await pb.goto("/bookmarks");
  await expect(pb.locator("article", { hasText: text })).toBeVisible();
  // reply from the post page
  await pb.goto(`/profile/${users.alice.handle}`);
  await pb.locator("article", { hasText: text }).getByRole("link", { name: /ago|just now|^\d+[smhd]$/ }).first().click().catch(async () => {
    await pb.locator("article", { hasText: text }).locator("p").first().click();
  });
  await pb.waitForURL(/\/post\//);
  await pb.getByLabel("Post your reply").fill(`Reply ${stamp}`);
  await pb.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(pb.locator("article", { hasText: `Reply ${stamp}` })).toBeVisible();
  // alice is notified
  await pa.goto("/notifications");
  await expect(pa.getByText(/replied to your post/).first()).toBeVisible();
  await expect(pa.getByText(/reacted .* to your post/).first()).toBeVisible();
  expect(errs).toEqual([]);
  await a.close(); await b.close();
});

test("API: cannot forge counters, impersonate, or read followers-only posts", async () => {
  const jwt = await token(users.bob);
  const me = await (await rest("rpc/get_my_profile", { method: "POST", jwt, body: "{}" })).json();
  const forged = await rest("transmissions", { method: "POST", jwt, body: JSON.stringify({ author_id: me.id, content: "x", resonate_count: 99999 }) });
  expect([401, 403]).toContain(forged.status); // column privilege: counters are not writable
  const imp = await rest("transmissions", { method: "POST", jwt, body: JSON.stringify({ author_id: "00000000-0000-0000-0000-000000000000", content: "x" }) });
  expect([401, 403]).toContain(imp.status);
  const notif = await rest("notifications", { method: "POST", jwt, body: JSON.stringify({ user_id: me.id, type: "system", payload: {} }) });
  expect([401, 403]).toContain(notif.status);
  const priv = await rest("profiles?select=starseeds_balance&limit=1");
  expect(priv.status).toBe(401);
  const anonFollowers = await (await rest("transmissions?select=id&visibility=eq.followers")).json();
  expect(anonFollowers).toEqual([]);
});

test("mobile layout has no horizontal scroll @mobile", async ({ page }) => {
  for (const path of ["/feed", "/explore", "/communities", "/auth", "/profile/mantis_healer"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalScroll(page);
  }
});
