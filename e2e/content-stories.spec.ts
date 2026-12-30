// Content & stories (phase 2): the whole content world from three beings' points of view.
// Local stack only (expires stories and reads rows as postgres). Self-cleaning: the three throwaway beings
// are deleted in afterAll. Screenshots (1440 and 390) go to E2E_SHOTS when set.
//   E2E_SUPABASE_ANON_KEY=… npx playwright test e2e/content-stories.spec.ts --project=desktop
import { closeSync, ftruncateSync, mkdirSync, openSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, expect, type Browser, type Page } from "@playwright/test";
import { cleanupUsers, lit, newUser, noHorizontalScroll, post, restCall, rpc, sql, stamp, type QaUser } from "./qa-helpers";

test.describe.configure({ timeout: Number(process.env.E2E_TIMEOUT_MS || 900_000) });     // the machine is shared: dev-server compiles under load can take minutes

const SHOTS = process.env.E2E_SHOTS || "";
const MEDIA = process.env.E2E_MEDIA || "";
const media = (f: string) => path.join(MEDIA, f);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };

let A: QaUser; // author
let B: QaUser; // follows A
let C: QaUser; // stranger

test.beforeAll(async () => {
  test.skip(!MEDIA, "E2E_MEDIA must point to a folder with story.png, photo.jpg and clip.webm");
  A = await newUser("ca");
  B = await newUser("cb");
  C = await newUser("cc");
  expect((await rpc(B.jwt, "follow_user", { _target: A.id })).status).toBe(200);
  // The rail is shown only when someone else has a live burst: give it one.
  const guide = await newUser("cg");
  await rpc(A.jwt, "follow_user", { _target: guide.id });
  await post(guide, `CS rail seed ${stamp}`, { is_burst: true });
});
test.afterAll(() => cleanupUsers());

