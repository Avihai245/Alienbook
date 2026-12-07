// Profile & personal area — browser E2E with three throwaway beings (LOCAL STACK ONLY).
// Covers: personal hub links, Insights (own content only), the profile privacy matrix incl. "You're blocked",
// account robustness (flaky start, network error on a profile, re-auth for password/email, other sessions),
// grouped notifications with exact unread counts and preferences, and the web app manifest.
// Run: E2E_SUPABASE_ANON_KEY=… npx playwright test e2e/personal-area.spec.ts --project=desktop --trace off
// Screenshots go to PA_SHOTS (default test-results/personal-area).
import { mkdirSync } from "node:fs";
import { createHmac } from "node:crypto";
import { test, expect as baseExpect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { API, ANON } from "./helpers";
import { newUser, cleanupUsers, sql, lit, rpc, post, noHorizontalScroll, type QaUser } from "./qa-helpers";

// The machine is shared by several agents running `next dev` + browsers: give every wait generous room.
const expect = baseExpect.configure({ timeout: 45_000 });
const SHOTS = process.env.PA_SHOTS || "test-results/personal-area";
mkdirSync(SHOTS, { recursive: true });
test.describe.configure({ mode: "serial" });
test.setTimeout(1_200_000);   // `next dev` on a shared machine compiles every route on first visit

let A: QaUser, B: QaUser, C: QaUser;
let p1 = "", p2 = "";
let ctxA: BrowserContext, ctxB: BrowserContext, ctxC: BrowserContext;
let a: Page, b: Page, c: Page;

// Other workstreams edit files while this runs; `next dev` then paints a build-error overlay over pages that
// are themselves fine. Keep it from swallowing clicks (it stays out of the screenshots too).
async function quietDevOverlay(ctx: BrowserContext) {
  await ctx.addInitScript(() => {
    const add = () => { const st = document.createElement("style"); st.textContent = "nextjs-portal{display:none!important;pointer-events:none!important}"; document.documentElement.appendChild(st); };
    if (document.documentElement) add(); else document.addEventListener("DOMContentLoaded", add);
  });
}
async function session(browser: Browser, u: QaUser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await quietDevOverlay(ctx);
  const page = await ctx.newPage();
  // Sign in through GoTrue and hand the session to the app the way supabase-js stores it. (The UI sign-in form
  // is covered by other suites; here `next dev` full-reloads /auth whenever another agent edits a file, which
  // swallows the submit.) Then wait until the app has hydrated with this being.
  const r = await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: u.email, password: u.password }) });
  const sess = await r.json();
  expect(r.status, JSON.stringify(sess)).toBe(200);
  await page.goto("/legal/terms", { timeout: 180_000 });
  await page.evaluate((v) => localStorage.setItem("alienbook-auth", v), JSON.stringify(sess));
  for (let i = 0; ; i++) {
    await page.goto("/feed", { timeout: 180_000 });
    try { await page.getByRole("button", { name: `Account menu for @${u.handle}` }).waitFor({ timeout: 90_000 }); break; }
    catch (e) { if (i === 2) throw e; }
  }
  return { ctx, page };
}
async function shot(page: Page, name: string, opts: { themes?: boolean } = {}) {
  for (const theme of opts.themes ? ["dark", "light"] : ["dark"]) {
    await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
    for (const [w, h] of [[1440, 900], [390, 844]] as const) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(350);
      await noHorizontalScroll(page);
      await page.screenshot({ path: `${SHOTS}/${name}-${w}${opts.themes ? "-" + theme : ""}.png`, fullPage: false });
    }
  }
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  await page.setViewportSize({ width: 1440, height: 900 });
}
/** RFC 6238 TOTP (SHA-1, 30 s, 6 digits) for a base32 secret — what an authenticator app shows. */
function totp(secret: string, at = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const h = createHmac("sha1", key).update(msg).digest();
  const o = h[h.length - 1] & 0xf;
  return (((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000) + "").padStart(6, "0");
}
/**
 * Navigate as a signed-in being and wait until the app has hydrated (the account chip is there). While other
 * agents edit files, `next dev` sometimes serves a page whose client bundle never loads — server HTML only,
 * which looks signed out. That is the dev server, not the app: reload (at most twice) instead of failing.
 * Needs a viewport ≥ 768 px (the chip lives in the rail).
 */
async function open(page: Page, url: string) {
  const u = page === a ? A : page === b ? B : C;
  for (let i = 0; i < 3; i++) {
    if (i === 0) await page.goto(url); else await page.reload();
    try { await page.getByRole("button", { name: `Account menu for @${u.handle}` }).waitFor({ timeout: 60_000 }); return; }
    catch { console.log(`  open ${url}: not hydrated, reloading`); }
  }
  throw new Error(`${url} never hydrated for @${u.handle}`);
}
const react = (u: QaUser, id: string, type: string, variant: string | null = null) => rpc(u.jwt, "toggle_reaction", { _tid: id, _type: type, _variant: variant, _on: true });

test.beforeAll(async ({ browser }) => {
  test.setTimeout(900_000);
  A = await newUser("paa"); B = await newUser("pab"); C = await newUser("pac");
  p1 = await post(A, `Insights post one ${A.handle}`);
  p2 = await post(A, `Insights post two ${A.handle}`);
  // real activity by B and C through the public API
  for (const u of [B, C]) {
    expect((await rpc(u.jwt, "record_post_views", { _ids: [p1, p2] })).status).toBeLessThan(300);
    expect((await rpc(u.jwt, "follow_user", { _target: A.id })).status).toBe(200);
  }
  const r1 = await react(B, p1, "resonate", "ignite"); expect(r1.status, JSON.stringify(r1.body)).toBe(200);
  expect((await react(C, p1, "resonate", "awe")).status).toBe(200);
  expect((await react(B, p1, "codex")).status).toBe(200);
  expect((await react(C, p2, "activate")).status).toBe(200);
  await post(B, `Reply from ${B.handle}`, { parent_id: p1 });
  ({ ctx: ctxA, page: a } = await session(browser, A));
  ({ ctx: ctxB, page: b } = await session(browser, B));
  ({ ctx: ctxC, page: c } = await session(browser, C));
});
test.afterAll(async () => {
  await Promise.all([ctxA, ctxB, ctxC].map((x) => x?.close()));
  cleanupUsers();
});

test("hub: every personal destination is reachable from the account menu (desktop) and the drawer (mobile)", async () => {
  await a.goto("/feed");
  const chip = a.getByRole("button", { name: `Account menu for @${A.handle}` });   // QA-16: the chip has a name at every width
  await expect(chip).toBeVisible();
  await a.setViewportSize({ width: 1024, height: 800 });
  await expect(chip).toBeVisible();
  await chip.click();
  const menu = a.getByRole("menu", { name: "Your account" });
  const hrefs = await menu.getByRole("menuitem").evaluateAll((els) => els.map((e) => e.getAttribute("href")).filter(Boolean));
  expect(hrefs).toEqual([`/profile/${A.handle}`, `/profile/${A.handle}?edit=1`, "/bookmarks", "/stories/archive", "/notifications", "/messages", "/insights", "/settings", "/safety", "/support"]);
  await a.screenshot({ path: `${SHOTS}/hub-menu-1024-a.png` });
  await a.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await a.setViewportSize({ width: 1440, height: 900 });
  // no dead links: each destination renders its own screen, signed in
  const more = ["/settings/account", "/settings/security", "/settings/privacy", "/settings/notifications", "/settings/blocked", "/settings/data", "/safety/appeal", `/profile/${A.handle}/followers`, `/profile/${A.handle}/following`];
  for (const href of [...(hrefs as string[]), ...more]) {
    const t0 = Date.now();
    const res = await a.goto(href);
    console.log(`  hub ${href} ${Date.now() - t0} ms`);
    expect(res?.status(), href).toBe(200);
    await expect(a.locator("main").first()).toBeVisible();
    await expect(a.getByText("This page doesn't exist")).toHaveCount(0);
    await expect(a.getByText(/Sign in to /)).toHaveCount(0, { timeout: 120_000 });   // generous: `next dev` compiles each route on first visit
  }
  // edit deep link opens the editor; link inputs are labelled (QA-17)
  await a.goto(`/profile/${A.handle}?edit=1`);
  const dialog = a.getByRole("dialog");
  await expect(dialog.getByText("Edit profile")).toBeVisible();
  await dialog.getByRole("button", { name: "Add link" }).click();
  await expect(dialog.getByLabel("Link 1 label")).toBeVisible();
  await expect(dialog.getByLabel("Link 1 URL")).toBeVisible();
  await a.keyboard.press("Escape");
  // settings hub lists every area
  await a.goto("/settings");
  for (const name of ["Edit your profile", "Insights", "Saved (Codex)", "Account", "Two-factor authentication", "Privacy and safety", "Mute and block", "Safety center", "Appeals", "Notification preferences", "Messages", "Download or delete your data", "Support"]) {
    await expect(a.getByRole("link", { name: new RegExp("^" + name.replace(/[()]/g, "\\$&")) }).first()).toBeVisible();
  }
  await shot(a, "settings");
  // mobile drawer
  await a.setViewportSize({ width: 390, height: 844 });
  await a.goto("/feed");
  await expect(a.getByRole("button", { name: `Open menu for @${A.handle}` })).toBeVisible({ timeout: 90_000 });
  await a.getByRole("button", { name: `Open menu for @${A.handle}` }).click();
  const drawer = a.getByRole("complementary", { name: "Menu" });
  for (const name of ["Profile", "Notifications", "Messages", "Support", "Business", "Edit profile", "Saved (Codex)", "Your bursts", "Insights", "Settings and privacy", "Safety and appeals"]) {
    await expect(drawer.getByRole("link", { name: new RegExp(`^${name.replace(/[()]/g, "\\$&")}(, \\d+ unread)?$`) })).toBeVisible();
  }
  await drawer.getByRole("navigation", { name: "Your account" }).scrollIntoViewIfNeeded();
  await a.screenshot({ path: `${SHOTS}/hub-drawer-390.png` });
  await a.setViewportSize({ width: 1440, height: 900 });
});

test("rail: fits 1440×900 and 1280×720 without a scroll area (also for staff); every destination stays reachable from More", async () => {
  const rail = async () => a.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Primary"]') as HTMLElement;
    const ul = nav.querySelector("ul") as HTMLElement;
    const shown = [...ul.querySelectorAll("li")].filter((l) => (l as HTMLElement).offsetParent !== null).map((l) => l.querySelector("a")!.getAttribute("href"));
    const chip = nav.lastElementChild!.getBoundingClientRect();
    return { navOverflow: nav.scrollHeight - nav.clientHeight, listOverflow: ul.scrollHeight - ul.clientHeight, chipBottom: chip.bottom, vh: innerHeight, shown };
  });
  const check = async (staff: boolean) => {
    for (const [w, h] of [[1440, 900], [1280, 720], [1024, 768]] as const) {
      await a.setViewportSize({ width: w, height: h });
      await a.waitForTimeout(300);
      const r = await rail();
      expect(r.navOverflow, `${w}×${h}`).toBeLessThanOrEqual(0);
      expect(r.listOverflow, `${w}×${h}`).toBeLessThanOrEqual(0);
      expect(r.chipBottom, `${w}×${h}`).toBeLessThanOrEqual(r.vh);
      for (const must of ["/feed", "/explore", "/notifications", "/messages", "/ali", `/profile/${A.handle}`, "/more", ...(staff ? ["/admin"] : [])]) expect(r.shown, `${w}×${h}`).toContain(must);
      await a.screenshot({ path: `${SHOTS}/rail-${w}x${h}${staff ? "-staff" : ""}.png` });
    }
  };
  await open(a, "/feed");
  await expect(a.getByRole("button", { name: `Account menu for @${A.handle}` })).toBeVisible({ timeout: 60_000 });
  await check(false);
  // staff see one more entry (Admin) and the rail still fits
  sql(`insert into user_roles (user_id, role) values (${lit(A.id)}, 'analyst') on conflict do nothing`);
  await a.reload();
  await expect(a.getByRole("link", { name: "Admin" }).first()).toBeAttached({ timeout: 60_000 });
  await check(true);
  sql(`delete from user_roles where user_id = ${lit(A.id)}`);
  // the account menu opens fully at icon-rail widths (not clipped by the rail)
  await a.setViewportSize({ width: 1024, height: 768 });
  await a.reload();
  await a.getByRole("button", { name: `Account menu for @${A.handle}` }).click();
  const menu = a.getByRole("menu", { name: "Your account" });
  const box = await menu.boundingBox();
  expect(box!.width).toBeGreaterThan(200);
  await expect(menu.getByRole("menuitem", { name: "Settings and privacy" })).toBeVisible();
  // …and paints above the feed: the topmost element in the middle of each item belongs to the menu
  const onTop = await menu.getByRole("menuitem").evaluateAll((els) => els.every((el) => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.left + r.width * 0.75, r.top + r.height / 2));
  }));
  expect(onTop).toBe(true);
  await a.screenshot({ path: `${SHOTS}/hub-menu-1024.png` });
  await a.keyboard.press("Escape");
  // More lists every rail destination, including the ones a short screen leaves out of the rail
  await a.setViewportSize({ width: 1440, height: 900 });
  await open(a, "/more");
  const more = a.getByRole("navigation", { name: "More" });
  for (const href of ["/beams", "/avatar", "/sound", "/creator", "/membership", "/support", "/business", "/insights", "/settings"]) {
    await expect(more.locator(`a[href="${href}"]`).first()).toBeVisible({ timeout: 60_000 });
  }
});

