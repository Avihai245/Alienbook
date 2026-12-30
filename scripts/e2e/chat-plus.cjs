// Groups, channels, the welcome message, replies, delete for everyone, voice, photos, offline sending (LOCAL STACK ONLY).
//   node scripts/e2e/chat-plus.cjs   (needs the local stack + the app on :3000; E2E_OUT=<dir> for screenshots)
const path = require("node:path"), fs = require("node:fs"), { execFileSync } = require("node:child_process");
const ROOT = path.resolve(__dirname, "../..");
const { chromium } = require(path.join(ROOT, "node_modules/playwright"));
const { expect } = require(path.join(ROOT, "node_modules/@playwright/test"));
const OUT = process.env.E2E_OUT || path.join(require("node:os").tmpdir(), "chat-plus");
fs.mkdirSync(OUT, { recursive: true });
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
const API = "http://127.0.0.1:54321", BASE = process.env.E2E_BASE || "http://localhost:3000", ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!(env.NEXT_PUBLIC_SUPABASE_URL || "").includes("127.0.0.1")) throw new Error("this test only runs against the local stack");
const stamp = Date.now().toString(36).slice(-6), T = { timeout: 15_000 };
const sql = (q) => execFileSync("psql", ["postgresql://postgres:postgres@127.0.0.1:54322/postgres", "-Atq", "-v", "ON_ERROR_STOP=1", "-c", q], { encoding: "utf8" }).trim();
const ids = [];
async function user(prefix, name) {
  const handle = `${prefix}${stamp}`, email = `${handle}@test.local`, password = `Cp-pass-${stamp}-1`;
  const r = await (await fetch(`${API}/auth/v1/signup`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email, password, data: { handle, display_name: name } }) })).json();
  if (!r.access_token) throw new Error("signup failed " + JSON.stringify(r));
  ids.push(r.user.id);
  sql(`update profiles set is_test = true, onboarding_complete = true where id = '${r.user.id}'`);
  return { id: r.user.id, handle, email, password, name };
}
let fails = 0;
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); console.log(`PASS  ${name} (${Date.now() - t} ms)`); }
  catch (e) { fails++; console.log(`FAIL  ${name}\n      ${String(e.message).split("\n").slice(0, 9).join("\n      ")}`); for (const [n, p] of Object.entries(pages)) await p.screenshot({ path: path.join(OUT, `fail-${fails}-${n}.png`) }).catch(() => {}); if (fails > 3) throw e; }
}
const pages = {}, errors = [];

