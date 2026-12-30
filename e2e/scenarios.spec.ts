// QA council scenario suite. Each test encodes one user-facing scenario from docs/reports/qa-e2e.md.
// Local stack only (writes as postgres to simulate the daily automation). Self-cleaning: every being
// created here is deleted in afterAll; content uses a per-run stamp.
// Tests marked test.fail() reproduce an open bug (see the "Bug list" in docs/reports/qa-e2e.md); when
// the bug is fixed the test starts passing and Playwright reports it — flip it to a normal test.
import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { collectErrors } from "./helpers";
import { PNG_1PX, cleanupUsers, lit, newUser, post, restCall, rpc, sql, stamp, uiSignIn, type QaUser } from "./qa-helpers";

// The dev server compiles routes on first hit; give multi-context scenarios room.
test.describe.configure({ timeout: 150_000 });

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
  await page.getByLabel("Date of birth").fill("1990-05-17");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/onboarding/);
  await expect(page.getByRole("heading", { name: "Set up your profile" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  // The rooms step shows only when there are rooms to join.
  const rooms = page.getByRole("heading", { name: "What are you curious about?" });
  await expect(rooms.or(page.getByText("Follow a few people"))).toBeVisible();
  if (await rooms.isVisible()) await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Follow a few people")).toBeVisible();
  await page.getByRole("button", { name: "Enter Alienbook" }).click();
  await page.waitForURL(/\/feed/);
  const row = sql(`select onboarding_complete::text || '|' || display_name from profiles where handle = ${lit(h)}`);
  expect(row).toBe("true|QA Signup");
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
  await page.getByRole("button", { name: "Sign out" }).click();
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
  await expect(page.getByRole("heading", { level: 2, name: `QA Author ${stamp}` })).toBeVisible();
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
  await expect(page.getByText("Your post was sent")).toBeVisible();
  // image
  await compose(page, `QA image ${stamp}`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add photo or video" }).click();
  await (await chooser).setFiles({ name: "p.png", mimeType: "image/png", buffer: PNG_1PX });
  await postBtn(page).click();
  await expect(page.getByText("Your post was sent")).toBeVisible();
  // followers-only
  await compose(page, `QA followers ${stamp}`);
  await page.getByRole("button", { name: /^Public/ }).click();
  await page.getByRole("menuitemradio", { name: /Followers only/ }).click();
  await postBtn(page).click();
  await expect(page.getByText("Your post was sent")).toBeVisible();
  // burst
  await compose(page, `QA burst ${stamp}`);
  await page.getByRole("button", { name: "Burst", exact: true }).click();
  await postBtn(page).click();
  await expect(page.getByText("Burst shared for 24 hours")).toBeVisible();

  const rows = sql(`select string_agg(left(content, 40) || ':' || visibility || ':' || post_type || ':' || is_burst || ':' || coalesce(array_length(media_urls,1),0) || ':' || (select count(*) from polls where transmission_id = t.id), ' ; ' order by created_at) from transmissions t where author_id = ${lit(author.id)} and content like ${lit(`QA % ${stamp}%`)}`);
  expect(rows).toContain(`QA text ${stamp} #qa${stamp}:public:text:false:0:0`);
  expect(rows).toMatch(new RegExp(`QA image ${stamp}:public:image:false:1:0`));
  expect(rows).toContain(`QA followers ${stamp}:followers`);
  expect(rows).toMatch(new RegExp(`QA burst ${stamp}:public:text:true`));
  expect(errs).toEqual([]);
  await ctx.close();
});

// BUG QA-01 (P1): public.create_poll is SECURITY INVOKER and runs `update transmissions set post_type = 'poll'`,
// but `authenticated` has no UPDATE privilege on post_type → 403 "permission denied for table transmissions".
// The transmission insert already succeeded, so the user gets "Couldn't send" while an orphan text post is
// published (retrying duplicates it). No poll can be created from the app (0 rows in polls).
// Fixed during the review by supabase/migrations/20261129000820_security_hardening.sql (create_poll is now
// SECURITY DEFINER); kept as a regression test.
test("S04b create a poll from the composer", async ({ browser }) => {
  const { ctx, page } = await ctxFor(browser, author);
  await compose(page, `QA poll ${stamp}`);
  await page.getByRole("button", { name: "Add poll" }).click();
  await page.getByLabel("Poll choice 1").fill("Yes");
  await page.getByLabel("Poll choice 2").fill("No");
  await postBtn(page).click();
  await expect(page.getByText("Your post was sent")).toBeVisible();
  expect(sql(`select count(*) from polls p join transmissions t on t.id = p.transmission_id where t.content = ${lit(`QA poll ${stamp}`)}`)).toBe("1");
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

// ── Conversation & reactions ────────────────────────────────────────────────────────────────────
test("S06 reply and nested reply render as a thread", async ({ browser }) => {
  const root = await post(author, `QA thread root ${stamp}`);
  const f = await ctxFor(browser, follower);
  await f.page.goto(`/post/${root}`);
  await f.page.getByLabel("Post your reply").fill(`QA reply L1 ${stamp}`);
  await f.page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(card(f.page, `QA reply L1 ${stamp}`)).toBeVisible();
  const l1 = sql(`select id from transmissions where content = ${lit(`QA reply L1 ${stamp}`)}`);
  const a = await ctxFor(browser, author);
  await a.page.goto(`/post/${l1}`);
  await a.page.getByLabel("Post your reply").fill(`QA reply L2 ${stamp}`);
  await a.page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(card(a.page, `QA reply L2 ${stamp}`)).toBeVisible();
  // the root thread shows L1 and lets you expand L2
  await f.page.goto(`/post/${root}`);
  await expect(card(f.page, `QA reply L1 ${stamp}`)).toBeVisible();
  await f.page.getByRole("button", { name: "Show 1 reply" }).click();
  await expect(card(f.page, `QA reply L2 ${stamp}`)).toBeVisible();
  expect(sql(`select reply_count from transmissions where id = ${lit(root)}`)).toBe("1");
  expect(sql(`select root_id || '|' || reply_count from transmissions where id = ${lit(l1)}`)).toBe(`${root}|1`);
  await f.ctx.close(); await a.ctx.close();
});

test("S07 resonate on/off and pick a glyph variant", async ({ browser }) => {
  const pid = await post(author, `QA resonate ${stamp}`);
  const f = await ctxFor(browser, follower);
  await f.page.goto(`/post/${pid}`);
  const c = card(f.page, `QA resonate ${stamp}`);
  const like = c.getByRole("button", { name: /^(Like|Reacted)/ });
  await like.click(); await expect(like).toHaveAttribute("aria-pressed", "true");
  await like.click(); await expect(like).toHaveAttribute("aria-pressed", "false");
  expect(sql(`select count(*) from reactions where transmission_id = ${lit(pid)} and type = 'resonate'`)).toBe("0");
  await like.hover();
  await c.getByRole("menuitemradio", { name: "Ignite" }).click();
  await expect(like).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => sql(`select variant from reactions where transmission_id = ${lit(pid)} and type = 'resonate'`)).toBe("ignite");
  expect(sql(`select resonate_count from transmissions where id = ${lit(pid)}`)).toBe("1");
  await f.ctx.close();
});

// BUG QA-02 (P2): toggle_reaction(_on => true, _variant => X) is a no-op when a resonate row already exists,
// so choosing a different glyph from the picker after resonating silently reverts to the old glyph.
test("S07b change an existing glyph variant (🔥 → 🌌)", async ({ browser }) => {
  // QA-02 fixed in 20261130000400_content_stories.sql (toggle_reaction changes the glyph of an existing Resonate).
  const pid = await post(author, `QA glyph switch ${stamp}`);
  await rpc(follower.jwt, "toggle_reaction", { _tid: pid, _type: "resonate", _variant: "ignite", _on: true });
  const f = await ctxFor(browser, follower);
  await f.page.goto(`/post/${pid}`);
  const c = card(f.page, `QA glyph switch ${stamp}`);
  await c.getByRole("button", { name: /^(Like|Reacted)/ }).hover();
  await c.getByRole("menuitemradio", { name: "Awe" }).click();
  await expect.poll(() => sql(`select variant from reactions where transmission_id = ${lit(pid)} and type = 'resonate'`), { timeout: 5000 }).toBe("awe");
  await f.ctx.close();
});

test("S08 repost (transmit) and quote", async ({ browser }) => {
  const pid = await post(author, `QA repost me ${stamp}`);
  const f = await ctxFor(browser, follower);
  await f.page.goto(`/post/${pid}`);
  const c = card(f.page, `QA repost me ${stamp}`);
  await c.getByRole("button", { name: /^Repost/ }).click();
  await f.page.getByRole("menuitem", { name: /^Repost/ }).click();
  await expect(f.page.getByText(/^Reposted/)).toBeVisible();
  await expect.poll(() => sql(`select transmit_count from transmissions where id = ${lit(pid)}`)).toBe("1");
  // the repost shows in the reposter's followers' Following feed is covered by get_feed('following'); here: quote
  await c.getByRole("button", { name: /^Repost/ }).click();
  await f.page.getByRole("menuitem", { name: /Quote/ }).click();
  const dlg = f.page.getByRole("dialog");
  await dlg.getByRole("textbox").first().fill(`QA quoting ${stamp}`);
  await dlg.getByRole("button", { name: "Post", exact: true }).click();
  await expect(f.page.getByText("Your post was sent")).toBeVisible();
  expect(sql(`select quote_of::text from transmissions where content = ${lit(`QA quoting ${stamp}`)}`)).toBe(pid);
  await f.page.goto(`/profile/${follower.handle}`);
  await expect(card(f.page, `QA quoting ${stamp}`)).toContainText(`QA repost me ${stamp}`);
  await f.ctx.close();
});

test("S09 codex (bookmark) appears in Bookmarks and is private", async ({ browser }) => {
  const pid = await post(author, `QA codex ${stamp}`);
  const f = await ctxFor(browser, follower);
  await f.page.goto(`/post/${pid}`);
  await card(f.page, `QA codex ${stamp}`).getByRole("button", { name: /Save to Bookmarks/ }).click();
  await expect(card(f.page, `QA codex ${stamp}`).getByRole("button", { name: /Remove from Bookmarks/ })).toHaveAttribute("aria-pressed", "true");
  // the button flips at once (optimistic); the toast means the server confirmed — a full page load before that cancels the request
  await expect(f.page.getByText("Saved to Bookmarks")).toBeVisible({ timeout: 60_000 });
  await f.page.goto("/bookmarks");
  await expect(card(f.page, `QA codex ${stamp}`)).toBeVisible();
  // author can't see who bookmarked
  const who = await restCall(author.jwt, `reactions?select=user_id&transmission_id=eq.${pid}&type=eq.codex`);
  expect(who.body).toEqual([]);
  await f.ctx.close();
});

test("S11 'Not interested' hides the post now and after reload", async ({ browser }) => {
  const pid = await post(author, `QA not interested ${stamp}`);
  const f = await ctxFor(browser, follower);
  await f.page.goto(`/profile/${author.handle}`);
  await openMore(f.page, `QA not interested ${stamp}`);
  await f.page.getByRole("menuitem", { name: "Not interested in this post" }).click();
  await expect(f.page.getByText(`QA not interested ${stamp}`)).toHaveCount(0);
  await expect.poll(() => sql(`select count(*) from reactions where transmission_id = ${lit(pid)} and type = 'dissonance'`)).toBe("1");
  await f.page.goto("/feed");
  await f.page.getByRole("tab", { name: "Following" }).click();
  await f.page.waitForTimeout(1500);
  await expect(f.page.getByText(`QA not interested ${stamp}`)).toHaveCount(0);
  await f.ctx.close();
});

// ── Social graph ────────────────────────────────────────────────────────────────────────────────
test("S12 follow and unfollow from a profile", async ({ browser }) => {
  const s = await ctxFor(browser, stranger);
  await s.page.goto(`/profile/${author.handle}`);
  const main = s.page.locator("main").first();
  await main.getByRole("button", { name: "Follow", exact: true }).first().click();
  await expect(main.getByRole("button", { name: /Following|Unfollow/ }).first()).toBeVisible();
  expect(sql(`select count(*) from follows where follower_id = ${lit(stranger.id)} and following_id = ${lit(author.id)}`)).toBe("1");
  await s.page.reload();
  await main.getByRole("button", { name: /Following|Unfollow/ }).first().click();
  await expect(main.getByRole("button", { name: "Follow", exact: true }).first()).toBeVisible();
  await expect.poll(() => sql(`select count(*) from follows where follower_id = ${lit(stranger.id)} and following_id = ${lit(author.id)}`)).toBe("0");
  await s.ctx.close();
});

test("S13 protected account: request → approve → requester sees posts", async ({ browser }) => {
  const prot = await newUser("pr");
  const p = await ctxFor(browser, prot);
  await p.page.goto("/settings/privacy");
  await p.page.getByRole("switch", { name: "Protect your account" }).click();
  await expect(p.page.getByRole("switch", { name: "Protect your account" })).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => sql(`select is_protected::text from profiles where id = ${lit(prot.id)}`)).toBe("true");
  await post(prot, `QA protected post ${stamp}`);
  const s = await ctxFor(browser, stranger);
  await s.page.goto(`/profile/${prot.handle}`);
  await expect(s.page.getByText(`QA protected post ${stamp}`)).toHaveCount(0);
  await s.page.getByRole("button", { name: "Follow", exact: true }).click();
  await expect(s.page.getByRole("button", { name: /Requested|Cancel/ })).toBeVisible();
  await p.page.goto("/follow?tab=requests");
  await p.page.getByRole("button", { name: `Approve @${stranger.handle}` }).click();
  await expect.poll(() => sql(`select count(*) from follows where follower_id = ${lit(stranger.id)} and following_id = ${lit(prot.id)}`)).toBe("1");
  await s.page.reload();
  await expect(card(s.page, `QA protected post ${stamp}`)).toBeVisible();
  await expect.poll(() => sql(`select count(*) from notifications where user_id = ${lit(stranger.id)} and type = 'follow_accept'`)).toBe("1");
  await p.ctx.close(); await s.ctx.close();
});

// ── Notifications ───────────────────────────────────────────────────────────────────────────────
test("S14 notifications for follow, reply, mention, reaction, quote, repost; mark all read", async ({ browser }) => {
  const target = await newUser("nt");
  const pid = await post(target, `QA notify me ${stamp}`);
  await rpc(follower.jwt, "follow_user", { _target: target.id });
  await post(follower, `QA reply to notify ${stamp}`, { parent_id: pid });
  await post(follower, `hello @${target.handle} QA mention ${stamp}`);
  await rpc(follower.jwt, "toggle_reaction", { _tid: pid, _type: "resonate", _variant: "awe", _on: true });
  await rpc(follower.jwt, "toggle_reaction", { _tid: pid, _type: "transmit", _on: true });
  await post(follower, `QA quote notify ${stamp}`, { quote_of: pid });
  const t = await ctxFor(browser, target);
  await t.page.goto("/notifications");
  for (const re of [/followed you/, /replied to your post/, /mentioned you/, /reacted 🌌 to your post/, /quoted your post/, /reposted your post/]) {
    await expect(t.page.getByText(re).first(), String(re)).toBeVisible();
  }
  expect(Number(sql(`select count(*) from notifications where user_id = ${lit(target.id)} and not read`))).toBeGreaterThanOrEqual(6);
  await t.page.getByRole("button", { name: "Mark all as read" }).click();
  await expect.poll(() => sql(`select count(*) from notifications where user_id = ${lit(target.id)} and not read`)).toBe("0");
  // the nav badge disappears
  await t.page.goto("/feed");
  await expect(t.page.getByRole("link", { name: /Notifications/ }).first()).not.toContainText(/\d/);
  await t.ctx.close();
});

// ── Direct messages (E2EE) ──────────────────────────────────────────────────────────────────────
// Uses two fresh beings instead of alice/bob so the shared accounts' device keys are not rotated.
test("S15 DM: message request → accept → reply; ciphertext only; block stops messages", async ({ browser }) => {
  test.setTimeout(150_000);
  const a = await newUser("dma"); const b = await newUser("dmb");
  const A = await ctxFor(browser, a); const B = await ctxFor(browser, b);
  const errs = [...collectErrors(A.page), ...collectErrors(B.page)];
  for (const x of [A, B]) {
    await x.page.goto("/messages");
    await expect(x.page.getByText(/Welcome to your inbox|End-to-end encrypted/).first()).toBeVisible();
    // first-time setup: save the recovery code (multi-device E2EE backup), confirm with its last 4 characters
    const code = (await x.page.getByText(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){7}$/).first().textContent({ timeout: 30_000 }))!.trim();
    await x.page.getByRole("checkbox", { name: /I saved my recovery code/ }).check();
    await x.page.getByLabel(/type the last 4 characters/).fill(code.slice(-4));
    await x.page.getByRole("button", { name: "Finish setup" }).click();
    await expect(x.page.getByRole("heading", { name: "Save your recovery code" })).toHaveCount(0, { timeout: 30_000 });
  }
  await expect.poll(() => sql(`select count(*) from user_keys where user_id in (${lit(a.id)}, ${lit(b.id)})`)).toBe("2");
  await A.page.goto(`/profile/${b.handle}`);
  await A.page.getByRole("button", { name: `Message @${b.handle}` }).click();
  await A.page.waitForURL(/\/messages\/[0-9a-f-]{36}/);
  const secret = `QA hello ${stamp}`;
  await A.page.getByLabel("Encrypted message").fill(secret);
  await A.page.getByRole("button", { name: "Send" }).click();
  await expect(A.page.getByRole("log", { name: "Messages" })).toContainText(secret);
  // server stores ciphertext only
  expect(sql(`select count(*) from public.messages m join conversation_members cm on cm.conversation_id = m.conversation_id where cm.user_id = ${lit(b.id)}`)).toBe("1");
  expect(sql(`select count(*) from public.messages where ciphertext like ${lit(`%${secret}%`)}`)).toBe("0");
  // B: request → accept → reply
  await B.page.goto("/messages");
  await B.page.getByRole("tab", { name: /Requests/ }).click();
  await B.page.getByRole("link", { name: new RegExp(a.name) }).click();
  await expect(B.page.getByRole("log", { name: "Messages" })).toContainText(secret);
  await B.page.getByRole("button", { name: "Accept" }).click();
  await B.page.getByLabel("Encrypted message").fill(`QA reply ${stamp}`);
  await B.page.getByRole("button", { name: "Send" }).click();
  await expect(A.page.getByRole("log", { name: "Messages" })).toContainText(`QA reply ${stamp}`, { timeout: 20_000 });
  // B blocks A from the chat → A can no longer message B
  await B.page.getByRole("button", { name: "Chat info" }).click();
  await B.page.getByRole("button", { name: `Block @${a.handle}` }).click();
  await B.page.getByRole("button", { name: "Block", exact: true }).click();
  await expect.poll(() => sql(`select count(*) from blocks where blocker_id = ${lit(b.id)} and blocked_id = ${lit(a.id)}`)).toBe("1");
  const again = await rpc(a.jwt, "start_conversation", { _other: b.id });
  expect(again.status).toBe(403);
  await A.page.reload();
  await expect(A.page.getByText(/can.t reply to this conversation/)).toBeVisible();
  expect(errs).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});

// ── Safety ──────────────────────────────────────────────────────────────────────────────────────
test("S16 block hides content both ways (feed, profile, post, search)", async ({ browser }) => {
  const x = await newUser("bx"); const y = await newUser("by");
  const px = await post(x, `QA block X ${stamp}`); const py = await post(y, `QA block Y ${stamp}`);
  const X = await ctxFor(browser, x);
  await X.page.goto(`/profile/${y.handle}`);
  await X.page.locator("main").getByRole("button", { name: "More", exact: true }).first().click();
  await X.page.getByRole("menuitem", { name: new RegExp(`Block @${y.handle}`) }).click();
  await X.page.getByRole("button", { name: "Block", exact: true }).click();
  await expect.poll(() => sql(`select count(*) from blocks where blocker_id = ${lit(x.id)} and blocked_id = ${lit(y.id)}`)).toBe("1");
  await X.page.goto(`/post/${py}`);
  await expect(X.page.getByText("This post is unavailable")).toBeVisible();
  const Y = await ctxFor(browser, y);
  await Y.page.goto(`/post/${px}`);
  await expect(Y.page.getByText("This post is unavailable")).toBeVisible();
  await Y.page.goto(`/profile/${x.handle}`);
  await expect(Y.page.getByText(`QA block X ${stamp}`)).toHaveCount(0);
  const s = await rpc<{ beings: { handle: string }[] }>(y.jwt, "search", { _q: x.handle, _kind: "beings", _limit: 5 });
  expect(s.body.beings.map((b) => b.handle)).not.toContain(x.handle);
  await X.ctx.close(); await Y.ctx.close();
});

test("S17 report a post → row in reports, visible to staff RPC", async ({ browser }) => {
  const pid = await post(author, `QA report me ${stamp}`);
  const s = await ctxFor(browser, stranger);
  await s.page.goto(`/post/${pid}`);
  await openMore(s.page, `QA report me ${stamp}`);
  await s.page.getByRole("menuitem", { name: "Report post" }).click();
  const dlg = s.page.getByRole("dialog");
  await dlg.getByText(/Spam/i).first().click();
  await dlg.getByRole("button", { name: /Submit|Report|Send/ }).last().click();
  await expect.poll(() => sql(`select reason || '|' || status || '|' || target_owner_id from reports where target_id = ${lit(pid)} and reporter_id = ${lit(stranger.id)}`)).toBe(`spam|open|${author.id}`);
  // the reporter cannot read other people's reports; the author cannot see who reported
  const asAuthor = await restCall(author.jwt, `reports?select=id&target_id=eq.${pid}`);
  expect(asAuthor.body).toEqual([]);
  await s.ctx.close();
});

// BUG QA-03 (P2): report_content() does not check that the reporter can see the target. Anyone can report
// (and, with 3 accounts, auto-hide) a followers-only post or a post by someone who blocked them, or any UUID.
// Fixed during the review by 20261129000820_security_hardening.sql (reports_before_insert checks visibility);
// kept as a regression test.
test("S17b cannot report a post you cannot see", async () => {
  const hidden = await post(author, `QA hidden from stranger ${stamp}`, { visibility: "followers" });
  const r = await rpc(stranger.jwt, "report_content", { _type: "transmission", _target: hidden, _reason: "spam" });
  expect(r.status).toBeGreaterThanOrEqual(400);
});

test("S18 REST: cannot read other beings' private data", async () => {
  const pid = await post(author, `QA private probe ${stamp}`);
  await rpc(follower.jwt, "toggle_reaction", { _tid: pid, _type: "codex", _on: true });
  await rpc(follower.jwt, "toggle_reaction", { _tid: pid, _type: "dissonance", _on: true });
  const probes: [string, string][] = [
    ["privacy_settings", `privacy_settings?select=*&user_id=eq.${follower.id}`],
    ["notification_preferences", `notification_preferences?select=*&user_id=eq.${follower.id}`],
    ["notifications", `notifications?select=*&user_id=eq.${author.id}`],
    ["messages", "messages?select=*"],
    ["conversations", "conversations?select=*"],
    ["conversation_members", "conversation_members?select=*"],
    ["codex reactions", `reactions?select=*&transmission_id=eq.${pid}&type=eq.codex`],
    ["dissonance reactions", `reactions?select=*&transmission_id=eq.${pid}&type=eq.dissonance`],
    ["mutes", "mutes?select=*"],
    ["blocks", "blocks?select=*"],
    ["follow_requests", "follow_requests?select=*"],
    ["poll_votes", "poll_votes?select=*"],
    ["reports", "reports?select=*"],
    ["transmission_revisions", "transmission_revisions?select=*"],
    ["user_roles", "user_roles?select=*"],
  ];
  for (const [name, path] of probes) {
    const r = await restCall(stranger.jwt, path);
    const rows = Array.isArray(r.body) ? r.body.filter((x: Record<string, unknown>) => !Object.values(x).includes(stranger.id)) : [];
    expect(rows, `${name} leaked`).toEqual([]);
  }
  for (const col of ["starseeds_balance", "invite_code", "referred_by", "is_admin", "last_active_at", "onboarding_complete", "suspended_until"]) {
    const r = await restCall(stranger.jwt, `profiles?select=${col}&id=eq.${author.id}`);
    expect(r.status, `profiles.${col}`).toBe(403);
  }
});

test("S19 REST: cannot edit/delete another's post or forge counters/timestamps", async () => {
  const pid = await post(author, `QA forge target ${stamp}`);
  const edit = await restCall(stranger.jwt, `transmissions?id=eq.${pid}`, { method: "PATCH", body: JSON.stringify({ content: "pwned" }) });
  expect(edit.body).toEqual([]);
  const del = await restCall(stranger.jwt, `transmissions?id=eq.${pid}`, { method: "DELETE" });
  expect(del.body).toEqual([]);
  const rpcDel = await rpc(stranger.jwt, "delete_transmission", { _id: pid });
  expect(rpcDel.status).toBe(403);
  for (const patch of [{ resonate_count: 999 }, { reply_count: 5 }, { created_at: "2020-01-01T00:00:00Z" }, { author_id: stranger.id }, { moderation_state: "visible" }, { deleted_at: null }]) {
    const r = await restCall(author.jwt, `transmissions?id=eq.${pid}`, { method: "PATCH", body: JSON.stringify(patch) });
    expect(r.status, JSON.stringify(patch)).toBe(403);
  }
  const forgedInsert = await restCall(stranger.jwt, "transmissions?select=id,created_at", { method: "POST", body: JSON.stringify({ author_id: stranger.id, content: `QA backdate ${stamp}`, created_at: "2001-01-01T00:00:00Z" }) });
  expect([201, 401, 403]).toContain(forgedInsert.status);
  if (forgedInsert.status === 201) expect(new Date(forgedInsert.body[0].created_at).getFullYear()).toBeGreaterThan(2025);
  expect(sql(`select content || '|' || resonate_count from transmissions where id = ${lit(pid)}`)).toBe(`QA forge target ${stamp}|0`);
});

// ── Communities, Academy, Search ────────────────────────────────────────────────────────────────
test("S20 community join → post → leave", async ({ browser }) => {
  const s = await ctxFor(browser, stranger);
  await s.page.goto("/communities/sky-watch");
  const main = s.page.locator("main").first();
  await main.getByRole("button", { name: /^Join/ }).first().click();
  await expect.poll(() => sql(`select count(*) from community_members cm join communities c on c.id = cm.community_id where c.slug = 'sky-watch' and cm.user_id = ${lit(stranger.id)}`)).toBe("1");
  const cid = sql(`select id from communities where slug = 'sky-watch'`);
  const pid = await post(stranger, `QA community post ${stamp}`, { community_id: cid });
  await s.page.reload();
  await expect(card(s.page, `QA community post ${stamp}`)).toBeVisible();
  await main.getByRole("button", { name: /^Joined/ }).first().click();
  await s.page.getByRole("button", { name: "Leave", exact: true }).click();
  await expect.poll(() => sql(`select count(*) from community_members cm where cm.community_id = ${lit(cid)} and cm.user_id = ${lit(stranger.id)}`)).toBe("0");
  // non-members can no longer post there
  const r = await restCall(stranger.jwt, "transmissions?select=id", { method: "POST", body: JSON.stringify({ author_id: stranger.id, content: "x", community_id: cid }) });
  expect(r.status).toBe(403);
  expect(pid).toBeTruthy();
  await s.ctx.close();
});

test("S21 Academy: start a free course, complete a lesson, progress persists", async ({ browser }) => {
  const ch = sql(`select id from channels where price = 0 order by created_at limit 1`);
  // Local lessons are queued briefs with no text yet (the brief writer fills them in production): give them some.
  sql(`update briefs set status = 'done', body = coalesce(body, 'QA lesson text. It has one paragraph.') where kind = 'lesson' and ref like ${lit(`lesson:${ch}:%`)}`);
  const s = await ctxFor(browser, stranger);
  await s.page.goto(`/channels/${ch}`);
  await s.page.getByRole("button", { name: /Start course|Enroll|Begin path/ }).first().click();
  await s.page.locator("a[href*='/channels/" + ch + "/']").first().click();
  await s.page.waitForURL(new RegExp(`/channels/${ch}/`));
  await s.page.getByRole("button", { name: "Complete lesson" }).click();
  await expect(s.page.getByText(/Lesson complete|Course complete/).first()).toBeVisible();
  await expect.poll(() => sql(`select count(*) from lesson_progress where user_id = ${lit(stranger.id)} and channel_id = ${lit(ch)}`)).toBe("1");
  await s.page.reload();
  await s.page.goto(`/channels/${ch}`);
  await expect(s.page.getByLabel("Completed").first()).toBeVisible();
  await s.ctx.close();
});

test("S22 search beings/posts/hashtags/communities; 'show in search' off hides the being", async ({ browser }) => {
  const hid = await newUser("hs");
  await post(author, `QA searchable ${stamp} #qs${stamp}`);
  const g = await ctxFor(browser, stranger);
  await g.page.goto(`/explore?q=${encodeURIComponent(`QA searchable ${stamp}`)}`);
  await expect(card(g.page, `QA searchable ${stamp}`)).toBeVisible();
  await g.page.goto(`/explore?q=${encodeURIComponent(`#qs${stamp}`)}`);
  await expect(card(g.page, `QA searchable ${stamp}`)).toBeVisible();
  await g.page.goto(`/explore?q=${encodeURIComponent(author.handle)}&tab=beings`);
  await expect(g.page.getByText(`@${author.handle}`).first()).toBeVisible();
  const comm = await rpc<{ communities: { slug: string }[] }>(stranger.jwt, "search", { _q: "Sky Watch", _kind: "communities", _limit: 5 });
  expect(comm.body.communities.map((c) => c.slug)).toContain("sky-watch");
  // the hidden being turns off "Show me in search results"
  const h = await ctxFor(browser, hid);
  await h.page.goto("/settings/privacy");
  await h.page.getByRole("switch", { name: "Show me in search results" }).click();
  await expect.poll(() => sql(`select show_in_search::text from privacy_settings where user_id = ${lit(hid.id)}`)).toBe("false");
  const byHandle = await rpc<{ beings: { handle: string }[] }>(stranger.jwt, "search", { _q: hid.handle, _kind: "beings", _limit: 5 });
  expect(byHandle.body.beings.map((b) => b.handle)).not.toContain(hid.handle);
  await g.page.goto(`/explore?q=${encodeURIComponent(hid.handle)}&tab=beings`);
  await g.page.waitForTimeout(1500);
  await expect(g.page.getByText(`@${hid.handle}`)).toHaveCount(0);
  // direct link still works
  await g.page.goto(`/profile/${hid.handle}`);
  await expect(g.page.getByText(`@${hid.handle}`).first()).toBeVisible();
  await g.ctx.close(); await h.ctx.close();
});

test("S23 muted word hides matching posts from feed and search", async ({ browser }) => {
  const word = `qamute${stamp}`;
  await post(author, `QA contains ${word} here`);
  const f = await ctxFor(browser, follower);
  await f.page.goto("/settings/privacy");
  await f.page.getByLabel("Word or phrase to mute").fill(word);
  await f.page.getByRole("button", { name: "Mute", exact: true }).click();
  await expect(f.page.getByRole("button", { name: `Unmute ${word}` })).toBeVisible();
  await f.page.goto("/feed");
  await f.page.getByRole("tab", { name: "Following" }).click();
  await f.page.waitForTimeout(1500);
  await expect(f.page.getByText(`QA contains ${word}`)).toHaveCount(0);
  const s = await rpc<{ posts: unknown[] }>(follower.jwt, "search", { _q: word, _kind: "posts", _limit: 5 });
  expect(s.body.posts).toEqual([]);
  await f.ctx.close();
});

// ── Settings ────────────────────────────────────────────────────────────────────────────────────
test("S24 settings: privacy toggles + notification prefs persist and take effect", async ({ browser }) => {
  const u = await newUser("se");
  const p = await ctxFor(browser, u);
  await p.page.goto("/settings/notifications");
  await p.page.getByRole("switch", { name: "Mentions" }).click();
  await expect.poll(() => sql(`select mentions::text from notification_preferences where user_id = ${lit(u.id)}`)).toBe("false");
  await post(follower, `QA no-notify @${u.handle} ${stamp}`);
  expect(sql(`select count(*) from notifications where user_id = ${lit(u.id)} and type = 'mention'`)).toBe("0");
  await p.page.goto("/settings/privacy");
  await p.page.getByRole("group", { name: "Who can reply to your posts" }).getByText("Only people you follow").click();
  await expect.poll(() => sql(`select who_can_reply from privacy_settings where user_id = ${lit(u.id)}`)).toBe("following");
  const root = await post(u, `QA closed replies ${stamp}`);
  const r = await restCall(stranger.jwt, "transmissions?select=id", { method: "POST", body: JSON.stringify({ author_id: stranger.id, content: "reply", parent_id: root }) });
  expect(r.status).toBe(403);
  await p.page.reload();
  await expect(p.page.getByRole("group", { name: "Who can reply to your posts" }).getByRole("radio", { name: /Only people you follow/ })).toBeChecked();
  await p.ctx.close();
});

test("S25 data export downloads JSON with my content and no one else's private data", async ({ browser }) => {
  const p = await ctxFor(browser, follower);
  await p.page.goto("/settings/data");
  const dl = p.page.waitForEvent("download");
  await p.page.getByRole("button", { name: "Download my data" }).click();
  const file = await (await dl).path();
  const data = JSON.parse(readFileSync(file, "utf8"));
  const text = JSON.stringify(data);
  expect(text).toContain(follower.handle);
  expect(text).not.toContain(stranger.email);
  await p.ctx.close();
});

test("S26 change password: old stops working, new works", async ({ browser }) => {
  const u = await newUser("pw");
  const p = await ctxFor(browser, u);
  await p.page.goto("/settings/account");
  const next = `Qa-new-pass-${stamp}-9`;
  await p.page.getByLabel("Current password", { exact: true }).fill(u.password);   // re-authentication (QA-08)
  await p.page.getByLabel("New password", { exact: true }).fill(next);
  await p.page.getByLabel("Confirm new password").fill(next);
  await p.page.getByRole("button", { name: "Change password" }).click();
  await expect(p.page.getByText("Password changed")).toBeVisible();
  const old = await fetch(`${process.env.E2E_SUPABASE_URL || "http://127.0.0.1:54321"}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: process.env.E2E_SUPABASE_ANON_KEY || "", "Content-Type": "application/json" }, body: JSON.stringify({ email: u.email, password: u.password }) });
  expect(old.status).toBe(400);
  const fresh = await ctxFor(browser, null);
  await uiSignIn(fresh.page, { email: u.email, password: next });
  await p.ctx.close(); await fresh.ctx.close();
});

// ── Layout, routing, resilience ─────────────────────────────────────────────────────────────────
test("S27 mobile 390px: main screens have no horizontal scroll and the compose FAB works", async ({ browser }) => {
  test.setTimeout(420_000);   // 18 routes at 390 px on a shared dev server
  const pid = await post(author, `QA mobile ${stamp} with a very_long_unbroken_token_${"x".repeat(80)}`);
  const conv = (await rpc<string>(follower.jwt, "start_conversation", { _other: author.id })).body;
  const ch = sql(`select id from channels where price = 0 order by created_at limit 1`);
  const m = await ctxFor(browser, follower, { width: 390, height: 844 });
  const routes = ["/feed", "/explore", "/notifications", "/messages", `/messages/${conv}`, "/bookmarks", "/communities", "/communities/sky-watch",
    "/channels", `/channels/${ch}`, `/post/${pid}`, `/profile/${author.handle}`, `/profile/${author.handle}/followers`, "/settings", "/settings/privacy", "/settings/account", "/follow", "/more"];
  const bad: string[] = [];
  for (const r of routes) {
    await m.page.goto(r);
    await m.page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
    await m.page.waitForTimeout(500);
    const ov = await m.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (ov > 1) bad.push(`${r} overflows by ${ov}px`);
  }
  expect(bad).toEqual([]);
  await m.page.goto("/feed");
  // the floating compose button (the inline composer has its own "Post" button) → "Create" sheet
  await m.page.locator("button.fixed[aria-label='Create']").click();
  await m.page.getByRole("dialog", { name: "Create" }).getByRole("button", { name: /What.s happening/ }).click();
  const dlg = m.page.getByRole("dialog").filter({ has: m.page.getByRole("textbox") }).last();
  await dlg.getByRole("textbox").first().fill(`QA mobile compose ${stamp}`);
  await dlg.getByRole("button", { name: "Post", exact: true }).click();
  await expect(m.page.getByText("Your post was sent")).toBeVisible();
  await m.ctx.close();
});

test("S28 direct links and hard refresh work on every dynamic route", async ({ browser }) => {
  test.setTimeout(180_000);
  const pid = await post(author, `QA deep link ${stamp}`);
  const conv = (await rpc<string>(follower.jwt, "start_conversation", { _other: author.id })).body;
  const ch = sql(`select id from channels where price = 0 order by created_at limit 1`);
  const f = await ctxFor(browser, follower);
  const cases: [string, RegExp | string][] = [
    [`/post/${pid}`, `QA deep link ${stamp}`],
    [`/profile/${author.handle}`, `@${author.handle}`],
    [`/profile/${author.handle}/followers`, "Followers"],
    [`/profile/${author.handle}/following`, "Following"],
    ["/communities/sky-watch", "Sky Watch"],
    [`/channels/${ch}`, sql(`select title from channels where id = ${lit(ch)}`)],
    [`/channels/${ch}/aa1`, /lesson|Lesson/],
    [`/messages/${conv}`, /encrypted/i],
    ["/settings/privacy", "Protect your account"],
    [`/explore?q=${encodeURIComponent("#qa" + stamp)}`, /#qa|Top|Latest/],
    ["/legal/terms", "Terms"],
  ];
  for (const [path, expectText] of cases) {
    for (const how of ["direct", "refresh"] as const) {
      const resp = how === "direct" ? await f.page.goto(path) : await f.page.reload();
      expect(resp?.status(), `${how} ${path}`).toBe(200);
      await expect(f.page.getByText(expectText).first(), `${how} ${path}`).toBeVisible();
      expect(await f.page.getByText("This page doesn't exist").count(), `${how} ${path} rendered 404`).toBe(0);
      await expect(f.page.getByText(expectText).first(), `${how} ${path}`).toBeVisible();
    }
  }
  await f.ctx.close();
});

test("S29 network failure while posting: error shown, text kept, retry posts exactly once", async ({ browser }) => {
  const a = await ctxFor(browser, author);
  await compose(a.page, `QA offline post ${stamp}`);
  await a.ctx.setOffline(true);
  await postBtn(a.page).click();
  await expect(a.page.getByText(/Couldn.t send/)).toBeVisible();
  await expect(a.page.getByLabel("Share something you learned today")).toHaveValue(`QA offline post ${stamp}`);
  await a.ctx.setOffline(false);
  await postBtn(a.page).click();
  await expect(a.page.getByText("Your post was sent")).toBeVisible();
  expect(sql(`select count(*) from transmissions where content = ${lit(`QA offline post ${stamp}`)}`)).toBe("1");
  await a.ctx.close();
});

test("S30 network failure while reacting: optimistic state rolls back with an error; retry works", async ({ browser }) => {
  test.setTimeout(120_000);
  const pid = await post(author, `QA offline react ${stamp}`);
  const f = await ctxFor(browser, follower);
  await f.page.goto(`/post/${pid}`);
  const c = card(f.page, `QA offline react ${stamp}`);
  await expect(c).toBeVisible();
  await f.page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => undefined);
  await f.ctx.setOffline(true);
  const like = c.getByRole("button", { name: /^(Like|Reacted)/ });
  await like.click();
  await expect(f.page.getByText(/Couldn.t update/)).toBeVisible();
  await expect(like).toHaveAttribute("aria-pressed", "false");
  await f.ctx.setOffline(false);
  await like.click();
  await expect(like).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => sql(`select resonate_count from transmissions where id = ${lit(pid)}`)).toBe("1");
  await f.ctx.close();
});

// BUG QA-04 (P2): TransmissionCard shows a success toast after react() even when react() failed (it catches
// internally): offline "Save to Bookmarks" shows "Couldn't update" AND "Saved to Bookmarks"; same for Repost
// ("Transmission reposted") and "Not interested" (the card is hidden although nothing was saved).
test("S30b offline bookmark/repost/not-interested must not claim success", async ({ browser }) => {
  // QA-04 fixed: TransmissionCard.react() reports failure and the success toasts / hide are gated on it.
  test.setTimeout(120_000);
  const pid = await post(author, `QA offline codex ${stamp}`);
  const f = await ctxFor(browser, follower);
  await f.page.goto(`/post/${pid}`);
  await expect(card(f.page, `QA offline codex ${stamp}`)).toBeVisible();
  await f.page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => undefined);
  await f.ctx.setOffline(true);
  await card(f.page, `QA offline codex ${stamp}`).getByRole("button", { name: /Save to Bookmarks/ }).click();
  await expect(f.page.getByText(/Couldn.t update/)).toBeVisible();
  await f.page.waitForTimeout(1500); // the success toast is fired right after the failure toast
  expect(await f.page.getByText("Saved to Bookmarks").count()).toBe(0);
  await f.ctx.close();
});

test("S31 20 parallel toggle_reaction calls keep the counter equal to the reaction rows", async () => {
  const pid = await post(author, `QA concurrency ${stamp}`);
  const results = await Promise.all(Array.from({ length: 20 }, () => rpc(follower.jwt, "toggle_reaction", { _tid: pid, _type: "resonate", _variant: null, _on: null })));
  expect(results.every((r) => r.status === 200)).toBe(true);
  const [count, rows] = sql(`select resonate_count || '|' || (select count(*) from reactions where transmission_id = t.id and type = 'resonate') from transmissions t where id = ${lit(pid)}`).split("|");
  expect(count).toBe(rows);
  expect(Number(rows)).toBeLessThanOrEqual(1);
  // and 20 parallel explicit "on" from 20 different viewers count exactly 20? (use the 3 suite beings + author)
  const many = await Promise.all([follower, stranger, author].flatMap((u) => Array.from({ length: 7 }, () => rpc(u.jwt, "toggle_reaction", { _tid: pid, _type: "codex", _on: true }))));
  expect(many.every((r) => r.status === 200)).toBe(true);
  expect(sql(`select codex_count || '|' || (select count(*) from reactions where transmission_id = t.id and type = 'codex') from transmissions t where id = ${lit(pid)}`)).toBe("3|3");
});

test("S32 automation insert as postgres with back-dated created_at shows up without redeploy", async ({ browser, request }) => {
  const demo = sql(`select handle from profiles where is_demo and account_status = 'active' order by created_at limit 1`);
  const demoId = sql(`select id from profiles where handle = ${lit(demo)}`);
  const tag = `qaauto${stamp}`;
  const id = sql(`insert into transmissions (author_id, content, frequency_tag, created_at) values (${lit(demoId)}, ${lit(`QA automation ${stamp} #${tag}`)}, 'StarMessage', now() - interval '3 hours') returning id`);
  try {
    const g = await ctxFor(browser, null);
    await g.page.goto(`/post/${id}`);
    await expect(card(g.page, `QA automation ${stamp}`)).toBeVisible();
    await g.page.goto(`/explore?q=${encodeURIComponent("#" + tag)}`);
    await expect(card(g.page, `QA automation ${stamp}`)).toBeVisible();
    await g.page.goto(`/profile/${demo}`);
    await expect(card(g.page, `QA automation ${stamp}`)).toBeVisible();
    const html = await (await request.get(`/post/${id}`)).text();
    expect(html).toContain(`QA automation ${stamp}`); // SSR metadata / JSON-LD
    const latest = await rpc<{ items: { id: string }[]; next: unknown }>(null, "get_feed", { _kind: "latest", _limit: 100 });
    expect(latest.body.items.map((p) => p.id)).toContain(id);
    await g.ctx.close();
  } finally {
    sql(`delete from transmissions where id = ${lit(id)}`);
  }
});

test("S33 edit own post: content updated, Edited label shown, revision kept", async ({ browser }) => {
  const pid = await post(author, `QA edit me ${stamp}`);
  const a = await ctxFor(browser, author);
  await a.page.goto(`/post/${pid}`);
  await openMore(a.page, `QA edit me ${stamp}`);
  await a.page.getByRole("menuitem", { name: "Edit post" }).click();
  await a.page.getByLabel("Post text").fill(`QA edited ${stamp}`);
  await a.page.getByRole("dialog").getByRole("button", { name: /Save|Update/ }).click();
  await expect(card(a.page, `QA edited ${stamp}`)).toBeVisible();
  await a.page.reload();
  await expect(a.page.getByText(/Edited/).first()).toBeVisible();
  expect(sql(`select edit_count || '|' || (select count(*) from transmission_revisions where transmission_id = t.id) from transmissions t where id = ${lit(pid)}`)).toMatch(/^1\|1$/);
  await a.ctx.close();
});

test("S34 delete own reply; thread stays consistent", async ({ browser }) => {
  const root = await post(author, `QA delete thread ${stamp}`);
  const rid = await post(follower, `QA reply to delete ${stamp}`, { parent_id: root });
  const f = await ctxFor(browser, follower);
  await f.page.goto(`/post/${root}`);
  await openMore(f.page, `QA reply to delete ${stamp}`);
  await f.page.getByRole("menuitem", { name: "Delete" }).click();
  await f.page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(f.page.getByText(`QA reply to delete ${stamp}`)).toHaveCount(0);
  await expect.poll(() => sql(`select reply_count from transmissions where id = ${lit(root)}`)).toBe("0");
  expect(sql(`select count(*) from transmissions where id = ${lit(rid)} and deleted_at is null`)).toBe("0");
  await f.ctx.close();
});
