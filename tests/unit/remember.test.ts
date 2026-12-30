import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import type { User } from "@supabase/supabase-js";
import { lastAccount, setupDraft, signedInWith } from "../../src/features/auth/remember";
import { googleAuthUrl } from "../../src/features/auth/google";

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) };
});
const jwt = (method: string) => `h.${Buffer.from(JSON.stringify({ amr: [{ method }] })).toString("base64url")}.s`;
const profile = { handle: "nova", display_name: "Nova", species: "human", aura_color: null, avatar_url: null };

test("the way someone signed in is only named when it is certain", () => {
  assert.equal(signedInWith(jwt("oauth"), ["email", "google"]), "google");
  assert.equal(signedInWith(jwt("oauth"), ["google", "apple"]), null);
  assert.equal(signedInWith(jwt("password"), ["email", "google"]), "email");
  assert.equal(signedInWith("broken", ["google"]), null);
});

test("the last account is remembered without any secret, and can be forgotten", () => {
  const token = jwt("password");
  lastAccount.save({ id: "u1", email: "nova@test.local", app_metadata: { providers: ["email"] } } as unknown as User, token, profile);
  assert.equal(lastAccount.get()?.display_name, "Nova");
  assert.ok(![...box.values()].some((v) => v.includes(token)));
  lastAccount.forget();
  assert.equal(lastAccount.get(), null);
});

test("a half-finished setup belongs to one person", () => {
  setupDraft.save("u1", { step: 3, name: "Nova", handle: "nova", own: true, chosen: ["r1"] });
  assert.equal(setupDraft.get("u1")?.step, 3);
  assert.equal(setupDraft.get("u2"), null);
  box.set("ab_setup_draft:u1", "not json");
  assert.equal(setupDraft.get("u1"), null);
});

test("coming back with Google goes to the same account; a new visitor chooses one", () => {
  const o = { clientId: "id", origin: "https://alienbook.io", state: "s", hashedNonce: "h" };
  const back = new URL(googleAuthUrl({ ...o, loginHint: "nova@test.local" })).searchParams;
  assert.equal(back.get("login_hint"), "nova@test.local");
  assert.equal(back.get("prompt"), null);
  assert.equal(new URL(googleAuthUrl(o)).searchParams.get("prompt"), "select_account");
});
