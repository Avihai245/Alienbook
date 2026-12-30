import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { briefRefOf, callingOf, DESK, dispatchOf, isPlaceholderBio, isTeaching, orderOf, realSources } from "@/features/guides/guides";
import { photoFor, PHOTOS } from "@/features/guides/photos";
import type { Post } from "@/lib/types";

const id = "716c0da2-b587-48bf-8a6c-2ae7fb8c44f0";
const post = (p: Record<string, unknown> = {}) => ({ id: "p", author: { handle: "belt_star", species: "orion", is_demo: true }, content: "A summary.\n\nWhat would settle it?", media_urls: [],
  link_url: `https://alienbook.io/wire/${id}`, link_preview: { title: "Headline" }, deleted: false, parent_id: null, poll: null, ...p }) as unknown as Post;

test("the roster is exactly the Guide desk's, in the same three groups", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261224175135_guide_desk_fix.sql", import.meta.url), "utf8");
  const desks = [...sql.matchAll(/(?:then|else) array\[([^\]]+)\]/g)].map((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort());
  assert.deepEqual(desks, ["navigators", "tuners", "keepers"].map((o) => Object.keys(DESK).filter((h) => DESK[h].order === o).sort()));
});

test("links the desk writes lead back to their article", () => {
  assert.equal(briefRefOf(`/wire/${id}`), `wire:${id}`);
  assert.equal(briefRefOf("/atlas/archive/roswell"), "archive:roswell");
  assert.equal(briefRefOf("/atlas/timeline/1947-06-24-x"), "timeline:1947-06-24-x");
  assert.equal(briefRefOf("/channels/mind/db-3"), "lesson:mind:3");
  assert.equal(briefRefOf("/wire/today"), null);
});

test("a dispatch is split into summary and question; people's posts never become one", () => {
  const d = dispatchOf(post())!;
  assert.equal(d.body, "A summary."); assert.equal(d.question, "What would settle it?");
  assert.equal(dispatchOf(post({ content: "Is this it?" }))!.body, "Is this it?");
  assert.equal(dispatchOf(post({ author: { handle: "x", is_demo: false } })), null);
  assert.equal(dispatchOf(post({ link_url: `https://example.com/wire/${id}` })), null);
});

test("only a Guide's own top-level words are a teaching", () => {
  assert.equal(isTeaching(post({ link_url: null })), true);
  assert.equal(isTeaching(post()), false);
  assert.equal(isTeaching(post({ link_url: null, parent_id: "q" })), false);
  assert.equal(isTeaching(post({ link_url: null, author: { handle: "x", is_demo: false } })), false);
});

test("orders and callings", () => {
  assert.equal(orderOf({ handle: "obsidian_coil", species: "reptilian" }).key, "keepers");
  assert.equal(orderOf({ handle: "someone", species: null }).key, "tuners");
  assert.ok(isPlaceholderBio("Orion Warriors · awakened being"));
  assert.equal(callingOf({ handle: "obsidian_coil", species: "reptilian", is_demo: true, bio: "Draconian archivist of long time." }), "Draconian archivist of long time.");
});

test("Google News redirects are not counted as sources", () => {
  assert.equal(realSources([{ title: "a", url: "https://news.google.com/rss/x" }, { title: "b", url: "https://nasa.gov/x" }, { title: "c", url: "javascript:1" }]).length, 1);
});

test("a real photo appears only when the article names its subject", () => {
  assert.match(photoFor("SOHO’s apparent ‘UFO’ turn fits a sunlit-debris model")!.src, /sun/);
  assert.match(photoFor("A young star draws gas inward", "Hubble observations show hydrogen")!.src, /hubble/);
  assert.match(photoFor("Congressman’s new UFO adviser faces scrutiny")!.src, /capitol|peace/);
  assert.equal(photoFor("A 1979 blue glow near a fish farm", "Reported on a Sunday by a representative witness."), null);
});

test("with a pool, every story has a photo, and always the same one", () => {
  const title = "A 1979 blue glow near a fish farm";
  assert.ok(photoFor(title, "", "news", "wire:1").src);
  assert.equal(photoFor(title, "", "news", "wire:1"), photoFor(title, "", "news", "wire:1"));
  assert.match(photoFor("Three sarcophagi found at Saqqara", "", "ancient", "wire:2").src, /nile|sinai|giza|redsea/);
  assert.match(photoFor("Infrared video shows star-like contrast over the Yellow Sea", "", "news").src, /korea/);
  const seen = new Set(Array.from({ length: 12 }, (_, i) => photoFor("Mesopotamian moon god", "", "ancient", `wire:${i}`).src));
  assert.ok(seen.size >= 3, "stories on one subject do not all share a photo");
  assert.match(photoFor("Drone tests a system for landings on Mars", "", "tech").src, /drone/);
});

test("every file photo exists, large and small, with a caption and a credit", () => {
  for (const [k, p] of Object.entries(PHOTOS)) {
    for (const src of [p.src, p.src.replace("/photos/", "/photos/s/")]) assert.ok(readFileSync(new URL(`../../public${src}`, import.meta.url)).length > 1000, src);
    assert.ok(p.caption && p.credit && p.page.startsWith("https://images.nasa.gov/details/"), k);
  }
});
