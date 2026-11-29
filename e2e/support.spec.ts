// Support desk, end to end with three beings: a requester, a support agent (throwaway being with the
// `support` role and a real TOTP factor) and a bystander. LOCAL STACK ONLY — self-cleaning.
//   E2E_SUPABASE_URL=… E2E_SUPABASE_ANON_KEY=… npx playwright test e2e/support.spec.ts --project=desktop --trace off
// Screenshots (1440 and 390) go to $SUPPORT_SHOTS (default test-results/support).
import { createHmac } from "node:crypto";
import { mkdirSync } from "node:fs";
import { test, expect, type Browser, type Page } from "@playwright/test";
import { API, ANON, collectErrors } from "./helpers";
import { cleanupUsers, lit, newUser, noHorizontalScroll, sql, stamp, uiSignIn, type QaUser } from "./qa-helpers";

test.describe.configure({ timeout: 900_000 });   // three signed-in contexts against a dev server that compiles on first hit
const SHOTS = process.env.SUPPORT_SHOTS || "test-results/support";
mkdirSync(SHOTS, { recursive: true });

// RFC 6238 (SHA-1, 6 digits, 30 s) — the same code an authenticator app would show.
function totp(secret: string, at = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const h = createHmac("sha1", key).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
async function auth<T>(jwt: string, path: string, body: unknown): Promise<T> {
  const r = await fetch(`${API}/auth/v1/${path}`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path} failed: ${JSON.stringify(j)}`);
  return j as T;
}

let requester: QaUser; let agent: QaUser; let bystander: QaUser;
let secret = ""; let usedCode = "";

test.beforeAll(async () => {
  requester = await newUser("sr");
  agent = await newUser("sa");
  bystander = await newUser("sb");
  // The agent enrols an authenticator the way Settings → Security does, then is granted the role
  // (authenticators verified at grant time are approved by the user_roles trigger).
  const f = await auth<{ id: string; totp: { secret: string } }>(agent.jwt, "factors", { factor_type: "totp", friendly_name: `e2e-${stamp}` });
  secret = f.totp.secret;
  const ch = await auth<{ id: string }>(agent.jwt, `factors/${f.id}/challenge`, {});
  usedCode = totp(secret);
  await auth(agent.jwt, `factors/${f.id}/verify`, { challenge_id: ch.id, code: usedCode });
  sql(`insert into public.user_roles (user_id, role) values (${lit(agent.id)}, 'support')`);
});
test.afterAll(() => cleanupUsers());

async function open(browser: Browser, u: QaUser, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  await uiSignIn(page, u);
  return { ctx, page };
}
async function shot(page: Page, name: string) {
  // Let a resize settle, then insist: a real overflow keeps failing and names the widest offenders.
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { timeout: 5_000 }).toBeLessThanOrEqual(1).catch(async () => {
    console.warn("overflow on", page.url(), await page.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map((e) => `${e.tagName}.${String(e.className).slice(0, 80)}`)));
  });
  await noHorizontalScroll(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}
/** A fresh code: never the one already spent, and not one about to expire. */
async function freshCode(page: Page) {
  for (;;) {
    const c = totp(secret);
    if (c !== usedCode && 30_000 - (Date.now() % 30_000) > 4_000) { usedCode = c; return c; }
    await page.waitForTimeout(1_000);
  }
}
async function passMfa(page: Page) {
  await expect(page.getByRole("heading", { name: "Verify it's you" })).toBeVisible({ timeout: 60_000 });
  await page.locator("#mfa-code").fill(await freshCode(page));
  await page.getByRole("button", { name: "Verify", exact: true }).click();
}

test("support: request → assign, internal note, reply → requester answers → resolve → rate and close", async ({ browser }) => {
  const subject = `Feed stays empty ${stamp}`;
  const note = `INTERNAL-${stamp} looks like the cache issue`;
  const reply = `Thanks for writing in ${stamp} — which browser do you use?`;
  const answer = `Firefox on Linux ${stamp}`;

  // ── requester opens a request (topic and page prefilled from the link) ──
  const u = await open(browser, requester);
  const errors = collectErrors(u.page);
  await u.page.goto("/support?topic=bug&from=/feed");
  await expect(u.page.getByLabel("Topic", { exact: true })).toHaveValue("bug", { timeout: 60_000 });
  await expect(u.page.getByText("Page: /feed")).toBeVisible();
  await expect(u.page.getByText(/email updates are not available yet/)).toBeVisible();
  await u.page.getByLabel("Subject", { exact: true }).fill(subject);
  await u.page.getByLabel("What happened?").fill("After signing in, my feed shows nothing.\n<b>Not bold</b> — plain text only.");
  await shot(u.page, "01-user-support-home-1440");
  await u.page.getByRole("button", { name: "Send request" }).click();
  await u.page.waitForURL(/\/support\/tickets\/[0-9a-f-]{36}$/, { timeout: 60_000 });
  const ticketId = u.page.url().split("/").pop() as string;
  await expect(u.page.getByRole("heading", { name: subject })).toBeVisible({ timeout: 60_000 });
  await expect(u.page.getByText("Waiting for support", { exact: true })).toBeVisible();
  await expect(u.page.getByText("<b>Not bold</b> — plain text only.")).toBeVisible();   // rendered as text, not HTML

  // ── a bystander cannot open it ──
  const b = await open(browser, bystander);
  await b.page.goto(`/support/tickets/${ticketId}`);
  await expect(b.page.getByText("Request not found")).toBeVisible({ timeout: 60_000 });
  await expect(b.page.getByText(subject)).toHaveCount(0);
  await b.page.goto(`/admin/support/${ticketId}`);
  await expect(b.page.getByText("This page doesn't exist")).toBeVisible({ timeout: 60_000 });
  await b.ctx.close();

  // ── agent: MFA gate, queue, assign, internal note, reply ──
  const a = await open(browser, agent);
  // /admin/* answers 404 until the staff pass cookie exists (written client-side once the profile with roles has loaded).
  await expect.poll(async () => (await a.ctx.cookies(new URL("/admin", a.page.url()).href)).some((c) => c.name === "ab_staff"), { timeout: 60_000 }).toBe(true);
  await a.page.goto("/admin/support");
  await passMfa(a.page);
  const row = a.page.getByRole("link", { name: new RegExp(subject) });
  await expect(row).toBeVisible({ timeout: 60_000 });
  await expect(a.page.getByText("Median first response")).toBeVisible();
  await shot(a.page, "02-agent-queue-1440");
  await a.page.getByLabel("Search requests by subject, #number or @handle").fill(`@${requester.handle}`);
  await a.page.keyboard.press("Enter");
  await expect(row).toBeVisible({ timeout: 30_000 });
  await row.click();
  await a.page.waitForURL(new RegExp(`/admin/support/${ticketId}$`), { timeout: 60_000 });
  await expect(a.page.getByRole("heading", { name: new RegExp(subject) })).toBeVisible({ timeout: 60_000 });
  await expect(a.page.getByText(requester.email)).toHaveCount(0);                        // no email on the requester card
  await a.page.getByRole("button", { name: "Assign to me" }).click();
  await expect(a.page.getByText(new RegExp(`assigned this to @${agent.handle}`))).toBeVisible({ timeout: 30_000 });
  await a.page.getByRole("tab", { name: /Internal note/ }).click();
  await a.page.getByLabel("Internal note (staff only)").fill(note);
  await a.page.getByRole("button", { name: "Add note" }).click();
  await expect(a.page.getByRole("article").filter({ hasText: note })).toContainText("Internal note — staff only", { timeout: 30_000 });
  await a.page.getByRole("tab", { name: "Reply to requester" }).click();
  await a.page.getByLabel("Reply to the requester").fill(reply);
  await a.page.getByRole("button", { name: "Send reply" }).click();
  await expect(a.page.getByRole("article").filter({ hasText: reply })).toContainText("Support reply", { timeout: 30_000 });
  await expect(a.page.getByRole("banner").or(a.page.locator("header")).getByText("Waiting on requester").first()).toBeVisible();
  await shot(a.page, "03-agent-ticket-1440");

  // ── requester: notification, sees the reply but never the note, answers ──
  await u.page.goto("/notifications");
  await expect(u.page.getByText(new RegExp(`replied to your request .${subject}`)).first()).toBeVisible({ timeout: 60_000 });
  await u.page.goto(`/support/tickets/${ticketId}`);
  await expect(u.page.getByText(reply)).toBeVisible({ timeout: 60_000 });
  await expect(u.page.getByText("Waiting for you", { exact: true })).toBeVisible();
  await expect(u.page.getByText(new RegExp(`INTERNAL-${stamp}`))).toHaveCount(0);
  await expect(u.page.getByText(new RegExp(agent.handle))).toHaveCount(0);               // staff identity is not shown
  await u.page.getByLabel("Your reply").fill(answer);
  await u.page.getByRole("button", { name: "Send reply" }).click();
  await expect(u.page.getByText(answer)).toBeVisible({ timeout: 30_000 });
  await expect(u.page.getByText("Waiting for support", { exact: true })).toBeVisible();
  await shot(u.page, "04-user-thread-1440");

  // ── agent resolves with a reply ──
  await a.page.reload();
  await expect(a.page.getByText(answer)).toBeVisible({ timeout: 60_000 });
  await a.page.getByLabel("Reply to the requester").fill(`Fixed ${stamp} — please reload.`);
  await a.page.getByLabel("After sending").selectOption("resolved");
  await a.page.getByRole("button", { name: "Send reply" }).click();
  await expect(a.page.getByText(/changed status: waiting on us → resolved/)).toBeVisible({ timeout: 30_000 });

  // ── requester rates and closes ──
  await u.page.reload();
  await expect(u.page.getByText("Resolved", { exact: true })).toBeVisible({ timeout: 60_000 });
  await u.page.getByRole("radio", { name: /^5 of 5/ }).click();
  await u.page.getByLabel(/Anything to add/).fill("Quick and clear");
  await u.page.getByRole("button", { name: "Send rating" }).click();
  await expect(u.page.getByRole("heading", { name: "Your rating" })).toBeVisible({ timeout: 30_000 });
  await u.page.getByRole("button", { name: "Close request" }).click();
  await u.page.getByRole("alertdialog").getByRole("button", { name: "Close request" }).click();
  await expect(u.page.getByText("Closed", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(u.page.getByText("You closed this request")).toBeVisible();
  await shot(u.page, "05-user-closed-1440");

  // ── database: what was recorded ──
  expect(sql(`select status || '|' || satisfaction || '|' || (first_response_at is not null) || '|' || (assignee_id = ${lit(agent.id)}) from public.support_tickets where id = ${lit(ticketId)}`)).toBe("closed|5|true|true");
  expect(Number(sql(`select count(distinct action) from public.admin_audit_log where actor_id = ${lit(agent.id)} and target_id = ${lit(ticketId)} and action in ('support_ticket_view','support_assign','support_note','support_reply')`))).toBe(4);
  expect(Number(sql(`select count(*) from public.admin_audit_log where target_id = ${lit(ticketId)} and details::text like ${lit(`%INTERNAL-${stamp}%`)}`))).toBe(0);

  // ── 390 px: both sides, no horizontal scroll ──
  const m = { width: 390, height: 844 };
  await u.page.setViewportSize(m);
  await u.page.reload();
  await expect(u.page.getByText("You closed this request")).toBeVisible({ timeout: 60_000 });
  await shot(u.page, "06-user-thread-390");
  await u.page.goto("/support/tickets");
  await expect(u.page.getByRole("link", { name: new RegExp(subject) })).toBeVisible({ timeout: 60_000 });
  await shot(u.page, "07-user-requests-390");
  await u.page.goto("/support");
  await expect(u.page.getByLabel("Topic", { exact: true })).toBeVisible({ timeout: 60_000 });
  await shot(u.page, "08-user-support-home-390");
  await a.page.setViewportSize(m);
  await a.page.reload();
  await expect(a.page.getByText(/rated this 5\/5/)).toBeVisible({ timeout: 60_000 });
  await shot(a.page, "09-agent-ticket-390");
  await a.page.goto("/admin/support");
  await expect(a.page.getByRole("heading", { name: "Queue" })).toBeVisible({ timeout: 60_000 });
  await a.page.getByRole("radio", { name: /^All/ }).click();
  await expect(a.page.getByRole("link", { name: new RegExp(subject) })).toBeVisible({ timeout: 30_000 });
  await shot(a.page, "10-agent-queue-390");

  expect(errors, "console errors on the requester side").toEqual([]);
  await u.ctx.close(); await a.ctx.close();
});

test("support: signed-out visitors get help topics and a sign-in prompt", async ({ page }) => {
  await page.goto("/support?topic=ads");
  await expect(page.getByRole("heading", { name: "Help topics" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Sign in to send a request to the support team and follow the answer.")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Send request" })).toHaveCount(0);
  await page.getByText("Can support read my direct messages?").click();
  await expect(page.getByText(/end-to-end encrypted and staff cannot read them/)).toBeVisible();
  await shot(page, "11-signed-out-1440");
});
