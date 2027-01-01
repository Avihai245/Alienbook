import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { roomKeyFor, roomPicFor } from "../../src/features/communities/rooms";

test("a community gets the picture of its subject, and none when nothing fits", () => {
  assert.equal(roomKeyFor({ slug: "the-record", name: "The Record" }), "record");
  assert.equal(roomKeyFor({ slug: "kitchen-table", name: "The Kitchen Table", topic: "life" }), "food");
  assert.equal(roomKeyFor({ name: "Dog Parents" }), "pets");
  assert.equal(roomKeyFor({ name: "Night Sky" }), "sky");
  assert.equal(roomKeyFor({ name: "Martial Arts" }), null);
  assert.equal(roomKeyFor({ name: "Startups" }), "work");
  assert.equal(roomKeyFor({ name: "Work & Business" }), "work");
  assert.equal(roomKeyFor({ name: "AI & Technology" }), "tech");
  assert.equal(roomKeyFor({ name: "Rainy Days" }), null);        // words, not letters inside a word
  const pic = roomPicFor({ slug: "lineages" });
  assert.ok(pic && existsSync(`public${pic.src}`));
});
