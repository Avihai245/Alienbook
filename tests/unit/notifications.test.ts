import { test } from "node:test";
import assert from "node:assert/strict";
import { describeNotification, safeHref } from "@/features/notifications/describe";
import type { Notification, Profile } from "@/lib/types";

const being = (handle: string, name: string) => ({ id: handle, handle, display_name: name } as unknown as Profile);
const base = (over: Partial<Notification>): Notification => ({
  id: "n1", type: "reaction", read: false, created_at: "2026-11-29T00:00:00Z", entity_type: "transmission", entity_id: "t1", payload: {}, actor: being("ari", "Ari"), ...over,
});

test("single reaction keeps its glyph and links to the post", () => {
  const d = describeNotification(base({ payload: { variant: "ignite", root_id: "r1" } }));
  assert.equal(d.subject, "Ari");
  assert.equal(d.text, " resonated 🔥 with your transmission");
  assert.equal(d.href, "/post/t1");
});

test("grouped reactions: two beings are both named, more are counted", () => {
  const two = describeNotification(base({ group: { count: 2, actors: [being("ari", "Ari"), being("bo", "Bo")] } }));
  assert.equal(two.subject + two.text, "Ari and Bo resonated with your transmission");
  const five = describeNotification(base({ group: { count: 5, actors: [being("ari", "Ari"), being("bo", "Bo"), being("cy", "Cy")] } }));
  assert.equal(five.subject + five.text, "Ari and 4 others resonated with your transmission");
});

test("grouped followers link to my followers list, a single follower to their profile", () => {
  const one = describeNotification(base({ type: "new_follower", entity_type: "profile" }), "me");
  assert.equal(one.href, "/profile/ari");
  const many = describeNotification(base({ type: "new_follower", entity_type: "profile", group: { count: 3, actors: [being("ari", "Ari")] } }), "me");
  assert.equal(many.href, "/profile/me/followers");
  assert.equal(many.subject + many.text, "Ari and 2 others followed you");
});

test("system notices use payload text and an in-app href (support, reduced reach)", () => {
  const s = describeNotification(base({ type: "system", actor: null, entity_type: "support_ticket", payload: { text: "Support replied to your request.", href: "/support/tickets/abc" } }));
  assert.deepEqual([s.subject, s.text, s.href, s.icon, s.system], ["Alienbook Support", ": Support replied to your request.", "/support/tickets/abc", "support", true]);
  const r = describeNotification(base({ type: "system", actor: null, entity_type: "profile", payload: { text: "Your posts are being recommended less widely after a review. You can appeal this decision.", href: "/safety/appeal" } }));
  assert.equal(r.href, "/safety/appeal");
  assert.equal(r.subject, "Alienbook");
  const m = describeNotification(base({ type: "system", actor: null, entity_type: "report", payload: { report_id: "x", text: "reviewed your report." } }));
  assert.equal(m.subject + m.text, "Alienbook reviewed your report.");
  assert.equal(m.href, "/safety");
});

test("business notices name Alienbook Business and link in-app", () => {
  const b = describeNotification(base({ type: "business", entity_type: "business", payload: { text: "You were invited to join Acme on Alienbook Business as admin.", href: "/business" } }));
  assert.deepEqual([b.subject, b.text, b.href, b.system], ["Alienbook Business", ": You were invited to join Acme on Alienbook Business as admin.", "/business", true]);
  assert.equal(describeNotification(base({ type: "business", entity_type: "business", payload: { href: "https://evil.example" } })).href, "/business");
});

test("payload links never leave the site", () => {
  for (const bad of ["https://evil.example/x", "//evil.example", "javascript:alert(1)", "/\\evil", "support", "", null, 5]) assert.equal(safeHref(bad), null);
  assert.equal(safeHref("/support/tickets/1?x=1#a"), "/support/tickets/1?x=1#a");
  const d = describeNotification(base({ type: "system", actor: null, entity_type: null, entity_id: null, payload: { text: "Hello.", href: "https://evil.example" } }));
  assert.equal(d.href, "/notifications");
});

test("every known type has a sentence and an in-app destination", () => {
  for (const type of ["new_follower", "follow_request", "follow_accept", "reaction", "activate", "repost", "quote", "comment", "reply", "mention", "message", "message_request", "dating_match", "community", "system", "business", "something_new"]) {
    const d = describeNotification(base({ type }), "me");
    assert.ok(d.text.trim().length > 3, type);
    assert.match(d.href, /^\/[a-z]/, type);
  }
});
