// Admin ↔ user transitions (LOCAL STACK ONLY — self-cleaning throwaway beings).
// A moderator with a real TOTP factor moves between the app and the staff console on desktop and on a phone,
// acts in the console and sees the effect in the app as a user, loses access the moment the role is removed,
// and a normal being never sees or reaches the console.
import { test, expect, type Browser, type Page } from "@playwright/test";
import { createHmac } from "node:crypto";
import { API, ANON } from "./helpers";
import { cleanupUsers, lit, newUser, post as createPost, rpc, sql, stamp, uiSignIn, type QaUser } from "./qa-helpers";

// Mirrors NAV in src/features/admin/AdminShell.tsx (label → href → permission key).
const NAV: { href: string; label: string; perm: string }[] = [
  { href: "/admin", label: "Overview", perm: "dashboard" },
  { href: "/admin/users", label: "Users", perm: "users" },
  { href: "/admin/restrictions", label: "Restrictions", perm: "restrictions" },
  { href: "/admin/reports", label: "Reports & appeals", perm: "reports" },
  { href: "/admin/content", label: "Content", perm: "content" },
  { href: "/admin/communities", label: "Communities", perm: "communities" },
  { href: "/admin/support", label: "Support desk", perm: "support" },
  { href: "/admin/ads", label: "Advertisers & campaigns", perm: "ads" },
  { href: "/admin/revenue", label: "Revenue", perm: "revenue" },
  { href: "/admin/growth", label: "Growth & engagement", perm: "growth" },
  { href: "/admin/ranking", label: "Exposure model", perm: "ranking" },
  { href: "/admin/health", label: "Health", perm: "health" },
  { href: "/admin/automation", label: "Demo & automation", perm: "automation" },
  { href: "/admin/settings", label: "Settings", perm: "settings" },
  { href: "/admin/staff", label: "Staff", perm: "staff" },
  { href: "/admin/audit", label: "Audit log", perm: "audit" },
];

function totp(secret: string, at = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const h = createHmac("sha1", key).update(counter).digest(); const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
async function auth<T>(jwt: string, path: string, body: unknown): Promise<T> {
  const r = await fetch(`${API}/auth/v1/${path}`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json(); if (!r.ok) throw new Error(`${path} failed: ${JSON.stringify(j)}`); return j as T;
}
async function go(page: Page, url: string) {
  for (let i = 0; ; i++) {
    try { return await page.goto(url, { waitUntil: "domcontentloaded", timeout: 180_000 }); } catch (e) {
      if (i >= 2 || !/ERR_CONNECTION_(RESET|REFUSED)|ERR_EMPTY_RESPONSE|ECONNRESET/.test(String(e))) throw e;
      await page.waitForTimeout(5_000);
    }
  }
}
const jwtIn = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("alienbook-auth") ?? "{}").access_token as string);

let mod: QaUser; let author: QaUser; let viewer: QaUser;
let secret = ""; const usedCodes = new Set<string>();
let postId = ""; const POST_TEXT = `admin-user transition post ${stamp}`;

async function freshCode(page: Page) {
  for (;;) {
    const c = totp(secret);
    if (!usedCodes.has(c) && 30_000 - (Date.now() % 30_000) > 4_000) { usedCodes.add(c); return c; }
    await page.waitForTimeout(1_000);
  }
}
async function open(browser: Browser, u: QaUser, width = 1440) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, ...(width < 600 ? { isMobile: true, hasTouch: true } : {}) });
  const page = await ctx.newPage();
  try { await uiSignIn(page, u); } catch { await uiSignIn(page, u); }   // a click before hydration on a busy dev server is lost
  return { ctx, page };
}
/** Opens the console from the app's own navigation and answers the MFA step. */
async function enterConsole(page: Page, mobile: boolean) {
  if (mobile) {
    const menu = page.getByRole("complementary", { name: "Menu" });
    // a tap before hydration on a busy dev server is lost: tap until the drawer is open
    await expect(async () => {
      if (!(await menu.isVisible())) await page.getByRole("button", { name: /Open menu/ }).click({ timeout: 5_000 });
      await expect(menu.getByRole("link", { name: "Admin", exact: true })).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 120_000 });
    await menu.getByRole("link", { name: "Admin", exact: true }).click();
  } else {
    const rail = page.getByRole("navigation", { name: "Primary" });
    await expect(rail.getByRole("link", { name: "Admin", exact: true })).toBeVisible({ timeout: 60_000 });
    await rail.getByRole("link", { name: "Admin", exact: true }).click();
  }
  await page.waitForURL(/\/admin$/, { timeout: 120_000 });
  const verify = page.getByRole("heading", { name: "Verify it's you" });
  const shell = page.getByText("MFA verified");
  await expect(verify.or(shell).first()).toBeVisible({ timeout: 120_000 });
  if (await verify.isVisible()) {
    await page.locator("#mfa-code").fill(await freshCode(page));
    await page.getByRole("button", { name: "Verify", exact: true }).click();
  }
  await expect(shell).toBeVisible({ timeout: 120_000 });
}

