// QA council scenario suite. Each test encodes one user-facing scenario from docs/reports/qa-e2e.md.
// Local stack only (writes as postgres to simulate the daily automation). Self-cleaning: every being
// created here is deleted in afterAll; content uses a per-run stamp.
// Tests marked test.fail() reproduce an open bug (see the "Bug list" in docs/reports/qa-e2e.md); when
// the bug is fixed the test starts passing and Playwright reports it — flip it to a normal test.
import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { collectErrors } from "./helpers";
import { PNG_1PX, cleanupUsers, lit, newUser, noHorizontalScroll, post, restCall, rpc, sql, stamp, uiSignIn, type QaUser } from "./qa-helpers";

let author: QaUser;    // posts content
let follower: QaUser;  // follows author
let stranger: QaUser;  // does not follow author

test.beforeAll(async () => {
  author = await newUser("au");
  follower = await newUser("fo");
  stranger = await newUser("st");
  const r = await rpc(follower.jwt, "follow_user", { _target: author.id });
  expect(r.status).toBe(200);
});
test.afterAll(() => cleanupUsers());

async function ctxFor(browser: import("@playwright/test").Browser, u: QaUser | null, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  if (u) await uiSignIn(page, u);
  return { ctx, page };
}
const card = (page: Page, text: string) => page.locator("article", { hasText: text }).first();

async function openMore(page: Page, text: string) {
  await card(page, text).getByRole("button", { name: "More", exact: true }).click();
}

// ── Auth ────────────────────────────────────────────────────────────────────────────────────────
test("S01 signup → onboarding lands on the feed with the chosen identity", async ({ page }) => {
  const h = `qasu${stamp}`;
  await page.goto("/auth?mode=signup");
  await page.getByLabel("Full name").fill("QA Signup");
  await page.getByLabel("Username").fill(h);
  await page.getByLabel("Email").fill(`${h}@test.local`);
  await page.getByLabel("Password", { exact: true }).fill(`Qa-pass-${stamp}-1`);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/onboarding/);
  await page.getByRole("button", { name: /Arcturian/ }).click();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Enter Alienbook" }).click();
  await page.waitForURL(/\/feed/);
  const row = sql(`select onboarding_complete || '|' || species from profiles where handle = ${lit(h)}`);
  expect(row).toMatch(/^t\|arcturian/i);
  sql(`delete from auth.users where email = ${lit(`${h}@test.local`)}`);
});

test("S02 login/logout leaves no private data visible, even after Back", async ({ browser }) => {
  const { ctx, page } = await ctxFor(browser, follower);
  // seed one private item of each kind
  const pid = await post(author, `QA private seed ${stamp}`);
  await rpc(follower.jwt, "toggle_reaction", { _tid: pid, _type: "codex", _on: true });
  await rpc(author.jwt, "follow_user", { _target: follower.id }); // → notification for follower
  await page.goto("/bookmarks");
  await expect(card(page, `QA private seed ${stamp}`)).toBeVisible();
  await page.goto("/notifications");
  await expect(page.getByText(/followed you/).first()).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("button", { name: /Log out/ }).first().click();
  await page.waitForURL(/\/feed/);
  // the session is gone from storage
  const stored = await page.evaluate(() => Object.keys(localStorage).filter((k) => /auth|sb-/.test(k) && /access_token/.test(localStorage.getItem(k) || "")));
  expect(stored).toEqual([]);
  // Back through history: no private data re-appears
  for (let i = 0; i < 3; i++) {
    await page.goBack().catch(() => undefined);
    await page.waitForTimeout(1200);
    await expect(page.getByText(`QA private seed ${stamp}`)).toHaveCount(0);
    await expect(page.getByText(/followed you/)).toHaveCount(0);
  }
  for (const path of ["/bookmarks", "/notifications", "/messages", "/settings/privacy", "/settings/account"]) {
    await page.goto(path);
    await page.waitForTimeout(800);
    await expect(page.getByText(`QA private seed ${stamp}`)).toHaveCount(0);
    await expect(page.getByText(follower.email)).toHaveCount(0);
  }
  await ctx.close();
});

