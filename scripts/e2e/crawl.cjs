// Route + click crawl of every screen (LOCAL STACK ONLY — creates throwaway beings and deletes them).
//   node scripts/e2e/crawl.cjs            (needs the local Supabase stack and `npm run dev` on :3000)
// For each persona (guest, being) and width (1440, 390): visit every route, record HTTP status,
// page errors, console errors, failed API calls (>= 500) and horizontal overflow; then click every visible,
// enabled, non-destructive button/tab on the page and record anything that throws or errors.
// Admin pages are covered by the admin browser pass (staff + MFA); here they must answer 404 to non-staff.
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { execFileSync } = require("node:child_process");
const ROOT = path.resolve(__dirname, "../..");
const { chromium } = require(path.join(ROOT, "node_modules/playwright"));

const BASE = process.env.E2E_BASE || "http://localhost:3000";
const API = process.env.E2E_SUPABASE_URL || "http://127.0.0.1:54321";
const envRaw = Object.fromEntries(fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").split("\n").filter((l) => l.includes("="))
  .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
const ANON = process.env.E2E_SUPABASE_ANON_KEY || envRaw.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const OUT = process.env.E2E_OUT || path.join(os.tmpdir(), "alienbook-crawl");
fs.mkdirSync(OUT, { recursive: true });
if (!/127\.0\.0\.1|localhost/.test(API)) throw new Error("refusing: crawl runs against the local stack only");

const sql = (q) => execFileSync("psql", ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-Atc", q],
  { env: { ...process.env, PGPASSWORD: "postgres" }, encoding: "utf8" }).trim();
const api = async (p, jwt, body) => {
  const r = await fetch(API + p, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${jwt || ANON}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const DESTRUCTIVE = /delete|remove|block|sign ?out|log ?out|leave|report|ban|suspend|deactivate|reset|revoke|unfollow|mute|archive|end campaign|pause|reject|discard|clear|lost my code|disconnect|cancel request|decline/i;

// Features that have not launched answer 404 to everyone (NOT_LAUNCHED in src/components/shell/nav.ts).
const NOT_LAUNCHED = ["/membership", "/creator", "/creators", "/business", "/ads", "/shop", "/dating", "/spaces", "/calls", "/avatar", "/reading"];
// PERSONAS=guest WIDTHS=390 runs one part, so the parts can run side by side.
const ONLY = (process.env.PERSONAS || "guest,being").split(",");
const WIDTHS = (process.env.WIDTHS || "1440,390").split(",").map(Number);
const ROUTE_RE = process.env.ROUTES ? new RegExp(process.env.ROUTES) : null;   // e.g. ROUTES="^/atlas"

async function newBeing(tag) {
  const handle = `crawl${tag}${stamp}`.slice(0, 20);
  const r = await api("/auth/v1/signup", null, { email: `${handle}@test.local`, password: `Crawl-pass-${stamp}-1`, data: { handle, display_name: `Crawl ${tag}` } });
  if (!r.body?.access_token) throw new Error("signup failed " + JSON.stringify(r.body));
  sql(`update profiles set onboarding_complete = true, is_test = true where id = '${r.body.user.id}'`);
  return { id: r.body.user.id, handle, session: r.body };
}

async function main() {
  const being = await newBeing("u");
  const created = [being.id];
  const post = sql(`insert into transmissions (author_id, content) values ('${being.id}', 'crawl post ${stamp} #crawl') returning id`).split("\n")[0];
  const ids = {
    handle: sql("select handle from profiles where is_demo order by followers_count desc limit 1"),
    slug: sql("select slug from communities where visibility = 'public' order by created_at limit 1"),
    channel: sql("select id from channels order by id limit 1"),
    gathering: sql("select id from gatherings order by starts_at desc limit 1"),
    legal: "terms", section: "privacy", post,
  };
  const routes = ["/", "/feed", "/explore", "/notifications", "/messages", "/communities", `/communities/${ids.slug}`, "/channels", `/channels/${ids.channel}`,
    "/profile", `/profile/${ids.handle}`, `/profile/${ids.handle}/followers`, `/profile/${ids.handle}/following`, `/post/${post}`, "/bookmarks", "/history",
    "/follow", "/insights", `/insights/post/${post}`, "/stories/archive", "/settings", "/settings/account", "/settings/security", "/settings/privacy",
    "/settings/notifications", "/safety", "/safety/appeal", "/support", "/support/tickets", "/more", "/karma", "/species",
    "/invite", "/create", "/studio", "/beams", "/beams/create", "/sound", "/games",
    "/atlas", "/atlas/2027", "/atlas/tracker", "/atlas/timeline", "/atlas/topics", "/atlas/t/roswell", "/atlas/archive", "/atlas/pleiadian",
    "/wire", "/wire/today", "/learn", "/gatherings", "/gatherings/new", `/gatherings/${ids.gathering}`, "/credits", "/scheduled", "/about", "/about/editorial",
    "/settings/blocked", "/settings/data", ...NOT_LAUNCHED, "/ali", `/legal/${ids.legal}`, "/legal/privacy", "/auth", "/auth/reset", "/onboarding", "/this-route-does-not-exist"];
  const personas = [
    { name: "guest", session: null, routes: routes.concat(["/admin", "/admin/users"]) },
    { name: "being", session: being.session, routes: routes.concat(["/admin", "/admin/users"]) },
  ].filter((p) => ONLY.includes(p.name));
  const results = [];
  const browser = await chromium.launch();
  try {
    for (const p of personas) for (const width of WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width, height: width > 500 ? 900 : 844 }, ...(width < 500 ? { isMobile: true, hasTouch: true } : {}) });
      if (p.session) await ctx.addInitScript((s) => { localStorage.setItem("alienbook-auth", JSON.stringify(s)); }, p.session);
      const page = await ctx.newPage();
      for (const route of p.routes.filter((r) => !ROUTE_RE || ROUTE_RE.test(r))) {
        const rec = { persona: p.name, width, route, status: 0, errors: [], overflow: 0, clicked: 0, clickErrors: [] };
        const onErr = (e) => rec.errors.push("pageerror: " + String(e.message || e).slice(0, 160));
        const onCon = (m) => { if (m.type() === "error" && !/Failed to load resource: the server responded with a status of 404/.test(m.text())) rec.errors.push("console: " + m.text().slice(0, 160)); };
        const onResp = (r) => { if (r.status() >= 500 && r.url().startsWith(API)) rec.errors.push(`api ${r.status()} ${r.url().replace(API, "").slice(0, 90)}`); };
        page.on("pageerror", onErr); page.on("console", onCon); page.on("response", onResp);
        try {
          let resp = null;
          for (let i = 0; i < 3 && !resp; i++) resp = await page.goto(BASE + route, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => null);
          rec.status = resp ? resp.status() : -1;
          await page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => undefined);
          await page.waitForTimeout(600);
          rec.overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          // click crawl: every visible, enabled, non-destructive button / tab once (state restored by reloading)
          const names = await page.locator("main button:visible, main [role=tab]:visible").evaluateAll((els) =>
            els.map((e) => (e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ")).filter((n) => n && n.length < 60));
          const uniq = [...new Set(names)].filter((n) => !/^(Post|Send|Save|Submit|Publish|Finish setup|Create business|Change password|Change email)$/i.test(n));
          for (const n of uniq.slice(0, 25)) {
            if (DESTRUCTIVE.test(n)) continue;
            const before = rec.errors.length;
            const loc = page.locator("main").getByRole("button", { name: n, exact: true }).or(page.locator("main").getByRole("tab", { name: n, exact: true })).first();
            if (!(await loc.isVisible().catch(() => false)) || !(await loc.isEnabled().catch(() => false))) continue;
            await loc.click({ timeout: 3000 }).catch((e) => { if (!/intercept|outside of the viewport|detached|not stable|Timeout/.test(String(e))) rec.clickErrors.push(`${n}: ${String(e).slice(0, 120)}`); });
            rec.clicked++;
            await page.waitForTimeout(250);
            if (rec.errors.length > before) rec.clickErrors.push(`${n}: ${rec.errors.slice(before).join(" | ")}`);
            await page.keyboard.press("Escape").catch(() => undefined);
            if (new URL(page.url()).pathname !== new URL(BASE + route).pathname) {
              await page.goto(BASE + route, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => undefined);
              await page.waitForTimeout(400);
            }
          }
        } catch (e) { rec.errors.push("crawl: " + String(e).slice(0, 160)); }
        page.off("pageerror", onErr); page.off("console", onCon); page.off("response", onResp);
        results.push(rec);
        process.stdout.write(`${p.name} ${width} ${route} ${rec.status} overflow=${rec.overflow} clicked=${rec.clicked} errors=${rec.errors.length + rec.clickErrors.length}\n`);
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    for (const id of created) { try { sql(`delete from auth.users where id = '${id}'`); } catch (e) { console.error("cleanup", id, String(e).slice(0, 120)); } }
    fs.writeFileSync(path.join(OUT, "crawl-results.json"), JSON.stringify(results, null, 1));
  }
  const expected404 = (r) => r.route === "/this-route-does-not-exist" || NOT_LAUNCHED.includes(r.route) || (r.route.startsWith("/admin") && r.persona !== "staff");
  const bad = results.filter((r) => (expected404(r) ? r.status !== 404 : r.status !== 200) || r.overflow > 1 || r.errors.length || r.clickErrors.length);
  console.log(`\nroutes visited: ${results.length}, buttons clicked: ${results.reduce((a, r) => a + r.clicked, 0)}, problems: ${bad.length}`);
  for (const r of bad) console.log(`PROBLEM ${r.persona} ${r.width} ${r.route} status=${r.status} overflow=${r.overflow}\n   ${[...r.errors, ...r.clickErrors].slice(0, 6).join("\n   ")}`);
  process.exitCode = bad.length ? 1 : 0;
}
main().catch((e) => { console.error(e); process.exitCode = 2; });