test.beforeAll(async () => {
  mod = await newUser("aum"); author = await newUser("aua"); viewer = await newUser("auv");
  // the moderator enrols an authenticator the way Settings → Security does, then is granted the role
  const f = await auth<{ id: string; totp: { secret: string } }>(mod.jwt, "factors", { factor_type: "totp", friendly_name: `e2e-au-${stamp}` });
  secret = f.totp.secret;
  const ch = await auth<{ id: string }>(mod.jwt, `factors/${f.id}/challenge`, {});
  const c = totp(secret); usedCodes.add(c);
  await auth(mod.jwt, `factors/${f.id}/verify`, { challenge_id: ch.id, code: c });
  sql(`insert into public.user_roles (user_id, role) values (${lit(mod.id)}, 'moderator')`);
  postId = await createPost(author, POST_TEXT);
});
test.afterAll(() => cleanupUsers());

for (const width of [1440, 390]) {
  test(`moderator at ${width}px: app → Admin (MFA) → every allowed section, no access to the rest → back to the app and forward again`, async ({ browser }) => {
    test.setTimeout(600_000);
    const mobile = width < 600;
    const { ctx, page } = await open(browser, mod, width);
    await go(page, "/feed");
    await enterConsole(page, mobile);
    const perms = (await rpc<{ permissions: Record<string, boolean>; roles: string[]; aal: string }>(await jwtIn(page), "admin_session")).body;
    expect(perms.roles).toContain("moderator");
    expect(perms.aal).toBe("aal2");
    const allowed = NAV.filter((n) => perms.permissions[n.perm]);
    const denied = NAV.filter((n) => !perms.permissions[n.perm]);
    expect(allowed.length).toBeGreaterThan(2);
    expect(denied.length).toBeGreaterThan(0);                                  // a moderator is not a super admin

    // every allowed section is reachable from the console navigation and renders without an error
    for (const n of allowed) {
      if (n.href !== "/admin") {
        await go(page, "/admin");                                               // console home, then navigate by clicking
        await expect(page.getByText("MFA verified")).toBeVisible({ timeout: 120_000 });
        // the group's first item is a link in the group row; sub-items appear once the group is open
        // a group with one item for this role is a single tab named after the group, so find the link by its target
        const link = page.locator(`[data-admin-shell] a[href="${n.href}"]`);
        if (!(await link.first().isVisible().catch(() => false))) {
          await go(page, n.href);
        } else {
          await link.first().click();
          await page.waitForURL((u) => u.pathname === n.href, { timeout: 120_000 });
        }
      }
      await expect(page.getByText("MFA verified")).toBeVisible({ timeout: 120_000 });
      await expect(page.getByText("Not available for your role")).toHaveCount(0);
      await expect(page.getByText(/Something went wrong|Couldn.t load/i)).toHaveCount(0);
      await expect(page.locator(`[data-admin-shell] a[href="${n.href}"]`).first()).toBeAttached();   // reachable from the console navigation
    }
    // sections outside the role: not in the navigation; a direct URL explains instead of showing data
    for (const n of denied) {
      await expect(page.locator(`[data-admin-shell] a[href="${n.href}"]`)).toHaveCount(0);
      await go(page, n.href);
      await expect(page.getByText("Not available for your role").or(page.getByText(/doesn.t exist/)).first()).toBeVisible({ timeout: 120_000 });
    }

    // back to the app from the console, as a user
    await go(page, "/admin/content");
    await expect(page.getByText("MFA verified")).toBeVisible({ timeout: 120_000 });
    if (mobile) {
      await page.getByRole("navigation", { name: "Tabs" }).getByRole("link", { name: "Explore", exact: true }).click();     // bottom tab bar
    } else {
      await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Explore", exact: true }).click();
    }
    await page.waitForURL(/\/explore/, { timeout: 120_000 });
    await expect(page.locator("[data-admin-shell]")).toHaveCount(0);
    // on to the moderator's own profile by clicking the app navigation, then back, back and forward again
    if (mobile) {
      const menu = page.getByRole("complementary", { name: "Menu" });
      await expect(async () => {
        if (!(await menu.isVisible())) await page.getByRole("button", { name: /Open menu/ }).click({ timeout: 5_000 });
        await expect(menu.getByRole("link", { name: "Profile", exact: true })).toBeVisible({ timeout: 5_000 });
      }).toPass({ timeout: 120_000 });
      await menu.getByRole("link", { name: "Profile", exact: true }).click();
    } else {
      await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Profile", exact: true }).click();
    }
    await page.waitForURL(/\/profile/, { timeout: 120_000 });
    await expect(page.locator("main").getByText(`@${mod.handle}`).first()).toBeVisible({ timeout: 120_000 });
    await page.goBack(); await page.waitForURL(/\/explore/, { timeout: 120_000 });
    await page.goBack(); await page.waitForURL(/\/admin\/content/, { timeout: 120_000 });
    await expect(page.getByText("MFA verified")).toBeVisible({ timeout: 120_000 });   // the console again, no second MFA prompt
    await page.goForward(); await page.waitForURL(/\/explore/, { timeout: 120_000 });
    await expect(page.locator("[data-admin-shell]")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await ctx.close();
  });
}

test("an action taken in the console is what users see in the app (hide → restore)", async ({ browser }) => {
  test.setTimeout(600_000);
  const M = await open(browser, mod);
  const V = await open(browser, viewer);
  await go(V.page, `/post/${postId}`);
  await expect(V.page.locator("main").getByText(POST_TEXT)).toBeVisible({ timeout: 120_000 });

  await go(M.page, "/feed");
  await enterConsole(M.page, false);
  await go(M.page, `/admin/content?id=${postId}`);
  const drawer = M.page.getByRole("dialog", { name: "Transmission" });
  await expect(drawer.getByText(POST_TEXT).first()).toBeVisible({ timeout: 120_000 });
  await drawer.getByRole("button", { name: "Hide", exact: true }).click();
  const dlg = M.page.getByRole("alertdialog", { name: "Hide this transmission" });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByRole("button", { name: "Hide", exact: true })).toBeDisabled();          // a reason is required
  await dlg.getByRole("textbox").first().fill("E2E: off-topic while under review");
  await dlg.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(M.page.getByText("Hidden", { exact: true }).first()).toBeVisible({ timeout: 60_000 });
  expect(sql(`select moderation_state from transmissions where id = ${lit(postId)}`)).toBe("hidden");
  expect(Number(sql(`select count(*) from admin_audit_log where target_id = ${lit(postId)} and actor_id = ${lit(mod.id)}`))).toBeGreaterThan(0);

  // the viewer (a user) no longer sees it — on the post page and in the author's profile
  await V.page.reload();
  await expect(V.page.getByText("This post is unavailable")).toBeVisible({ timeout: 120_000 });
  await expect(V.page.locator("main").getByText(POST_TEXT)).toHaveCount(0);
  await go(V.page, `/profile/${author.handle}`);
  await expect(V.page.getByText(`@${author.handle}`).first()).toBeVisible({ timeout: 120_000 });
  await V.page.waitForTimeout(1500);
  await expect(V.page.locator("main").getByText(POST_TEXT)).toHaveCount(0);
  // the author is told (notification row)
  expect(Number(sql(`select count(*) from notifications where user_id = ${lit(author.id)} and created_at > now() - interval '10 minutes' and (type ilike '%moderat%' or payload::text ilike ${lit("%" + postId + "%")})`))).toBeGreaterThan(0);

  // restore in the console → visible again in the app
  await go(M.page, `/admin/content?id=${postId}`);
  await expect(drawer.getByText(POST_TEXT).first()).toBeVisible({ timeout: 120_000 });
  await drawer.getByRole("button", { name: "Restore", exact: true }).click();
  const rd = M.page.getByRole("alertdialog", { name: "Restore this transmission" });
  await rd.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(M.page.getByText("Restored", { exact: true }).first()).toBeVisible({ timeout: 60_000 });
  expect(sql(`select moderation_state from transmissions where id = ${lit(postId)}`)).toBe("visible");
  await go(V.page, `/post/${postId}`);
  await expect(V.page.locator("main").getByText(POST_TEXT)).toBeVisible({ timeout: 120_000 });
  await M.ctx.close(); await V.ctx.close();
});

