// Threads, reply controls, lists, community sorting and search filters. LOCAL STACK ONLY (see qa-helpers).
import { test, expect, type Page } from "@playwright/test";
import { collectErrors, expectNoHorizontalScroll, rest, signIn } from "./helpers";
import { cleanupUsers, lit, newUser, sql, stamp, type QaUser } from "./qa-helpers";

let ari: QaUser, bo: QaUser, cy: QaUser;
let community = "";
const slug = `qa-room-${stamp}`;

const post = async (u: QaUser, body: Record<string, unknown>) => {
  const r = await rest("rpc/publish_posts", { method: "POST", jwt: u.jwt, body: JSON.stringify(body) });
  expect(r.ok, await r.clone().text()).toBe(true);
  return ((await r.json()) as { id: string }).id;
};
const reply = (u: QaUser, parent: string, content: string) =>
  sql(`insert into transmissions (author_id, parent_id, content) values (${lit(u.id)}, ${lit(parent)}, ${lit(content)}) returning id`);
const openMenu = async (page: Page, text: string) => page.locator("article", { hasText: text }).first().getByRole("button", { name: /^More/ }).click();

// The page is prerendered, so the first key press can land before it is interactive.
const openComposer = (page: Page) => expect(async () => {
  if (!(await page.getByRole("dialog").count())) await page.keyboard.press("n");
  await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 });
}).toPass();

test.beforeAll(async () => {
  ari = await newUser("ari"); bo = await newUser("bo"); cy = await newUser("cy");
  // This suite is about posting, not about the limits on brand-new accounts.
  sql(`update profiles set created_at = now() - interval '60 days' where id in (${[ari, bo, cy].map((u) => lit(u.id)).join(",")})`);
  sql(`insert into follows (follower_id, following_id) values (${lit(bo.id)}, ${lit(ari.id)}), (${lit(cy.id)}, ${lit(ari.id)}), (${lit(bo.id)}, ${lit(cy.id)})`);
  community = sql(`insert into communities (slug, name, owner_id) values (${lit(slug)}, ${lit("QA room " + stamp)}, ${lit(ari.id)}) returning id`);
  sql(`insert into community_members (community_id, user_id, role) values (${lit(community)}, ${lit(ari.id)}, 'owner') on conflict do nothing`);
  sql(`insert into community_flair (community_id, label) values (${lit(community)}, 'Question')`);
  sql(`insert into community_rules (community_id, title, body) values (${lit(community)}, 'Be kind', 'No insults.')`);
});
test.afterAll(() => {
  if (community) sql(`delete from transmissions where community_id = ${lit(community)}; delete from communities where id = ${lit(community)}`);
  cleanupUsers();
});

test("write a thread with limited replies, read it as someone else @mobile", async ({ browser }, info) => {
  const tag = `${stamp}${info.project.name}`;
  const a = await (await browser.newContext()).newPage(); const b = await (await browser.newContext()).newPage();
  const errs = [a, b].map(collectErrors);
  await signIn(a, ari);
  await a.goto("/feed");
  await openComposer(a);
  const dlg = a.getByRole("dialog");
  await dlg.locator("textarea").first().fill(`First ${tag}`);
  await dlg.getByRole("button", { name: "More options" }).click();
  await dlg.getByRole("button", { name: "Add another post" }).click();
  await dlg.getByLabel("Post 2 of the thread").fill(`Second ${tag}`);
  await dlg.getByRole("button", { name: "Add another post" }).click();
  await expect(dlg.getByRole("button", { name: "Post all" })).toBeDisabled();
  await dlg.getByLabel("Post 3 of the thread").fill(`Third ${tag}`);
  await dlg.getByRole("button", { name: "Everyone can reply" }).click();
  await a.screenshot({ path: info.outputPath("composer.png") });
  await dlg.getByRole("menuitemradio", { name: /mention/i }).last().click();
  await dlg.getByRole("button", { name: "Post all" }).click();
  await expect(a.getByText("Your thread was sent")).toBeVisible();

  await signIn(b, bo);
  await b.goto(`/profile/${ari.handle}`);
  await b.getByRole("link", { name: "Show this thread (3 posts)" }).first().click();
  await expect(b.getByText(`Third ${tag}`)).toBeVisible();
  await expect(b.getByText(/can reply/).first()).toBeVisible();
  await expect(b.locator("textarea")).toHaveCount(0);
  await expectNoHorizontalScroll(b);
  await b.screenshot({ path: info.outputPath("thread.png") });
  expect(errs.flat()).toEqual([]);
});

