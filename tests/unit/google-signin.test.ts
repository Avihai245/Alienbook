import { test } from "node:test";
import assert from "node:assert/strict";
import { canUseDirectGoogle, googleAuthUrl, readGoogleReply } from "../../src/features/auth/google";

const pending = { state: "s1", nonce: "n1", next: "/feed", at: 1000 };

test("the direct flow runs only on registered hosts with a client ID", () => {
  assert.equal(canUseDirectGoogle("id", "alienbook.io"), true);
  assert.equal(canUseDirectGoogle("id", "www.alienbook.io"), true);
  assert.equal(canUseDirectGoogle("", "alienbook.io"), false);
  assert.equal(canUseDirectGoogle("id", "localhost:3000"), false);
  assert.equal(canUseDirectGoogle("id", "alienbook.io.evil.example"), false);
});

test("Google returns people to this site", () => {
  const u = new URL(googleAuthUrl({ clientId: "id", origin: "https://alienbook.io", state: "s", hashedNonce: "h" }));
  assert.equal(u.origin, "https://accounts.google.com");
  assert.equal(u.searchParams.get("redirect_uri"), "https://alienbook.io/auth/google");
  assert.equal(u.searchParams.get("response_type"), "id_token");
  assert.equal(u.searchParams.get("nonce"), "h");
});

test("a reply is accepted only for the request this tab started", () => {
  assert.deepEqual(readGoogleReply("#id_token=t&state=s1", pending, 2000), { token: "t", nonce: "n1", next: "/feed", waitlist: false });
  for (const [hash, p, now] of [["#id_token=t&state=other", pending, 2000], ["#id_token=t&state=s1", null, 2000], ["#state=s1", pending, 2000], ["#id_token=t&state=s1", pending, 1000 + 16 * 60_000], ["", pending, 2000]] as const) {
    assert.ok("error" in readGoogleReply(hash, p, now));
  }
  assert.ok("error" in readGoogleReply("#error=access_denied&state=s1", pending, 2000));
});
