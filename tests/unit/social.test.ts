import { test } from "node:test";
import assert from "node:assert/strict";
import { formatSearch, hasOperators, parseSearch } from "../../src/features/social/searchQuery";
import { describeNotification } from "../../src/features/notifications/describe";

test("search operators are read from the query", () => {
  assert.deepEqual(parseSearch("roswell debris from:@Ari since:2026-12-01 until:2026-12-31 has:photos min_likes:10"),
    { text: "roswell debris", from: "ari", since: "2026-12-01", until: "2026-12-31", has: "media", minLikes: 10 });
  assert.equal(hasOperators(parseSearch("roswell")), false);
  assert.equal(hasOperators(parseSearch("min_likes:0")), true);
});

test("invalid operators stay ordinary words", () => {
  assert.deepEqual(parseSearch("since:2026-02-30 has:cheese from: 12:30 https://x.com"), { text: "since:2026-02-30 has:cheese from: 12:30 https://x.com" });
  assert.deepEqual(parseSearch("   "), { text: "" });
});

test("a query survives the advanced search form", () => {
  const q = "שלום עולם from:ari since:2026-01-01 has:link min_likes:3";
  assert.equal(formatSearch(parseSearch(q)), q);
});

test("a new-post alert links to the post", () => {
  const d = describeNotification({ id: "1", type: "new_post", read: false, created_at: "", entity_type: "transmission", entity_id: "abc", payload: { transmission_id: "abc" }, actor: { display_name: "Ari", handle: "ari" } } as never);
  assert.equal(d.subject + d.text, "Ari posted");
  assert.equal(d.href, "/post/abc");
});