test("insights: real numbers for the owner only, top posts, per-post insights", async () => {
  // B visits A's profile: counted once, anonymously
  await open(b, `/profile/${A.handle}`);
  await expect(b.getByRole("heading", { name: A.name, level: 2 })).toBeVisible();
  await expect.poll(() => sql(`select coalesce(sum(profile_visits),0) from insights_daily where user_id = ${lit(A.id)}`), { timeout: 20_000 }).toBe("1");
  await b.reload();
  await expect(b.getByRole("heading", { name: A.name, level: 2 })).toBeVisible();

  await open(a, "/insights");
  const tiles = a.getByTestId("insight-tiles");
  await expect(tiles).toBeVisible({ timeout: 30_000 });
  const tile = (label: string) => tiles.locator("div", { has: a.getByText(label, { exact: true }) }).first();
  await expect(tile("Views")).toContainText("4");          // B and C each saw two posts
  await expect(tile("Reach")).toContainText("2");
  await expect(tile("Engagements")).toContainText("5");    // 2 resonate + 1 save + 1 activate + 1 reply
  await expect(tile("Followers")).toContainText("2");
  const types = a.getByTestId("engagement-types");
  for (const [l, v] of [["Resonate", "2"], ["Activate", "1"], ["Reposts", "0"], ["Saves (Codex)", "1"], ["Replies", "1"], ["Quotes", "0"]]) {
    await expect(types.locator("div", { has: a.getByText(l, { exact: true }) }).first()).toContainText(v);
  }
  await expect(a.getByText("Profile visits").locator("xpath=following-sibling::p[1]")).toHaveText("1");
  await expect(a.getByText(/never records or shows/)).toBeVisible();
  await expect(a.getByRole("figure", { name: /Views by day/ })).toBeVisible();
  await expect(a.getByRole("figure", { name: /New followers by day/ })).toBeVisible();
  // UI numbers equal the database
  expect(sql(`select count(*) from post_views pv join transmissions t on t.id = pv.transmission_id where t.author_id = ${lit(A.id)} and pv.viewer_id <> ${lit(A.id)}`)).toBe("4");
  await shot(a, "insights", { themes: true });
  await a.screenshot({ path: `${SHOTS}/insights-full-1440.png`, fullPage: true });

  // top post → per-post insights
  const top = a.getByRole("link", { name: new RegExp(`View insights for: Insights post one ${A.handle}`) });
  await expect(top).toBeVisible();
  await top.click();
  await a.waitForURL(new RegExp(`/insights/post/${p1}`));
  const pt = a.getByTestId("post-insight-tiles");
  await expect(pt).toBeVisible({ timeout: 30_000 });
  await expect(pt.locator("div", { has: a.getByText("Views", { exact: true }) }).first()).toContainText("2");
  await expect(pt.locator("div", { has: a.getByText("Engagements", { exact: true }) }).first()).toContainText("4");
  await expect(a.getByText("🔥 Ignite").locator("xpath=following-sibling::dd[1]")).toHaveText("1");
  await expect(a.getByText("🌌 Awe").locator("xpath=following-sibling::dd[1]")).toHaveText("1");
  await shot(a, "post-insights", { themes: true });

  // another being cannot open A's post insights, in the UI or through the API
  await open(b, `/insights/post/${p1}`);
  await expect(b.getByText("Insights aren't available")).toBeVisible({ timeout: 30_000 });
  const denied = await rpc(B.jwt, "post_insights", { _id: p1 });
  expect(denied.status).toBe(403);
  const own = await rpc<{ window: { views: number } }>(B.jwt, "creator_analytics", { _days: 7 });
  expect(own.body.window.views).toBe(0);
  expect(JSON.stringify(own.body)).not.toContain(A.handle);
  expect((await rpc(null, "creator_analytics", { _days: 7 })).status).toBeGreaterThanOrEqual(400);
  // empty state is honest
  await open(b, "/insights");
  await expect(b.getByTestId("insight-tiles")).toBeVisible({ timeout: 30_000 });
  await expect(b.getByText(/No transmission of yours was viewed/)).toBeVisible();
  await b.screenshot({ path: `${SHOTS}/insights-empty-1440.png` });
  // own profile links to Insights
  await open(a, `/profile/${A.handle}`);
  await expect(a.getByRole("link", { name: "Insights" }).first()).toBeVisible();
  await shot(a, "profile-own", { themes: true });
});

