import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTrends, storiesLabel, topStories, type Story } from "@/features/trends/trends";
import { isSoft } from "@/features/wire/soft";

const NOW = Date.UTC(2026, 11, 24, 12);
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
const story = (title: string, days: number, topic = "disclosure"): Story => ({ id: `${title}-${days}`, title, summary: null, topic, at: ago(days) });

test("soft headlines are entertainment and listings, not news", () => {
  for (const t of ["A TV listing revisits MUFON’s archive", "Sci-fi thriller ‘UAP’ set for U.S. release", "UFO documentary episode scheduled for December 26", "Greg Goins publishes UFO and UAP guide in For Dummies series", "IMDb listing points to a 1976 film"]) assert.ok(isSoft(t), t);
  for (const t of ["Project Blue Book files go online", "A series of sightings over Wales", "AARO releases its historical review", "Senate hearing on UAP set for March"]) assert.ok(!isSoft(t), t);
});

test("trends count this week's stories per topic, with the week before for comparison", () => {
  const stories = [
    story("AARO opens a new reporting form", 1), story("AARO case resolution report", 2), story("AARO director testifies", 3),
    story("AARO annual report released", 9),
    story("Roswell debris claims revisited", 1), story("Roswell museum archive", 2), story("Roswell 1947 file", 8), story("Roswell interview", 10), story("Roswell film premiere", 1),
    story("Göbekli Tepe enclosure dated", 4, "frontier"),
  ];
  const t = computeTrends(stories, NOW);
  const aaro = t.find((x) => x.topic.slug === "aaro")!;
  assert.equal(aaro.week, 3);
  assert.equal(aaro.prev, 1);
  assert.equal(aaro.rising, true);
  const roswell = t.find((x) => x.topic.slug === "roswell")!;
  // The film premiere is not news and is not counted.
  assert.equal(roswell.week, 2);
  assert.equal(roswell.prev, 2);
  assert.equal(roswell.rising, false);
  assert.equal(roswell.href, "/atlas/t/roswell");
  // One story is not a trend.
  assert.equal(t.find((x) => x.topic.slug === "gobekli-tepe"), undefined);
  // Most covered first.
  assert.equal(t[0].topic.slug, "aaro");
});

test("stories older than two weeks or in the future are ignored", () => {
  const t = computeTrends([story("AARO old", 15), story("AARO older", 20), story("AARO future", -1), story("AARO now", 0.5), story("AARO today", 0.1)], NOW);
  const aaro = t.find((x) => x.topic.slug === "aaro")!;
  assert.equal(aaro.week, 2);
  assert.equal(aaro.prev, 0);
});

test("top stories are the newest news", () => {
  const top = topStories([story("Old news", 3), story("TV episode about Roswell", 0.1), story("New finding", 0.2), story("Middle", 1)], 2);
  assert.deepEqual(top.map((s) => s.title), ["New finding", "Middle"]);
});

test("stories label", () => {
  assert.equal(storiesLabel(1), "1 story this week");
  assert.equal(storiesLabel(1200), "1,200 stories this week");
});