test("removing the staff role takes effect on the next request; a normal being never sees or reaches the console", async ({ browser }) => {
  test.setTimeout(600_000);
  // normal being
  const V = await open(browser, viewer);
  await go(V.page, "/feed");
  await expect(V.page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Home", exact: true })).toBeVisible({ timeout: 120_000 });
  await expect(V.page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Admin", exact: true })).toHaveCount(0);
  expect((await go(V.page, "/admin"))?.status()).toBe(404);
  for (const fn of ["admin_session", "admin_users_list", "admin_overview"]) {
    const r = await rpc(viewer.jwt, fn);
    expect(r.status, fn).toBeGreaterThanOrEqual(400);
  }

  // moderator inside the console, then the role is removed
  const M = await open(browser, mod);
  await go(M.page, "/feed");
  await enterConsole(M.page, false);
  const jwt = await jwtIn(M.page);
  expect((await rpc(jwt, "admin_session")).status).toBe(200);
  sql(`delete from public.user_roles where user_id = ${lit(mod.id)}`);
  try {
    expect((await rpc(jwt, "admin_session")).status).toBeGreaterThanOrEqual(400);                 // the database refuses at once
    expect((await go(M.page, "/admin/content"))?.status()).toBe(404);                            // the gate asks the database on every request
    await go(M.page, "/feed");
    await expect(M.page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Home", exact: true })).toBeVisible({ timeout: 120_000 });
    await expect(M.page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Admin", exact: true })).toHaveCount(0);
  } finally {
    sql(`insert into public.user_roles (user_id, role) values (${lit(mod.id)}, 'moderator') on conflict do nothing`);
  }
  await M.ctx.close(); await V.ctx.close();
});
