import { test } from "node:test";
import assert from "node:assert/strict";
import { TIMELINE } from "@/features/atlas/timeline";
import { EVENTS, RECORD_DATES } from "@/features/signal/events";
import { FIRST_DAY, answerOf, finished, grid, isRows, mark, numberOf, shareText, signalOf, today } from "@/features/signal/signal";

test("every event from the Record is in the Record once, and no text gives its year away", () => {
  for (const d of RECORD_DATES) assert.equal(TIMELINE.filter((e) => e.date === d).length, 1, d);
  assert.equal(new Set(EVENTS.map((e) => e.id)).size, EVENTS.length);
  for (const e of EVENTS) assert.doesNotMatch(e.text, /\b(1[5-9]|20)\d\d\b|\d0s\b/, e.text);
});
test("two years of Signals: five events, clear gaps, no repeats within the week's rest", () => {
  for (let d = FIRST_DAY; d < FIRST_DAY + 730; d++) {
    const a = answerOf(d);
    assert.equal(a.length, 5);
    assert.equal(a.filter((e) => e.known).length, 2);
    for (let i = 1; i < 5; i++) assert.ok(a[i].year - a[i - 1].year >= 3);
    if (d > FIRST_DAY) assert.equal(a.filter((e) => signalOf(d - 1).includes(e)).length, 0, `day ${d}`);
  }
});
test("the same day gives the same five whatever was asked before", async () => {
  const q = "?fresh", fresh = (await import(`../../src/features/signal/signal.ts${q}`)) as typeof import("@/features/signal/signal");
  assert.deepEqual(fresh.signalOf(FIRST_DAY + 90).map((e) => e.id), signalOf(FIRST_DAY + 90).map((e) => e.id));
});
test("marks, ends and the shared grid", () => {
  const a = answerOf(FIRST_DAY), ids = a.map((e) => e.id);
  assert.equal(mark(ids, a), "11111");
  assert.equal(mark([ids[1], ids[0], ...ids.slice(2)], a), "00111");
  assert.equal(finished("00111"), false);
  assert.equal(finished("00111,11111"), true);
  assert.equal(finished("00111,00111,00111"), true);
  assert.equal(isRows("0011"), false);
  assert.equal(grid("01000,11111"), "⚫👽⚫⚫⚫\n👽👽👽👽👽");
  assert.match(shareText(FIRST_DAY, "01000,11111"), /No\. 1: 2\/3/);
  assert.match(shareText(FIRST_DAY, "01000,01000,01000"), /X\/3/);
});
test("the day turns at midnight UTC", () => {
  assert.equal(today(Date.UTC(2027, 0, 1, 23, 59)), FIRST_DAY);
  assert.equal(numberOf(today(Date.UTC(2027, 0, 2))), 2);
});