test("sort and hide replies, quotes and edit history @mobile", async ({ page }, info) => {
  const errs = collectErrors(page);
  const tag = `${stamp}${info.project.name}`;
  const id = await post(ari, { _posts: [{ content: `Question ${tag}` }], _opts: {} });
  const r1 = reply(bo, id, `Older reply ${tag}`);
  sql(`update transmissions set created_at = created_at - interval '1 hour' where id = ${lit(r1)}`);
  reply(cy, id, `Newer reply ${tag}`);
  await post(bo, { _posts: [{ content: `Quoting ${tag}` }], _opts: { quote_of: id } });
  await signIn(page, ari);
  await page.goto(`/post/${id}`);
  await page.getByRole("button", { name: "Oldest" }).click();
  await expect(page.locator("article", { hasText: / reply / }).first()).toContainText("Older reply");
  await page.getByRole("button", { name: "Newest" }).click();
  await expect(page.locator("article", { hasText: / reply / }).first()).toContainText("Newer reply");
  await openMenu(page, `Older reply ${tag}`);
  await page.getByRole("menuitem", { name: "Hide reply" }).click();
  await expect(page.getByText(`Older reply ${tag}`)).toHaveCount(0);
  await page.getByRole("button", { name: "Show 1 hidden reply" }).click();
  await expect(page.getByText(`Older reply ${tag}`)).toBeVisible();
  await openMenu(page, `Question ${tag}`);
  await page.getByRole("menuitem", { name: /^Edit/ }).click();
  await page.getByRole("dialog").locator("textarea").fill(`Changed ${tag}`);
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: /^Edited/ }).click();
  await expect(page.getByRole("dialog").getByText(`Question ${tag}`)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.screenshot({ path: info.outputPath("post.png") });
  await expectNoHorizontalScroll(page);
  await page.getByRole("link", { name: /1 Quote/ }).click();
  await expect(page.getByText(`Quoting ${tag}`)).toBeVisible();
  await expectNoHorizontalScroll(page);
  expect(errs).toEqual([]);
});

test("a list shows on Home, the bell alerts, and known followers appear @mobile", async ({ page }, info) => {
  const errs = collectErrors(page);
  const name = `Friends ${info.project.name}`;
  await signIn(page, bo);
  await page.goto("/lists");
  await page.getByRole("button", { name: /New list|Create a list/ }).first().click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Show as a tab on Home").check();
  await page.getByRole("dialog").getByRole("button", { name: /Create/ }).click();
  await page.goto(`/profile/${ari.handle}`);
  await expect(page.getByText(/^Followed by/)).toContainText(cy.name);
  const bell = page.getByRole("button", { name: /Notify me when/ });
  if ((await bell.getAttribute("aria-pressed")) === "false") await bell.click();
  await expect(bell).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^More/ }).first().click();
  await page.getByRole("menuitem", { name: "Add to a list" }).click();
  await page.getByRole("checkbox", { name: new RegExp(name) }).click();
  await expect(page.getByRole("checkbox", { name: new RegExp(name) })).toHaveAttribute("aria-checked", "true");
  await page.screenshot({ path: info.outputPath("addtolist.png") });
  await page.waitForLoadState("networkidle");
  const text = `Alert me ${stamp}${info.project.name}`;
  await post(ari, { _posts: [{ content: text }], _opts: {} });
  await page.goto("/feed");
  await page.getByRole("tab", { name }).click();
  await expect(page.getByText(text)).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("listtab.png") });
  await page.goto("/notifications");
  await expect(page.getByText(/posted/).first()).toBeVisible();
  await page.goto("/lists");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByText(text)).toBeVisible();
  await expectNoHorizontalScroll(page);
  expect(errs).toEqual([]);
});

