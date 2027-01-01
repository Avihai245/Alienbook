import { expect, test, type Page } from "@playwright/test";
import { answerOf, signalOf, today } from "@/features/signal/signal";
import { collectErrors, expectNoHorizontalScroll, rest, signIn, token, users } from "./helpers";

// The Daily Signal. Needs the local stack with alice and bob, alice following bob, and nobody having played today.
const day = today(), right = answerOf(day).map((e) => e.text), shown = signalOf(day).map((e) => e.text);
const tap = async (page: Page, texts: string[]) => { for (const t of texts) await page.getByRole("button", { name: t, exact: true }).click(); await page.getByRole("button", { name: "Check the order" }).click(); };

test("a guest plays, keeps the place after a reload, and is asked to join @mobile", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/signal");
  await expect(page.getByRole("button", { name: "Check the order" })).toBeDisabled();
  await tap(page, [right[1], right[0], right[2], right[3], right[4]]);
  await expect(page.getByRole("heading", { name: "3 of 5 in place" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "3 of 5 in place" })).toBeVisible();
  await tap(page, [right[0], right[1]]);
  await expect(page.getByRole("heading", { name: "Solved in two" })).toBeVisible();
  await expect(page.getByText("1 day in a row")).toBeVisible();
  await expect(page.getByRole("link", { name: "Join free" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.goto("/feed");
  await expect(page.getByText("Which came first?")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a tapped event can be taken back, and three wrong tries end the day", async ({ page }) => {
  await page.goto("/signal");
  await page.getByRole("button", { name: shown[0], exact: true }).click();
  await page.getByRole("button", { name: `${shown[0]}, place 1` }).click();
  await expect(page.getByRole("button", { name: shown[0], exact: true })).toBeVisible();
  const wrong = [right[1], right[2], right[3], right[4], right[0]];
  for (let i = 0; i < 3; i++) await tap(page, wrong);
  await expect(page.getByRole("heading", { name: "Not this time" })).toBeVisible();
});

test("a member's result is saved and the people they follow are listed", async ({ page }) => {
  const errors = collectErrors(page);
  const bob = await token(users.bob);
  const r = await rest("rpc/save_signal", { method: "POST", jwt: bob, body: JSON.stringify({ _day: new Date().toISOString().slice(0, 10), _rows: "00111,11111" }) });
  expect(r.status).toBe(200);
  await signIn(page, users.alice);
  await page.goto("/feed");
  await page.getByRole("link", { name: /The Daily Signal No/ }).click();
  await tap(page, right);
  await expect(page.getByRole("heading", { name: "First try!" })).toBeVisible();
  await expect(page.getByRole("link", { name: /2 of 3/ })).toBeVisible();
  await page.evaluate(() => localStorage.removeItem("ab_signal"));   // another device
  await page.reload();
  await expect(page.getByRole("heading", { name: "First try!" })).toBeVisible();
  await page.getByRole("button", { name: "Post it here" }).click();
  await expect(page.getByRole("dialog").getByRole("textbox").first()).toContainText("Daily Signal No.");
  await page.goto("/settings/notifications");
  await expect(page.getByText("On this phone or computer")).toBeVisible();
  expect(errors).toEqual([]);
});