// UI sign-in that survives a dev-server recompile (other work in the repo can trigger a full reload mid-form).
async function uiSignIn(page: Page, u: { email: string; password: string }) {
  for (let attempt = 0; ; attempt++) {
    try {
      await page.goto("/auth");
      await page.getByLabel("Email").fill(u.email);
      await page.getByLabel("Password", { exact: true }).fill(u.password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.waitForURL(/\/(feed|onboarding)/, { timeout: 45_000 });
      return;
    } catch (e) { if (attempt >= 2) throw e; }
  }
}

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
async function ctxFor(browser: Browser, u: QaUser | null, opts: { viewport?: { width: number; height: number }; touch?: boolean; reducedMotion?: boolean } = {}) {
  const ctx = await browser.newContext({
    viewport: opts.viewport ?? DESKTOP, hasTouch: !!opts.touch, isMobile: !!opts.touch,
    reducedMotion: opts.reducedMotion ? "reduce" : "no-preference", permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await ctx.newPage();
  if (u) await uiSignIn(page, u);
  return { ctx, page };
}
const card = (page: Page, text: string) => page.locator("article", { hasText: text }).first();
const viewer = (page: Page) => page.getByTestId("story-viewer");
/** The visible text/caption of the current story (the viewer also announces it in a live region). */
const storyText = (page: Page, t: string) => viewer(page).locator("p:not(.sr-only)", { hasText: t });
const count = (q: string) => Number(sql(q));
const notif = (to: QaUser, from: QaUser, type: string) =>
  count(`select count(*) from notifications where user_id = ${lit(to.id)} and actor_id = ${lit(from.id)} and type = ${lit(type)}`);

async function openRailStory(page: Page, name: RegExp) {
  await page.goto("/feed");
  const tile = page.getByRole("region", { name: "Stories" }).getByRole("button", { name });
  await expect(tile).toBeVisible({ timeout: 60_000 });
  await tile.click();
  await expect(viewer(page)).toBeVisible();
}

// ── A. stories ──────────────────────────────────────────────────────────────────────────────────
test("story lifecycle: A posts a photo story → B and C view → A sees “Seen by 2” with both names → expiry → archive", async ({ browser }) => {
  const text = `CS story ${stamp}`;
  const a = await ctxFor(browser, A);

  // A shares a photo story, with an image description.
  await a.page.goto("/feed");
  // The rail opens the camera (e2e/lens.spec.ts); a photo with a description goes through the composer.
  await expect(a.page.getByRole("region", { name: "Stories" }).getByRole("button", { name: "Share a story" })).toBeVisible();
  await a.page.getByLabel("What's on your mind?").click();
  await a.page.locator('input[type="file"]').first().setInputFiles(media("story.png"));
  await a.page.getByRole("button", { name: "Story", exact: true }).click();
  await a.page.getByRole("button", { name: "Add description to photo 1" }).click();
  await a.page.getByLabel(/Description of photo 1/).fill("A colourful test pattern");
  await a.page.getByLabel("What's on your mind?").fill(text);
  await shot(a.page, "01-compose-burst-1440");
  await a.page.getByRole("button", { name: "Post", exact: true }).last().click();
  await expect(a.page.getByText("Story shared for 24 hours")).toBeVisible({ timeout: 60_000 });
  const sid = sql(`select id from transmissions where content = ${lit(text)}`);
  expect(sql(`select is_burst::text || '|' || (expires_at between now() + interval '23 hours' and now() + interval '25 hours')::text || '|' || media_alt[1] || '|' || post_type from transmissions where id = ${lit(sid)}`))
    .toBe("true|true|A colourful test pattern|image");
  // own story first in the rail, without a reload
  await expect(a.page.getByRole("region", { name: "Stories" }).getByRole("button", { name: "Your stories, 1 live" })).toBeVisible();
  // the author's own view is never counted
  await a.page.getByRole("button", { name: "Your stories, 1 live" }).click();
  await expect(a.page.getByTestId("story-seen-by")).toHaveText(/Seen by 0/);
  await a.page.keyboard.press("Escape");
  await expect(viewer(a.page)).toBeHidden();
  expect(count(`select count(*) from story_views where transmission_id = ${lit(sid)}`)).toBe(0);

  // B (follower) views it in the full-screen viewer: resonate + reply; seen state is stored on the server.
  const b = await ctxFor(browser, B);
  await openRailStory(b.page, new RegExp(`Stories by @${A.handle}, new`));
  await expect(viewer(b.page).getByRole("img", { name: "A colourful test pattern" })).toBeVisible();
  await expect.poll(() => count(`select count(*) from story_views where transmission_id = ${lit(sid)} and viewer_id = ${lit(B.id)}`)).toBe(1);
  await expect(viewer(b.page).getByTestId("story-seen-by")).toHaveCount(0);        // no viewer list for viewers
  await viewer(b.page).getByRole("button", { name: "Pause" }).click();
  await shot(b.page, "02-viewer-other-1440");
  await viewer(b.page).getByTestId("story-resonate").click();
  await expect(viewer(b.page).getByTestId("story-resonate")).toHaveAttribute("aria-pressed", "true");
  await viewer(b.page).getByLabel(`Reply to ${A.name}`).fill(`CS story reply ${stamp}`);
  await viewer(b.page).getByRole("button", { name: "Send reply" }).click();
  await expect(b.page.getByText("Reply sent")).toBeVisible();
  // share: copy link
  await viewer(b.page).getByRole("button", { name: "Share story" }).click();
  await b.page.getByRole("menuitem", { name: "Copy link" }).click();
  expect(await b.page.evaluate(() => navigator.clipboard.readText())).toContain(`/post/${sid}`);
  // send in a DM opens the existing friend picker above the viewer
  await viewer(b.page).getByRole("button", { name: "Share story" }).click();
  await b.page.getByRole("menuitem", { name: "Send in a message" }).click();
  await expect(b.page.getByRole("dialog", { name: "Send to a friend" })).toBeVisible();
  await b.page.getByRole("dialog", { name: "Send to a friend" }).getByRole("button", { name: "Close" }).click();
  await b.page.keyboard.press("Escape");
  await expect(viewer(b.page)).toBeHidden();
  expect(count(`select resonate_count from transmissions where id = ${lit(sid)}`)).toBe(1);
  expect(sql(`select (expires_at = (select expires_at from transmissions where id = ${lit(sid)}))::text from transmissions where content = ${lit(`CS story reply ${stamp}`)}`)).toBe("true");
  expect(notif(A, B, "reaction")).toBe(1);
  expect(notif(A, B, "comment")).toBe(1);
  // seen ring after a reload (server-side state, a fresh page)
  await b.page.goto("/feed");
  await expect(b.page.getByRole("region", { name: "Stories" }).getByRole("button", { name: new RegExp(`Stories by @${A.handle}, seen`) })).toBeVisible({ timeout: 60_000 });
  // viewing twice never adds a second row
  await b.page.getByRole("button", { name: new RegExp(`Stories by @${A.handle}, seen`) }).click();
  await expect(viewer(b.page)).toBeVisible();
  await b.page.keyboard.press("Escape");

  // C (stranger, phone, keyboard-free tap navigation) views it too.
  const c = await ctxFor(browser, C, { viewport: PHONE, touch: true });
  await openRailStory(c.page, new RegExp(`Stories by @${A.handle}, new`));
  await expect.poll(() => count(`select count(*) from story_views where transmission_id = ${lit(sid)} and viewer_id = ${lit(C.id)}`)).toBe(1);
  await viewer(c.page).getByRole("button", { name: "Pause" }).click();
  await shot(c.page, "03-viewer-other-390");
  await noHorizontalScroll(c.page);
  await viewer(c.page).getByRole("button", { name: "Close stories" }).click();

  // The viewer list is the author's only — REST and RPC agree.
  expect((await rpc(B.jwt, "get_story_viewers", { _tid: sid })).status).toBe(403);
  expect(((await restCall(B.jwt, `story_views?transmission_id=eq.${sid}&select=viewer_id`)).body as { viewer_id: string }[]).map((r) => r.viewer_id)).toEqual([B.id]);
  expect((await restCall(null, `story_views?select=viewer_id`)).status).toBeGreaterThanOrEqual(400);
  expect((await restCall(B.jwt, "story_views", { method: "POST", body: JSON.stringify({ transmission_id: sid, viewer_id: C.id }) })).status).toBe(403);
  expect(count(`select count(*) from story_views where transmission_id = ${lit(sid)}`)).toBe(2);

  // A sees "Seen by 2" and both names.
  await a.page.goto("/feed");
  await a.page.getByRole("button", { name: "Your stories, 1 live" }).click();
  await expect(a.page.getByTestId("story-seen-by")).toHaveText(/Seen by 2/);
  await a.page.getByTestId("story-seen-by").click();
  const list = a.page.getByTestId("story-viewers");
  await expect(list.getByRole("heading", { name: "Seen by 2" })).toBeVisible();
  await expect(list.getByText(B.name)).toBeVisible();
  await expect(list.getByText(C.name)).toBeVisible();
  await shot(a.page, "04-seen-by-2-1440");
  await a.page.keyboard.press("Escape");
  await a.page.keyboard.press("Escape");
  await expect(viewer(a.page)).toBeHidden();

  // Blocked pair: C disappears from A's list and count (and comes back when unblocked).
  expect((await rpc(A.jwt, "set_block", { _target: C.id, _blocked: true })).status).toBe(200);
  const blocked = (await rpc<{ count: number; items: { id: string }[] }>(A.jwt, "get_story_viewers", { _tid: sid })).body;
  expect(blocked.count).toBe(1);
  expect(blocked.items.map((i) => i.id)).toEqual([B.id]);
  expect((await rpc<{ post: unknown }>(C.jwt, "get_thread", { _id: sid })).body.post).toBeNull();
  expect((await rpc(A.jwt, "set_block", { _target: C.id, _blocked: false })).status).toBe(200);

  // /post/<id> before expiry: B sees it as a post with the expiry note; no viewer count for B.
  await b.page.goto(`/post/${sid}`);
  await expect(card(b.page, text)).toBeVisible();
  await expect(card(b.page, text).getByText(/Disappears in/)).toBeVisible();
  await expect(card(b.page, text).getByText(/Seen by/)).toHaveCount(0);
  await a.page.goto(`/post/${sid}`);
  await expect(card(a.page, text).getByRole("button", { name: "Seen by 2" })).toBeVisible();

  // Expire it (as postgres, like time passing).
  sql(`update transmissions set expires_at = now() - interval '1 minute' where id = ${lit(sid)} or parent_id = ${lit(sid)}`);
  await b.page.goto(`/post/${sid}`);
  await expect(b.page.getByText("This post is unavailable")).toBeVisible({ timeout: 60_000 });
  await b.page.goto("/feed");
  await expect(b.page.getByRole("region", { name: "Stories" })).toBeVisible({ timeout: 60_000 });
  await expect(b.page.getByRole("button", { name: new RegExp(`Stories by @${A.handle}`) })).toHaveCount(0);
  expect((await rpc<{ recorded: boolean }>(B.jwt, "record_story_view", { _tid: sid })).body.recorded).toBe(false);
  await shot(b.page, "05-expired-gone-for-B-1440");

  // The author keeps it: direct link and the archive, with the viewer list.
  await a.page.goto(`/post/${sid}`);
  await expect(card(a.page, text).getByText(/Expired — in your archive/)).toBeVisible({ timeout: 60_000 });
  await a.page.goto("/stories/archive");
  await expect(a.page.getByRole("heading", { name: "Story archive" })).toBeVisible({ timeout: 60_000 });
  await expect(a.page.getByText("Expired").first()).toBeVisible();
  await expect(a.page.getByRole("button", { name: "Seen by 2. Show viewers" })).toBeVisible();
  await shot(a.page, "06-archive-1440");
  await a.page.setViewportSize(PHONE);
  await noHorizontalScroll(a.page);
  await shot(a.page, "06-archive-390");
  await a.page.setViewportSize(DESKTOP);
  await a.page.getByRole("button", { name: "Seen by 2. Show viewers" }).click();
  await expect(a.page.getByTestId("story-viewers").getByText(B.name)).toBeVisible();
  await a.page.getByRole("button", { name: "Close viewers" }).click();
  // …and nobody else can open the archive of another being
  await b.page.goto("/stories/archive");
  await expect(b.page.getByText(text)).toHaveCount(0);

  // Delete from the archive viewer.
  await a.page.getByRole("button", { name: /Open story from/ }).first().click();
  await expect(viewer(a.page)).toBeVisible();
  await viewer(a.page).getByRole("button", { name: "Delete story" }).click();
  await a.page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(a.page.getByText("Your story was deleted")).toBeVisible();
  // it had a reply, so it is tombstoned: content gone, never listed again
  expect(sql(`select (deleted_at is not null)::text || '|' || content || '|' || cardinality(media_urls) from transmissions where id = ${lit(sid)}`)).toBe("true||0");
  expect((await rpc<{ items: { id: string }[] }>(A.jwt, "get_my_bursts")).body.items.map((i) => i.id)).not.toContain(sid);

  await Promise.all([a.ctx.close(), b.ctx.close(), c.ctx.close()]);
});

test("story viewer: text + video stories, keyboard navigation, reduced motion, delete while live", async ({ browser }) => {
  const a = await ctxFor(browser, A);
  // a text story and a video story through the composer
  await a.page.goto("/feed");
  const box = a.page.getByLabel("What's on your mind?");
  await box.click(); await box.fill(`CS text story ${stamp}`);
  await a.page.getByRole("button", { name: "Story", exact: true }).click();
  await a.page.getByRole("button", { name: "Post", exact: true }).last().click();
  await expect.poll(() => count(`select count(*) from transmissions where content = ${lit(`CS text story ${stamp}`)} and is_burst`), { timeout: 60_000 }).toBe(1);
  await expect(box).toHaveValue("");
  await box.click(); await box.fill(`CS video story ${stamp}`);
  await a.page.locator('input[type="file"]').first().setInputFiles(media("clip.webm"));
  await a.page.getByRole("button", { name: "Story", exact: true }).click();
  await a.page.getByRole("button", { name: "Post", exact: true }).last().click();
  await expect.poll(() => count(`select count(*) from transmissions where content = ${lit(`CS video story ${stamp}`)} and is_burst`), { timeout: 60_000 }).toBe(1);
  const vid = sql(`select id from transmissions where content = ${lit(`CS video story ${stamp}`)}`);
  expect(sql(`select post_type || '|' || (media_urls[1] ~ '\\.webm$')::text from transmissions where id = ${lit(vid)}`)).toBe("video|true");

  // B walks through A's group with the keyboard only.
  const b = await ctxFor(browser, B);
  await openRailStory(b.page, new RegExp(`Stories by @${A.handle}, new`));
  const v = viewer(b.page);
  await expect(storyText(b.page, `CS text story ${stamp}`)).toBeVisible();
  await expect(v.getByRole("button", { name: "Pause" })).toBeFocused();                   // focus moves into the dialog
  await b.page.keyboard.press("Space");                                                    // pause / play from the keyboard
  await expect(v.getByRole("button", { name: "Play" })).toBeFocused();
  await b.page.keyboard.press("Space");
  await expect(v.getByRole("button", { name: "Pause" })).toBeFocused();
  await b.page.keyboard.press("ArrowRight");
  await expect(storyText(b.page, `CS video story ${stamp}`)).toBeVisible();
  const playing = await v.locator("video").evaluate(async (el: HTMLVideoElement) => {
    for (let i = 0; i < 80 && (el.readyState < 2 || el.currentTime === 0); i++) await new Promise((r) => setTimeout(r, 100));
    return { ready: el.readyState, t: el.currentTime, w: el.videoWidth, muted: el.muted };
  });
  expect(playing.ready).toBeGreaterThanOrEqual(2);
  expect(playing.w).toBe(360);
  expect(playing.t).toBeGreaterThan(0);
  expect(playing.muted).toBe(true);
  await v.getByRole("button", { name: "Turn sound on" }).click();
  await expect(v.getByRole("button", { name: "Turn sound off" })).toBeVisible();
  await b.page.keyboard.press("ArrowLeft");
  await expect(storyText(b.page, `CS text story ${stamp}`)).toBeVisible();
  await b.page.keyboard.press("Escape");
  await expect(v).toBeHidden();
  await expect.poll(() => count(`select count(*) from story_views sv join transmissions t on t.id = sv.transmission_id where t.author_id = ${lit(A.id)} and sv.viewer_id = ${lit(B.id)} and t.content like ${lit(`CS % story ${stamp}`)}`)).toBe(2);

  // Reduced motion: nothing auto-advances; the being moves on their own.
  const c = await ctxFor(browser, C, { reducedMotion: true, viewport: PHONE, touch: true });
  await openRailStory(c.page, new RegExp(`Stories by @${A.handle}, new`));
  await expect(viewer(c.page).getByText(/Autoplay is off/)).toBeVisible();
  await expect(viewer(c.page).getByRole("button", { name: "Play" })).toBeVisible();
  await c.page.waitForTimeout(7000);                                                        // longer than a slide
  await expect(storyText(c.page, `CS text story ${stamp}`)).toBeVisible();
  await shot(c.page, "07-viewer-reduced-motion-390");
  // hold = pause (no navigation), tap right = next
  const box2 = await viewer(c.page).getByTestId("story-surface").boundingBox();
  if (!box2) throw new Error("no story surface");
  await viewer(c.page).getByTestId("story-surface").dispatchEvent("pointerdown", { button: 0, pointerType: "touch", clientX: box2.x + box2.width * 0.8, clientY: box2.y + box2.height / 2 });
  await c.page.waitForTimeout(500);
  await viewer(c.page).getByTestId("story-surface").dispatchEvent("pointerup", { button: 0, pointerType: "touch", clientX: box2.x + box2.width * 0.8, clientY: box2.y + box2.height / 2 });
  await expect(storyText(c.page, `CS text story ${stamp}`)).toBeVisible();
  await c.page.touchscreen.tap(box2.x + box2.width * 0.8, box2.y + box2.height / 2);
  await expect(storyText(c.page, `CS video story ${stamp}`)).toBeVisible();
  await viewer(c.page).getByRole("button", { name: "Close stories" }).click();

  // A deletes the live video story from the viewer: it leaves the rail for everyone at once.
  await a.page.goto("/feed");
  await a.page.getByRole("button", { name: "Your stories, 2 live" }).click();
  await viewer(a.page).getByRole("button", { name: "Pause" }).click();                     // the clip is 3 s long: hold it while we look
  await a.page.keyboard.press("ArrowRight");
  await expect(storyText(a.page, `CS video story ${stamp}`)).toBeVisible();
  await expect(viewer(a.page).getByTestId("story-seen-by")).toHaveText(/Seen by 2/);
  await shot(a.page, "08-viewer-own-video-1440");
  await viewer(a.page).getByRole("button", { name: "Delete story" }).click();
  await a.page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(a.page.getByText("Your story was deleted")).toBeVisible();
  expect(count(`select count(*) from transmissions where id = ${lit(vid)}`)).toBe(0);
  expect(count(`select count(*) from story_views where transmission_id = ${lit(vid)}`)).toBe(0);
  const rail = (await rpc<{ id: string }[]>(B.jwt, "get_bursts")).body.map((p) => p.id);
  expect(rail).not.toContain(vid);
  await Promise.all([a.ctx.close(), b.ctx.close(), c.ctx.close()]);
});

// ── B. posts, comments, reactions ───────────────────────────────────────────────────────────────
test("post with photo + alt text, @mention autocomplete, hashtag; edit shows “Edited”; mentions notify; e-mail addresses do not", async ({ browser }) => {
  const a = await ctxFor(browser, A);
  await a.page.goto("/feed");
  const box = a.page.getByLabel("What's on your mind?");
  await box.click();
  // type "@<prefix>" and pick B from the list with the keyboard only
  await box.pressSequentially(`CS photo ${stamp} #cs${stamp} hello @${B.handle.slice(0, 6)}`, { delay: 15 });
  const options = a.page.getByRole("listbox", { name: "Mention a being" });
  await expect(options.getByRole("option", { name: new RegExp(`@${B.handle}`) })).toBeVisible({ timeout: 30_000 });
  await shot(a.page, "09-mention-autocomplete-1440");
  const idx = await options.getByRole("option").evaluateAll((els, h) => els.findIndex((e) => e.textContent?.includes("@" + h)), B.handle);
  for (let i = 0; i < idx; i++) await a.page.keyboard.press("ArrowDown");
  await a.page.keyboard.press("Enter");
  await expect(box).toHaveValue(`CS photo ${stamp} #cs${stamp} hello @${B.handle} `);
  await box.pressSequentially(`mail support@${C.handle}.com`);
  await a.page.locator('input[type="file"]').first().setInputFiles(media("photo.jpg"));
  await a.page.getByRole("button", { name: "Add description to photo 1" }).click();
  await a.page.getByLabel(/Description of photo 1/).fill("A fractal coastline in blue and gold");
  await a.page.getByRole("button", { name: "Done", exact: true }).click();
  await a.page.getByRole("button", { name: "Post", exact: true }).last().click();
  await expect(a.page.getByText("Your post was sent")).toBeVisible({ timeout: 60_000 });
  const pid = sql(`select id from transmissions where content like ${lit(`CS photo ${stamp}%`)}`);
  expect(sql(`select media_alt[1] || '|' || post_type from transmissions where id = ${lit(pid)}`)).toBe("A fractal coastline in blue and gold|image");
  // mention row + notification for B only; "support@<c>.com" is an address, not a mention (QA-20)
  expect(sql(`select string_agg(p.handle, ',') from mentions m join profiles p on p.id = m.mentioned_id where m.transmission_id = ${lit(pid)}`)).toBe(B.handle);
  expect(notif(B, A, "mention")).toBe(1);
  expect(notif(C, A, "mention")).toBe(0);

  await a.page.goto(`/post/${pid}`);
  const c = card(a.page, `CS photo ${stamp}`);
  await expect(c.getByRole("img", { name: "A fractal coastline in blue and gold" })).toBeVisible({ timeout: 60_000 });
  await c.getByRole("button", { name: "Show description of photo 1" }).click();
  await expect(c.getByText("Photo description:")).toBeVisible();
  // hashtag and mention links are underlined (not told apart by colour alone, QA-18)
  for (const name of [`#cs${stamp}`, `@${B.handle}`]) {
    expect(await c.getByRole("link", { name, exact: true }).evaluate((el) => getComputedStyle(el).textDecorationLine)).toContain("underline");
  }
  await expect(c.getByText(`support@${C.handle}.com`)).toBeVisible();
  await expect(c.getByRole("link", { name: `@${C.handle}` })).toHaveCount(0);
  await shot(a.page, "10-post-alt-1440");

  // edit: text changes, "Edited" label, one revision, mentions follow the text (C added → notified once)
  await c.getByRole("button", { name: "More", exact: true }).click();
  await a.page.getByRole("menuitem", { name: "Edit post" }).click();
  await a.page.getByLabel("Post text").fill(`CS photo ${stamp} edited, hi @${C.handle}`);
  await a.page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(a.page.getByText("Post updated")).toBeVisible();
  await expect(card(a.page, `CS photo ${stamp} edited`).getByText("Edited", { exact: true })).toBeVisible();
  expect(sql(`select edit_count || '|' || (select count(*) from transmission_revisions where transmission_id = t.id) || '|' || media_alt[1] from transmissions t where id = ${lit(pid)}`)).toBe("1|1|A fractal coastline in blue and gold");
  expect(sql(`select string_agg(p.handle, ',') from mentions m join profiles p on p.id = m.mentioned_id where m.transmission_id = ${lit(pid)}`)).toBe(C.handle);
  expect(notif(C, A, "mention")).toBe(1);
  // another being sees the edit and the label after a reload
  const b = await ctxFor(browser, B, { viewport: PHONE, touch: true });
  await b.page.goto(`/post/${pid}`);
  await expect(card(b.page, `CS photo ${stamp} edited`).getByText("Edited", { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(card(b.page, `CS photo ${stamp} edited`).getByRole("img", { name: "A fractal coastline in blue and gold" })).toBeVisible();
  await noHorizontalScroll(b.page);
  await shot(b.page, "10-post-alt-390");
  await Promise.all([a.ctx.close(), b.ctx.close()]);
});

test("video post: upload, limits and playback", async ({ browser }) => {
  const a = await ctxFor(browser, A);
  await a.page.goto("/feed");
  const box = a.page.getByLabel("What's on your mind?");
  await box.click(); await box.fill(`CS video post ${stamp}`);
  const input = a.page.locator('input[type="file"]').first();
  // over the limit: refused in the browser, nothing uploaded
  const big = path.join(os.tmpdir(), `cs-big-${stamp}.webm`);
  const fd = openSync(big, "w"); ftruncateSync(fd, 51 * 1024 * 1024); closeSync(fd);          // sparse 51 MB file
  await input.setInputFiles(big);
  rmSync(big, { force: true });
  await expect(a.page.getByText("Videos up to 50 MB.")).toBeVisible();
  await input.setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(a.page.getByText("Unsupported file")).toBeVisible();
  await input.setInputFiles(media("clip.webm"));
  await a.page.getByRole("button", { name: "Post", exact: true }).last().click();
  await expect(a.page.getByText("Your post was sent")).toBeVisible({ timeout: 60_000 });
  const pid = sql(`select id from transmissions where content = ${lit(`CS video post ${stamp}`)}`);
  expect(sql(`select post_type from transmissions where id = ${lit(pid)}`)).toBe("video");
  // the bucket enforces the same limits whatever the client says
  expect(sql(`select file_size_limit || '|' || ('video/webm' = any(allowed_mime_types))::text || '|' || ('application/pdf' = any(allowed_mime_types))::text from storage.buckets where id = 'post-media'`)).toBe("52428800|true|false");
  const b = await ctxFor(browser, B);
  await b.page.goto(`/post/${pid}`);
  const v = card(b.page, `CS video post ${stamp}`).locator("video");
  await expect(v).toBeVisible({ timeout: 60_000 });
  const st = await v.evaluate(async (el: HTMLVideoElement) => {
    el.muted = true; await el.play();
    for (let i = 0; i < 80 && el.currentTime < 0.3; i++) await new Promise((r) => setTimeout(r, 100));
    return { t: el.currentTime, w: el.videoWidth, d: el.duration };
  });
  expect(st.w).toBe(360); expect(st.t).toBeGreaterThan(0.2); expect(st.d).toBeGreaterThan(2);
  await shot(b.page, "11-video-post-1440");
  await Promise.all([a.ctx.close(), b.ctx.close()]);
});

test("reactions: glyph change by keyboard and long-press, exact counts after like/unlike races from three beings", async ({ browser }) => {
  const pid = await post(A, `CS react ${stamp}`);
  const b = await ctxFor(browser, B);
  await b.page.goto(`/post/${pid}`);
  const like = card(b.page, `CS react ${stamp}`).getByRole("button", { name: /^(Like|Reacted)/ });
  await like.click();
  await expect(like).toHaveAttribute("aria-pressed", "true");
  // keyboard: ArrowUp opens the picker, arrows move, Enter chooses → the glyph CHANGES (QA-02, QA-09)
  await like.focus();
  await b.page.keyboard.press("ArrowUp");
  const menu = b.page.getByRole("menu", { name: "Choose a reaction" });
  await expect(menu.getByRole("menuitemradio", { name: /^\w+, selected/ })).toBeFocused();
  await shot(b.page, "12-glyph-picker-keyboard-1440");
  await b.page.keyboard.press("ArrowRight");
  await b.page.keyboard.press("ArrowRight");
  await expect(menu.getByRole("menuitemradio", { name: "Awe" })).toBeFocused();
  await b.page.keyboard.press("Enter");
  await expect.poll(() => sql(`select variant || '|' || (select resonate_count from transmissions where id = r.transmission_id) from reactions r where transmission_id = ${lit(pid)} and user_id = ${lit(B.id)} and type = 'resonate'`)).toBe("awe|1");
  await expect(card(b.page, `CS react ${stamp}`).getByRole("button", { name: /^Reacted: Awe, 1/ })).toBeFocused();
  // Escape closes the picker and returns focus
  await b.page.keyboard.press("ArrowUp");
  await expect(menu).toBeVisible();
  await b.page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  // touch: long-press opens the picker; the press itself does not toggle the reaction
  const c = await ctxFor(browser, C, { viewport: PHONE, touch: true });
  await c.page.goto(`/post/${pid}`);
  const likeC = card(c.page, `CS react ${stamp}`).getByRole("button", { name: /^(Like|Reacted)/ });
  await expect(likeC).toBeVisible({ timeout: 60_000 });
  await likeC.dispatchEvent("pointerdown", { pointerType: "touch", button: 0, isPrimary: true });
  await c.page.waitForTimeout(650);
  await likeC.dispatchEvent("pointerup", { pointerType: "touch", button: 0, isPrimary: true });
  const menuC = c.page.getByRole("menu", { name: "Choose a reaction" });
  await expect(menuC).toBeVisible();
  await shot(c.page, "12-glyph-picker-longpress-390");
  expect(count(`select count(*) from reactions where transmission_id = ${lit(pid)} and user_id = ${lit(C.id)}`)).toBe(0);
  await menuC.getByRole("menuitemradio", { name: "Laugh" }).tap();
  await expect.poll(() => sql(`select variant from reactions where transmission_id = ${lit(pid)} and user_id = ${lit(C.id)} and type = 'resonate'`)).toBe("laugh");
  await menuC.waitFor({ state: "hidden" });
  // a short tap afterwards is a normal toggle (the long-press flag does not swallow it)
  await c.page.waitForTimeout(500);
  await card(c.page, `CS react ${stamp}`).getByRole("button", { name: /^Reacted: Laugh/ }).tap();
  await expect.poll(() => count(`select count(*) from reactions where transmission_id = ${lit(pid)} and user_id = ${lit(C.id)}`)).toBe(0);

  // races: three beings hammer like/unlike in parallel; the counter always equals the rows.
  const users = [A, B, C];
  for (let round = 0; round < 3; round++) {
    await Promise.all(users.flatMap((u) => Array.from({ length: 8 }, (_, i) =>
      rpc(u.jwt, "toggle_reaction", { _tid: pid, _type: "resonate", _variant: i % 2 ? "ignite" : null, _on: round === 2 ? true : null }))));
    expect(sql(`select (resonate_count = (select count(*) from reactions where transmission_id = t.id and type = 'resonate'))::text from transmissions t where id = ${lit(pid)}`)).toBe("true");
  }
  expect(count(`select resonate_count from transmissions where id = ${lit(pid)}`)).toBe(3);        // round 3 forced "on" for all three
  await Promise.all(users.map((u) => rpc(u.jwt, "toggle_reaction", { _tid: pid, _type: "resonate", _variant: null, _on: false })));
  expect(count(`select resonate_count from transmissions where id = ${lit(pid)}`)).toBe(0);
  await b.page.reload();
  await expect(card(b.page, `CS react ${stamp}`).getByRole("button", { name: /^Like, 0/ })).toBeVisible({ timeout: 60_000 });
  await Promise.all([b.ctx.close(), c.ctx.close()]);
});

test("failed reactions never claim success (offline): no toast, no hidden card", async ({ browser }) => {
  const pid = await post(A, `CS offline ${stamp}`);
  const b = await ctxFor(browser, B);
  await b.page.goto(`/post/${pid}`);
  const c = card(b.page, `CS offline ${stamp}`);
  await expect(c).toBeVisible({ timeout: 60_000 });
  await b.page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
  await b.ctx.setOffline(true);
  await c.getByRole("button", { name: /Save to Bookmarks/ }).click();
  await expect(b.page.getByText(/Couldn.t update/).first()).toBeVisible();
  await c.getByRole("button", { name: /^Repost/ }).click();
  await b.page.getByRole("menuitem", { name: /^Repost/ }).click();
  await c.getByRole("button", { name: "More", exact: true }).click();
  await b.page.getByRole("menuitem", { name: "Not interested in this post" }).click();
  await b.page.waitForTimeout(2500);
  expect(await b.page.getByText("Saved to Bookmarks").count()).toBe(0);
  expect(await b.page.getByText(/Reposted to your feed/).count()).toBe(0);
  expect(await b.page.getByText(/fewer posts like this/).count()).toBe(0);
  await expect(c).toBeVisible();                                                           // still there: nothing was saved
  await expect(b.page.getByText("This post is hidden for you.")).toHaveCount(0);
  await b.ctx.setOffline(false);
  expect(count(`select count(*) from reactions where transmission_id = ${lit(pid)}`)).toBe(0);
  await b.ctx.close();
});

test("comments: reply, reply to a reply, tag in a comment, deep-reply notification for the root author (once)", async ({ browser }) => {
  const pid = await post(A, `CS thread root ${stamp}`);
  const b = await ctxFor(browser, B);
  await b.page.goto(`/post/${pid}`);
  const replyBox = b.page.getByLabel("Post your reply");
  await replyBox.click();
  await replyBox.pressSequentially(`CS reply one ${stamp} cc @${C.handle.slice(0, 6)}`, { delay: 15 });
  await expect(b.page.getByRole("option", { name: new RegExp(`@${C.handle}`) })).toBeVisible({ timeout: 30_000 });   // autocomplete in the reply box
  await b.page.getByRole("option", { name: new RegExp(`@${C.handle}`) }).click();
  await b.page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(b.page.getByText("Your reply was sent")).toBeVisible({ timeout: 60_000 });
  await expect(card(b.page, `CS reply one ${stamp}`)).toBeVisible();
  const r1 = sql(`select id from transmissions where content like ${lit(`CS reply one ${stamp}%`)}`);
  expect(notif(A, B, "comment")).toBeGreaterThanOrEqual(1);
  expect(count(`select count(*) from notifications where user_id = ${lit(C.id)} and actor_id = ${lit(B.id)} and type = 'mention' and entity_id = ${lit(r1)}`)).toBe(1);   // tag in a comment

  // C replies to B's reply twice (deeper in A's thread), then once more a level below.
  const c = await ctxFor(browser, C);
  await c.page.goto(`/post/${r1}`);
  for (const t of [`CS deep one ${stamp}`, `CS deep two ${stamp}`]) {
    const rb = c.page.getByLabel("Post your reply");
    await rb.click(); await rb.fill(t);
    await c.page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(card(c.page, t)).toBeVisible({ timeout: 60_000 });
  }
  // (A, B and C are shared by every test in this file: count only this thread's notifications)
  const inThread = `user_id = ${lit(A.id)} and actor_id = ${lit(C.id)} and payload ->> 'root_id' = ${lit(pid)}`;
  expect(count(`select count(*) from notifications where ${inThread}`)).toBe(1);           // root author: once per replier, not per reply
  expect(sql(`select type || '|' || (payload ->> 'thread') from notifications where ${inThread}`)).toBe("comment|true");
  expect(count(`select count(*) from notifications where user_id = ${lit(B.id)} and actor_id = ${lit(C.id)} and type = 'reply' and payload ->> 'parent_id' = ${lit(r1)}`)).toBe(2);   // direct parent: every reply
  expect(sql(`select reply_count from transmissions where id = ${lit(r1)}`)).toBe("2");

  // The whole thread renders nested for A; counts are exact.
  const a = await ctxFor(browser, A);
  await a.page.goto(`/post/${pid}`);
  await expect(card(a.page, `CS reply one ${stamp}`)).toBeVisible({ timeout: 60_000 });
  await a.page.getByRole("button", { name: "Show 2 replies" }).click();
  await expect(card(a.page, `CS deep two ${stamp}`)).toBeVisible();
  await shot(a.page, "13-thread-1440");
  await a.page.setViewportSize(PHONE);
  await noHorizontalScroll(a.page);
  await shot(a.page, "13-thread-390");
  await a.page.setViewportSize(DESKTOP);

  // QA-12: a failed reply load ends in an error row with Retry, not an endless spinner.
  await a.page.route(/\/rpc\/get_(post_)?replies/, (r) => r.abort());
  await a.page.reload();
  await expect(a.page.getByText("Couldn't load replies. Check your connection.")).toBeVisible({ timeout: 60_000 });
  await a.page.unroute(/\/rpc\/get_(post_)?replies/);
  await a.page.getByRole("button", { name: "Retry" }).click();
  await expect(card(a.page, `CS reply one ${stamp}`)).toBeVisible();

  // Delete with replies → tombstone that keeps the thread; delete without replies → gone.
  await c.page.goto(`/post/${r1}`);
  await card(c.page, `CS deep two ${stamp}`).getByRole("button", { name: "More", exact: true }).click();
  await c.page.getByRole("menuitem", { name: "Delete" }).click();
  await c.page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(c.page.getByText("Your post was deleted")).toBeVisible();
  expect(count(`select count(*) from transmissions where content = ${lit(`CS deep two ${stamp}`)}`)).toBe(0);
  expect(sql(`select reply_count from transmissions where id = ${lit(r1)}`)).toBe("1");
  await b.page.goto(`/post/${r1}`);
  await card(b.page, `CS reply one ${stamp}`).getByRole("button", { name: "More", exact: true }).click();
  await b.page.getByRole("menuitem", { name: "Delete" }).click();
  await b.page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(b.page.getByText("This post was deleted by its author.")).toBeVisible();
  expect(sql(`select (deleted_at is not null)::text || '|' || content from transmissions where id = ${lit(r1)}`)).toBe("true|");
  await a.page.goto(`/post/${pid}`);
  await expect(a.page.getByText("This post was deleted by its author.")).toBeVisible({ timeout: 60_000 });
  await a.page.getByRole("button", { name: "Show 1 reply" }).click();
  await expect(card(a.page, `CS deep one ${stamp}`)).toBeVisible();
  await Promise.all([a.ctx.close(), b.ctx.close(), c.ctx.close()]);
});

test("poll is published atomically; a retry never duplicates; an invalid poll publishes nothing", async ({ browser }) => {
  const a = await ctxFor(browser, A);
  await a.page.goto("/feed");
  const box = a.page.getByLabel("What's on your mind?");
  await box.click(); await box.fill(`CS poll ${stamp}`);
  await a.page.getByRole("button", { name: "Add poll" }).click();
  await a.page.getByLabel("Poll choice 1").fill("Yes");
  await a.page.getByLabel("Poll choice 2").fill("No");
  // the first attempt dies after the server committed (response lost) → the UI says "Couldn't send" and keeps the text;
  // pressing Post again must not create a second post or a second poll.
  let dropped = 0, calls = 0;
  await a.page.route("**/rest/v1/rpc/create_transmission", async (route) => {
    calls++;
    if (dropped++ === 0) { await route.fetch().catch(() => undefined); await route.abort(); } else await route.continue();
  });
  await a.page.getByRole("button", { name: "Post", exact: true }).last().click();
  await expect(a.page.getByText("Couldn't send")).toBeVisible({ timeout: 60_000 });
  await expect(box).toHaveValue(`CS poll ${stamp}`);
  await a.page.getByRole("button", { name: "Post", exact: true }).last().click();
  await expect(a.page.getByText("Your post was sent")).toBeVisible({ timeout: 60_000 });
  expect(calls).toBe(2);                                                                   // one request per attempt: post + poll together
  expect(sql(`select count(*) || '|' || (select count(*) from polls p join transmissions t on t.id = p.transmission_id where t.content = ${lit(`CS poll ${stamp}`)}) || '|' || min(post_type) from transmissions where content = ${lit(`CS poll ${stamp}`)}`)).toBe("1|1|poll");
  await a.page.unroute("**/rest/v1/rpc/create_transmission");

  // invalid poll (5 options) → nothing at all is published
  const bad = await rpc(A.jwt, "create_transmission", { _id: crypto.randomUUID(), _content: `CS bad poll ${stamp}`, _poll_options: ["1", "2", "3", "4", "5"] });
  expect(bad.status).toBe(400);
  expect(count(`select count(*) from transmissions where content = ${lit(`CS bad poll ${stamp}`)}`)).toBe(0);
  // another being cannot hijack an id
  const pid = sql(`select id from transmissions where content = ${lit(`CS poll ${stamp}`)}`);
  expect((await rpc(B.jwt, "create_transmission", { _id: pid, _content: "hijack" })).status).toBe(409);

  // B votes; the result is exact for C.
  const b = await ctxFor(browser, B);
  await b.page.goto(`/post/${pid}`);
  await card(b.page, `CS poll ${stamp}`).getByRole("button", { name: /Yes/ }).click();
  await expect.poll(() => count(`select count(*) from poll_votes v join polls p on p.id = v.poll_id where p.transmission_id = ${lit(pid)}`)).toBe(1);
  await shot(b.page, "14-poll-1440");
  await Promise.all([a.ctx.close(), b.ctx.close()]);
});

test("save/unsave → Bookmarks; repost and quote; share menu; report a post and a comment", async ({ browser }) => {
  const pid = await post(A, `CS save me ${stamp}`);
  const rid = await post(C, `CS rude comment ${stamp}`, { parent_id: pid });
  const b = await ctxFor(browser, B);
  await b.page.goto(`/post/${pid}`);
  const c = card(b.page, `CS save me ${stamp}`);
  await c.getByRole("button", { name: /Save to Bookmarks/ }).click();
  await expect(b.page.getByText("Saved to Bookmarks")).toBeVisible();
  await b.page.goto("/bookmarks");
  await expect(card(b.page, `CS save me ${stamp}`)).toBeVisible({ timeout: 60_000 });
  await shot(b.page, "15-bookmarks-1440");
  // the author cannot learn who saved
  expect((await restCall(A.jwt, `reactions?transmission_id=eq.${pid}&type=eq.codex&select=user_id`)).body).toEqual([]);
  await card(b.page, `CS save me ${stamp}`).getByRole("button", { name: /Remove from Bookmarks/ }).click();
  await expect(b.page.getByText("Removed from Bookmarks")).toBeVisible();
  await b.page.reload();
  await expect(b.page.getByRole("heading", { name: "Bookmarks" })).toBeVisible({ timeout: 60_000 });
  await expect(card(b.page, `CS save me ${stamp}`)).toHaveCount(0);
  expect(sql(`select codex_count from transmissions where id = ${lit(pid)}`)).toBe("0");

  // repost + quote + share (copy link, native share when the browser has it, DM picker)
  await b.page.goto(`/post/${pid}`);
  await c.getByRole("button", { name: /^Repost/ }).click();
  await b.page.getByRole("menuitem", { name: /^Repost/ }).click();
  await expect(b.page.getByText(/Reposted to your feed/)).toBeVisible();
  await c.getByRole("button", { name: /^Repost/ }).click();
  await b.page.getByRole("menuitem", { name: "Quote" }).click();
  const dlg = b.page.getByRole("dialog", { name: "New post" });
  await dlg.getByLabel("What's on your mind?").fill(`CS quoting ${stamp}`);
  await dlg.getByRole("button", { name: "Post", exact: true }).click();
  await expect(b.page.getByText("Your post was sent")).toBeVisible({ timeout: 60_000 });
  expect(sql(`select transmit_count || '|' || (select count(*) from transmissions q where q.quote_of = t.id) from transmissions t where id = ${lit(pid)}`)).toBe("1|1");
  expect(notif(A, B, "repost")).toBe(1);
  expect(notif(A, B, "quote")).toBe(1);
  await c.getByRole("button", { name: "Share", exact: true }).click();
  await b.page.getByRole("dialog", { name: "Share" }).getByRole("button", { name: "Copy link" }).click();
  expect(await b.page.evaluate(() => navigator.clipboard.readText())).toContain(`/post/${pid}`);
  // native share sheet: offered only when the browser supports it, and called with the post link
  await b.page.addInitScript(() => { (window as unknown as { __shared: unknown[] }).__shared = []; Object.defineProperty(navigator, "share", { configurable: true, value: async (d: unknown) => { (window as unknown as { __shared: unknown[] }).__shared.push(d); } }); });
  await b.page.reload();
  await card(b.page, `CS save me ${stamp}`).getByRole("button", { name: "Share", exact: true }).click();
  await b.page.getByRole("dialog", { name: "Share" }).getByRole("button", { name: "More apps" }).click();
  expect(JSON.stringify(await b.page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared))).toContain(`/post/${pid}`);

  // report the post and the comment → staff queue rows; the reporter's view hides them
  await card(b.page, `CS save me ${stamp}`).getByRole("button", { name: "More", exact: true }).click();
  await b.page.getByRole("menuitem", { name: "Report post" }).click();
  const rep = b.page.getByRole("dialog").filter({ hasText: "Spam" });
  await rep.getByText("Spam", { exact: true }).click();
  await shot(b.page, "16-report-1440");
  await rep.getByRole("button", { name: /Submit|Report/ }).last().click();
  await expect.poll(() => sql(`select target_type || '|' || reason || '|' || status from reports where reporter_id = ${lit(B.id)} and target_id = ${lit(pid)}`)).toBe("transmission|spam|open");
  await b.page.goto(`/post/${rid}`);
  await card(b.page, `CS rude comment ${stamp}`).getByRole("button", { name: "More", exact: true }).click();
  await b.page.getByRole("menuitem", { name: "Report post" }).click();
  const rep2 = b.page.getByRole("dialog").filter({ hasText: "Harassment" });
  await rep2.getByText("Harassment or bullying", { exact: true }).click();
  await rep2.getByRole("button", { name: /Submit|Report/ }).last().click();
  await expect.poll(() => sql(`select target_type || '|' || reason from reports where reporter_id = ${lit(B.id)} and target_id = ${lit(rid)}`)).toBe("comment|harassment");
  // reports are invisible to the reported authors
  expect((await restCall(A.jwt, "reports?select=id")).body).toEqual([]);
  expect((await restCall(C.jwt, "reports?select=id")).body).toEqual([]);
  await b.ctx.close();
});

test("visibility: followers-only and protected posts/stories, and block effects, from three points of view", async ({ browser }) => {
  const fo = await post(A, `CS followers only ${stamp}`, { visibility: "followers" });
  const fb = await post(A, `CS followers story ${stamp}`, { visibility: "followers", is_burst: true });
  const b = await ctxFor(browser, B);
  const c = await ctxFor(browser, C);
  await b.page.goto(`/post/${fo}`);
  await expect(card(b.page, `CS followers only ${stamp}`).getByText("Followers", { exact: true })).toBeVisible({ timeout: 60_000 });
  await shot(b.page, "17-followers-only-follower-1440");
  await c.page.goto(`/post/${fo}`);
  await expect(c.page.getByText("This post is unavailable")).toBeVisible({ timeout: 60_000 });
  await shot(c.page, "17-followers-only-stranger-1440");
  // followers-only burst: in B's rail, not in C's; C cannot record a view or reply
  const railOf = async (u: QaUser) => (await rpc<{ id: string }[]>(u.jwt, "get_bursts")).body.map((p) => p.id);
  expect(await railOf(B)).toContain(fb);
  expect(await railOf(C)).not.toContain(fb);
  expect((await rpc<{ recorded: boolean }>(C.jwt, "record_story_view", { _tid: fb })).body.recorded).toBe(false);
  expect((await rpc(C.jwt, "create_transmission", { _id: crypto.randomUUID(), _content: "sneaky", _parent_id: fb })).status).toBeGreaterThanOrEqual(400);
  expect((await rpc(C.jwt, "toggle_reaction", { _tid: fb, _type: "resonate" })).status).toBeGreaterThanOrEqual(400);
  // guests see neither
  const guest = await ctxFor(browser, null);
  await guest.page.goto(`/post/${fo}`);
  await expect(guest.page.getByText("This post is unavailable")).toBeVisible({ timeout: 60_000 });
  await guest.ctx.close();

  // protected account: public posts become followers-only for non-followers
  const pub = await post(A, `CS public then protected ${stamp}`);
  expect((await restCall(A.jwt, "privacy_settings", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" }, body: JSON.stringify({ user_id: A.id, protected_account: true }) })).status).toBeLessThan(300);
  expect(sql(`select is_protected::text from profiles where id = ${lit(A.id)}`)).toBe("true");
  await c.page.goto(`/post/${pub}`);
  await expect(c.page.getByText("This post is unavailable")).toBeVisible({ timeout: 60_000 });
  await b.page.goto(`/post/${pub}`);
  await expect(card(b.page, `CS public then protected ${stamp}`)).toBeVisible({ timeout: 60_000 });
  expect((await restCall(A.jwt, `privacy_settings?user_id=eq.${A.id}`, { method: "PATCH", body: JSON.stringify({ protected_account: false }) })).status).toBeLessThan(300);
  expect(sql(`select is_protected::text from profiles where id = ${lit(A.id)}`)).toBe("false");

  // block: A blocks B → B loses A's posts and stories, cannot react/reply, even deep in A's thread via C's reply
  const cReply = await post(C, `CS reply by C ${stamp}`, { parent_id: pub });
  expect((await rpc(A.jwt, "set_block", { _target: B.id, _blocked: true })).status).toBe(200);
  await b.page.goto(`/post/${pub}`);
  await expect(b.page.getByText("This post is unavailable")).toBeVisible({ timeout: 60_000 });
  await shot(b.page, "18-blocked-1440");
  expect(await railOf(B)).not.toContain(fb);
  expect((await rpc(B.jwt, "toggle_reaction", { _tid: pub, _type: "resonate" })).status).toBeGreaterThanOrEqual(400);
  expect((await rpc(B.jwt, "create_transmission", { _id: crypto.randomUUID(), _content: "blocked reply", _parent_id: pub })).status).toBeGreaterThanOrEqual(400);
  const deep = await rpc<{ message?: string }>(B.jwt, "create_transmission", { _id: crypto.randomUUID(), _content: "blocked deep reply", _parent_id: cReply });
  expect(deep.status).toBe(403);
  expect(count(`select count(*) from transmissions where content like 'blocked %reply' and author_id = ${lit(B.id)}`)).toBe(0);
  expect(count(`select count(*) from follows where follower_id = ${lit(B.id)} and following_id = ${lit(A.id)}`)).toBe(0);   // the follow is gone
  expect((await rpc(A.jwt, "set_block", { _target: B.id, _blocked: false })).status).toBe(200);
  expect((await rpc(B.jwt, "follow_user", { _target: A.id })).status).toBe(200);
  await Promise.all([b.ctx.close(), c.ctx.close()]);
});

test("composer drafts survive a reload (per being) and can be discarded; rank reason label renders when the feed sends one", async ({ browser }) => {
  const a = await ctxFor(browser, A);
  await a.page.goto("/feed");
  const box = a.page.getByLabel("What's on your mind?");
  await box.click(); await box.pressSequentially(`CS draft ${stamp}`);
  await a.page.waitForTimeout(700);
  await a.page.reload();
  await expect(a.page.getByLabel("What's on your mind?")).toHaveValue(`CS draft ${stamp}`, { timeout: 60_000 });
  await expect(a.page.getByText("Draft restored.")).toBeVisible();
  await shot(a.page, "19-draft-restored-1440");
  // another being on the same browser profile never sees it (keys are per being)
  expect(await a.page.evaluate((id) => Object.keys(localStorage).filter((k) => k.startsWith("ab_draft:")).every((k) => k.startsWith(`ab_draft:${id}:`)), A.id)).toBe(true);
  await a.page.getByRole("button", { name: "Discard" }).click();
  await expect(a.page.getByLabel("What's on your mind?")).toHaveValue("");
  await a.page.reload();
  await expect(a.page.getByLabel("What's on your mind?")).toHaveValue("", { timeout: 60_000 });
  // reply drafts are kept per thread
  const pid = await post(B, `CS draft target ${stamp}`);
  await a.page.goto(`/post/${pid}`);
  const rb = a.page.getByLabel("Post your reply");
  await rb.click(); await rb.pressSequentially(`CS reply draft ${stamp}`);
  await a.page.waitForTimeout(700);
  await a.page.goto("/feed");
  await expect(a.page.getByLabel("What's on your mind?")).toHaveValue("", { timeout: 60_000 });
  await a.page.goto(`/post/${pid}`);
  await expect(a.page.getByLabel("Post your reply")).toHaveValue(`CS reply draft ${stamp}`, { timeout: 60_000 });
  await a.page.getByRole("button", { name: "Discard" }).click();

  // rank_reason: whatever get_feed('best') returns is what the card shows (no label when the field is absent)
  type FeedItem = { id: string; rank_reason?: string | null; is_burst: boolean; created_at: string; counts: { resonate: number } };
  const feed = (await rpc<{ items: FeedItem[] }>(A.jwt, "get_feed", { _kind: "best", _limit: 30 })).body.items ?? [];
  // a "trending" reason is not repeated next to the card's own "Trending" badge
  const hasTrendingBadge = (i: FeedItem) => !i.is_burst && i.counts.resonate > 500 && Date.now() - new Date(i.created_at).getTime() < 3 * 86400_000;
  const reasons = feed.filter((i) => i.rank_reason && !(i.rank_reason === "trending" && hasTrendingBadge(i)));
  await a.page.goto("/feed");
  await expect(a.page.locator("article").first()).toBeVisible({ timeout: 60_000 });
  if (reasons.length > 0) {
    await expect(a.page.locator("[data-rank-reason]").first()).toBeVisible();
    await shot(a.page, "20-rank-reason-1440");
    await a.page.setViewportSize(PHONE);
    await noHorizontalScroll(a.page);
    await shot(a.page, "20-rank-reason-390");
  } else {
    await expect(a.page.locator("[data-rank-reason]")).toHaveCount(0);
  }
  test.info().annotations.push({ type: "rank_reason", description: `${reasons.length}/${feed.length} items carried a reason` });
  await a.ctx.close();
});