test("notifications: grouped items, exact unread counts, links, preferences", async () => {
  // state from beforeAll: reactions by B and C on p1 (group of 2), activation by C on p2, follows by B and C (group of 2), reply by B
  const counts = await rpc<{ notifications: number }>(A.jwt, "get_unread_counts");
  const list = await rpc<{ items: { read: boolean; type: string; group: { count: number } | null }[] }>(A.jwt, "get_notifications", { _filter: "all" });
  expect(list.body.items.length).toBe(4);
  expect(counts.body.notifications).toBe(list.body.items.filter((i) => !i.read).length);
  expect(sql(`select count(*) from notifications where user_id = ${lit(A.id)}`)).toBe("6");

  await open(a, "/notifications");
  const rows = a.locator("main a[data-type]");
  await expect(rows).toHaveCount(4, { timeout: 30_000 });
  const reaction = a.locator('main a[data-type="reaction"]');
  await expect(reaction).toHaveAttribute("data-group-count", "2");
  await expect(reaction).toContainText(/QA pa[bc] \w+ and QA pa[bc] \w+ resonated with your transmission/);
  await expect(a.locator('main a[data-type="new_follower"]')).toContainText(/and QA pa[bc] \w+ followed you/);
  await expect(a.locator('main a[data-type="new_follower"]')).toHaveAttribute("href", `/profile/${A.handle}/followers`);
  await expect(a.locator('main a[data-type="comment"]')).toContainText("replied to your transmission");
  await expect(a.locator('main a[data-type="activate"]')).toHaveAttribute("href", `/post/${p2}`);
  // the nav badge shows the same number as the list has unread items
  const badge = a.getByRole("link", { name: /Notifications/ }).first().locator("span.bg-ab-accent");
  await expect(badge).toHaveText("4");
  await shot(a, "notifications");

  // opening the grouped item reads the whole group: 4 → 3
  await reaction.click();
  await a.waitForURL(new RegExp(`/post/${p1}`));
  await expect.poll(async () => (await rpc<{ notifications: number }>(A.jwt, "get_unread_counts")).body.notifications).toBe(3);
  expect(sql(`select count(*) from notifications where user_id = ${lit(A.id)} and type = 'reaction' and read is distinct from true`)).toBe("0");

  // a system notice with { text, href } (what Support and reach notices send) renders and links in-app
  sql(`select private.notify(${lit(A.id)}, null, 'system', 'support_ticket', gen_random_uuid(), jsonb_build_object('text', 'Support replied to your request.', 'href', '/support'), 'pa-e2e-' || ${lit(A.id)})`);
  await open(a, "/notifications");
  const sys = a.locator('main a[data-type="system"]');
  await expect(sys).toContainText("Alienbook Support: Support replied to your request.", { timeout: 30_000 });
  await expect(sys).toHaveAttribute("href", "/support");
  await expect(a.getByRole("link", { name: /Notifications/ }).first().locator("span.bg-ab-accent")).toHaveText("4");

  // mark all read → badge gone
  await a.getByRole("button", { name: "Mark all as read" }).click();
  await expect.poll(async () => (await rpc<{ notifications: number }>(A.jwt, "get_unread_counts")).body.notifications).toBe(0);
  await expect(a.getByRole("link", { name: /Notifications/ }).first().locator("span.bg-ab-accent")).toHaveCount(0);

  // preferences (two beings): A turns reactions off in the UI → C's reaction does not notify; replies still do
  await open(a, "/settings/notifications");
  const sw = a.getByRole("switch", { name: /Resonance and activations/ });
  await expect(sw).toBeVisible({ timeout: 30_000 });
  await sw.click();
  await expect.poll(() => sql(`select reactions from notification_preferences where user_id = ${lit(A.id)}`)).toBe("f");
  expect((await react(C, p2, "resonate")).status).toBe(200);
  await post(C, `Second reply from ${C.handle}`, { parent_id: p2 });
  await expect.poll(async () => (await rpc<{ notifications: number }>(A.jwt, "get_unread_counts")).body.notifications).toBe(1);
  expect(sql(`select count(*) from notifications where user_id = ${lit(A.id)} and actor_id = ${lit(C.id)} and type = 'reaction' and entity_id = ${lit(p2)}`)).toBe("0");
  await sw.click();
  await expect.poll(() => sql(`select reactions from notification_preferences where user_id = ${lit(A.id)}`)).toBe("t");
});

