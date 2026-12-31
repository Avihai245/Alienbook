import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { ANSWERS, answerText } from "@/features/answers/answers";
import { COUNTRY_PAGES, countryBySlug, openRecord, toCsv } from "@/features/atlas/country";
import { entries } from "@/features/atlas/entries";
import { TOPICS } from "@/features/topics/topics";
import { newsSitemap, rss, xml } from "@/features/seo/xml";
import { profileWorthIndexing, worthIndexing } from "@/features/seo/quality";
import { breadcrumbs, ldJson } from "@/features/seo/jsonld";

test("every answer stands on its own, is sourced, and links to pages that exist", () => {
  const known = new Set([...TOPICS.map((t) => `/atlas/t/${t.slug}`), ...entries("archive").map((e) => e.href), ...ANSWERS.map((a) => `/answers/${a.slug}`), ...COUNTRY_PAGES.map((c) => `/atlas/country/${c.slug}`)]);
  assert.equal(new Set(ANSWERS.map((a) => a.slug)).size, ANSWERS.length);
  for (const a of ANSWERS) {
    assert.match(a.slug, /^[a-z0-9-]{3,60}$/);
    assert.ok(a.q.endsWith("?") && a.q.length <= 60, a.q);
    assert.ok(a.short.length >= 80 && a.short.length <= 330, `${a.slug}: ${a.short.length}`);
    assert.ok(answerText(a).split(/\s+/).length >= 100, a.slug);
    assert.ok(a.sources.length >= 1 && a.sources.every((s) => s.url.startsWith("https://")), a.slug);
    assert.match(a.checked, /^\d{4}-\d{2}-\d{2}$/);
    for (const m of a.more) assert.ok(known.has(m.href) || m.href.startsWith("/channels/") || existsSync(`src/app/(app)${m.href}/page.tsx`) || /^\/wire\/s\//.test(m.href), `${a.slug} → ${m.href}`);
  }
});

test("country pages and the open record", () => {
  assert.ok(COUNTRY_PAGES.length >= 8);
  for (const c of COUNTRY_PAGES) assert.equal(countryBySlug(c.slug)?.rows.length, c.n);
  assert.equal(countryBySlug("atlantis"), null);
  const rows = openRecord("https://x.io");
  for (const r of rows) assert.ok(r.title && r.summary && r.page.startsWith("https://x.io/"));
  assert.equal(toCsv(rows).trim().split("\r\n").length, rows.length + 1);
  assert.match(toCsv([{ ...rows[0], title: '=HYPERLINK("x")' }]), /"'=HYPERLINK\(""x""\)"/);
});

test("the news sitemap keeps to Google's two days, and feeds escape text", () => {
  const now = Date.parse("2026-12-31T12:00:00Z");
  const s = (id: string, created_at: string) => ({ id, title: "Lights & <sound>", summary: null, created_at });
  const out = newsSitemap("https://x.io", [s("new", "2026-12-30T12:00:00Z"), s("old", "2026-12-28T12:00:00Z"), s("future", "2027-01-02T00:00:00Z")], now);
  assert.ok(out.includes("/wire/new") && !out.includes("/wire/old") && !out.includes("/wire/future"));
  assert.ok(out.includes("Lights &amp; &lt;sound&gt;"));
  assert.ok(rss("https://x.io", [s("a", "2026-12-30T12:00:00Z")]).includes("<pubDate>Wed, 30 Dec 2026 12:00:00 GMT</pubDate>"));
  assert.equal(xml("a\u0000b"), "ab");
});

test("thin pages stay out of search; structured data cannot close its tag", () => {
  assert.equal(worthIndexing({ content: "Hey everyone" }), false);
  assert.equal(worthIndexing({ content: "x".repeat(80) }), true);
  assert.equal(worthIndexing({ content: "", media_urls: ["a.jpg"] }), true);
  assert.equal(profileWorthIndexing({ bio: null, posts_count: 1 }), false);
  assert.ok(!ldJson({ a: "</script>" }).includes("</"));
  assert.equal(breadcrumbs("https://x.io", [["A", "/a"], ["B", "/b"]]).itemListElement[1].position, 2);
});

test("only the embed card may be framed by other sites", () => {
  const cfg = readFileSync("next.config.ts", "utf8");
  assert.match(cfg, /source: "\/\(\(\?!embed\/\)\.\*\)", headers: securityHeaders/);
  assert.equal(cfg.match(/frame-ancestors \*/g)?.length, 1);
});
