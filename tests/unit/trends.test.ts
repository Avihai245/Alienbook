import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTrends, namesIn, topStories, trendCount, type Story } from "@/features/trends/trends";
import { isSoft } from "@/features/wire/soft";

const NOW = Date.UTC(2026, 11, 24, 12);
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
let n = 0;
const story = (title: string, days: number, topic = "disclosure", summary: string | null = null): Story => ({ id: String(++n), title, summary, topic, at: ago(days) });

test("soft headlines are entertainment and listings, not news", () => {
  for (const t of ["A TV listing revisits MUFON’s archive", "Sci-fi thriller ‘UAP’ set for U.S. release", "UFO documentary episode scheduled for December 26", "Greg Goins publishes UFO and UAP guide in For Dummies series", "IMDb listing points to a 1976 film"]) assert.ok(isSoft(t), t);
  for (const t of ["Project Blue Book files go online", "A series of sightings over Wales", "AARO releases its historical review", "Senate hearing on UAP set for March"]) assert.ok(!isSoft(t), t);
});

test("names are runs of capitalised words, not the first word of a sentence", () => {
  const proper = new Set(["Saqqara", "Minot"]);
  assert.deepEqual(namesIn("Southwest crew reports unidentified object near Chicago Midway", proper), ["Chicago Midway"]);
  assert.deepEqual(namesIn("Saqqara burial shaft links three sarcophagi to Ramses II’s family", proper), ["Saqqara", "Ramses II"]);
  assert.deepEqual(namesIn("A 2006 email repeats a claim about Minot Air Force Base", proper), ["Minot Air Force Base"]);
  assert.deepEqual(namesIn("New UFO report from the U.S. Navy", proper), ["Navy"]);
});

test("trends are the names in the most stories this week, one per event", () => {
  const stories = [
    story("A declassified email relays a claim of an alien body near Minot", 1, "disclosure", "The email names Minot Air Force Base in North Dakota."),
    story("A 2006 email repeats a claim about Minot Air Force Base", 2),
    story("Minot claim traced to a 1990s rumour", 3, "disclosure", "Researchers at Minot Air Force Base deny it."),
    story("Saqqara shaft holds three sarcophagi from Ramses II’s family", 1, "frontier"),
    story("Saqqara find may be the tomb of Ramses II’s son Khaemwaset", 2, "frontier", "Khaemwaset was a son of Ramses II."),
    story("Archaeologists at Saqqara open a burial shaft", 3, "frontier"),
    story("Webb finds a flat spectrum for a rocky planet", 2, "space", "Data from the Webb telescope."),
    story("JWST takes a closer look at a hot exoplanet", 4, "space"),
    story("Webb data hint at an atmosphere", 9, "space", "A study of the Webb data."),
    story("Göbekli Tepe dated again", 4, "frontier"),
  ];
  const t = computeTrends(stories, NOW);
  const names = t.map((x) => x.name);
  assert.ok(names.includes("Minot Air Force Base"), names.join(", "));
  // Saqqara, Ramses II and Khaemwaset are one event: one trend.
  assert.equal(names.filter((x) => ["Saqqara", "Ramses II", "Khaemwaset"].includes(x)).length, 1, names.join(", "));
  const webb = t.find((x) => x.name === "Webb")!;
  assert.equal(webb.week, 2, "JWST counts as Webb");
  assert.equal(webb.prev, 1);
  assert.equal(webb.rising, true);
  assert.equal(webb.topic, "space");
  assert.equal(webb.href, "/explore?q=Webb");
  // One story is not a trend.
  assert.ok(!names.some((x) => x.startsWith("Göbekli")));
  assert.equal(t.find((x) => x.name === "Minot Air Force Base")!.topic, "disclosure");
});

test("posts count towards a trend", () => {
  const stories = [story("Starship launch explains bright light over Brazil", 1, "disclosure", "A SpaceX Starship flight."), story("Bright streak over Piauí was a Starship", 2, "disclosure", "The Starship test flight.")];
  const t = computeTrends(stories, NOW, { posts: ["Saw the Starship from my roof!", "starship again", "nothing here"] });
  const ship = t.find((x) => x.name === "Starship")!;
  assert.equal(ship.posts, 2);
  assert.equal(trendCount(ship), "2 stories this week · 2 posts");
});

test("stories older than two weeks, in the future or soft are ignored", () => {
  const r0 = (title: string, d: number) => story(title, d, "disclosure", "Files from Roswell.");
  const t = computeTrends([r0("Roswell old", 15), r0("Roswell future", -1), r0("Roswell film premiere", 1), r0("Roswell file", 0.5), r0("Roswell debris", 0.2)], NOW);
  const r = t.find((x) => x.name === "Roswell")!;
  assert.equal(r.week, 2);
  assert.equal(r.prev, 0);
});

test("top stories are the newest news", () => {
  const top = topStories([story("Old news", 3), story("TV episode about Roswell", 0.1), story("New finding", 0.2), story("Middle", 1)], 2);
  assert.deepEqual(top.map((s) => s.title), ["New finding", "Middle"]);
});
