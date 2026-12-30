import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { PHOTOS } from "@/features/guides/photos";
import { isTeaching } from "@/features/guides/guides";
import { PAGE_LIST, pageOf, poolOfTopic } from "@/features/pages/pages";
import type { Post } from "@/lib/types";

const sql = readFileSync(new URL("../../supabase/migrations/20261230230000_official_pages.sql", import.meta.url), "utf8");

test("the pages are exactly the accounts the database creates, each with a logo and a banner", () => {
  const made = [...sql.matchAll(/\('(\w+)', 'a11e0000-[0-9a-f-]+', '([^']+)'/g)].map((m) => `${m[1]}:${m[2]}`);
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
  assert.deepEqual(["disclosure", "space", "frontier", "tech", ""].map(poolOfTopic), ["news", "space", "ancient", "tech", "news"]);
});
