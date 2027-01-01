import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { PHOTOS } from "@/features/guides/photos";
import { isTeaching } from "@/features/guides/guides";
import { PAGE_LIST, pageOf, poolOfTopic } from "@/features/pages/pages";
import { SECTION, SECTION_SLUGS, mixed } from "@/features/wire/sections";
import type { Post } from "@/lib/types";

const sql = readFileSync(new URL("../../supabase/migrations/20261230230000_official_pages.sql", import.meta.url), "utf8");
const sql2 = readFileSync(new URL("../../supabase/migrations/20261231200000_world_news.sql", import.meta.url), "utf8");

test("the pages are exactly the accounts the database creates, each with a logo and a banner", () => {
  const made = [...(sql + sql2).matchAll(/\('(\w+)', 'a11e0000-[0-9a-f-]+', '([^']+)'/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepEqual(made, PAGE_LIST.map((p) => `${p.handle}:${p.name}`));
  for (const p of PAGE_LIST) { assert.ok(existsSync(new URL(`../../public/pages/${p.handle}.png`, import.meta.url)), p.handle); assert.ok(PHOTOS[p.banner], p.banner); }
});

test("a person can never look like an official page", () => {
  assert.equal(pageOf({ handle: "aliennews", is_demo: false }), null);
  assert.equal(pageOf({ handle: "aliennews" }), null);
  assert.equal(pageOf({ handle: "nova_pleiades", is_demo: true }), null);
  assert.equal(pageOf({ handle: "aliennews", is_demo: true })?.name, "Alien News");
});

test("a page's question is not framed as a Guide's teaching", () => {
  const post = (handle: string) => ({ author: { handle, is_demo: true }, content: "What is your guess?", media_urls: [], link_url: null, parent_id: null, poll: null, deleted: false }) as unknown as Post;
  assert.equal(isTeaching(post("alienbook")), false);
  assert.equal(isTeaching(post("draco_prime")), true);
});

test("every document post leads to a page and a picture that exist", () => {
  const rows = [...sql.matchAll(/'document', E?'[\s\S]*?', '(\/[a-z0-9/-]+)', '[\s\S]*?', 'https:\/\/alienbook\.io(\/[^']+)'\)/g)];
  assert.equal(rows.length, 12);
  for (const [, , image] of rows) assert.ok(existsSync(new URL(`../../public${image}`, import.meta.url)), image);
});

test("sections keep their picture pool", () => {
  assert.deepEqual(["disclosure", "space", "frontier", "tech", "ai", "business", "crypto", "life", ""].map(poolOfTopic), ["news", "space", "ancient", "tech", "tech", "business", "business", "life", "news"]);
});

test("the sections of the site are exactly the ones the database accepts", () => {
  const list = /check \(topic in \(([^)]+)\)\)/.exec(sql2)![1].match(/\w+/g)!;
  assert.deepEqual([...list].sort(), [...SECTION_SLUGS].sort());
  for (const s of SECTION_SLUGS) assert.ok(SECTION[s], s);
});

test("the top of the news takes one story from each section before a second one", () => {
  const s = (topic: string, h: number) => ({ topic, at: `2026-12-31T${String(h).padStart(2, "0")}:00:00Z` });
  assert.deepEqual(mixed([s("ai", 9), s("ai", 8), s("space", 7), s("life", 6)], 3).map((x) => x.topic), ["ai", "space", "life"]);
  assert.deepEqual(mixed([s("ai", 8), s("ai", 9)], 5).map((x) => x.at.slice(11, 13)), ["09", "08"]);
});