// ── Profile ─────────────────────────────────────────────────────────────────────────────────────
test("S03 edit profile: name, bio, links, avatar", async ({ browser }) => {
  const { ctx, page } = await ctxFor(browser, author);
  await page.goto(`/profile/${author.handle}`);
  await page.getByRole("button", { name: "Edit profile" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel(/^Name/).fill(`QA Author ${stamp}`);
  await dlg.getByLabel(/^Bio/).fill(`Bio line ${stamp}`);
  await dlg.getByLabel(/^Website/).fill("example.org/qa");
  await dlg.getByRole("button", { name: "Add link" }).click();
  await dlg.getByPlaceholder("Label").fill("Docs");
  await dlg.getByPlaceholder("https://").last().fill("https://example.com/docs");
  const chooser = page.waitForEvent("filechooser");
  await dlg.getByRole("button", { name: "Change profile picture" }).click();
  await (await chooser).setFiles({ name: "a.png", mimeType: "image/png", buffer: PNG_1PX });
  await expect(dlg.locator("img").first()).toHaveAttribute("src", /profile-images/, { timeout: 20_000 });
  await dlg.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Profile saved")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: `QA Author ${stamp}` })).toBeVisible();
  await expect(page.getByText(`Bio line ${stamp}`)).toBeVisible();
  await expect(page.getByRole("link", { name: /example\.org\/qa/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Docs/ })).toBeVisible();
  const row = sql(`select display_name || '|' || coalesce(avatar_url,'') || '|' || links::text from profiles where id = ${lit(author.id)}`);
  expect(row).toContain(`QA Author ${stamp}`);
  expect(row).toContain("profile-images");
  expect(row).toContain("example.com/docs");
  await ctx.close();
});

// ── Posting ─────────────────────────────────────────────────────────────────────────────────────
async function compose(page: Page, text: string) {
  await page.goto("/feed");
  const box = page.getByLabel("Share something you learned today");
  await box.click();
  await box.fill(text);
}
const postBtn = (page: Page) => page.getByRole("button", { name: "Post", exact: true }).last();

test("S04 create text, image, poll, followers-only and Burst posts", async ({ browser }) => {
  const { ctx, page } = await ctxFor(browser, author);
  const errs = collectErrors(page);
  // text
  await compose(page, `QA text ${stamp} #qa${stamp}`);
  await postBtn(page).click();
  await expect(page.getByText("Your transmission was sent")).toBeVisible();
  // image
  await compose(page, `QA image ${stamp}`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add photo or video" }).click();
  await (await chooser).setFiles({ name: "p.png", mimeType: "image/png", buffer: PNG_1PX });
  await postBtn(page).click();
  await expect(page.getByText("Your transmission was sent")).toBeVisible();
  // poll
  await compose(page, `QA poll ${stamp}`);
  await page.getByRole("button", { name: "Add poll" }).click();
  await page.getByLabel("Poll choice 1").fill("Yes");
  await page.getByLabel("Poll choice 2").fill("No");
  await postBtn(page).click();
  await expect(page.getByText("Your transmission was sent")).toBeVisible();
  // followers-only
  await compose(page, `QA followers ${stamp}`);
  await page.getByRole("button", { name: /^Public/ }).click();
  await page.getByRole("menuitemradio", { name: /Followers only/ }).click();
  await postBtn(page).click();
  await expect(page.getByText("Your transmission was sent")).toBeVisible();
  // burst
  await compose(page, `QA burst ${stamp}`);
  await page.getByRole("button", { name: "Burst" }).click();
  await postBtn(page).click();
  await expect(page.getByText("Burst shared for 24 hours")).toBeVisible();

  const rows = sql(`select string_agg(left(content, 40) || ':' || visibility || ':' || post_type || ':' || is_burst || ':' || coalesce(array_length(media_urls,1),0) || ':' || (select count(*) from polls where transmission_id = t.id), ' ; ' order by created_at) from transmissions t where author_id = ${lit(author.id)} and content like ${lit(`QA % ${stamp}%`)}`);
  expect(rows).toContain(`QA text ${stamp} #qa${stamp}:public:text:false:0:0`);
  expect(rows).toMatch(new RegExp(`QA image ${stamp}:public:image:false:1:0`));
  expect(rows).toContain(`QA poll ${stamp}:public:text:false:0:1`);
  expect(rows).toContain(`QA followers ${stamp}:followers`);
  expect(rows).toMatch(new RegExp(`QA burst ${stamp}:public:text:true`));
  expect(errs).toEqual([]);
  await ctx.close();
});

test("S05 follower sees posts in feed/profile; stranger and guest do not see followers-only", async ({ browser }) => {
  const pub = await post(author, `QA vis public ${stamp}`);
  const fo = await post(author, `QA vis followers ${stamp}`, { visibility: "followers" });
  const f = await ctxFor(browser, follower);
  await f.page.goto(`/profile/${author.handle}`);
  await expect(card(f.page, `QA vis public ${stamp}`)).toBeVisible();
  await expect(card(f.page, `QA vis followers ${stamp}`)).toBeVisible();
  await f.page.goto("/feed");
  await f.page.getByRole("tab", { name: "Following" }).click().catch(() => undefined);
  await expect(card(f.page, `QA vis followers ${stamp}`)).toBeVisible();
  const s = await ctxFor(browser, stranger);
  await s.page.goto(`/profile/${author.handle}`);
  await expect(card(s.page, `QA vis public ${stamp}`)).toBeVisible();
  await expect(s.page.getByText(`QA vis followers ${stamp}`)).toHaveCount(0);
  await s.page.goto(`/post/${fo}`);
  await expect(s.page.getByText("This post is unavailable")).toBeVisible();
  const g = await ctxFor(browser, null);
  await g.page.goto(`/post/${fo}`);
  await expect(g.page.getByText("This post is unavailable")).toBeVisible();
  await g.page.goto(`/post/${pub}`);
  await expect(card(g.page, `QA vis public ${stamp}`)).toBeVisible();
  for (const c of [f, s, g]) await c.ctx.close();
});
