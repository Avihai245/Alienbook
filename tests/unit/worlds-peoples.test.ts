import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { BEINGS, bornAs, faceOf, freshSave, readSave } from "@/features/worlds/data";
import { CASE_KEYS, CRAFTS } from "@/features/worlds/cases";
import { SHIPS, shipOf } from "@/features/worlds/economy";
import { SPECIES } from "@/features/species/species";
import { TIMELINE } from "@/features/atlas/timeline";
import { timelineSlug } from "@/features/briefs/slug";

test("every species on a profile can be played, with a ship of its own", () => {
  assert.deepEqual(BEINGS.map((b) => b.key).sort(), Object.keys(SPECIES).sort());
  assert.equal(new Set(BEINGS.map((b) => b.ship)).size, BEINGS.length); assert.deepEqual(CRAFTS.map((c) => c.key).sort(), [...CASE_KEYS].sort());
  for (const b of BEINGS) { assert.equal(b.name, SPECIES[b.key].name); assert.equal(shipOf(b.ship).key, b.ship); assert.equal(CRAFTS.find((c) => c.key === b.ship)!.people, b.key); }
  assert.ok(!CRAFTS.some((c) => SHIPS.some((s) => s.key === c.key)));
});

test("every body, face and ship picture is there", () => {
  for (const f of [...BEINGS.flatMap((b) => [`/games/worlds/${b.key}.glb`, faceOf(b.key), `/games/worlds/ships/${b.ship}.webp`]), "/games/worlds/human_f.glb", faceOf("human", true)]) { assert.ok(existsSync(`public${f}`), f); if (f.endsWith("glb")) assert.ok(statSync(`public${f}`).size < 2_000_000, `${f} is too big for a phone`); }
});

test("every case that links to the Atlas links to a real entry", () => {
  const all = new Set(TIMELINE.map((e) => `/atlas/timeline/${timelineSlug(e)}`)); let n = 0;
  for (const c of CRAFTS) { if (c.link.startsWith("/")) { n++; assert.ok(all.has(c.link), c.link); } else assert.match(c.link, /^https:\/\//); assert.ok(c.seen.length < 230, c.key); }
  assert.ok(n >= 12);
});

test("you start as the species on your profile, until you pick another", () => {
  const s = freshSave(); assert.equal(bornAs(s, "hathor").being, "hathor"); assert.equal(bornAs(s, "nobody").being, "grey"); assert.equal(bornAs(s, null).being, "grey");
  const mine = readSave(JSON.stringify({ ...s, being: "lyran", chosen: true })); assert.equal(bornAs(mine, "hathor").being, "lyran");
  assert.equal(bornAs(readSave(JSON.stringify({ v: 4, being: "mantis", dust: 50 })), "hathor").being, "mantis"); // somebody who already played stays who they were
  assert.equal(readSave(JSON.stringify({ ...s, ships: ["tictac", "x"] })).ships[0], "tictac");
});
