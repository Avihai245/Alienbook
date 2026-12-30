// Setting up a profile: with no typing at all, and looking around first. LOCAL STACK ONLY, self-cleaning.
import { test, expect } from "@playwright/test";
import { cleanupUsers, lit, newUser, noHorizontalScroll, sql, type QaUser } from "./qa-helpers";

test.afterAll(() => cleanupUsers());
const fresh = async (prefix: string): Promise<QaUser> => {
  const u = await newUser(prefix, { onboarded: false });
  sql(`update profiles set display_name = handle where id = ${lit(u.id)}`); // as after a real sign-up: nobody chose a name
  sql(`update auth.users set raw_user_meta_data = raw_user_meta_data || '{"age_confirmed_at":"2026-01-01"}' where id = ${lit(u.id)}`);
  return u;
};
const enter = async (page: import("@playwright/test").Page, u: QaUser) => {
  await page.goto("/auth");
  await page.getByLabel("Email").fill(u.email);
  await page.getByLabel("Password", { exact: true }).fill(u.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome to Alienbook" })).toBeVisible({ timeout: 60_000 });
};

test("@mobile set up without typing: press an idea, get a free username, Ali answers", async ({ page }) => {
  const u = await fresh("sa");
  await enter(page, u);
  await noHorizontalScroll(page);
  await page.getByRole("button", { name: "Do I need my real name?" }).click();
  await expect(page.getByText("No. Most people pick a name")).toBeVisible();
  await page.getByRole("button", { name: "Set up my account" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(""); // the account's own placeholder is not offered as a name
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Choose a name first" })).toBeVisible();
  const idea = page.getByRole("group", { name: "Name ideas" }).getByRole("button").first();
  const name = (await idea.innerText()).trim();
  await idea.click();
  await expect(page.getByText(/^@\w+ is free$/)).toBeVisible();
  await noHorizontalScroll(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("heading", { name: "Find your people" })).toBeVisible();
  await noHorizontalScroll(page);
  await page.getByRole("button", { name: "Enter Alienbook" }).click();
  await page.waitForURL(/\/feed/);
  const [done, dn, h] = sql(`select onboarding_complete::text || '|' || display_name || '|' || handle from profiles where id = ${lit(u.id)}`).split("|");
  expect([done, dn]).toEqual(["true", name]);
  expect(h.startsWith(name.toLowerCase().replace(/ /g, "").slice(0, 16))).toBe(true);
});

test("@mobile look around first: reading is open, joining in asks for a name, and setup returns to the same page", async ({ page }) => {
  const u = await fresh("sb");
  await enter(page, u);
  await page.getByRole("button", { name: "Look around first" }).click();
  await page.waitForURL(/\/feed/);
  const bar = page.getByRole("complementary", { name: "Finish your profile" });
  await expect(bar).toBeVisible();
  await noHorizontalScroll(page);
  await page.goto("/explore"); // remembered after a reload
  await expect(bar).toBeVisible();
  await expect(page).toHaveURL(/\/explore/);
  await page.getByRole("button", { name: "Follow", exact: true }).first().click(); // stopped in the browser client, on any screen
  const ask = page.getByRole("dialog", { name: "Choose your name first" });
  await expect(ask).toBeVisible();
  await ask.getByRole("link", { name: "Choose my name" }).click();
  await expect(page.getByRole("heading", { name: "What should we call you?" })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("דנה"); // no Latin letters: a username is asked for, not invented
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "letters from A to Z" })).toBeVisible();
  await page.getByLabel("Username").fill("ali");
  await expect(page.getByText("That one is kept for Alienbook")).toBeVisible();
  await page.getByLabel("Username").fill(u.handle + "x");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Skip for now" }).click();
  await page.getByRole("button", { name: "Enter Alienbook" }).click();
  await page.waitForURL(/\/explore/);
  await expect(bar).toHaveCount(0);
});

test("@mobile hands-free: connect first, then the setup screens keep clear of the strip", async ({ page }) => {
  const u = await fresh("sc");
  await enter(page, u);
  await page.getByRole("button", { name: "I use a brain interface, eye gaze or a switch" }).click();
  await expect(page.getByRole("heading", { name: "Bring your cursor here" })).toBeVisible();
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByRole("heading", { name: "Welcome to Alienbook" })).toBeVisible();
  await page.evaluate(() => document.documentElement.setAttribute("data-neuro", "")); // the room the strip takes, without its timing
  for (const next of ["Set up my account", null]) {
    if (next) await page.getByRole("button", { name: next }).click();
    await noHorizontalScroll(page);
    const free = await page.evaluate(() => { const rail = parseFloat(getComputedStyle(document.body).paddingRight); return rail > 0 && [...document.querySelectorAll("main button, main input")].every((e) => { const b = e.getBoundingClientRect(); return !b.width || (b.right <= innerWidth - rail + 1 && b.height >= 44); }); });
    expect(free).toBe(true);
  }
});
