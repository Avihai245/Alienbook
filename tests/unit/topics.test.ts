import { test } from "node:test";
import assert from "node:assert/strict";
import { TOPICS, topicsFor } from "@/features/topics/topics";

test("every topic has a unique slug and a valid pattern", () => {
  const slugs = new Set<string>();
  for (const t of TOPICS) {
    assert.match(t.slug, /^[a-z0-9-]{2,60}$/);
    assert.ok(!slugs.has(t.slug), t.slug); slugs.add(t.slug);
    assert.doesNotThrow(() => new RegExp(t.pattern, "i"), t.slug);
  }
});

test("topics are found in real headlines", () => {
  assert.deepEqual(topicsFor("Navy pilots describe the Nimitz Tic Tac to AARO").map((t) => t.slug).slice(0, 2), ["nimitz-tic-tac", "aaro"]);
  assert.ok(topicsFor("Sarcophagi linked to Ramses II found at Saqqara").some((t) => t.slug === "egypt"));
  assert.equal(topicsFor("A recipe for lemon cake").length, 0);
});
