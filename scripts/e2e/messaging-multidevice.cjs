// Multi-device E2EE browser test (LOCAL STACK ONLY). Two contexts for the same being ("laptop" 1440, "phone" 390)
// plus a peer, then the reset path, plus regression checks (requests, block, unread, attachments, typing, realtime topic).
//   node scripts/e2e/messaging-multidevice.cjs   (needs the local stack + dev server; E2E_OUT=<dir> for logs/screenshots)
const path = require("node:path");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const ROOT = "/home/user/Alienbook";
const { chromium } = require(path.join(ROOT, "node_modules/playwright"));
const { expect } = require(path.join(ROOT, "node_modules/@playwright/test"));

const DIR = process.env.E2E_OUT || require("node:os").tmpdir() + "/alienbook-e2e-messaging";
fs.mkdirSync(DIR, { recursive: true });
const SHOTS = path.join(DIR, "shots");
// A real 32×32 PNG fixture for the attachment steps (made here so the script does not depend on files elsewhere).
const PHOTO = path.join(DIR, "test-photo.png");
if (!fs.existsSync(PHOTO)) {
  const zlib = require("node:zlib");
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(32, 0); ihdr.writeUInt32BE(32, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc(32 * (1 + 32 * 3)); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) raw.set([x * 8, y * 8, 160], y * 97 + 1 + x * 3);
  fs.writeFileSync(PHOTO, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}
// Only the public anon key is read (from .env.local: NEXT_PUBLIC_SUPABASE_ANON_KEY).
const envRaw = Object.fromEntries(fs.readFileSync(process.env.E2E_ENV_FILE || path.join(ROOT, ".env.local"), "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
const env = { ANON_KEY: process.env.E2E_SUPABASE_ANON_KEY || envRaw.NEXT_PUBLIC_SUPABASE_ANON_KEY || envRaw.ANON_KEY };
const API = "http://127.0.0.1:54321";
const BASE = process.env.E2E_BASE || "http://localhost:3000";
const ANON = env.ANON_KEY;
const stamp = Date.now().toString(36).slice(-6);
const T = { timeout: 25_000 }; // the dev server is shared with other agents and can be very slow

const sql = (q) => execFileSync("psql", ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-Atq", "-v", "ON_ERROR_STOP=1", "-c", q], { env: { ...process.env, PGPASSWORD: "postgres" }, encoding: "utf8" }).trim();
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const created = [];
async function newUser(prefix) {
  const handle = `md${prefix}${stamp}`.toLowerCase();
  const u = { email: `${handle}@test.local`, password: `Md-pass-${stamp}-1`, handle, name: `MD ${prefix} ${stamp}` };
  const r = await fetch(`${API}/auth/v1/signup`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: u.email, password: u.password, data: { handle, display_name: u.name } }) });
  const j = await r.json();
  if (!j.access_token) throw new Error("signup failed " + JSON.stringify(j));
  created.push(j.user.id);
  sql(`update profiles set is_test = true, onboarding_complete = true where id = ${lit(j.user.id)}`);
  sql(`update broadcast_followers set last_read_at = now() where user_id = ${lit(j.user.id)}`); // the welcome counts as unread; these steps count DMs only
  return { ...u, id: j.user.id };
}

const results = [];
let failed = false;
async function step(name, fn) {
  const t0 = Date.now();
  try { const d = await fn(); results.push({ name, ok: true, detail: d }); console.log(`PASS  ${name}${d ? "  -> " + d : ""}  (${Date.now() - t0} ms)`); }
  catch (e) { failed = true; results.push({ name, ok: false, detail: String(e.message).split("\n").slice(0, 6).join(" | ") }); console.log(`FAIL  ${name}\n      ${String(e.message).split("\n").slice(0, 8).join("\n      ")}`); throw e; }
}

(async () => {
  const browser = await chromium.launch();
  const devices = {};
  const sockets = {};
  const errors = {};
  const reqs = {};
  const devServerHiccups = [];
  async function device(label, user, viewport) {
    const ctx = await browser.newContext({ viewport, acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await ctx.newPage();
    page.setDefaultTimeout(60_000); page.setDefaultNavigationTimeout(150_000);
    errors[label] = [];
    sockets[label] = [];
    // The shared dev server sometimes serves a half-written chunk while it recompiles (other agents edit files):
    // the page then never hydrates. That is the dev server, not the app: count it, and navigate again.
    let chunkBroken = false;
    page.on("pageerror", (e) => { if (/Invalid or unexpected token|Unexpected end of input|ChunkLoadError|Loading chunk/.test(e.message)) { chunkBroken = true; devServerHiccups.push(`${label}: ${e.message}`); } else errors[label].push("pageerror: " + e.message); });
    // When the dev server restarts mid-run, a navigation lands on chrome-error://. Load the intended URL again.
    let lastNav = null;
    page.on("request", (r) => { if (r.isNavigationRequest() && r.frame() === page.mainFrame() && r.url().startsWith(BASE)) lastNav = r.url(); });
    page.on("framenavigated", (f) => {
      if (f !== page.mainFrame() || !f.url().startsWith("chrome-error:") || !lastNav) return;
      devServerHiccups.push(`${label}: navigation error page for ${lastNav.replace(BASE, "")}`);
      const target = lastNav;
      setTimeout(() => { page.goto(target).catch(() => {}); }, 8000);
    });
    for (const m of ["goto", "reload"]) {
      const orig = page[m].bind(page);
      page[m] = async (...args) => {
        for (let i = 0; ; i++) {
          chunkBroken = false;
          const r = await orig(...args);
          await page.waitForLoadState("load").catch(() => {});
          await page.waitForTimeout(1500);
          if (!chunkBroken || i >= 4) return r;
          await page.waitForTimeout(5000);
        }
      };
    }
    reqs[label] = [];
    page.on("request", (r) => { if (/54321|localhost:3000\/(_next\/static\/chunks\/app|messages)/.test(r.url())) reqs[label].push({ t: Date.now(), u: r.method() + " " + r.url().replace(/\?.*$/, "").slice(-90), s: "pending" }); });
    page.on("requestfinished", async (r) => { const e = reqs[label].find((x) => x.s === "pending" && x.u.endsWith(r.url().replace(/\?.*$/, "").slice(-90))); if (e) { const resp = await r.response().catch(() => null); e.s = String(resp?.status() ?? "?") + " " + (Date.now() - e.t) + "ms"; } });
    page.on("requestfailed", (r) => { const e = reqs[label].find((x) => x.s === "pending" && x.u.endsWith(r.url().replace(/\?.*$/, "").slice(-90))); if (e) e.s = "failed " + r.failure()?.errorText; });
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon|fonts\.g|WebSocket/.test(m.text())) errors[label].push(m.text()); });
    page.on("websocket", (ws) => ws.on("framesent", (f) => { if (typeof f.payload === "string" && f.payload.includes("phx_join")) sockets[label].push(f.payload); }));
    await page.goto(BASE + "/auth");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(/\/(feed|onboarding)/, { timeout: 90_000 });
    devices[label] = { ctx, page, label, user };
    return devices[label];
  }
  // Close devices whose part is over: the machine is shared and every open dev-mode page costs CPU.
  const retire = async (d) => { delete devices[d.label]; await d.ctx.close().catch(() => {}); };
  const shot = (d, name) => d.page.screenshot({ path: path.join(SHOTS, `${name}-${d.page.viewportSize().width}.png`) });
  const noHScroll = async (d) => { const o = await d.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (o > 1) throw new Error(`horizontal overflow ${o}px on ${d.label} ${d.page.url()}`); };
  const log = (d) => d.page.getByRole("log", { name: "Messages" });
  const alertWith = (d, re) => d.page.getByRole("alert").filter({ hasText: re });
  async function saveCode(d, { button = "Finish setup", scope } = {}) {
    const root = scope ?? d.page;
    const codeEl = root.getByTestId("recovery-code");
    await expect(codeEl).toBeVisible(T);
    const code = (await codeEl.innerText()).trim();
    if (!/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/.test(code)) throw new Error("unexpected code format: " + code.length);
    await expect(root.getByRole("button", { name: button })).toBeDisabled();
    await root.getByLabel("I saved my recovery code somewhere safe.").check();
    await root.getByLabel(/type the last 4 characters/).fill("ZZZZ" === code.slice(-4) ? "0000" : "ZZZZ");
    await expect(root.getByRole("button", { name: button })).toBeDisabled(); // wrong confirmation keeps it locked
    await root.getByLabel(/type the last 4 characters/).fill(code.slice(-4).toLowerCase());
    // finishing generates/wraps the key in the browser and stores it (key_backup_put): wait for the server to confirm, a page
    // load right after the click would cut it off
    return { code, finish: async () => {
      const saved = d.page.waitForResponse((r) => r.url().includes("/rest/v1/rpc/key_backup_put") && r.request().method() === "POST", T);
      await root.getByRole("button", { name: button }).click();
      const r = await saved;
      if (r.status() >= 300) throw new Error("key_backup_put answered " + r.status());
      await d.page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
    } };
  }
  async function send(d, text) {
    await d.page.getByLabel("Encrypted message").fill(text);
    await d.page.getByRole("button", { name: "Send" }).click();
    await expect(log(d)).toContainText(text, T);
  }
  // Starts a DM through Chat's own "New chat" dialog (independent of the profile screen, which another workstream is changing).
  async function startChat(d, other) {
    await d.page.goto(BASE + "/messages");
    await d.page.getByRole("button", { name: "New chat" }).first().click();
    const dlg = d.page.getByRole("dialog", { name: "New chat" });
    await dlg.getByLabel("Search people").fill(other.handle);
    await dlg.getByRole("button", { name: new RegExp(`@${other.handle}`) }).click(); // one tap opens the chat
    await d.page.waitForURL(/\/messages\/[0-9a-f-]{36}/, { ...T, waitUntil: "commit" });
    return d.page.url().split("/").pop();
  }
  // The dev server is shared: a hot reload caused by another workstream's edit can close an open dialog.
  async function panel(d) {
    const dlg = d.page.getByRole("dialog", { name: "Encryption and devices" });
    if (!(await dlg.isVisible().catch(() => false))) {
      if (!/\/messages/.test(d.page.url())) await d.page.goto(BASE + "/messages");
      await d.page.getByRole("button", { name: "Encryption and devices" }).click();
    }
    await expect(dlg.getByTestId("backup-status")).toBeVisible(T);
    return dlg;
  }
  // Saving a code is offered in the "Encryption and devices" panel; it never stands before Chat.
  async function openCode(d) {
    await expect(d.page.getByRole("heading", { name: "Save your recovery code" })).toHaveCount(0);
    const dlg = await panel(d);
    await dlg.getByRole("button", { name: "Create a recovery code" }).click();
    return dlg;
  }
  async function setUpCode(d) {
    const dlg = await openCode(d);
    const s = await saveCode(d, { button: "Save recovery code", scope: dlg });
    await s.finish();
    await dlg.getByRole("button", { name: "Close" }).click();
    return s;
  }
  const safetyNumber = async (d) => {
    const btn = d.page.getByRole("button", { name: "Encryption details" });
    if ((await btn.getAttribute("aria-expanded")) !== "true") await btn.click();
    const n = (await d.page.getByTestId("safety-number").first().innerText()).trim();
    await btn.click();
    return n;
  };

  let A, B, C, conv, code1, code2, code3, safety0, keyRow0;
  try {
    A = await newUser("a"); B = await newUser("b"); C = await newUser("c");
    console.log(`beings: A=@${A.handle} B=@${B.handle} C=@${C.handle}`);

    // ───────────────────────── 1. first-time setup on the laptop ─────────────────────────
    const laptop = await device("laptop", A, { width: 1440, height: 900 });
    await step("laptop: Chat opens at once; the recovery code waits in the encryption panel", async () => {
      await laptop.page.goto(BASE + "/messages");
      await expect(laptop.page.getByText("Select a message")).toBeVisible(T);
      await openCode(laptop);
      if (sql(`select count(*) from key_backups where user_id = ${lit(A.id)}`) !== "0") throw new Error("backup stored before confirmation");
      await shot(laptop, "01-laptop-save-code");
    });
    await step("laptop: download and copy give the code; backup is stored only after confirming", async () => {
      const dlg = laptop.page.getByRole("dialog", { name: "Encryption and devices" });
      const s = await saveCode(laptop, { button: "Save recovery code", scope: dlg });
      code1 = s.code;
      const [dl] = await Promise.all([laptop.page.waitForEvent("download"), laptop.page.getByRole("button", { name: "Download" }).click()]);
      const file = fs.readFileSync(await dl.path(), "utf8");
      if (!file.includes(code1) || dl.suggestedFilename() !== "alienbook-recovery-code.txt") throw new Error("download does not contain the code");
      await laptop.page.getByRole("button", { name: "Copy" }).click();
      const clip = await laptop.page.evaluate(() => navigator.clipboard.readText());
      if (clip !== code1) throw new Error("clipboard does not contain the code");
      await s.finish();
      await dlg.getByRole("button", { name: "Close" }).click();
      await expect(laptop.page.getByText("Select a message")).toBeVisible(T);
      const row = sql(`select method || '|' || version || '|' || (kdf->>'alg') || '|' || length(ciphertext) || '|' || (ciphertext like 'abk1:%') from key_backups where user_id = ${lit(A.id)}`);
      const raw = sql(`select ciphertext || encode(auth_hash, 'hex') || kdf::text from key_backups where user_id = ${lit(A.id)}`);
      if (raw.includes(code1.replace(/-/g, "")) || raw.includes(code1)) throw new Error("the code is on the server!");
      return `key_backups row: ${row}`;
    });

    // ───────────────────────── 2. peer sets up ─────────────────────────
    const peer = await device("peer", B, { width: 1440, height: 900 });
    await step("peer: sets up and saves their own code", async () => {
      await peer.page.goto(BASE + "/messages");
      await setUpCode(peer);
      await expect(peer.page.getByText("Select a message")).toBeVisible(T);
    });
    keyRow0 = sql(`select public_key || '|' || created_at from user_keys where user_id = ${lit(A.id)}`);

    // ───────────────────────── 3. laptop ↔ peer: request, accept, attachment ─────────────────────────
    await step("laptop → peer: message request; peer accepts and replies (realtime)", async () => {
      conv = await startChat(laptop, B);
      await send(laptop, `hello from the laptop ${stamp}`);
      await peer.page.goto(BASE + "/messages");
      await peer.page.getByRole("tab", { name: /Requests \(1\)/ }).click();
      await peer.page.getByRole("link", { name: new RegExp(A.name) }).click();
      await expect(log(peer)).toContainText(`hello from the laptop ${stamp}`, T);
      await expect(peer.page.getByLabel("Encrypted message")).toHaveCount(0); // cannot reply before accepting
      await peer.page.getByRole("button", { name: "Accept" }).click();
      await send(peer, `reply from the peer ${stamp}`);
      await expect(log(laptop)).toContainText(`reply from the peer ${stamp}`, T);
      if (sql(`select count(*) from messages where conversation_id = ${lit(conv)} and (ciphertext like ${lit("%" + stamp + "%")} or ciphertext not like 'ab1:%')`) !== "0") throw new Error("plaintext on the server");
      safety0 = await safetyNumber(peer);
      return `conversation ${conv}; peer safety number ${safety0.slice(0, 11)}…`;
    });
    await step("laptop: sends an encrypted photo; peer sees it", async () => {
      await laptop.page.locator('input[type="file"]').setInputFiles(PHOTO);
      await laptop.page.getByLabel("Encrypted message").fill(`photo ${stamp}`);
      await laptop.page.getByRole("button", { name: "Send" }).click();
      await expect(log(laptop)).toContainText(`photo ${stamp}`, T);
      await expect(log(peer).locator("img[alt^='Photo']")).toBeVisible(T);
      const m = sql(`select media_type || '|' || (media_path is not null) from messages where conversation_id = ${lit(conv)} and media_path is not null`);
      await shot(laptop, "02-laptop-chat");
      return `message row: ${m}`;
    });

    // ───────────────────────── 4. phone restores ─────────────────────────
    const phone = await device("phone", A, { width: 390, height: 844 });
    await step("phone: Chat shows 'Restore your encrypted messages' (no new key is made)", async () => {
      await phone.page.goto(BASE + "/messages");
      await expect(phone.page.getByRole("heading", { name: "Restore your encrypted messages" })).toBeVisible(T);
      await noHScroll(phone);
      await shot(phone, "03-phone-restore");
    });
    let constantError;
    await step("phone: a wrong code, a mistyped code and nonsense all fail with the same message", async () => {
      const wrongs = { "valid-looking wrong code": code1.slice(0, -1) + (code1.endsWith("7") ? "8" : "7"), "nonsense": "open sesame", "another well-formed code": "0000-0000-0000-0000-0000-0000-0000-0000" };
      const seen = new Set();
      for (const [, v] of Object.entries(wrongs)) {
        await phone.page.getByLabel("Recovery code").fill(v);
        await phone.page.getByRole("button", { name: "Restore messages" }).click();
        const a = alertWith(phone, /didn't work/);
        await expect(a).toBeVisible(T);
        await expect(phone.page.getByRole("button", { name: "Restore messages" })).toBeEnabled(T);
        seen.add((await a.innerText()).trim());
        await phone.page.getByLabel("Recovery code").fill("");
      }
      if (seen.size !== 1) throw new Error("errors differ: " + [...seen].join(" / "));
      constantError = [...seen][0];
      await shot(phone, "04-phone-wrong-code");
      if (sql(`select public_key || '|' || created_at from user_keys where user_id = ${lit(A.id)}`) !== keyRow0) throw new Error("key changed by failed attempts");
      return `"${constantError}"`;
    });
    await step("phone: the right code restores the full history, including the photo", async () => {
      await phone.page.getByLabel("Recovery code").fill(code1.toLowerCase().replace(/-/g, " "));
      await phone.page.getByRole("button", { name: "Restore messages" }).click();
      await expect(phone.page.getByRole("heading", { name: "Restore your encrypted messages" })).toHaveCount(0, T);
      await phone.page.goto(`${BASE}/messages/${conv}`);
      for (const t of [`hello from the laptop ${stamp}`, `reply from the peer ${stamp}`, `photo ${stamp}`]) await expect(log(phone)).toContainText(t, T);
      await expect(log(phone)).not.toContainText("Can't decrypt");
      const img = log(phone).locator("img[alt^='Photo']");
      await expect(img).toBeVisible(T);
      await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0), T).toBe(true);
      await noHScroll(phone);
      await shot(phone, "05-phone-history");
      if (sql(`select public_key || '|' || created_at from user_keys where user_id = ${lit(A.id)}`) !== keyRow0) throw new Error("restore changed the published key");
      return "user_keys row unchanged";
    });
    await step("phone: can send; peer and laptop both read it; laptop still sends", async () => {
      await send(phone, `sent from the phone ${stamp}`);
      await expect(log(peer)).toContainText(`sent from the phone ${stamp}`, T);
      await expect(log(laptop)).toContainText(`sent from the phone ${stamp}`, T);
      await send(laptop, `laptop still works ${stamp}`);
      await expect(log(phone)).toContainText(`laptop still works ${stamp}`, T);
      await expect(log(peer)).toContainText(`laptop still works ${stamp}`, T);
      await send(peer, `peer to both devices ${stamp}`);
      await expect(log(phone)).toContainText(`peer to both devices ${stamp}`, T);
      await expect(log(laptop)).toContainText(`peer to both devices ${stamp}`, T);
      for (const d of [laptop, phone, peer]) await expect(log(d)).not.toContainText("Can't decrypt");
    });
    await step("phone: sends an encrypted photo from the restored device; laptop and peer open it", async () => {
      await phone.page.locator('input[type="file"]').setInputFiles(PHOTO);
      await phone.page.getByRole("button", { name: "Send" }).click();
      await expect(log(peer).locator("img[alt^='Photo']")).toHaveCount(2, T);
      await expect(log(laptop).locator("img[alt^='Photo']")).toHaveCount(2, T);
    });
    await step("peer: no safety-number change after the restore", async () => {
      await peer.page.reload();
      await expect(log(peer)).toContainText(`sent from the phone ${stamp}`, T);
      await expect(peer.page.getByText(/safety number changed/i)).toHaveCount(0);
      await expect(log(peer).getByLabel("Unverified sender key")).toHaveCount(0);
      const n = await safetyNumber(peer);
      if (n !== safety0) throw new Error("safety number changed");
      const mine = await safetyNumber(phone);
      if (mine !== safety0) throw new Error("phone shows a different safety number than the peer");
      await shot(peer, "06-peer-no-change");
      return "identical on peer (before/after) and on the phone";
    });

    // ───────────────────────── 5. typing, unread across devices, realtime topic ─────────────────────────
    await step("typing indicator reaches both of A's devices", async () => {
      await peer.page.getByLabel("Encrypted message").pressSequentially("typing…", { delay: 60 });
      await expect(laptop.page.getByText(/is typing…/)).toBeVisible(T);
      await expect(phone.page.getByText(/is typing…/)).toBeVisible(T);
      await peer.page.getByLabel("Encrypted message").fill("");
    });
    await step("unread badge appears on both devices and clears on both when one reads", async () => {
      await laptop.page.goto(BASE + "/messages");
      await phone.page.goto(BASE + "/messages");
      if (await phone.page.getByRole("button", { name: "Back to chats" }).isVisible().catch(() => false)) await phone.page.getByRole("button", { name: "Back to chats" }).click();
      await expect(laptop.page.getByRole("link", { name: new RegExp(B.name) })).toBeVisible(T);
      await expect(phone.page.getByRole("link", { name: new RegExp(B.name) })).toBeVisible(T);
      await send(peer, `unread one ${stamp}`);
      await send(peer, `unread two ${stamp}`);
      // the chat-list badge and the navigation badge (AppShell labels it "Chat, 2 unread" / "Messages, 2 unread")
      const listBadge = (d) => d.page.getByLabel("2 unread", { exact: true });
      const navBadge = (d) => d.page.getByRole("link", { name: /^(Chat|Messages), 2 unread$/ });
      for (const d of [laptop, phone]) { await expect(listBadge(d)).toBeVisible(T); await expect(navBadge(d).first()).toBeVisible(T); }
      await shot(phone, "07-phone-unread");
      await phone.page.getByRole("link", { name: new RegExp(B.name) }).click();
      await expect(log(phone)).toContainText(`unread two ${stamp}`, T);
      await expect.poll(() => sql(`select count(*) from messages m join conversation_members cm on cm.conversation_id = m.conversation_id and cm.user_id = ${lit(A.id)} where m.conversation_id = ${lit(conv)} and m.sender_id <> ${lit(A.id)} and m.created_at > cm.last_read_at`), T).toBe("0");
      // the laptop is told through realtime (its own membership row changed); no focus event is sent
      await expect(listBadge(laptop)).toHaveCount(0, T);
      await expect(navBadge(laptop)).toHaveCount(0, T);
      await expect(navBadge(phone)).toHaveCount(0, T);
    });
    await step("realtime: each device joins the private user:<id> topic (and the private dm:<conv> typing channel)", async () => {
      const joined = (label, topic) => sockets[label].some((p) => p.includes(`realtime:${topic}`) && /"private":\s*true/.test(p));
      for (const [label, uid] of [["laptop", A.id], ["phone", A.id], ["peer", B.id]]) if (!joined(label, `user:${uid}`)) throw new Error(`${label} did not join private user:${uid}`);
      if (!joined("peer", `dm:${conv}`)) throw new Error("typing channel is not private");
      const others = sockets.laptop.filter((p) => /"topic":"realtime:user:/.test(p) && !p.includes(A.id));
      if (others.length) throw new Error("joined someone else's topic");
      return `laptop joins: ${[...new Set(sockets.laptop.map((p) => (p.match(/"topic":"([^"]+)"/) || [])[1]))].join(", ")}`;
    });

    // ───────────────────────── 6. rotate code, passphrase, remove backup ─────────────────────────
    await step("laptop: new recovery code (old one stops working, key unchanged)", async () => {
      const dlg = await panel(laptop);
      await expect(dlg.getByTestId("backup-status")).toHaveText("Backup is on", T);
      await shot(laptop, "08-laptop-encryption-panel");
      await dlg.getByRole("button", { name: "New recovery code" }).click();
      const s = await saveCode(laptop, { button: "Replace my recovery code", scope: dlg });
      code2 = s.code;
      if (code2 === code1) throw new Error("same code");
      const before = sql(`select encode(auth_hash, 'hex') from key_backups where user_id = ${lit(A.id)} and method = 'code'`);
      await s.finish();
      await expect(dlg.getByRole("button", { name: "New recovery code" })).toBeVisible(T);
      const after = sql(`select encode(auth_hash, 'hex') from key_backups where user_id = ${lit(A.id)} and method = 'code'`);
      if (before === after) throw new Error("backup not replaced");
      if (sql(`select public_key || '|' || created_at from user_keys where user_id = ${lit(A.id)}`) !== keyRow0) throw new Error("rotation changed the key");
    });
    await step("laptop: optional passphrase — weak ones are refused, a strong one is added", async () => {
      const dlg = await panel(laptop);
      await dlg.getByRole("button", { name: "Add a passphrase" }).click();
      await dlg.getByLabel("New passphrase").fill("password123456");
      await expect(dlg.getByText(/commonly used password/)).toBeVisible();
      await expect(dlg.getByRole("button", { name: "Add passphrase" })).toBeDisabled();
      await dlg.getByLabel("New passphrase").fill(`violet kettle orbit 42 ${stamp}`);
      await dlg.getByLabel("Repeat passphrase").fill(`violet kettle orbit 42 ${stamp}`);
      await shot(laptop, "09-laptop-passphrase");
      await dlg.getByRole("button", { name: "Add passphrase" }).click();
      await expect(dlg.getByRole("button", { name: "Change passphrase" })).toBeVisible(T);
      const rows = sql(`select string_agg(method || ':' || (kdf->>'iter'), ',' order by method) from key_backups where user_id = ${lit(A.id)}`);
      if (rows !== "code:10000,passphrase:600000") throw new Error("unexpected rows " + rows);
      return rows;
    });
    const tablet = await device("tablet", A, { width: 1024, height: 768 });
    await step("third device: the old code no longer works; the passphrase does", async () => {
      await tablet.page.goto(BASE + "/messages");
      await expect(tablet.page.getByRole("heading", { name: "Restore your encrypted messages" })).toBeVisible(T);
      await tablet.page.getByLabel("Recovery code").fill(code1);
      await tablet.page.getByRole("button", { name: "Restore messages" }).click();
      const a = alertWith(tablet, /didn't work/);
      await expect(a).toBeVisible(T);
      if ((await a.innerText()).trim() !== constantError) throw new Error("different error for a rotated code");
      await tablet.page.getByRole("tab", { name: "Passphrase" }).click();
      await tablet.page.getByLabel("Passphrase").fill("violet kettle orbit 42 wrong");
      await tablet.page.getByRole("button", { name: "Restore messages" }).click();
      await expect(alertWith(tablet, /didn't work/)).toBeVisible(T);
      if ((await alertWith(tablet, /didn't work/).innerText()).trim() !== constantError) throw new Error("different error for a wrong passphrase");
      await tablet.page.getByLabel("Passphrase").fill(`violet kettle orbit 42 ${stamp}`);
      await tablet.page.getByRole("button", { name: "Restore messages" }).click();
      // the key is derived from the passphrase and unwrapped in the browser: wait for it, a page load would cut it off
      await expect(tablet.page.getByRole("heading", { name: "Restore your encrypted messages" })).toHaveCount(0, T);
      await tablet.page.goto(`${BASE}/messages/${conv}`);
      await expect(log(tablet)).toContainText(`hello from the laptop ${stamp}`, T);
      await expect(log(tablet)).not.toContainText("Can't decrypt");
      return `failed attempts recorded: ${sql(`select count(*) from private.rate_events where user_id = ${lit(A.id)} and kind = 'key_backup_fail'`)}`;
    });
    await retire(tablet);
    await step("laptop: remove passphrase, then remove the backup entirely (devices keep working)", async () => {
      const dlg = await panel(laptop);
      await dlg.getByRole("button", { name: "Remove passphrase" }).click();
      await laptop.page.getByRole("alertdialog").getByRole("button", { name: "Remove passphrase" }).click();
      await expect(dlg.getByRole("button", { name: "Add a passphrase" })).toBeVisible(T);
      await dlg.getByRole("button", { name: "Remove backup" }).click();
      await laptop.page.getByRole("alertdialog").getByRole("button", { name: "Remove backup" }).click();
      await expect(dlg.getByTestId("backup-status")).toHaveText("No backup", T);
      if (sql(`select count(*) from key_backups where user_id = ${lit(A.id)}`) !== "0") throw new Error("rows left");
      await shot(laptop, "10-laptop-no-backup");
      // create a fresh code again for the rest of the test
      await dlg.getByRole("button", { name: "Create a recovery code" }).click();
      const s = await saveCode(laptop, { button: "Save recovery code", scope: dlg });
      code2 = s.code; await s.finish();
      await expect(dlg.getByTestId("backup-status")).toHaveText("Backup is on", T);
      await dlg.getByRole("button", { name: "Close" }).click();
      await laptop.page.goto(`${BASE}/messages/${conv}`);
      await send(laptop, `after backup changes ${stamp}`);
      await expect(log(peer)).toContainText(`after backup changes ${stamp}`, T);
    });

    // ───────────────────────── 7. "I lost my code": explicit reset ─────────────────────────
    const fresh = await device("newphone", A, { width: 390, height: 844 });
    await step("new phone: 'I lost my code' explains the consequences and needs an explicit confirmation", async () => {
      await fresh.page.goto(BASE + "/messages");
      await expect(fresh.page.getByRole("heading", { name: "Restore your encrypted messages" })).toBeVisible(T);
      await fresh.page.getByRole("button", { name: "I lost my code" }).click();
      await expect(fresh.page.getByRole("heading", { name: "Reset your encryption key?" })).toBeVisible(T);
      await expect(fresh.page.getByText(/can't be read here/)).toBeVisible();
      await expect(fresh.page.getByText(/safety number changed/)).toBeVisible();
      await expect(fresh.page.getByRole("button", { name: "Reset encryption key" })).toBeDisabled();
      await noHScroll(fresh);
      await shot(fresh, "11-newphone-reset-confirm");
      if (sql(`select public_key || '|' || created_at from user_keys where user_id = ${lit(A.id)}`) !== keyRow0) throw new Error("key changed before confirming");
    });
    await step("new phone: reset publishes a new key, deletes the old backup, and a new code can be saved", async () => {
      await fresh.page.getByLabel(/I understand that my earlier messages/).check();
      await fresh.page.getByRole("button", { name: "Reset encryption key" }).click();
      await expect(fresh.page.getByRole("heading", { name: "Reset your encryption key?" })).toHaveCount(0, T);
      const now = sql(`select public_key from user_keys where user_id = ${lit(A.id)}`);
      if (now === keyRow0.split("|")[0]) throw new Error("key not replaced");
      if (sql(`select count(*) from key_backups where user_id = ${lit(A.id)}`) !== "0") throw new Error("old backup survived the reset");
      const s = await setUpCode(fresh); code3 = s.code;
      await fresh.page.goto(`${BASE}/messages/${conv}`);
      await expect(log(fresh)).toContainText("Can't decrypt this message on this device", T);
      await expect(log(fresh)).not.toContainText(`hello from the laptop ${stamp}`);
      await shot(fresh, "12-newphone-old-unreadable");
      await send(fresh, `after the reset ${stamp}`);
    });
    await step("peer: sees the safety-number change and a different number; new messages still flow", async () => {
      await expect(log(peer)).toContainText(`after the reset ${stamp}`, T);
      await peer.page.reload();
      await expect(peer.page.getByText(new RegExp(`@${A.handle}'s safety number changed`))).toBeVisible(T);
      const n = await safetyNumber(peer);
      if (n === safety0) throw new Error("safety number did not change");
      await shot(peer, "13-peer-safety-changed");
      // The notice survives a reload until it is dismissed, and stays gone afterwards.
      const notice = peer.page.getByText(new RegExp(`@${A.handle}'s safety number changed`));
      await peer.page.reload();
      await expect(notice).toBeVisible(T);
      await peer.page.getByRole("button", { name: "Dismiss safety number notice" }).click();
      await expect(notice).toHaveCount(0);
      await peer.page.reload();
      await expect(log(peer)).toContainText(`after the reset ${stamp}`, T);
      await expect(notice).toHaveCount(0);
      await send(peer, `peer after the reset ${stamp}`);
      await expect(log(fresh)).toContainText(`peer after the reset ${stamp}`, T);
      return `before ${safety0} → after ${n}`;
    });
    await step("laptop (old key): is told to restore; with the NEW code it reads old and new history", async () => {
      await laptop.page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(laptop.page.getByRole("heading", { name: "Restore your encrypted messages" })).toBeVisible(T);
      await laptop.page.getByLabel("Recovery code").fill(code2);
      await laptop.page.getByRole("button", { name: "Restore messages" }).click();
      await expect(alertWith(laptop, /didn't work/)).toBeVisible(T); // the pre-reset code is dead
      await laptop.page.getByLabel("Recovery code").fill(code3);
      await laptop.page.getByRole("button", { name: "Restore messages" }).click();
      await expect(log(laptop)).toContainText(`after the reset ${stamp}`, T);
      await expect(log(laptop)).toContainText(`hello from the laptop ${stamp}`, T);
      await expect(log(laptop)).not.toContainText("Can't decrypt");
      await send(laptop, `laptop on the new key ${stamp}`);
      await expect(log(peer)).toContainText(`laptop on the new key ${stamp}`, T);
      await shot(laptop, "14-laptop-after-reset-restore");
    });
    await step("laptop copies the keys of older messages; the reset phone can then read the old history too", async () => {
      await expect.poll(() => Number(sql(`select count(*) from message_key_copies where user_id = ${lit(A.id)}`)), { timeout: 60_000 }).toBeGreaterThan(5);
      const n = sql(`select count(*) from message_key_copies where user_id = ${lit(A.id)}`);
      await fresh.page.reload();
      await expect(log(fresh)).toContainText(`hello from the laptop ${stamp}`, T);
      await expect(log(fresh)).toContainText(`reply from the peer ${stamp}`, T);
      await expect(log(fresh)).not.toContainText("Can't decrypt");
      await expect(log(fresh).locator("img[alt^='Photo']").first()).toBeVisible(T);
      await shot(fresh, "15-newphone-history-recovered");
      return `${n} key copies (opaque, owner-only)`;
    });

    // ───────────────────────── 8. decline, block ─────────────────────────
    const third = await device("third", C, { width: 1440, height: 900 });
    await retire(phone);
    await step("message request declined: requester is told, cannot send or re-create the chat", async () => {
      await third.page.goto(BASE + "/messages");
      await setUpCode(third);
      const conv2 = await startChat(third, B);
      await send(third, `request to decline ${stamp}`);
      await peer.page.goto(BASE + "/messages?tab=requests");
      await peer.page.getByRole("link", { name: new RegExp(C.name) }).click();
      await expect(log(peer)).toContainText(`request to decline ${stamp}`, T);
      await peer.page.getByRole("button", { name: "Decline" }).click();
      await peer.page.waitForURL(/\/messages$/, { timeout: 180_000, waitUntil: "commit" });
      await expect.poll(() => sql(`select request_state from conversation_members where conversation_id = ${lit(conv2)} and user_id = ${lit(B.id)}`), T).toBe("declined");
      await third.page.reload();
      await expect(third.page.getByText(/isn't accepting messages from you/)).toBeVisible(T);
      await expect(third.page.getByLabel("Encrypted message")).toHaveCount(0);
    });
    await step("block from chat: peer blocks A; A can no longer reply on any device", async () => {
      await peer.page.goto(`${BASE}/messages/${conv}`);
      await peer.page.getByRole("button", { name: "Chat info" }).click();
      await peer.page.getByRole("button", { name: `Block @${A.handle}` }).click();
      await peer.page.getByRole("alertdialog").getByRole("button", { name: "Block", exact: true }).click();
      await expect.poll(() => sql(`select count(*) from blocks where blocker_id = ${lit(B.id)} and blocked_id = ${lit(A.id)}`), T).toBe("1");
      await expect(peer.page.getByText(/You blocked/)).toBeVisible(T);
      for (const d of [laptop, fresh]) { await d.page.reload(); await expect(d.page.getByText(/can.t reply to this conversation/)).toBeVisible(T); await expect(d.page.getByLabel("Encrypted message")).toHaveCount(0); }
      await shot(fresh, "16-newphone-blocked");
    });
    await step("no console or page errors on any device", async () => {
      const all = Object.entries(errors).flatMap(([k, v]) => v.map((e) => `${k}: ${e}`));
      if (all.length) throw new Error(all.slice(0, 8).join("\n"));
    });
  } catch (e) {
    // step() already reported its own failures; anything else (sign-in, navigation) is reported here
    if (!failed) { failed = true; results.push({ name: "harness", ok: false, detail: String(e?.message ?? e).split("\n").slice(0, 6).join(" | ") }); console.log(`FAIL  harness (outside a step)\n      ${String(e?.message ?? e).split("\n").slice(0, 8).join("\n      ")}`); }
  }
  finally {
    if (failed) for (const d of Object.values(devices)) { console.log(`DEBUG ${d.label} url=${d.page.url()} errors=${JSON.stringify(errors[d.label]).slice(0, 600)}`); for (const r of reqs[d.label].slice(-25)) console.log(`   ${r.s}  ${r.u}`); }
    for (const d of Object.values(devices)) { if (failed) await d.page.screenshot({ path: path.join(SHOTS, `FAIL-${d.label}.png`) }).catch(() => {}); }
    await browser.close();
    for (const id of created) { try { sql(`delete from auth.users where id = ${lit(id)}`); } catch (e) { console.warn("cleanup failed", id, String(e).slice(0, 200)); } }
    const leftovers = created.length ? sql(`select (select count(*) from key_backups where user_id in (${created.map(lit).join(",")})) + (select count(*) from message_key_copies where user_id in (${created.map(lit).join(",")}))`) : "0";
    if (devServerHiccups.length) console.log(`dev server served ${devServerHiccups.length} broken chunk(s) during the run (page navigated again): ${[...new Set(devServerHiccups)].slice(0, 4).join("; ")}`);
    console.log(`cleanup: deleted ${created.length} beings; backup/key-copy rows left for them: ${leftovers}`);
    fs.writeFileSync(path.join(DIR, "e2e-results.json"), JSON.stringify(results, null, 2));
    console.log(`${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed`);
    process.exit(failed ? 1 : 0);
  }
})();