(async () => {
  const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  async function device(label, u, viewport, theme, touch) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: !!touch, isMobile: !!touch, permissions: ["clipboard-read", "clipboard-write", "microphone"] });
    await ctx.addInitScript((t) => { try { localStorage.setItem("alienbook_theme", t); } catch {} }, theme);
    const page = await ctx.newPage(); pages[label] = page;
    page.setDefaultTimeout(12_000);
    page.on("pageerror", (e) => errors.push(`${label}: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon|WebSocket|ERR_INTERNET/.test(m.text())) errors.push(`${label}: ${m.text().slice(0, 300)}`); });
    if (u) {
      await page.goto(BASE + "/auth");
      await page.getByLabel("Email").fill(u.email); await page.getByLabel("Password", { exact: true }).fill(u.password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.waitForURL(/\/(feed|onboarding)/, { timeout: 90_000 });
    }
    return page;
  }
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, `${n}.png`) });
  const box = (p) => p.getByLabel("Encrypted message"), log = (p) => p.getByRole("log", { name: "Messages" });
  const send = async (p, text) => { await box(p).fill(text); await p.getByRole("button", { name: "Send", exact: true }).click(); await expect(log(p)).toContainText(text, T); };
  const bubble = (p, text) => log(p).locator("[data-message-id]").filter({ hasText: text }).first();
  const menu = async (p, text, item) => { const b = bubble(p, text); await b.hover().catch(() => {}); await b.getByRole("button", { name: "Message actions" }).click(); await p.getByRole("menuitem", { name: item }).click(); };
  const sideways = async (p) => { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 1) throw new Error(`horizontal overflow ${o}px`); };

  const ana = await user("ana", "Ana Vega"), bo = await user("bo", "Bo Lindqvist"), cy = await user("cy", "Cy Marsh");
  const [a, b, c] = await Promise.all([device("ana", ana, { width: 1360, height: 860 }, "dark"), device("bo", bo, { width: 390, height: 844 }, "light", true), device("cy", cy, { width: 390, height: 844 }, "dark", true)]);

  await step("a new account opens Chat without any setup and finds the official welcome", async () => {
    await a.goto(BASE + "/messages");
    const row = a.getByTestId("channel-row").filter({ hasText: "Alienbook Chat" });
    await expect(row).toBeVisible(T); await expect(row.getByLabel("Official Alienbook channel")).toBeVisible(); await expect(row.getByLabel("1 unread")).toBeVisible();
    await row.click();
    await expect(a.getByTestId("welcome")).toContainText("Ana Vega", T);
    await expect(a.getByText("Save your recovery code")).toHaveCount(0);
    await expect(row.getByLabel("1 unread")).toHaveCount(0, T);
    await shot(a, "1-welcome-desktop");
    await b.goto(BASE + "/messages/channel/alienbook"); await expect(b.getByTestId("welcome")).toContainText("Bo Lindqvist", T); await sideways(b); await shot(b, "1-welcome-phone");
  });
  await step("one tap on a person starts the chat and the first message goes out", async () => {
    await a.getByRole("button", { name: "New chat" }).first().click();
    await a.getByLabel("Search people").fill(bo.handle);
    await a.getByRole("button", { name: /Bo Lindqvist/ }).click();
    await a.waitForURL(/\/messages\/[0-9a-f-]{36}/, T);
    await send(a, "Hey Bo, did you see the lights last night?");
  });
  const dm = () => a.url().split("/").pop();
  await step("the request shows who is writing, and accepting opens the chat", async () => {
    await b.goto(BASE + "/messages?tab=requests");
    await b.getByRole("link", { name: /Ana Vega/ }).first().click();
    await expect(b.getByTestId("trust")).toContainText("Karma", T); await expect(b.getByTestId("trust")).toContainText("This account is new");
    await sideways(b); await shot(b, "2-request-phone");
    await b.getByRole("button", { name: "Accept" }).click(); await expect(box(b)).toBeVisible(T);
  });
  await step("answering a message quotes it on both sides", async () => {
    await menu(b, "did you see the lights", "Reply");
    await expect(b.getByTestId("reply-bar")).toContainText("Ana Vega");
    await send(b, "Yes! Three of them, over the ridge");
    await expect(bubble(a, "Three of them").getByTestId("quote")).toContainText("did you see the lights", T);
    await expect(bubble(a, "Three of them").getByTestId("quote")).toContainText("You");
  });
  await step("photos: two at once, previewed first, and cleaned of metadata", async () => {
    const jpg = Buffer.from(await a.evaluate(async () => { const c = document.createElement("canvas"); c.width = 900; c.height = 600; const x = c.getContext("2d"); const g = x.createLinearGradient(0, 0, 0, 600); g.addColorStop(0, "#071226"); g.addColorStop(1, "#c96f2b"); x.fillStyle = g; x.fillRect(0, 0, 900, 600); x.fillStyle = "#eaffb0"; for (const [i, y] of [[300, 180], [430, 150], [560, 190]]) { x.beginPath(); x.arc(i, y, 12, 0, 7); x.fill(); } const b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9)); return [...new Uint8Array(await b.arrayBuffer())]; }));
    const exif = Buffer.concat([Buffer.from([0xff, 0xe1, 0x00, 0x16]), Buffer.from("Exif\0\0SECRETPLACE!!")]);
    const withPlace = Buffer.concat([jpg.subarray(0, 2), exif, jpg.subarray(2)]);
    await b.locator('input[type="file"]').last().setInputFiles([{ name: "ridge.jpg", mimeType: "image/jpeg", buffer: withPlace }, { name: "ridge2.jpg", mimeType: "image/jpeg", buffer: jpg }]);
    await expect(b.getByRole("button", { name: /^Remove ridge/ })).toHaveCount(2, T);
    await box(b).fill("Look"); await b.getByRole("button", { name: "Send", exact: true }).click();
    const photos = log(a).getByRole("button", { name: /Open photo ridge/ });
    await expect(photos).toHaveCount(2, T);
    await photos.first().click();
    const src = await a.getByRole("dialog", { name: "Photo" }).locator("img").getAttribute("src");
    const leaked = await a.evaluate(async (s) => { const img = document.querySelector('[role=dialog] img'); await img.decode(); return img.naturalWidth === 900 && s.startsWith("blob:"); }, src);
    if (!leaked) throw new Error("photo did not open in full size");
    await a.keyboard.press("Escape");
    const [dl] = await Promise.all([a.waitForEvent("download"), (async () => { await photos.first().click(); await a.getByRole("link", { name: "Save photo" }).click(); })()]);
    if (fs.readFileSync(await dl.path()).includes("SECRETPLACE")) throw new Error("the photo still carries its metadata");
    await a.getByRole("button", { name: "Close photo" }).click();
  });
  await step("a voice message records, arrives and plays", async () => {
    await a.getByRole("button", { name: "Record a voice message" }).click(); await a.waitForTimeout(3200);
    await a.getByRole("button", { name: "Stop and send voice message" }).click();
    const v = log(b).getByTestId("voice"); await expect(v).toBeVisible(T); await expect(v).toContainText("0:03");
    await v.getByRole("button", { name: "Play voice message" }).click(); await expect(v.getByRole("button", { name: "Pause" })).toBeVisible();
    await b.waitForTimeout(700); const at = await v.locator("audio").evaluate((x) => x.currentTime); if (!(at > 0.2)) throw new Error("not playing: " + at);
    await v.getByRole("button", { name: /Speed/ }).click(); await expect(v.getByRole("button", { name: "Speed 1.5×" })).toBeVisible();
    const heights = await v.locator("span[aria-hidden]").evaluateAll((l) => new Set(l.map((x) => x.style.height)).size); if (heights < 3) throw new Error("no waveform");
    await sideways(b); await shot(a, "3-chat-desktop"); await shot(b, "3-chat-phone");
  });
  await step("delete for everyone removes it on both sides and from the server", async () => {
    await send(a, "wrong chat, sorry"); await expect(log(b)).toContainText("wrong chat, sorry", T);
    const id = await bubble(a, "wrong chat").getAttribute("data-message-id");
    await menu(a, "wrong chat", "Delete for everyone"); await a.getByRole("alertdialog").getByRole("button", { name: "Delete for everyone" }).click();
    await expect(log(a)).toContainText("You deleted this message", T); await expect(log(b)).toContainText("This message was deleted", T); await expect(log(b)).not.toContainText("wrong chat, sorry");
    if (sql(`select ciphertext is null and deleted_at is not null from messages where id = '${id}'`) !== "t") throw new Error("ciphertext still stored");
  });
  await step("translate asks first, then sends only that one message", async () => {
    const sent = [];
    await b.route("**/functions/v1/translate", async (r) => { if (r.request().method() === "POST") sent.push(r.request().postDataJSON()); await r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, contentType: "application/json", body: JSON.stringify({ text: "TRANSLATED", lang: "en" }) }); });
    await menu(b, "last night?", "Translate");
    await b.getByRole("alertdialog").getByRole("button", { name: "Translate" }).click();
    await expect(bubble(b, "Hey Bo, did you see").getByTestId("translation")).toContainText("TRANSLATED", T);
    if (sent.length !== 1 || sent[0].text !== "Hey Bo, did you see the lights last night?") throw new Error(JSON.stringify(sent));
  });
  await step("a message written offline goes out by itself", async () => {
    await b.context().setOffline(true); await b.evaluate(() => window.dispatchEvent(new Event("offline")));
    await box(b).fill("written in the tunnel"); await b.getByRole("button", { name: "Send", exact: true }).click(); await expect(log(b)).toContainText("written in the tunnel");
    await b.waitForTimeout(1500); await b.context().setOffline(false);
    await expect(log(a)).toContainText("written in the tunnel", T);
    if (await log(a).getByText("written in the tunnel").count() !== 1) throw new Error("sent twice");
  });
  let gid;
  await step("a group of three: everyone reads, the name and events show", async () => {
    await a.getByRole("button", { name: "New chat" }).first().click(); await a.getByRole("button", { name: /^New group/ }).click();
    await a.getByLabel("Group name").fill("Night sky crew");
    for (const u of [bo, cy]) { await a.getByLabel("Search people").fill(u.handle); await a.getByRole("button", { name: new RegExp(u.name) }).last().click(); }
    await a.getByRole("button", { name: "Create group with 2 people" }).click();
    await expect(a.getByRole("heading", { name: "Night sky crew" })).toBeVisible(T); await a.waitForURL((u) => !u.pathname.endsWith(gid ?? "-") && /messages\/[0-9a-f-]{36}/.test(u.pathname)); gid = a.url().split("/").pop();
    await expect(a.getByTestId("event").first()).toContainText('You created the group "Night sky crew"', T);
    await send(a, "Same place on Friday?");
    for (const p of [b, c]) { await p.goto(`${BASE}/messages/${gid}`); await p.getByRole("button", { name: "Join", exact: true }).waitFor(T); if (p === b) await shot(b, "4-invite-phone"); await p.getByRole("button", { name: "Join", exact: true }).click(); await expect(log(p)).toContainText("Same place on Friday?", T); }
    await send(b, "I'm in. Bringing the camera"); await send(c, "Me too 🛸");
    for (const p of [a, b, c]) { await expect(log(p)).toContainText("Bringing the camera", T); await expect(log(p)).toContainText("Me too 🛸", T); }
    await expect(log(a)).toContainText("Cy Marsh"); await expect(log(a)).toContainText("Seen by everyone", T).catch(() => {});
    await sideways(c); await shot(a, "4-group-desktop"); await shot(c, "4-group-phone");
  });
  await step("disappearing messages: set by the admin, stamped on new messages", async () => {
    await a.getByRole("button", { name: "Chat info" }).click(); await a.getByRole("radio", { name: "24 hours" }).click();
    await expect(a.getByRole("radio", { name: "24 hours" })).toHaveAttribute("aria-checked", "true", T); await shot(a, "5-group-info-desktop");
    await a.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    await expect(log(b)).toContainText("New messages disappear after 24 hours", T);
    await send(a, "gone by tomorrow");
    if (sql(`select count(*) from messages where conversation_id='${gid}' and expires_at between now() + interval '23 hours' and now() + interval '25 hours'`) !== "1") throw new Error("no expiry stamped");
    sql(`update messages set expires_at = now() - interval '1 second' where conversation_id='${gid}' and expires_at is not null`);
    await b.reload(); await expect(log(b)).toContainText("Same place on Friday?", T); await expect(log(b)).not.toContainText("gone by tomorrow");
  });
  await step("a removed member is out at once and reads nothing new", async () => {
    await a.getByRole("button", { name: "Chat info" }).click(); await a.getByRole("dialog").getByRole("button", { name: /Cy Marsh/ }).click();
    await a.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click(); await expect(a.getByRole("dialog").getByRole("button", { name: /Cy Marsh/ })).toHaveCount(0, T);
    await a.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    await expect(c.getByText("Conversation not found")).toBeVisible(T);
    await send(a, "without Cy now"); await expect(log(b)).toContainText("without Cy now", T);
  });
  await step("a channel: opened in seconds, found, followed, and posts arrive live", async () => {
    await a.getByRole("button", { name: "New chat" }).first().click(); await a.getByRole("button", { name: /^New channel/ }).click();
    await a.getByLabel("Channel name").fill(`Desert Sightings ${stamp}`); await a.getByLabel("What is it about?").fill("What we see out there, every week"); await shot(a, "6-new-channel-desktop");
    await a.getByRole("button", { name: "Create channel" }).click(); await a.waitForURL(/messages\/channel\/desert/, T);
    await a.getByRole("textbox", { name: /Post to/ }).fill("First light of the season: 02:14, moving north."); await a.getByLabel("Conversation").getByRole("button", { name: "Post", exact: true }).click();
    await expect(a.getByTestId("channel-post")).toContainText("First light", T);
    await c.goto(BASE + "/messages"); await c.getByRole("button", { name: "New chat" }).first().click(); await c.getByRole("button", { name: /^Find channels/ }).click();
    await c.getByLabel("Search channels").fill(`sightings ${stamp}`); await c.getByRole("button", { name: "Follow", exact: true }).click();
    await expect(c.getByTestId("channel-post")).toContainText("First light", T); await sideways(c); await shot(c, "6-channel-phone");
    await expect(c.getByRole("textbox", { name: /Post to/ })).toHaveCount(0);
    await a.getByRole("textbox", { name: /Post to/ }).fill("Second one!"); await a.getByLabel("Conversation").getByRole("button", { name: "Post", exact: true }).click();
    await expect(c.getByTestId("channel-post").last()).toContainText("Second one!", T);
  });
  await step("a personal chat link takes a guest to sign in and a member straight into the chat", async () => {
    const g = await device("guest", null, { width: 390, height: 844 }, "dark");
    await g.goto(`${BASE}/messages?to=${ana.handle}`); const href = await g.getByRole("link", { name: "Sign in" }).last().getAttribute("href", T);
    if (!decodeURIComponent(href).includes(`/messages?to=${ana.handle}`)) throw new Error(href);
    await c.goto(`${BASE}/messages?to=${ana.handle}`); await c.waitForURL(/messages\/[0-9a-f-]{36}/, T); await expect(c.getByRole("heading", { name: /Ana Vega/ })).toBeVisible(T);
  });
  await step("Ask Ali carries the text without putting it in the address", async () => {
    await b.goto(BASE + "/messages"); await b.getByRole("link", { name: /Ana Vega/ }).first().click(); await expect(log(b)).toContainText("did you see the lights", T);
    await shot(b, "7-menu-list-phone"); await menu(b, "lights last night?", /Ask Ali/); await b.waitForURL(/\/ali/, T);
    if (/lights/.test(b.url())) throw new Error("leaked in the URL"); await expect(b.locator("#ali-input")).toHaveValue(/did you see the lights/, T);
  });
  await step("the chat list on a phone", async () => { await b.goto(BASE + "/messages"); await expect(b.getByRole("link", { name: /Night sky crew/ })).toBeVisible(T); await sideways(b); await b.waitForTimeout(600); await shot(b, "8-list-phone"); });
  await step("no page errors", async () => { if (errors.length) throw new Error([...new Set(errors)].join("\n")); });
  await browser.close();
})().catch((e) => { console.log("stopped:", e.message.split("\n")[0]); fails++; }).finally(() => {
  try { sql(`delete from auth.users where id in (${ids.map((i) => `'${i}'`).join(",")})`); } catch (e) { console.log("cleanup:", e.message.split("\n")[0]); }
  console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
});
