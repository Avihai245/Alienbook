// QA-19: /admin/* must not exist for anyone who is not staff — a real HTTP 404, not a client-side
// "not found" inside a 200 page. LOCAL STACK ONLY (creates a throwaway being).
import { test, expect, type Page } from "@playwright/test";
import { API, ANON } from "./helpers";
import { cleanupUsers, newUser } from "./qa-helpers";

const carol = { email: "carol@test.local", password: "Test-pass-carol-123" };
const PATHS = ["/admin", "/admin/users"];

test.afterAll(() => cleanupUsers());

/** Signs in through GoTrue and hands the session to the app the way supabase-js stores it (no form: robust on a busy machine). */
async function signIn(page: Page, u: { email: string; password: string }) {
  const r = await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify(u) });
  const session = await r.json();
  expect(session.access_token, "sign-in").toBeTruthy();
  await page.goto("/legal/terms", { waitUntil: "domcontentloaded" });
  await page.evaluate((v) => localStorage.setItem("alienbook-auth", v), JSON.stringify(session));
  await page.goto("/feed", { waitUntil: "domcontentloaded" });
}

test("guest gets HTTP 404 for the staff console", async ({ page }) => {
  test.setTimeout(180_000);
  for (const p of PATHS) {
    const r = await page.goto(p);
    expect(r?.status(), p).toBe(404);
    expect(r?.headers()["cache-control"] ?? "", p).toContain("no-store");
    await expect(page.getByText(/This page doesn.t exist/).first()).toBeVisible({ timeout: 60_000 });
  }
  // a forged pass does not help
  await page.context().addCookies([{ name: "ab_staff", value: "aaaaaaaaaaaa.bbbbbbbbbbbb.cccccccccccc", url: "http://localhost:3000/admin" }]);
  expect((await page.goto("/admin"))?.status()).toBe(404);
});

test("signed-in non-staff gets HTTP 404; their own token as a pass is refused", async ({ page }) => {
  test.setTimeout(180_000);
  const u = await newUser("gate");
  await signIn(page, u);
  await expect(page.getByRole("link", { name: "Profile" }).first()).toBeVisible({ timeout: 60_000 });   // signed in, profile loaded
  await page.waitForTimeout(1500);                               // StaffPass has run: no cookie for a non-staff being
  expect((await page.context().cookies("http://localhost:3000/admin")).some((c) => c.name === "ab_staff")).toBe(false);
  for (const p of PATHS) expect((await page.goto(p))?.status(), p).toBe(404);
  await page.context().addCookies([{ name: "ab_staff", value: u.jwt, url: "http://localhost:3000/admin" }]);
  for (const p of PATHS) expect((await page.goto(p))?.status(), `${p} with own token`).toBe(404);
});

test("staff gets 200, and 404 again after signing out", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, carol);
  await expect.poll(async () => (await page.context().cookies("http://localhost:3000/admin")).some((c) => c.name === "ab_staff"), { timeout: 30_000 }).toBe(true);
  const pass = (await page.context().cookies("http://localhost:3000/admin")).find((c) => c.name === "ab_staff")!;
  expect(pass.path).toBe("/admin");
  expect(pass.sameSite).toBe("Strict");
  expect(pass.expires - Date.now() / 1000).toBeLessThanOrEqual(3600);
  expect((await page.context().cookies("http://localhost:3000/feed")).some((c) => c.name === "ab_staff")).toBe(false);   // never sent outside /admin
  for (const p of PATHS) expect((await page.goto(p))?.status(), p).toBe(200);
  await expect(page.getByRole("heading", { name: "Admin", exact: true })).toBeVisible({ timeout: 30_000 });

  // sign out (clears the session in this browser) → the pass is removed and the console is gone
  await page.goto("/feed");
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("alienbook-auth")) localStorage.removeItem(k); });
  await page.reload();
  await expect.poll(async () => (await page.context().cookies("http://localhost:3000/admin")).some((c) => c.name === "ab_staff"), { timeout: 30_000 }).toBe(false);
  for (const p of PATHS) expect((await page.goto(p))?.status(), `${p} after sign-out`).toBe(404);
});
