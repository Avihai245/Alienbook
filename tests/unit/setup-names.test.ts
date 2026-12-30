import { test } from "node:test";
import assert from "node:assert/strict";
import { freeUsername, isPlaceholder, MOODS, placeholderUsername, suggestNames, usernameFrom, usernameProblem } from "@/features/auth/names";
import { needsName } from "@/lib/setup-gate";

test("every suggested name gives a valid username, and pages differ", () => {
  for (const { id } of MOODS) for (let p = 0; p < 12; p++) {
    const names = suggestNames(id, p);
    assert.equal(new Set(names).size, names.length);
    for (const n of names) assert.equal(usernameProblem(usernameFrom(n)), null, n);
    assert.notDeepEqual(names, suggestNames(id, p + 1));
  }
});
test("usernames from names", () => {
  assert.equal(usernameFrom("Élodie Vale"), "elodievale");
  assert.equal(usernameFrom("Jo"), "jo_being");
  assert.equal(usernameFrom("דנה"), "");
  assert.ok(usernameProblem("ali") && usernameProblem("ab") && usernameProblem("a b c"));
});
test("a taken or reserved username gets digits, and gives up instead of looping", async () => {
  assert.equal(await freeUsername("nova", async (h) => h !== "nova", () => "42"), "nova42");
  assert.equal(await freeUsername("ali", async () => true, () => "42"), "ali42");
  assert.equal(await freeUsername("nova", async () => false), null);
  assert.equal(await freeUsername("", async () => true), null, "digits alone are never handed out as a username");
});
test("placeholders are recognised", () => {
  const h = placeholderUsername();
  assert.equal(usernameProblem(h), null);
  assert.ok(isPlaceholder({ handle: h, display_name: "x" }) && isPlaceholder({ handle: "dana.k", display_name: "dana.k" }));
  assert.ok(!isPlaceholder({ handle: "novavale", display_name: "Nova Vale" }));
});
test("reading is open while looking around, joining in is not", () => {
  const u = "https://x.supabase.co/rest/v1/";
  assert.ok(needsName(u + "rpc/create_transmission", "POST") && needsName(u + "messages?select=id", "POST"));
  assert.ok(!needsName(u + "rpc/get_feed", "POST") && !needsName(u + "transmissions?select=id") && !needsName(u + "profiles?id=eq.1", "PATCH"));
});
