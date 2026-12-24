import { test } from "node:test";
import assert from "node:assert/strict";
import { FOUNDING_LIMIT, isFounding, memberLabel, shareLine } from "@/features/profiles/founding";

test("member labels", () => {
  assert.equal(memberLabel(9), "Founding member · No. 9");
  assert.equal(memberLabel(FOUNDING_LIMIT), "Founding member · No. 1,000");
  assert.equal(memberLabel(1204), "Member No. 1,204");
  assert.equal(memberLabel(null), null);
  assert.equal(memberLabel(0), null);
});

test("founding members are the first thousand", () => {
  assert.ok(isFounding(1));
  assert.ok(isFounding(1000));
  assert.ok(!isFounding(1001));
  assert.ok(!isFounding(undefined));
  assert.match(shareLine(42), /founding member No\. 42 of Alienbook/);
  assert.doesNotMatch(shareLine(5000), /founding/);
});
