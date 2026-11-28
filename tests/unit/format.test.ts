import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { compact, formatRelative, fullDate, joinedLabel, pluralize } from "@/lib/format";
import { BIG_EMOJI, chatTime, clockTime, dayLabel } from "@/features/messaging/format";

describe("compact()", () => {
  const cases: [number | null | undefined, string][] = [
    [null, ""], [undefined, ""], [0, ""], [-5, "0"], [Number.NaN, ""], [Number.POSITIVE_INFINITY, ""],
    [1, "1"], [999, "999"], [1000, "1K"], [1049, "1K"], [1250, "1.2K"], [1299, "1.2K"], [9999, "9.9K"],
    [10_000, "10K"], [12_345, "12K"], [999_999, "999K"], [1_000_000, "1M"], [1_250_000, "1.2M"], [9_999_999, "9.9M"],
    [12_000_000, "12M"],
  ];
  for (const [n, want] of cases) it(`${String(n)} → "${want}"`, () => assert.equal(compact(n), want));
  it("never rounds up past the real number", () => assert.equal(compact(1999), "1.9K"));
});

describe("formatRelative()", () => {
  const now = Date.parse("2026-06-15T12:00:00Z");
  const ago = (ms: number) => new Date(now - ms).toISOString();
  const S = 1000, M = 60 * S, H = 60 * M, D = 24 * H;
  const cases: [string, string][] = [
    [ago(0), "just now"], [ago(9 * S), "just now"], [ago(10 * S), "10s"], [ago(59 * S), "59s"],
    [ago(M), "1m"], [ago(59 * M), "59m"], [ago(H), "1h"], [ago(23 * H), "23h"],
    [ago(D), "1d"], [ago(6 * D), "6d"], [ago(7 * D), "1w"], [ago(34 * D), "4w"],
  ];
  for (const [iso, want] of cases) it(`${iso} → ${want}`, () => assert.equal(formatRelative(iso, now), want));
  it("future timestamps count as just now", () => assert.equal(formatRelative(ago(-60 * S), now), "just now"));
  it("older than 5 weeks shows a date (year only when different)", () => {
    assert.equal(formatRelative("2026-03-04T12:00:00Z", now), "Mar 4");
    assert.equal(formatRelative("2024-03-04T12:00:00Z", now), "Mar 4, 2024");
  });
  it("empty or invalid input renders nothing", () => {
    assert.equal(formatRelative(null, now), "");
    assert.equal(formatRelative(undefined, now), "");
    assert.equal(formatRelative("not a date", now), "");
  });
});

describe("labels", () => {
  it("pluralize", () => {
    assert.equal(pluralize(1, "post"), "1 post");
    assert.equal(pluralize(0, "post"), "0 posts");
    assert.equal(pluralize(1234, "being"), "1,234 beings");
    assert.equal(pluralize(2, "reply", "replies"), "2 replies");
  });
  it("joinedLabel and fullDate use the local calendar date", () => {
    const local = new Date(2025, 0, 15, 15, 7).toISOString();
    assert.equal(joinedLabel(local), "Joined January 2025");
    assert.match(fullDate(local), /^Jan 15, 2025(,| at) 3:07\s?PM$/);
  });
});

describe("chat time labels", () => {
  const at = (daysBack: number, h = 9, m = 5) => { const d = new Date(); d.setDate(d.getDate() - daysBack); d.setHours(h, m, 0, 0); return d.toISOString(); };
  it("today shows the clock time", () => assert.match(chatTime(at(0)), /^9:05\s?AM$/));
  it("yesterday", () => { assert.equal(chatTime(at(1)), "Yesterday"); assert.equal(dayLabel(at(1)), "Yesterday"); });
  it("this week shows the weekday", () => assert.match(chatTime(at(3)), /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/));
  it("older shows month and day", () => assert.match(chatTime(at(30)), /^[A-Z][a-z]{2} \d{1,2}$/));
  it("empty input", () => assert.equal(chatTime(null), ""));
  it("dayLabel today", () => assert.equal(dayLabel(at(0)), "Today"));
  it("clockTime", () => assert.match(clockTime(at(0, 14, 30)), /^2:30\s?PM$/));
  it("BIG_EMOJI matches 1–3 emoji only", () => {
    for (const s of ["👍", "❤️", "👍🏽", "👨‍👩‍👧", "🔥🔥🔥"]) assert.ok(BIG_EMOJI.test(s), s);
    for (const s of ["🔥🔥🔥🔥", "hi 👍", "a", ""]) assert.ok(!BIG_EMOJI.test(s), s);
  });
});
