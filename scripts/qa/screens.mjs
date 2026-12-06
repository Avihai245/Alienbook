// Visual review: screenshots of public screens as a signed-out visitor at 390 px and 1440 px.
// Read-only (no sign-in, no writes). Used by the "screens" CI job; images are uploaded as a build artifact.
//   BASE=http://localhost:3000 node scripts/qa/screens.mjs
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE || "http://localhost:3000";
const OUT = process.env.OUT || "screens";
const ROUTES = (process.env.ROUTES || "/explore,/feed,/channels,/communities,/species,/avatar,/auth,/onboarding").split(",");
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
for (const [w, h] of [[390, 844], [1440, 900]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const r of ROUTES) {
    try {
      await page.goto(BASE + r, { waitUntil: "networkidle", timeout: 45_000 });
      await page.waitForTimeout(1500);
      const name = `${OUT}/${w}${r.replace(/[^a-z0-9]+/gi, "_")}.png`;
      await page.screenshot({ path: name, fullPage: true });
      // Layout checks a reviewer would otherwise eyeball: sideways scroll, tiny tap targets, overflowing text.
      const issues = await page.evaluate(() => {
        const out = [];
        const vw = document.documentElement.clientWidth;
        if (document.documentElement.scrollWidth > vw + 1) out.push(`horizontal scroll ${document.documentElement.scrollWidth}>${vw}`);
        const wide = [...document.querySelectorAll("body *")].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > vw + 2 && getComputedStyle(el).position !== "fixed"; });
        const clipped = wide.filter((el) => !wide.some((o) => o !== el && o.contains(el))).slice(0, 5);
        for (const el of clipped) out.push(`overflows: <${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 80)}">`);
        const small = [...document.querySelectorAll("a, button, [role=button], input, select")].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.width < 24 || r.height < 24) && getComputedStyle(el).visibility !== "hidden"; });
        if (small.length) out.push(`${small.length} tap targets under 24px, e.g. ${small.slice(0, 3).map((e) => (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 30)).join(" | ")}`);
        return out;
      });
      console.log("shot", name, issues.length ? "\n   ! " + issues.join("\n   ! ") : "ok");
    } catch (e) { console.log("fail", r, String(e).slice(0, 200)); }
  }
  if (errors.length) console.log(`page errors @${w}:`, [...new Set(errors)].slice(0, 10));
  await ctx.close();
}
await browser.close();
