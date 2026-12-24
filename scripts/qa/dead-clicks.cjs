// Dead-click sweep of every screen (LOCAL STACK ONLY — creates throwaway beings and deletes them; uses the local staff
// account carol@test.local with her local TOTP factor for the staff persona).
//   E2E_BASE=http://localhost:3000 node scripts/qa/dead-clicks.cjs
// Personas: guest, being, advertiser, staff (aal2) × widths 1440 and 390 (touch).
// For every route:
//   1. STATIC check of every visible interactive element and of every element that *looks* clickable (cursor:pointer):
//      it must be a working link (href resolves), a native control, a submit button of a handled form, or carry a React
//      handler (onClick/onPointerDown/onKeyDown/… on itself or up to 3 ancestors). Otherwise it is a DEAD CLICK.
//   2. DYNAMIC check: every non-destructive button / tab / switch / menu item is clicked once and must cause an
//      observable effect — navigation, a DOM change that was not already happening, a network request, a dialog,
//      a download, clipboard / share / window.open. Menus and dialogs it opens are checked the same way.
//   3. Every internal link target answers 200 (or an intended 404) for that persona.
// Destructive actions (sign out, delete, ban, approve, …) are only checked statically, never fired.
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { createHmac } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const ROOT = path.resolve(__dirname, "../..");
const { chromium } = require(path.join(ROOT, "node_modules/playwright"));

