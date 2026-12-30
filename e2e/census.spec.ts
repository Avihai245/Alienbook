// The Truth Census: a guest's answers wait in the browser, join the account when they choose, and can be deleted.
// LOCAL STACK ONLY (see qa-helpers).
import { test, expect } from "@playwright/test";
import { collectErrors, expectNoHorizontalScroll, signIn } from "./helpers";
import { cleanupUsers, lit, newUser, sql } from "./qa-helpers";

test.afterAll(() => cleanupUsers());

test("answer as a guest, sign in, add the answers, delete them @mobile", async ({ page }, info) => {
  const u = await newUser(`cen${info.project.name[0]}`);
  const errors = collectErrors(page);
  await page.goto("/census");
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(page.getByText("78% said the US government knows more")).toBeVisible();
  await expect(page.getByText("This opens once 20 members have answered")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("answer.png") });
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "Do aliens exist?" })).toBeFocused();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Do aliens exist?" })).toBeVisible();
  expect(sql(`select count(*) from census_answers where user_id = ${lit(u.id)}`)).toBe("0");

  await signIn(page, u);
  await page.goto("/census");
  await page.getByRole("button", { name: "Add my answers" }).click();
  await expect(page.getByText("Your answers were added")).toBeVisible();
  expect(sql(`select question_id || ':' || choice from census_answers where user_id = ${lit(u.id)}`)).toBe("secrecy:yes");

  for (let i = 1; i < 9; i++) await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Hybrid", exact: true }).click();
  await expect(page.getByText("We found no reliable public poll")).toBeVisible();
  await page.getByRole("button", { name: "See your census" }).click();
  await expect(page.getByRole("heading", { name: "Your answers" })).toBeVisible();
  await expect(page.getByText("2 answered")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("summary.png"), fullPage: true });

  await page.getByRole("button", { name: "Delete my answers" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("0 answered")).toBeVisible();
  expect(sql(`select count(*) from census_answers where user_id = ${lit(u.id)}`)).toBe("0");
  expect(errors).toEqual([]);
});

test("the page still works when the results can't be loaded", async ({ page }) => {
  await page.route("**/rpc/census_results", (r) => r.fulfill({ status: 404, contentType: "application/json", body: '{"code":"PGRST202","message":"not found"}' }));
  await page.goto("/census");
  await page.getByRole("button", { name: "No", exact: true }).click();
  await expect(page.getByText("Member results aren't available right now")).toBeVisible();
  await expect(page.getByText("78% said the US government knows more")).toBeVisible();
});
