import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { INTERESTS, interestIn, interestsOf, orderByInterest } from "@/features/interests/topics";

test("the browser and the database read subjects with the same list", () => {
  const sql = readFileSync("supabase/migrations/20261230220000_interests.sql", "utf8");
  const rows = [...sql.matchAll(/^ {2}\('(\w+)', '([^']+)', \$p\$(.+)\$p\$, \d+\)/gm)].map((m) => ({ key: m[1], label: m[2], pattern: m[3] }));
  assert.deepEqual(rows, INTERESTS);
});

test("posts are matched to what they are about", () => {
  assert.deepEqual(interestsOf("Did you know? Enceladus, a moon of Saturn, sprays water into space."), ["space"]);
  assert.ok(interestsOf("I had a lucid dream last night").includes("dreams"));
  assert.ok(interestsOf("אתמול היה לי חלום על חייזר").includes("dreams"));
  assert.deepEqual(interestsOf("hello everyone"), []);
  assert.deepEqual(interestsOf("Say it out loud\n\n#FrequencyCard"), [], "the card tag is a format, not a subject");
  assert.deepEqual(interestsOf("The party started with a smart start"), [], "words are matched from their beginning");
});

test("liked subjects come forward, unwanted ones go back, and nothing disappears", () => {
  const xs = ["hello", "a dream", "the galaxy", "hi", "Saturn"];
  assert.deepEqual(orderByInterest(xs, (x) => x, {}), xs, "nothing known: same order");
  const got = orderByInterest(xs, (x) => x, { space: 1, dreams: -2 }, 8);
  assert.deepEqual(got.slice(0, 2), ["the galaxy", "Saturn"]);
  assert.equal(got.at(-1), "a dream");
  assert.equal(got.length, xs.length);
  assert.equal(interestIn("a dream of the galaxy", { space: 0.5, dreams: -2 }), -1.5);
});
