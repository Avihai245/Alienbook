import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { toAppError } from "@/lib/errors";

const GENERIC = "Something went wrong. Please try again.";

describe("toAppError()", () => {
  it("PT429 from a rate-limited RPC becomes a calm, retryable rate-limit message", () => {
    const e = toAppError({ code: "PT429", message: "rate_limited: You can post again in 30 seconds." });
    assert.deepEqual(e, { code: "rate_limited", message: "You can post again in 30 seconds.", retryable: true });
  });
  it("PT429 without a message gets the default copy", () => {
    const e = toAppError({ code: "PT429", message: "" });
    assert.equal(e.code, "rate_limited");
    assert.equal(e.message, "You're going a little fast — try again in a moment.");
    assert.equal(e.retryable, true);
  });
  it("P0429, HTTP 429 and rate_limited text also map to rate_limited", () => {
    assert.equal(toAppError({ code: "P0429", message: "slow down" }).code, "rate_limited");
    assert.equal(toAppError({ status: 429, message: "Too Many Requests" }).code, "rate_limited");
    assert.equal(toAppError(new Error("rate_limited: wait")).message, "wait");
  });
  it("auth failures ask the being to sign in", () => {
    assert.deepEqual(toAppError({ code: "28000", message: "x" }), { code: "auth", message: "Please sign in to continue.", retryable: false });
    assert.equal(toAppError({ status: 401, message: "JWT expired" }).code, "auth");
  });
  it("permission denied never leaks the raw Postgres text", () => {
    const e = toAppError({ code: "42501", message: "permission denied for table messages" });
    assert.deepEqual(e, { code: "forbidden", message: "You don't have permission to do that.", retryable: false });
  });
  it("deliberate user-facing exceptions keep their wording", () => {
    assert.deepEqual(toAppError({ code: "22023", message: "handles are 3–20 characters" }), { code: "22023", message: "handles are 3–20 characters", retryable: false });
    assert.equal(toAppError({ code: "42501", message: "Only members can post here" }).message, "Only members can post here");
    assert.equal(toAppError({ code: "23505", message: "That handle is taken" }).message, "That handle is taken");
  });
  it("other database errors are generic (no internal details)", () => {
    const e = toAppError({ code: "XX000", message: "internal: relation private.secret does not exist", details: "…" });
    assert.deepEqual(e, { code: "XX000", message: GENERIC, retryable: true });
    assert.equal(toAppError({ code: "22023" }).message, GENERIC);
  });
  it("network failures say so", () => {
    const e = toAppError(new TypeError("Failed to fetch"));
    assert.equal(e.code, "network");
    assert.equal(e.retryable, true);
  });
  it("empty and string inputs", () => {
    assert.deepEqual(toAppError(null), { code: "unknown", message: GENERIC, retryable: true });
    assert.deepEqual(toAppError("Plain words"), { code: "unknown", message: "Plain words", retryable: true });
    assert.deepEqual(toAppError(new Error("boom")), { code: "unknown", message: GENERIC, retryable: true });
  });
});

it("a failed fetch reported by postgrest-js is a network error, and mapping twice keeps it", () => {
  const e = toAppError({ code: "", message: "TypeError: Failed to fetch", details: "TypeError: Failed to fetch\n at …", hint: "" });
  assert.equal(e.code, "network");
  assert.deepEqual(toAppError(e), e);
  assert.equal(toAppError({ code: "", message: "TypeError: NetworkError when attempting to fetch resource." }).code, "network");
  assert.equal(toAppError({ code: "22023", message: "fetch failed is a word here" }).code, "22023");
});
