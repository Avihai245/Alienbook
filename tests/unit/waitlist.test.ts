import { test } from "node:test";
import assert from "node:assert/strict";
import { openWhileLocked, waitlistHref } from "@/lib/waitlist-lock";
import { csv } from "@/features/waitlist/csv";
import { visitFrom } from "@/features/waitlist/visit";
import { emailInToken, readGoogleReply } from "@/features/auth/google";

test("a locked site opens only the waitlist, sign-in, the legal texts and the open world game", () => {
  for (const p of ["/waitlist", "/auth", "/auth/callback", "/onboarding", "/legal/privacy", "/every-world"]) assert.ok(openWhileLocked(p), p);
  for (const p of ["/", "/feed", "/authors", "/legalese", "/waitlisted", "/admin", "/profile/auth", "/games", "/every-worlds"]) assert.ok(!openWhileLocked(p), p);
});

test("the way to the waitlist keeps the invite, the campaign and the page someone wanted", () => {
  const u = new URL(waitlistHref("/wire/1", "?ref=abc&utm_source=tiktok&x=1&_rsc=9"), "https://a.test");
  assert.equal(u.pathname, "/waitlist");
  assert.equal(u.searchParams.get("ref"), "abc");
  assert.equal(u.searchParams.get("utm_source"), "tiktok");
  assert.equal(u.searchParams.get("next"), "/wire/1?ref=abc&utm_source=tiktok&x=1");
  assert.equal(new URL(waitlistHref("/", ""), "https://a.test").searchParams.get("next"), "/");
});

test("where a visitor came from: campaign first, then the linking site, never ourselves or Google's account page", () => {
  const h = "alienbook.io";
  assert.deepEqual(visitFrom("?ref=k&utm_source=meta&utm_campaign=film", "https://l.instagram.com/x", h), { ref: "k", source: "meta / film" });
  assert.equal(visitFrom("", "https://www.reddit.com/r/ufos", h).source, "reddit.com");
  assert.equal(visitFrom("", "https://alienbook.io/", h).source, "");
  assert.equal(visitFrom("", "https://accounts.google.com/", h).source, "");
});

test("the export cannot run formulas in a spreadsheet", () => {
  assert.equal(csv(["email", "source"], [["=1+1@x.co", 'a,"b"']]), "email,source\r\n'=1+1@x.co,\"a,\"\"b\"\"\"");
});

test("joining with Google only reads the address", () => {
  const token = `h.${Buffer.from(JSON.stringify({ email: "zoë@x.test" })).toString("base64url")}.s`;
  assert.equal(emailInToken(token), "zoë@x.test");
  assert.equal(emailInToken("nonsense"), null);
  const p = { state: "s", nonce: "n", next: "/waitlist", at: 1000, waitlist: true };
  assert.deepEqual(readGoogleReply(`#id_token=${token}&state=s`, p, 2000), { token, nonce: "n", next: "/waitlist", waitlist: true });
});
