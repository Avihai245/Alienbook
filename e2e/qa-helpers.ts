// Helpers for the QA scenario suite (e2e/scenarios.spec.ts). LOCAL STACK ONLY.
import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";
import { API, ANON } from "./helpers";

if (!/127\.0\.0\.1|localhost/.test(API)) throw new Error("QA scenarios write directly to Postgres and must only run against the local stack");

export const stamp = Date.now().toString(36).slice(-6);

/** Run SQL as postgres on the local stack (simulates the daily automation / verifies server state). */
export function sql(query: string): string {
  return execFileSync("psql", ["-h", "127.0.0.1", "-p", process.env.E2E_PG_PORT || "54322", "-U", "postgres", "-d", "postgres", "-Atq", "-v", "ON_ERROR_STOP=1", "-c", query], {
    env: { ...process.env, PGPASSWORD: process.env.PGPASSWORD || "postgres" },
    encoding: "utf8",
  }).trim();
}
export const lit = (s: string) => "'" + s.replace(/'/g, "''") + "'";

export type QaUser = { email: string; password: string; handle: string; name: string; id: string; jwt: string };
const created: string[] = [];

/** Sign up a fresh being through GoTrue (autoconfirm on the local stack) and mark it as a test account. */
export async function newUser(prefix: string, opts: { onboarded?: boolean } = {}): Promise<QaUser> {
  const handle = `qa${prefix}${stamp}`.slice(0, 20).toLowerCase();
  const u = { email: `${handle}@test.local`, password: `Qa-pass-${stamp}-1`, handle, name: `QA ${prefix} ${stamp}` };
  const r = await fetch(`${API}/auth/v1/signup`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: u.email, password: u.password, data: { handle, display_name: u.name } }) });
  const j = (await r.json()) as { access_token?: string; user?: { id: string }; msg?: string };
  if (!j.access_token || !j.user) throw new Error("signup failed: " + JSON.stringify(j));
  created.push(j.user.id);
  sql(`update profiles set is_test = true${opts.onboarded === false ? "" : ", onboarding_complete = true"} where id = ${lit(j.user.id)}`);
  return { ...u, id: j.user.id, jwt: j.access_token };
}

export function cleanupUsers() {
  if (!created.length) return;
  // One statement per being: deleting several interlinked beings in one statement trips an FK ordering issue (QA-P3).
  for (const id of created.splice(0)) { try { sql(`delete from auth.users where id = ${lit(id)}`); } catch (e) { console.warn("cleanup failed", id, String(e).slice(0, 300)); } }
}

export async function jwtOf(u: { email: string; password: string }) {
  const r = await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: u.email, password: u.password }) });
  return ((await r.json()) as { access_token: string }).access_token;
}

export async function rpc<T = unknown>(jwt: string | null, fn: string, args: Record<string, unknown> = {}): Promise<{ status: number; body: T }> {
  const r = await fetch(`${API}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${jwt ?? ANON}`, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  const text = await r.text();
  let body: unknown = text; try { body = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, body: body as T };
}

export async function restCall(jwt: string | null, path: string, init: RequestInit = {}) {
  const r = await fetch(`${API}/rest/v1/${path}`, { ...init, headers: { apikey: ANON, Authorization: `Bearer ${jwt ?? ANON}`, "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers ?? {}) } });
  const text = await r.text();
  let body: unknown = text; try { body = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, body: body as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

/** Create a transmission through PostgREST as the given being (same path the composer uses). */
export async function post(u: QaUser, content: string, extra: Record<string, unknown> = {}): Promise<string> {
  const r = await restCall(u.jwt, "transmissions?select=id", { method: "POST", body: JSON.stringify({ author_id: u.id, content, ...extra }) });
  if (r.status !== 201) throw new Error(`post failed ${r.status} ${JSON.stringify(r.body)}`);
  return r.body[0].id as string;
}

export async function uiSignIn(page: Page, u: { email: string; password: string }) {
  await page.goto("/auth");
  await page.getByLabel("Email").fill(u.email);
  await page.getByLabel("Password", { exact: true }).fill(u.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/(feed|onboarding)/, { timeout: 60_000 });
}

export async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `horizontal overflow on ${page.url()}`).toBeLessThanOrEqual(1);
}

/** A 1x1 PNG for upload tests. */
export const PNG_1PX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