test("post to a community with flair, filter by it, and search with filters @mobile", async ({ page }, info) => {
  const errs = collectErrors(page);
  const word = `nebula${stamp}${info.project.name}`;
  await signIn(page, ari);
  await page.goto("/feed");
  await openComposer(page);
  const dlg = page.getByRole("dialog");
  await dlg.locator("textarea").first().fill(`Is this ${word}?`);
  await dlg.locator('button[aria-haspopup="menu"]').first().click();
  await dlg.getByRole("menuitemradio", { name: `QA room ${stamp}` }).click();
  await dlg.getByRole("button", { name: "Community rules" }).click();
  await expect(dlg.getByText("No insults.")).toBeVisible();
  await dlg.getByLabel("Flair").selectOption({ label: "Question" });
  await page.screenshot({ path: info.outputPath("community-composer.png") });
  await dlg.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByText("Your post was sent")).toBeVisible();
  await page.goto(`/communities/${slug}`);
  await expect(page.getByText(`Is this ${word}?`)).toBeVisible();
  await page.getByRole("group", { name: "Filter by flair" }).getByRole("button", { name: "Question" }).click();
  await expect(page.getByText(`Is this ${word}?`)).toBeVisible();
  for (const s of ["Hot", "Top"]) { await page.getByRole("button", { name: s, exact: true }).click(); await expect(page.getByText(`Is this ${word}?`)).toBeVisible(); }
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("community.png") });

  await page.goto(`/explore?q=${encodeURIComponent(word)}`);
  await page.getByRole("button", { name: "Search filters" }).click();
  await page.screenshot({ path: info.outputPath("filters.png") });
  await page.getByLabel("From account").fill(ari.handle);
  await page.getByRole("dialog").getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.locator("article", { hasText: word }).first()).toBeVisible();
  await expect(page).toHaveURL(/from%3A|from:/);
  await expectNoHorizontalScroll(page);
  expect(errs).toEqual([]);
});

test("keyboard shortcuts", async ({ page }) => {
  await signIn(page, bo);
  await page.goto("/feed");
  await page.locator("article").first().waitFor();
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog")).toContainText("Next / previous post");
  await page.keyboard.press("Escape");
  await page.keyboard.press("j"); await page.keyboard.press("Enter");
  await page.waitForURL(/\/post\//);
  await page.keyboard.press("g"); await page.keyboard.press("e");
  await page.waitForURL(/\/explore/);
});

test("a community in any topic: start it from its topic page, ask with a title, find the discussion there @mobile", async ({ page, browser }, info) => {
  const errors = collectErrors(page), name = `QA Chess ${stamp} ${info.project.name}`, q = `Which opening do you teach a beginner? ${info.project.name}`;
  await signIn(page, ari);
  await page.goto("/topics/games");
  await page.getByRole("link", { name: /^Start (a|the first) community$/ }).click();
  const dlg = page.getByRole("dialog", { name: "Create a community" });
  await expect(dlg.getByRole("button", { name: "Games", exact: true })).toHaveAttribute("aria-pressed", "true");
  await dlg.getByLabel("Name").fill(name);
  for (const step of ["Make it look official", "Set the culture", "Ready to launch"]) { await dlg.getByRole("button", { name: "Continue" }).click(); await expect(dlg.getByText(step)).toBeVisible(); }
  await dlg.getByRole("button", { name: "Launch community" }).click();
  await dlg.getByRole("button", { name: "Open my community" }).click();
  await page.getByText("Start a discussion").click();
  await page.getByLabel("Title").fill(q);
  await page.getByRole("dialog").getByRole("button", { name: "Post", exact: true }).click();
  const link = page.getByRole("link", { name: q });
  await expect(link.first()).toBeVisible();
  const id = sql(`select id from transmissions where title = ${lit(q)}`);
  await reply(bo, id, "The Italian. It teaches them to develop.");
  // Without scripts: what a visitor's browser, and a search engine, gets in the page itself.
  const ctx = await browser.newContext({ javaScriptEnabled: false }), plain = await ctx.newPage();
  await plain.goto(`/post/${id}`);
  await expect(plain.getByRole("heading", { name: q })).toBeAttached();
  expect(await plain.content()).toContain("The Italian. It teaches them to develop.");
  await plain.goto("/topics/games");
  expect(await plain.content()).toContain(q);
  await ctx.close();
  await expectNoHorizontalScroll(page);
  expect(errors).toEqual([]);
});
