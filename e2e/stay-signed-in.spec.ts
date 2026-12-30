// Nobody starts over: the session survives closing the browser, signing out here leaves other devices alone, the sign-in
// page knows who was here, and a half-finished setup carries on. Local stack only.
import { test, expect } from "@playwright/test";
import { cleanupUsers, lit, newUser, sql, stamp, uiSignIn } from "./qa-helpers";

test.describe.configure({ timeout: 120_000 });
test.afterAll(() => cleanupUsers());
const sessions = (id: string) => Number(sql(`select count(*) from auth.sessions where user_id = ${lit(id)}`));

test("closing the browser keeps the being signed in; signing out leaves the other device alone", async ({ browser }) => {
  const u = await newUser("stay");
  const one = await browser.newContext(), two = await browser.newContext();
  const p1 = await one.newPage(), p2 = await two.newPage();
  await uiSignIn(p1, u);
  await uiSignIn(p2, u);
  // Closed and opened again.
  const again = await browser.newContext({ storageState: await one.storageState() });
  const p3 = await again.newPage();
  await p3.goto("/auth");
  await p3.waitForURL(/\/feed/);
  await p3.close();
  const before = sessions(u.id);
  await p1.goto("/settings");
  await p1.getByRole("button", { name: /^(Sign|Log) out/ }).first().click();
  await expect.poll(() => sessions(u.id)).toBe(before - 1);
  await p2.reload();
  await p2.goto("/auth");
  await p2.waitForURL(/\/feed/);
  // The sign-in page greets them, and can forget them.
  await p1.goto("/auth");
  await expect(p1.getByRole("button", { name: `Continue as ${u.name}` })).toBeVisible();
  await expect(p1.getByLabel("Email", { exact: true })).toHaveValue(u.email);
  await p1.getByRole("button", { name: `Continue as ${u.name}` }).click();
  await expect(p1.getByLabel("Password", { exact: true })).toBeFocused();
  await p1.getByRole("button", { name: "Use a different account" }).click();
  await p1.reload();
  await expect(p1.getByLabel("Email", { exact: true })).toHaveValue("");
  await expect(p1.getByRole("button", { name: /^Continue as/ })).toHaveCount(0);
});

test("a weak connection at start is not a sign-out", async ({ browser }) => {
  const u = await newUser("weak");
  const ctx = await browser.newContext(), page = await ctx.newPage();
  await uiSignIn(page, u);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("alienbook-auth")!); s.expires_at = 1; localStorage.setItem("alienbook-auth", JSON.stringify(s)); });
  await page.route("**/auth/v1/token**", (r) => r.abort());
  await page.goto("/settings");
  await page.waitForTimeout(4000);
  expect((await ctx.cookies()).some((c) => c.name === "ab_in")).toBe(true);
  await expect(page.getByRole("link", { name: /^(Sign in|Log in|Sign up|Create account)$/ })).toHaveCount(0);
  await page.unroute("**/auth/v1/token**");
  await expect(page.getByText(`@${u.handle}`).first()).toBeVisible({ timeout: 40_000 });
});

test("setup carries on where it was left, and is never asked twice", async ({ browser }) => {
  const u = await newUser("setup", { onboarded: false });
  const ctx = await browser.newContext(), page = await ctx.newPage();
  await page.goto("/auth");
  await page.getByLabel("Email", { exact: true }).fill(u.email);
  await page.getByLabel("Password", { exact: true }).fill(u.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/onboarding/);
  await page.getByRole("button", { name: "Set up my account" }).click();
  await expect(page.getByLabel("Username")).toHaveValue(u.handle); // a username they already have is kept
  await page.getByLabel("Name", { exact: true }).fill(`Kept ${stamp}`);
  await expect(page.getByText(/ is free$/)).toBeVisible();
  const handle = await page.getByLabel("Username").inputValue();
  await page.reload();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(`Kept ${stamp}`);
  await expect(page.getByLabel("Username")).toHaveValue(handle);
  const birth = page.getByLabel("Date of birth");
  if (await birth.count()) await birth.fill("1990-05-17");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("button", { name: "Skip for now" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("heading", { name: "Find your people" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Find your people" })).toBeVisible();
  await page.getByRole("button", { name: "Enter Alienbook" }).click();
  await page.waitForURL(/\/feed/);
  await page.goto("/onboarding");
  await page.waitForURL(/\/feed/);
  expect(sql(`select display_name || '|' || handle from profiles where id = ${lit(u.id)}`)).toBe(`Kept ${stamp}|${handle}`);
});
