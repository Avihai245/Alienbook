import test from "node:test";
import assert from "node:assert/strict";
import { readingById } from "@/features/readings/readings";
import { CIPHER_LINES, cipherFor, digits, explain, greekNumeral, LESSONS, plainOf, round } from "@/features/readings/scripts";

test("numbers are written the way each script writes them", () => {
  assert.deepEqual(digits(119, 60), [1, 59]);
  assert.deepEqual(digits(584, 20), [1, 9, 4]);
  assert.deepEqual(digits(26, 2), [1, 1, 0, 1, 0]);
  assert.deepEqual(digits(0, 20), [0]);
  assert.equal(greekNumeral(462), "ΥΞΒ");
  assert.match(explain("greek", 462), /Υ is 400, Ξ is 60, Β is 2/);
  assert.equal(explain("plaque", 26), "16 + 8 + 2 = 26.");
});

test("every lesson has a real document, and one right answer among different choices", () => {
  for (const l of LESSONS) {
    assert.ok(readingById(l.reading), l.id);
    assert.equal(new Set(l.real.options).size, l.real.options.length, l.id);
    assert.ok(l.real.options[l.real.answer], l.id);
    for (let seed = 1; seed < 40; seed++) for (const q of round(l, seed)) {
      assert.equal(q.options.length, 4, l.id);
      assert.equal(new Set(q.options).size, 4, l.id);
      if (q.n !== undefined) assert.equal(q.options[q.answer], q.n.toLocaleString("en-US"));
      else assert.ok(l.words!.some((w) => w.word === q.options[q.answer] && w.box === q.box), l.id);
    }
  }
});

test("each cipher line is on its page, and its key gives the line back", () => {
  for (const c of CIPHER_LINES) assert.ok(plainOf(c.reading).includes(c.text.toUpperCase().replace(/[^A-Z ]/g, "")), c.text);
  for (let day = 20800; day < 20830; day++) {
    const c = cipherFor(day);
    assert.equal(new Set(c.key).size, 26);
    assert.equal(c.words.map((w) => w.map((i) => c.key[i]).join("")).join(" "), c.plain);
  }
  assert.notEqual(cipherFor(20800).key, cipherFor(20801).key);
});
