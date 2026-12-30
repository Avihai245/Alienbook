import { test, expect, type Page } from "@playwright/test";

// Hands-free control, used the way someone with an implant uses it: the cursor moves, and in hold mode nothing is ever
// clicked. Needs no account and no data.
async function to(page: Page, sel: string | ReturnType<Page["locator"]>) {
  const b = await (typeof sel === "string" ? page.locator(sel) : sel).first().boundingBox();
  if (!b) throw new Error("no box");
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
}
const btn = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function setUpByHolding(page: Page, next: string) {
  await page.goto(`/connect?next=${encodeURIComponent(next)}`);
  await expect(page.getByText("Waiting for your cursor")).toBeVisible();
  await to(page, btn(page, "Here"));
  await expect(page.getByText("Your cursor is here")).toBeVisible();
  for (let i = 1; i <= 6; i++) { await expect(page.getByText(`${i} of 6`)).toBeVisible(); await to(page, page.getByTestId("aim")); }
  await expect(page.getByRole("heading", { name: "Set to your cursor" })).toBeVisible();
  await expect(btn(page, "Hold still")).toHaveAttribute("aria-pressed", "true");
  await to(page, btn(page, "Turn on and continue"));
  await expect(page.getByRole("navigation", { name: "Hands-free controls" })).toBeVisible();
}

test("without a single click: set up, scroll, rest, menu, type, go back", async ({ page }) => {
  await setUpByHolding(page, "/legal/terms");
  await expect(page).toHaveURL(/\/legal\/terms/);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();

  await to(page, btn(page, "Scroll down"));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(400);
  await page.mouse.move(400, 450, { steps: 4 });
  const y = await page.evaluate(() => scrollY); await page.waitForTimeout(300);
  expect(await page.evaluate(() => scrollY)).toBe(y);

  // Rest stops every press except Resume.
  await to(page, btn(page, "Rest"));
  await expect(btn(page, "Resume")).toBeVisible();
  await to(page, btn(page, "Menu")); await page.waitForTimeout(1500);
  await expect(page.getByRole("dialog", { name: "Where to?" })).toHaveCount(0);
  await to(page, btn(page, "Resume")); await expect(btn(page, "Rest")).toBeVisible();

  await to(page, btn(page, "Menu"));
  const menu = page.getByRole("dialog", { name: "Where to?" });
  await to(page, menu.getByRole("button", { name: "Sign in or join" }));
  await expect(page).toHaveURL(/\/auth/);

  // The resting cursor pressed nothing on the page that appeared under it.
  await page.waitForTimeout(1500); await expect(page).toHaveURL(/\/auth$/);

  await to(page, page.getByLabel("Email", { exact: true }));
  const keys = page.getByRole("group", { name: "On-screen keyboard" });
  await expect(keys).toBeVisible();
  for (const k of ["a", "@", "b", ".", "c", "o"]) {
    await to(page, keys.getByRole("button", { name: k, exact: true }));
    await expect.poll(async () => (await page.getByLabel("Email", { exact: true }).inputValue()).at(-1)).toBe(k);
  }
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(/^a{1,2}@b{1,2}\.{1,2}c{1,2}o{1,2}$/);
  await page.waitForTimeout(3500);   // resting on a key doubles the letter at most
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(/co{2}$/);
  await to(page, keys.getByRole("button", { name: "Hide" })); await expect(keys).toHaveCount(0);

  await to(page, btn(page, "Back"));
  await expect(page).toHaveURL(/\/legal\/terms/);
});

test("someone who can click gets click mode, and a near miss still counts", async ({ page }) => {
  await page.goto("/connect?next=/legal/terms");
  await btn(page, "Here").click();
  for (let i = 1; i <= 6; i++) { await expect(page.getByText(`${i} of 6`)).toBeVisible(); await page.getByTestId("aim").click(); }
  await expect(btn(page, "Click")).toHaveAttribute("aria-pressed", "true");
  await btn(page, "Turn on and continue").click();
  await expect(page).toHaveURL(/\/legal\/terms/);
  await btn(page, "Menu").click();
  const tile = page.getByRole("dialog").getByRole("button", { name: "Learn", exact: true });
  const b = (await tile.boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y - 5);   // in the gap above the tile
  await expect(page).toHaveURL(/\/learn/);
});

test("skipping changes nothing", async ({ page }) => {
  await page.goto("/connect?next=/about");
  await btn(page, "Skip").click();
  await expect(page).toHaveURL(/\/about/);
  await expect(page.getByRole("navigation", { name: "Hands-free controls" })).toHaveCount(0);
});