test("privacy matrix: public, protected, approved follower, blocked both ways, muted, suspended, demo", async ({ browser }) => {
  // public + following
  await open(b, `/profile/${A.handle}`);
  await expect(b.getByRole("button", { name: /Following/ })).toBeVisible();
  await expect(b.getByText(`Insights post one ${A.handle}`)).toBeVisible();
  await expect(b.getByRole("button", { name: `Message @${A.handle}` })).toBeVisible();
  await expect(b.getByRole("link", { name: "Insights" })).toHaveCount(0);      // insights entry is the owner's only
  await shot(b, "profile-public", { themes: true });

  // guest
  const guestCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await quietDevOverlay(guestCtx);
  const g = await guestCtx.newPage();
  await g.goto(`/profile/${A.handle}`);
  await expect(g.getByText(`Insights post one ${A.handle}`)).toBeVisible({ timeout: 30_000 });

  // muted: only the muter sees a marker
  expect((await rpc(C.jwt, "set_mute", { _type: "being", _target: A.id, _muted: true })).status).toBe(200);
  await open(c, `/profile/${A.handle}`);
  await expect(c.getByText("Muted by you")).toBeVisible();
  await expect(c.getByText(`Insights post one ${A.handle}`)).toBeVisible();
  await c.screenshot({ path: `${SHOTS}/profile-muted-1440.png` });
  expect((await rpc(C.jwt, "set_mute", { _type: "being", _target: A.id, _muted: false })).status).toBe(200);

  // protected: C unfollows, A protects the account in the UI
  expect((await rpc(C.jwt, "unfollow_user", { _target: A.id })).status).toBe(200);
  await open(a, "/settings/privacy");
  const prot = a.getByRole("switch", { name: /Protect/i }).first();
  await expect(prot).toBeVisible({ timeout: 30_000 });
  await prot.click();
  await expect.poll(() => sql(`select is_protected from profiles where id = ${lit(A.id)}`)).toBe("t");
  // not following → no posts, lists hidden, can request
  await open(c, `/profile/${A.handle}`);
  await expect(c.getByText("These transmissions are protected")).toBeVisible();
  await expect(c.getByText(`Insights post one ${A.handle}`)).toHaveCount(0);
  await shot(c, "profile-protected");
  await open(c, `/profile/${A.handle}/followers`);
  await expect(c.getByText("This list is protected")).toBeVisible();
  await g.goto(`/profile/${A.handle}`);
  await expect(g.getByText("These transmissions are protected")).toBeVisible({ timeout: 30_000 });
  await expect(g.getByText(`Insights post one ${A.handle}`)).toHaveCount(0);
  await guestCtx.close();
  const feedDenied = await rpc<{ items: unknown[] }>(C.jwt, "get_feed", { _kind: "profile_posts", _target: A.handle });
  expect(feedDenied.body.items.length).toBe(0);
  // request → approve → approved follower sees posts
  await open(c, `/profile/${A.handle}`);
  await c.getByRole("button", { name: "Follow", exact: true }).click();
  await expect(c.getByRole("button", { name: /Requested/ })).toBeVisible();
  await expect(c.getByText(/waiting for .* approval/)).toBeVisible();
  expect((await rpc(A.jwt, "respond_follow_request", { _requester: C.id, _accept: true })).status).toBeLessThan(300);
  await c.reload();
  await expect(c.getByText(`Insights post one ${A.handle}`)).toBeVisible({ timeout: 30_000 });
  await open(c, `/profile/${A.handle}/followers`);
  await expect(c.getByRole("link", { name: `@${B.handle}`, exact: true })).toBeVisible();
  // approved follower B (followed before protection) still sees posts
  await b.reload();
  await expect(b.getByText(`Insights post one ${A.handle}`)).toBeVisible({ timeout: 30_000 });

  // blocked: A blocks B from B's profile menu
  await open(a, `/profile/${B.handle}`);
  await a.getByRole("button", { name: "More" }).click();
  await a.getByRole("menuitem", { name: `Block @${B.handle}` }).click();
  await a.getByRole("button", { name: "Block", exact: true }).click();
  await expect(a.getByText(`You blocked @${B.handle}`)).toBeVisible();
  await expect(a.getByRole("button", { name: "Blocked" })).toBeVisible();
  await expect(a.getByRole("button", { name: `Message @${B.handle}` })).toHaveCount(0);
  await a.screenshot({ path: `${SHOTS}/profile-i-blocked-1440.png` });
  // B (blocked by A) — QA-13
  await open(b, `/profile/${A.handle}`);
  await expect(b.getByText("You're blocked")).toBeVisible({ timeout: 30_000 });
  await expect(b.getByText(`@${A.handle} has blocked you`)).toBeVisible();
  await expect(b.getByRole("button", { name: "Follow", exact: true })).toHaveCount(0);
  await expect(b.getByRole("button", { name: /Following|Requested/ })).toHaveCount(0);
  await expect(b.getByRole("button", { name: `Message @${A.handle}` })).toHaveCount(0);
  await expect(b.getByText(`Insights post one ${A.handle}`)).toHaveCount(0);
  await expect(b.getByRole("tablist")).toHaveCount(0);
  await shot(b, "profile-blocked-by", { themes: true });
  expect((await rpc(B.jwt, "follow_user", { _target: A.id })).status).toBe(403);
  expect((await rpc(B.jwt, "start_conversation", { _other: A.id })).status).toBeGreaterThanOrEqual(400);
  await open(b, `/profile/${A.handle}/followers`);
  await expect(b.getByText("This list isn't available")).toBeVisible();
  // blocked list in settings with Unblock
  await open(a, "/settings/blocked");
  await expect(a.getByRole("link", { name: new RegExp(`@${B.handle}`) }).first()).toBeVisible({ timeout: 30_000 });
  await shot(a, "settings-blocked");
  await a.getByRole("button", { name: "Unblock" }).click();
  await expect(a.getByText("You haven't blocked anyone")).toBeVisible();
  await open(b, `/profile/${A.handle}`);
  await expect(b.getByText("You're blocked")).toHaveCount(0);
  await expect(b.getByText("These transmissions are protected")).toBeVisible();   // the block removed the follow; A is protected

  // suspended
  sql(`update profiles set account_status = 'suspended', suspended_until = now() + interval '3 days' where id = ${lit(C.id)}`);
  await open(b, `/profile/${C.handle}`);
  await expect(b.getByText("Account suspended")).toBeVisible({ timeout: 30_000 });
  await expect(b.getByRole("button", { name: "Follow", exact: true })).toHaveCount(0);
  await expect(b.getByRole("button", { name: `Message @${C.handle}` })).toHaveCount(0);
  await b.screenshot({ path: `${SHOTS}/profile-suspended-1440.png` });
  sql(`update profiles set account_status = 'banned', suspended_until = null where id = ${lit(C.id)}`);
  await b.reload();
  await expect(b.getByText("Account banned")).toBeVisible({ timeout: 30_000 });
  sql(`update profiles set account_status = 'active', suspended_until = null where id = ${lit(C.id)}`);

  // demo being: labelled, no message button
  const demo = sql("select handle from profiles where is_demo and account_status = 'active' order by followers_count desc limit 1");
  if (demo) {
    await open(b, `/profile/${demo}`);
    await expect(b.getByText("Guide", { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(b.getByRole("button", { name: `Message @${demo}` })).toHaveCount(0);
    await expect(b.getByRole("button", { name: /^(Follow|Following)$/ })).toBeVisible();
    await b.screenshot({ path: `${SHOTS}/profile-demo-1440.png` });
  }
  sql(`update profiles set is_protected = false where id = ${lit(A.id)}; update privacy_settings set protected_account = false where user_id = ${lit(A.id)}`);
});

test("robustness: network error on a profile is not 'doesn't exist'; a flaky start never shows the signed-out shell", async () => {
  // QA-11
  await b.route(`${API}/rest/v1/rpc/get_profile*`, (r) => r.abort("internetdisconnected"));
  await b.goto(`/profile/${C.handle}`);
  await expect(b.getByText("Can't reach Alienbook")).toBeVisible({ timeout: 30_000 });
  await expect(b.getByText("This account doesn't exist")).toHaveCount(0);
  await b.screenshot({ path: `${SHOTS}/profile-network-error-1440.png` });
  await b.unroute(`${API}/rest/v1/rpc/get_profile*`);
  await b.getByRole("button", { name: "Try again" }).click();
  await expect(b.getByRole("heading", { name: C.name, level: 2 })).toBeVisible({ timeout: 30_000 });
  // a handle that really does not exist still says so
  await b.goto("/profile/no_such_being_zz9");
  await expect(b.getByText("This account doesn't exist")).toBeVisible({ timeout: 30_000 });

  // QA-10: every API call fails while the app starts
  await a.route(`${API}/**`, (r) => r.abort("internetdisconnected"));
  await a.goto("/notifications");
  await expect(a.getByText(/You're offline or the connection dropped/)).toBeVisible({ timeout: 30_000 });
  await expect(a.getByText("Sign in to join")).toHaveCount(0);
  await expect(a.getByText("Sign in to see notifications")).toHaveCount(0);
  await expect(a.getByRole("status", { name: "Loading your account" })).toBeVisible();
  expect(await a.evaluate(() => !!localStorage.getItem("alienbook-auth"))).toBe(true);
  await a.screenshot({ path: `${SHOTS}/offline-start-1440.png` });
  // connection returns: recovers without a reload
  await a.unroute(`${API}/**`);
  await a.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(a.getByRole("button", { name: `Account menu for @${A.handle}` })).toBeVisible({ timeout: 45_000 });
  await expect(a.getByText(/You're offline or the connection dropped/)).toHaveCount(0);
  await expect(a.locator("main a[data-type]").first()).toBeVisible({ timeout: 30_000 });
});

test("security: password and email changes need the current password; other sessions can be signed out; MFA factors are listed", async () => {
  const login = async (password: string) => {
    const r = await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: A.email, password }) });
    return { status: r.status, body: (await r.json()) as { refresh_token?: string } };
  };
  const other = await login(A.password);          // a second session, e.g. another device
  expect(other.status).toBe(200);

  await open(a, "/settings/account");
  await expect(a.getByLabel("Current password", { exact: true })).toBeVisible({ timeout: 30_000 });
  const next = A.password + "-new";
  // QA-08: wrong current password → refused, password unchanged
  await a.getByLabel("Current password", { exact: true }).fill("definitely-not-it");
  await a.getByLabel("New password", { exact: true }).fill(next);
  await a.getByLabel("Confirm new password").fill(next);
  await a.getByRole("button", { name: "Change password" }).click();
  await expect(a.getByText("That isn't your current password.")).toBeVisible({ timeout: 30_000 });
  expect((await login(next)).status).toBe(400);
  // email change is refused the same way
  await a.getByLabel("New email address").fill(`moved-${A.email}`);
  await a.getByLabel(/Current password \(to confirm/).fill("nope-nope-nope");
  await a.getByRole("button", { name: "Change email" }).click();
  await expect(a.getByText("That isn't your current password.").last()).toBeVisible({ timeout: 30_000 });
  expect(sql(`select email || '|' || coalesce(email_change, '') from auth.users where id = ${lit(A.id)}`)).toBe(`${A.email}|`);
  await shot(a, "settings-account");
  // correct current password → changed; the other session is signed out; this one stays
  await a.getByLabel("Current password", { exact: true }).fill(A.password);
  await a.getByRole("button", { name: "Change password" }).click();
  await expect(a.getByText("Password changed")).toBeVisible({ timeout: 30_000 });
  expect((await login(next)).status).toBe(200);
  expect((await login(A.password)).status).toBe(400);
  const refresh = await fetch(`${API}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: other.body.refresh_token }) });
  expect(refresh.status, "the other session's refresh token must be revoked").toBeGreaterThanOrEqual(400);
  await a.reload();
  await expect(a.getByRole("button", { name: `Account menu for @${A.handle}` })).toBeVisible({ timeout: 30_000 });
  A.password = next;

  // explicit "Sign out other sessions"
  const third = await login(next);
  await a.getByRole("button", { name: "Sign out other sessions" }).click();
  await a.getByRole("button", { name: "Sign out others" }).click();
  await expect(a.getByText("Other sessions signed out")).toBeVisible({ timeout: 30_000 });
  const r3 = await fetch(`${API}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: third.body.refresh_token }) });
  expect(r3.status).toBeGreaterThanOrEqual(400);

  // MFA: a verified authenticator (enrolled through GoTrue, as the set-up screen does) is listed; removing it
  // needs the account password AND a current code from this aal1 session.
  // Enrol with this browser's own session: GoTrue signs out every other password-only (aal1) session of the
  // being once a factor is verified, which is what a real user enrolling on this device would experience.
  const tok = await a.evaluate(() => JSON.parse(localStorage.getItem("alienbook-auth") || "{}") as { access_token?: string });
  const auth = { apikey: ANON, Authorization: `Bearer ${tok.access_token}`, "Content-Type": "application/json" };
  const enrol = await (await fetch(`${API}/auth/v1/factors`, { method: "POST", headers: auth, body: JSON.stringify({ factor_type: "totp", friendly_name: "PA phone" }) })).json() as { id: string; totp: { secret: string } };
  expect(enrol.id, JSON.stringify(enrol)).toBeTruthy();
  const ch = await (await fetch(`${API}/auth/v1/factors/${enrol.id}/challenge`, { method: "POST", headers: auth, body: "{}" })).json() as { id: string };
  const ver = await fetch(`${API}/auth/v1/factors/${enrol.id}/verify`, { method: "POST", headers: auth, body: JSON.stringify({ challenge_id: ch.id, code: totp(enrol.totp.secret) }) });
  expect(ver.status).toBe(200);
  await open(a, "/settings/security");
  await expect(a.getByText("PA phone")).toBeVisible({ timeout: 30_000 });
  await expect(a.getByText(/Authenticator app \(TOTP\) · on/)).toBeVisible();
  await shot(a, "settings-security");
  await a.getByRole("button", { name: "Remove PA phone" }).click();
  // wrong password → refused, factor stays
  await a.getByLabel("Current password", { exact: true }).fill("not-my-password");
  await a.getByLabel("Authenticator code").fill(totp(enrol.totp.secret));
  await a.getByRole("button", { name: "Remove and turn off" }).click();
  await expect(a.getByText("That isn't your current password.").first()).toBeVisible({ timeout: 30_000 });
  expect(sql(`select count(*) from auth.mfa_factors where user_id = ${lit(A.id)} and status = 'verified'`)).toBe("1");
  // password + a fresh code (next 30 s window, codes are single-use) → removed
  await a.waitForTimeout(30_500 - (Date.now() % 30_000));
  await a.getByLabel("Current password", { exact: true }).fill(next);
  await a.getByLabel("Authenticator code").fill(totp(enrol.totp.secret));
  await a.getByRole("button", { name: "Remove and turn off" }).click();
  await expect(a.getByText("Two-factor authentication is off").first()).toBeVisible({ timeout: 30_000 });
  expect(sql(`select count(*) from auth.mfa_factors where user_id = ${lit(A.id)}`)).toBe("0");
  await expect(a.getByRole("button", { name: "Set up authenticator app" })).toBeVisible();
});

test("pwa: valid manifest, icons served, no service worker", async () => {
  const res = await a.request.get("/manifest.webmanifest");
  expect(res.status()).toBe(200);
  const m = await res.json();
  expect(m.name).toContain("Alienbook");
  expect(m.start_url).toBe("/feed");
  expect(m.display).toBe("standalone");
  expect(m.theme_color).toMatch(/^#/);
  const sizes = m.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const i of m.icons) expect((await a.request.get(i.src)).status(), i.src).toBe(200);
  await a.goto("/feed");
  await expect(a.locator('link[rel="manifest"]')).toHaveAttribute("href", /manifest\.webmanifest/);
  await expect(a.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  expect(await a.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
});
