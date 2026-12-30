import { expect, type Page } from "@playwright/test";

export const API = process.env.E2E_SUPABASE_URL || "http://127.0.0.1:54321";
export const ANON = process.env.E2E_SUPABASE_ANON_KEY || "";
if (/ubkpgylpykejjeserkev/.test(API)) throw new Error("E2E must not run against production");

export const users = {
  alice: { email: "alice@test.local", password: "Test-pass-alice-123", handle: "alice" },
  bob: { email: "bob@test.local", password: "Test-pass-bob-123", handle: "bob" },
};

export async function signIn(page: Page, u: { email: string; password: string }) {
  await page.goto("/auth");
  await page.getByLabel("Email").fill(u.email);
  await page.getByLabel("Password", { exact: true }).fill(u.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/(feed|onboarding)/, { timeout: 20_000 });
}

export async function token(u: { email: string; password: string }) {
  const r = await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify(u) });
  return ((await r.json()) as { access_token: string }).access_token;
}

export async function rest(path: string, init: RequestInit & { jwt?: string } = {}) {
  const { jwt, ...rest } = init;
  return fetch(`${API}/rest/v1/${path}`, { ...rest, headers: { apikey: ANON, Authorization: `Bearer ${jwt ?? ANON}`, "Content-Type": "application/json", ...(rest.headers ?? {}) } });
}

export function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon|fonts\.g/.test(m.text())) errors.push(m.text()); });
  return errors;
}

export async function expectNoHorizontalScroll(page: Page) {
  // Against the size we asked for: on a phone the browser widens window.innerWidth to fit whatever sticks out.
  const width = page.viewportSize()!.width;
  const overflow = await page.evaluate((w) => Math.max(document.documentElement.scrollWidth, window.innerWidth) - w, width);
  expect(overflow).toBeLessThanOrEqual(1);
}