const BASE = process.env.E2E_BASE || "http://localhost:3000";
const API = process.env.E2E_SUPABASE_URL || "http://127.0.0.1:54321";
const envRaw = Object.fromEntries(fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").split("\n").filter((l) => l.includes("="))
  .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
const ANON = process.env.E2E_SUPABASE_ANON_KEY || envRaw.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const OUT = process.env.E2E_OUT || path.join(os.tmpdir(), "alienbook-dead-clicks");
const ONLY = (process.env.PERSONAS || "guest,being,advertiser,staff").split(",");
const WIDTHS = (process.env.WIDTHS || "1440,390").split(",").map(Number);
const MAX_CLICKS = Number(process.env.MAX_CLICKS || 60);   // per page; every element is still checked statically
const ROUTE_RE = process.env.ROUTES ? new RegExp(process.env.ROUTES) : null;
const dbg = (...a) => { if (process.env.DC_DEBUG) console.error(new Date().toISOString().slice(11, 23), ...a); };   // DC_DEBUG=1: step timing to stderr   // e.g. ROUTES="^/(feed|explore)$" for a partial run
fs.mkdirSync(OUT, { recursive: true });
if (!/127\.0\.0\.1|localhost/.test(API) || !/localhost|127\.0\.0\.1/.test(BASE)) throw new Error("refusing: local stack only");

const sql = (q) => execFileSync("psql", ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-Atc", q],
  { env: { ...process.env, PGPASSWORD: "postgres" }, encoding: "utf8" }).trim();
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const post = async (p, jwt, body) => {
  const r = await fetch(API + p, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${jwt || ANON}`, "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const DESTRUCTIVE = /sign ?out|log ?out|delete|remove|deactivate|lost my code|reset|end campaign|end now|leave|\bban\b|suspend|take ?down|approve|reject|\bhide\b|restore|reduce|lift|grant|credit|refund|adjust|resolve|dismiss|assign|close ticket|mark .*resolved|recompute|revoke|demote|promote|overturn|uphold|publish|\bblock\b|\bmute\b|unfollow|archive|decline|withdraw|discard|clear|disconnect|cancel request|accept|confirm|turn off|disable|stop sharing|post to your feed|use as profile|set as profile|^(post|send|save|submit|reply|create|start|verify|continue|next|finish setup|create business|change password|change email|add|invite|update|apply|done)$/i;

function totp(secret) {
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase()) bits += alpha.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", key).update(ctr).digest(); const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}

async function newBeing(tag) {
  const handle = `dc${tag}${stamp}`.slice(0, 20);
  const r = await post("/auth/v1/signup", null, { email: `${handle}@test.local`, password: `Dead-click-${stamp}-1`, data: { handle, display_name: `Dead click ${tag}` } });
  if (!r.body?.access_token) throw new Error("signup failed " + JSON.stringify(r.body).slice(0, 200));
  sql(`update profiles set onboarding_complete = true, is_test = true where id = ${lit(r.body.user.id)}`);
  return { id: r.body.user.id, handle, session: r.body };
}
async function staffSession() {
  const s = await post("/auth/v1/token?grant_type=password", null, { email: "carol@test.local", password: "Test-pass-carol-123" });
  if (!s.body?.access_token) throw new Error("carol sign-in failed");
  const f = sql(`select f.id || '|' || f.secret from auth.mfa_factors f join auth.users u on u.id = f.user_id where u.email = 'carol@test.local' and f.status = 'verified' order by f.created_at desc limit 1`);
  if (!f) throw new Error("carol has no verified TOTP factor on the local stack");
  const [fid, secret] = f.split("|");
  sql(`insert into private.staff_factor_approvals (factor_id, user_id) select f.id, f.user_id from auth.mfa_factors f where f.id = ${lit(fid)} on conflict do nothing`);
  const ch = await post(`/auth/v1/factors/${fid}/challenge`, s.body.access_token, {});
  const v = await post(`/auth/v1/factors/${fid}/verify`, s.body.access_token, { challenge_id: ch.body.id, code: totp(secret) });
  if (!v.body?.access_token) throw new Error("carol MFA verify failed " + JSON.stringify(v.body).slice(0, 200));
  return v.body;
}

// ── in-page helpers (installed before any script of the app runs) ──────────────────────────────────────────────
const INIT = () => {
  const ab = (window.__ab = { clip: 0, open: 0, share: 0, scroll: 0, mode: "off", hits: 0, base: new WeakSet() });
  addEventListener("scroll", () => { if (ab.mode === "measure") ab.scroll++; }, true);
  try { Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => { ab.clip++; }, write: async () => { ab.clip++; }, readText: async () => "" }, configurable: true }); } catch { /* ignore */ }
  try { navigator.share = async () => { ab.share++; }; navigator.canShare = () => true; } catch { /* ignore */ }
  window.open = () => { ab.open++; return null; };
  // a click that turns on the camera/microphone leaves a live stream: the runner reloads the page afterwards
  try {
    const gum = navigator.mediaDevices && navigator.mediaDevices.getUserMedia && navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    if (gum) navigator.mediaDevices.getUserMedia = (c) => { ab.media = true; return gum(c); };
  } catch { /* ignore */ }
  const start = () => {
    new MutationObserver((list) => {
      for (const m of list) {
        const t = m.target;
        if (m.type === "attributes" && m.attributeName === "data-dc") continue;
        if (ab.mode === "base") ab.base.add(t);
        else if (ab.mode === "measure" && !ab.base.has(t)) ab.hits++;
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
};

// Collects and classifies elements; marks each with data-dc="<n>" so the runner can click it.
const COLLECT = (scopeSel) => {
  const SEL = 'a[href],a:not([href])[role],button,[role=button],[role=tab],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox],[role=link],[role=switch],[role=checkbox],[role=radio],[role=option],summary,label,input:not([type=hidden]),select,textarea';
  const HANDLERS = ["onClick", "onClickCapture", "onMouseDown", "onMouseUp", "onPointerDown", "onPointerUp", "onKeyDown", "onTouchStart", "onTouchEnd", "onChange", "onInput"];
  const props = (el) => { const k = Object.keys(el).find((x) => x.startsWith("__reactProps$")); return k ? el[k] : null; };
  const handled = (el) => { for (let n = el, d = 0; n && n !== document.body && d < 4; n = n.parentElement, d++) { const p = props(n); if (p && HANDLERS.some((h) => typeof p[h] === "function")) return true; } return false; };
  const visible = (el) => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const s = getComputedStyle(el); return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05; };
  const name = (el) => (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || el.getAttribute("placeholder") || el.getAttribute("name") || "").trim().replace(/\s+/g, " ").slice(0, 70);
  const region = (el) => (el.closest("[role=dialog],[aria-modal=true],[role=menu],[role=listbox]") ? "overlay" : el.closest("main") ? "main" : el.closest("nav,header,aside,footer,[role=navigation]") ? "nav" : "other");
  const scope = scopeSel ? [...document.querySelectorAll(scopeSel)] : [document.body];
  const out = []; const seen = new Set();
  // ids are unique per document (random prefix) and the counter lives on window: React may rewrite <body> attributes,
  // and an id from an earlier document must never match an element of the new one.
  const doc = (window.__dcDoc ||= Math.random().toString(36).slice(2, 7));
  let n = Number(window.__dcNext || 0);
  const add = (el, kind) => {
    if (seen.has(el)) return; seen.add(el);
    if (!el.dataset.dc || !el.dataset.dc.startsWith(doc + "-")) el.setAttribute("data-dc", `${doc}-${n++}`);
    const tag = el.tagName.toLowerCase(); const role = el.getAttribute("role") || "";
    const disabled = el.disabled || el.getAttribute("aria-disabled") === "true" || !!el.closest("fieldset[disabled]");
    let verdict = "ok"; let why = "";
    const href = tag === "a" ? el.getAttribute("href") : null;
    if (disabled) { verdict = "disabled"; }
    else if (tag === "a" && href !== null) {
      if (!href || href === "#" || /^javascript:/i.test(href)) { verdict = handled(el) ? "ok" : "dead"; why = "empty link"; }
      else if (href.startsWith("#") && !document.getElementById(decodeURIComponent(href.slice(1)))) { verdict = handled(el) ? "ok" : "dead"; why = "anchor target missing"; }
    } else if (["input", "select", "textarea", "summary"].includes(tag)) { verdict = "native"; }
    else if (tag === "label") { verdict = el.htmlFor || el.querySelector("input,select,textarea") || handled(el) ? "native" : "dead"; why = "label without control"; }
    else if (tag === "button" && (el.type || "submit") === "submit" && el.form) { const fp = props(el.form); verdict = (fp && typeof fp.onSubmit === "function") || el.form.getAttribute("action") || handled(el) ? "ok" : "dead"; why = "submit without form handler"; }
    else if (!handled(el)) { verdict = "dead"; why = kind === "pointer" ? "looks clickable (cursor:pointer) but has no handler" : "no click handler"; }
    out.push({ id: el.dataset.dc, tag, role, name: name(el), href, region: region(el), kind, verdict, why,
      expanded: el.getAttribute("aria-expanded"), type: tag === "input" ? el.type : null,
      // already-active tab / current page link / chosen radio: clicking it again is a no-op by design
      active: el.getAttribute("aria-selected") === "true" || (el.getAttribute("aria-pressed") === "true" && [...(el.parentElement?.children ?? [])].filter((x) => x.hasAttribute("aria-pressed")).length > 1) || (el.hasAttribute("aria-current") && el.getAttribute("aria-current") !== "false") || (role === "radio" && el.getAttribute("aria-checked") === "true") });
  };
  for (const root of scope) {
    for (const el of root.querySelectorAll(SEL)) if (visible(el) && !el.closest("[inert],[aria-hidden=true]")) add(el, "interactive");
    // Elements that look clickable without being interactive: topmost cursor:pointer element of its subtree.
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT); let count = 0;
    for (let el = walker.currentNode; el && count < 6000; el = walker.nextNode(), count++) {
      if (!(el instanceof HTMLElement) || el.matches(SEL) || el.closest(SEL)) continue;
      if (getComputedStyle(el).cursor !== "pointer") continue;
      if (el.parentElement && getComputedStyle(el.parentElement).cursor === "pointer") continue;
      if (!visible(el) || el.closest("[inert],[aria-hidden=true]")) continue;
      add(el, "pointer");
    }
  }
  window.__dcNext = n;
  return out;
};

async function main() {
  const created = [];
  const results = { pages: [], dead: [], broken: [], blocked: [], errors: [], clicked: 0, staticChecked: 0 };
  const sig = (p, w, e, route) => `${p}|${w}|${e.region === "nav" ? "" : route}|${e.tag}|${e.role}|${e.name}|${e.href || ""}`;
  const seenStatic = new Set(); const seenClick = new Set(); const linkStatus = new Map();
  let biz = null;
  try {
    const being = await newBeing("u"); const adv = await newBeing("a"); created.push(being.id, adv.id);
    const top = sql("select id from profiles where is_demo order by followers_count desc limit 1");
    await post("/rest/v1/rpc/toggle_follow", being.session.access_token, { _target: top }).catch(() => null);
    const postId = sql(`insert into transmissions (author_id, content) values (${lit(being.id)}, 'dead-click post ${stamp} #deadclick') returning id`).split("\n")[0];
    biz = (await post("/rest/v1/rpc/business_create", adv.session.access_token, { _name: `DC Biz ${stamp}`, _details: {} })).body?.id ?? null;
    let camp = null;
    if (biz) camp = (await post("/rest/v1/rpc/ad_campaign_save", adv.session.access_token, { _business: biz, _campaign: null, _data: { name: "DC campaign", objective: "traffic", daily_budget_cents: 500, bid_cents: 50 } })).body?.id ?? null;
    const ids = {
      handle: sql("select handle from profiles where is_demo order by followers_count desc limit 1"),
      slug: sql("select slug from communities where visibility = 'public' order by created_at limit 1"),
      channel: sql("select id from channels order by id limit 1"),
      gathering: sql("select id from gatherings order by starts_at desc limit 1"),
    };
    const userRoutes = ["/", "/feed", "/explore", "/notifications", "/messages", "/communities", `/communities/${ids.slug}`, "/channels", `/channels/${ids.channel}`,
      "/profile", `/profile/${ids.handle}`, `/profile/${ids.handle}/followers`, `/profile/${ids.handle}/following`, `/post/${postId}`, "/bookmarks", "/history",
      "/follow", "/insights", `/insights/post/${postId}`, "/stories/archive", "/settings", "/settings/account", "/settings/security", "/settings/privacy",
      "/settings/notifications", "/safety", "/safety/appeal", "/support", "/support/tickets", "/more", "/karma", "/species",
      "/invite", "/create", "/studio", "/beams", "/beams/create", "/sound", "/games",
      "/atlas", "/atlas/2027", "/atlas/tracker", "/atlas/timeline", "/atlas/topics", "/atlas/t/roswell", "/atlas/archive", "/atlas/pleiadian",
      "/wire", "/wire/today", "/learn", "/gatherings", "/gatherings/new", `/gatherings/${ids.gathering}`, "/credits", "/scheduled", "/about", "/about/editorial",
      "/settings/blocked", "/settings/data", "/ali", "/legal/terms", "/legal/privacy", "/auth", "/auth/reset", "/onboarding"];
    const advRoutes = biz ? [`/business/${biz}`, `/business/${biz}/campaigns`, `/business/${biz}/campaigns/new`, ...(camp ? [`/business/${biz}/campaigns/${camp}`, `/business/${biz}/campaigns/${camp}/edit`] : []),
      `/business/${biz}/audiences`, `/business/${biz}/billing`, `/business/${biz}/team`, "/business", "/feed"] : [];
    const adminRoutes = ["/admin", "/admin/growth", "/admin/health", "/admin/users", "/admin/content", "/admin/reports", "/admin/restrictions", "/admin/communities",
      "/admin/ads", "/admin/revenue", "/admin/support", "/admin/ranking", "/admin/automation", "/admin/settings", "/admin/staff", "/admin/audit", "/feed", `/profile/${ids.handle}`];
    const personas = [
      { name: "guest", session: null, routes: userRoutes },
      { name: "being", session: being.session, routes: userRoutes },
      { name: "advertiser", session: adv.session, routes: advRoutes },
      { name: "staff", session: ONLY.includes("staff") ? await staffSession() : null, routes: adminRoutes },
    ].filter((p) => ONLY.includes(p.name));

    const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
    try {
      for (const p of personas) for (const width of WIDTHS) {
        const ctx = await browser.newContext({ viewport: { width, height: width > 500 ? 900 : 844 }, ...(width < 500 ? { isMobile: true, hasTouch: true } : {}), acceptDownloads: true });
        if (p.session) await ctx.addInitScript((s) => { localStorage.setItem("alienbook-auth", JSON.stringify(s)); }, p.session);
        await ctx.addInitScript(INIT);
        let page = await ctx.newPage();
        let reqs = 0; let dialogs = 0; let downloads = 0;   // a native file picker counts as a dialog
        const wire = (pg) => {
          pg.on("request", (r) => { if (!/webpack-hmr|__nextjs|\/_next\/static\/development|favicon/.test(r.url())) reqs++; });
          pg.on("dialog", (d) => { dialogs++; d.dismiss().catch(() => undefined); });
          pg.on("download", () => { downloads++; });
          pg.on("filechooser", () => { dialogs++; });
          pg.on("pageerror", (e) => results.errors.push(`${p.name} ${width} ${pg.url().replace(BASE, "")}: pageerror ${String(e.message || e).slice(0, 160)}`));
        };
        wire(page);
        let lastEl = "";
        const gotoOn = async (page, route) => {
          for (let i = 0; i < 3; i++) {
            const r = await page.goto(BASE + route, { waitUntil: "domcontentloaded", timeout: 90_000 }).catch(() => null);
            if (r) { await page.waitForLoadState("load", { timeout: 30_000 }).catch(() => undefined); await page.waitForFunction(() => !document.querySelector(".animate-spin, [aria-busy=true]"), null, { timeout: 8000 }).catch(() => undefined); await page.waitForTimeout(400); return r.status(); }
            await page.waitForTimeout(3000);
          }
          return -1;
        };
        if (p.name === "staff") {          // pass the console's MFA gate once per context (the cookie pass is written by StaffPass)
          await gotoOn(page, "/feed"); await page.waitForTimeout(1500);
        }
        const runRoute = async (route, page) => {
          const goto = (r) => gotoOn(page, r);
          const rec = { persona: p.name, width, route, status: 0, interactive: 0, clicked: 0, dead: 0 };
          rec.status = await goto(route);
          const measure = async (el, reopen) => {
            const loc = page.locator(`[data-dc="${el.id}"]`).first();
            dbg("measure", JSON.stringify(el.name), "visible?");
            if (!(await loc.isVisible().catch(() => false))) return "gone";
            dbg("  base window");
            await page.evaluate(() => { window.__ab.mode = "base"; window.__ab.base = new WeakSet(); });
            await page.waitForTimeout(350);
            const before = await page.evaluate((id) => ({ url: location.href, clip: window.__ab.clip, open: window.__ab.open, share: window.__ab.share, focus: document.activeElement && document.activeElement.getAttribute("data-dc"),
              own: (() => { const e = document.querySelector(`[data-dc="${id}"]`); return e ? ["aria-selected", "aria-pressed", "aria-expanded", "aria-checked", "class"].map((a) => e.getAttribute(a)).join("|") : "gone"; })() }), el.id);
            await page.evaluate(() => { window.__ab.mode = "measure"; window.__ab.hits = 0; });
            const r0 = reqs, d0 = dialogs, w0 = downloads;
            let clickErr = null;
            if (process.env.DC_DEBUG) dbg("  target", await loc.evaluate((e) => { const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
              return `${e.outerHTML.slice(0, 160)} @${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)} | at centre: ${hit ? hit.outerHTML.slice(0, 120) : "none"} | same=${hit === e || e.contains(hit)}`; }).catch((x) => String(x).slice(0, 100)));
            dbg("  click");
            await loc.click({ timeout: 4000 }).catch((e) => { clickErr = String(e); });
            dbg("  clicked", clickErr ? "(error)" : "");
            if (clickErr) {
              if (/intercepts pointer events/.test(clickErr)) return "blocked:" + (clickErr.match(/<[^>]+>/)?.[0] ?? "").slice(0, 120);
              return "gone";
            }
            const effect = async () => page.evaluate((b) => ({ url: location.href !== b.url, mut: window.__ab.hits + window.__ab.scroll, clip: window.__ab.clip > b.clip, open: window.__ab.open > b.open, share: window.__ab.share > b.share,
              focus: !!document.activeElement && document.activeElement !== document.body && document.activeElement.getAttribute("data-dc") !== b.focus && !document.activeElement.matches(`[data-dc="${b.id}"]`),
              // the element's own state (selected / pressed / expanded / checked / class) changed — independent of the background-noise filter
              self: (() => { const e = document.querySelector(`[data-dc="${b.id}"]`); const now = e ? ["aria-selected", "aria-pressed", "aria-expanded", "aria-checked", "class"].map((a) => e.getAttribute(a)).join("|") : "gone"; return now !== b.own; })() }), { ...before, id: el.id }).catch(() => ({ url: true }));
            await page.waitForTimeout(600);
            dbg("  effect?");
            let e = await effect();
            dbg("  effect", JSON.stringify(e));
            let any = e.url || e.self || e.mut > 0 || e.clip || e.open || e.share || e.focus || reqs > r0 || dialogs > d0 || downloads > w0;
            if (!any) { await page.waitForTimeout(1400); e = await effect(); any = e.url || e.self || e.mut > 0 || e.clip || e.open || e.share || e.focus || reqs > r0 || dialogs > d0 || downloads > w0; }
            // a page that is busy (e.g. a live camera preview in a software-rendered browser) can paint late: one more look
            if (!any) { await page.waitForTimeout(4000); e = await effect(); any = e.url || e.self || e.mut > 0 || e.clip || e.open || e.share || e.focus || reqs > r0 || dialogs > d0 || downloads > w0; dbg("  late effect", JSON.stringify(e)); }
            await page.evaluate(() => { window.__ab.mode = "off"; }).catch(() => undefined);
            void reopen;
            return any ? (e.url ? "nav" : "ok") : "dead";
          };
          const restore = async () => {
            // let a client-side navigation started by the click (router.push) finish before deciding where we are
            await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => undefined);
            await page.keyboard.press("Escape").catch(() => undefined);
            await page.waitForTimeout(150);
            const path = new URL(page.url()).pathname;
            const overlay = await page.locator("[role=dialog]:visible,[aria-modal=true]:visible,[role=menu]:visible").count().catch(() => 0);
            const media = await page.evaluate(() => !!window.__ab.media).catch(() => false);   // a live camera stream: leave camera mode
            dbg("  restore", JSON.stringify({ path, overlay, media }));
            if (path !== new URL(BASE + route).pathname || overlay || media) { await goto(route); return true; }
            return false;
          };
          let els = await page.evaluate(COLLECT, null).catch(() => []);
          rec.interactive = els.length;
          const check = (list) => {
            for (const el of list) {
              const s = sig(p.name, width, el, route);
              if (seenStatic.has(s)) continue; seenStatic.add(s); results.staticChecked++;
              if (el.verdict === "dead") { rec.dead++; results.dead.push({ persona: p.name, width, route, mode: "static", ...el }); }
              if (el.href && el.href.startsWith("/") && !el.href.startsWith("//")) {
                const key = `${p.name}|${el.href.split("#")[0]}`; if (!linkStatus.has(key)) linkStatus.set(key, { href: el.href.split("#")[0], persona: p.name, from: route, name: el.name, status: null });
              }
            }
          };
          check(els);
          // dynamic clicks
          const queue = els.filter((el) => el.verdict === "ok" && !el.active && !el.href && el.kind === "interactive" && !(el.tag === "input" && !["checkbox", "radio"].includes(el.type)));
          for (const el0 of queue.slice(0, MAX_CLICKS)) {
            const s = "click|" + sig(p.name, width, el0, route);
            if (page.isClosed()) break;
            if (seenClick.has(s) || DESTRUCTIVE.test(el0.name) || !el0.name) continue; seenClick.add(s);
            lastEl = el0.name;
            // re-resolve by name after reloads (data-dc ids are re-assigned on a new document)
            let el = el0;
            if (!(await page.locator(`[data-dc="${el.id}"]`).count().catch(() => 0))) {
              const fresh = await page.evaluate(COLLECT, null).catch(() => []);
              el = fresh.find((f) => f.name === el0.name && f.tag === el0.tag && f.role === el0.role && f.region === el0.region) || null;
              if (!el) continue;
            }
            const beforeOverlay = await page.evaluate(() => [...document.querySelectorAll("[role=dialog],[aria-modal=true],[role=menu],[role=listbox]")].filter((x) => x.getBoundingClientRect().width > 0).length).catch(() => 0);
            const v = await measure(el);
            rec.clicked++; results.clicked++;
            if (v === "dead") { rec.dead++; results.dead.push({ persona: p.name, width, route, mode: "dynamic", ...el, why: "click had no observable effect" }); }
            else if (v.startsWith("blocked")) results.blocked.push({ persona: p.name, width, route, name: el.name, by: v.slice(8) });
            // a menu / dialog opened: check what it revealed (static), click its safe items once
            const opened = await page.evaluate(() => [...document.querySelectorAll("[role=dialog],[aria-modal=true],[role=menu],[role=listbox]")].filter((x) => x.getBoundingClientRect().width > 0).length).catch(() => 0);
            if (v !== "nav" && opened > beforeOverlay) {
              const revealed = await page.evaluate(COLLECT, "[role=dialog],[aria-modal=true],[role=menu],[role=listbox]").catch(() => []);
              check(revealed);
              const items = revealed.filter((r) => r.verdict === "ok" && !r.active && !r.href && r.kind === "interactive" && r.name && !DESTRUCTIVE.test(r.name) && !/^(close|cancel|back|×|x)$/i.test(r.name) && r.tag !== "input");
              for (const it0 of items.slice(0, 8)) {
                const s2 = "click|" + sig(p.name, width, { ...it0, region: "overlay:" + el.name }, route);
                if (seenClick.has(s2)) continue; seenClick.add(s2);
                let it = it0;
                if (!(await page.locator(`[data-dc="${it.id}"]:visible`).count().catch(() => 0))) {      // reopen the trigger
                  await restore();
                  const fresh = await page.evaluate(COLLECT, null).catch(() => []);
                  const trig = fresh.find((f) => f.name === el.name && f.tag === el.tag && f.region === el.region);
                  if (!trig) break;
                  await page.locator(`[data-dc="${trig.id}"]`).first().click({ timeout: 4000 }).catch(() => undefined);
                  await page.waitForTimeout(500);
                  const again = await page.evaluate(COLLECT, "[role=dialog],[aria-modal=true],[role=menu],[role=listbox]").catch(() => []);
                  it = again.find((f) => f.name === it0.name && f.tag === it0.tag) || null;
                  if (!it) continue;
                }
                const v2 = await measure(it);
                rec.clicked++; results.clicked++;
                if (v2 === "dead") { rec.dead++; results.dead.push({ persona: p.name, width, route, mode: "dynamic", ...it, why: `item in "${el.name}" had no observable effect` }); }
                else if (v2.startsWith("blocked")) results.blocked.push({ persona: p.name, width, route, name: it.name, by: v2.slice(8) });
                await restore();
              }
            }
            await restore();
          }
          if (page.isClosed()) return;
          results.pages.push(rec);
          process.stdout.write(`${p.name} ${width} ${route} ${rec.status} interactive=${rec.interactive} clicked=${rec.clicked} dead=${rec.dead}\n`);
        };
        for (const route of p.routes.filter((r) => !ROUTE_RE || ROUTE_RE.test(r))) {
          let timer; lastEl = "";
          const watchdog = new Promise((res) => { timer = setTimeout(() => res("timeout"), Number(process.env.WATCHDOG_MS || 600_000)); });
          const r = await Promise.race([runRoute(route, page).then(() => "ok", (e) => "error: " + String(e).slice(0, 160)), watchdog]);
          clearTimeout(timer);
          if (r !== "ok") {
            results.errors.push(`${p.name} ${width} ${route}: ${r === "timeout" ? `page did not finish within ${Math.round(Number(process.env.WATCHDOG_MS || 600_000) / 60000)} minutes (last element: "${lastEl}")` : r}`);
            process.stdout.write(`${p.name} ${width} ${route} WATCHDOG ${r === "timeout" ? "timeout at " + lastEl : r}\n`);
            await page.close().catch(() => undefined);
            page = await ctx.newPage(); wire(page);
          }
        }
        // link targets for this persona (with its cookies, e.g. the staff pass)
        for (const [k, l] of linkStatus) {
          if (l.persona !== p.name || l.status !== null) continue;
          const r = await page.request.get(BASE + l.href, { maxRedirects: 5, timeout: 90_000 }).catch(() => null);
          l.status = r ? r.status() : -1;
          const intended404 = l.href.startsWith("/admin") && p.name !== "staff";
          if (!(l.status === 200 || (intended404 && l.status === 404))) results.broken.push({ ...l });
          void k;
        }
        await ctx.close();
      }
    } finally { await browser.close(); }
  } finally {
    if (biz) { try { sql(`delete from ad_creatives where business_id = ${lit(biz)}; delete from ad_targeting where campaign_id in (select id from ad_campaigns where business_id = ${lit(biz)}); delete from ad_campaigns where business_id = ${lit(biz)}; delete from ad_accounts where business_id = ${lit(biz)}; delete from business_members where business_id = ${lit(biz)}; delete from businesses where id = ${lit(biz)}`); } catch (e) { console.error("biz cleanup", String(e).slice(0, 160)); } }
    for (const id of created) { try { sql(`delete from auth.users where id = ${lit(id)}`); } catch (e) { console.error("cleanup", id, String(e).slice(0, 160)); } }
    fs.writeFileSync(path.join(OUT, "dead-clicks.json"), JSON.stringify(results, null, 1));
  }
  console.log(`\npages: ${results.pages.length}, elements checked statically: ${results.staticChecked}, clicked: ${results.clicked}, links checked: ${linkStatus.size}`);
  console.log(`dead clicks: ${results.dead.length}, broken links: ${results.broken.length}, blocked clicks: ${results.blocked.length}, page errors: ${results.errors.length}`);
  for (const d of results.dead) console.log(`DEAD   ${d.persona} ${d.width} ${d.route} [${d.mode}] <${d.tag}${d.role ? " role=" + d.role : ""}> "${d.name}" — ${d.why}`);
  for (const b of results.broken) console.log(`BROKEN ${b.persona} ${b.href} → ${b.status} (link "${b.name}" on ${b.from})`);
  for (const b of results.blocked) console.log(`BLOCKED ${b.persona} ${b.width} ${b.route} "${b.name}" covered by ${b.by}`);
  for (const e of results.errors.slice(0, 20)) console.log(`ERROR  ${e}`);
  process.exitCode = results.dead.length || results.broken.length || results.errors.length ? 1 : 0;
}
main().catch((e) => { console.error(e); process.exitCode = 2; });
