import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { GAMES, GAME_BY_KEY } from "../../src/features/extras/games/catalog";
import { GOALS, recordPlay, sessionFor, streak, type TrainingLog } from "../../src/features/extras/games/training";
import { TRACKS, VIDEOS, trackScene } from "../../src/features/creative/sound-engine";
import { FRAG } from "../../src/features/creative/scenes";

test("every game can be scored by the server", () => {
  const sql = readdirSync("supabase/migrations").map((f) => readFileSync(`supabase/migrations/${f}`, "utf8")).filter((s) => s.includes("public.game_catalog")).join("\n");
  for (const g of GAMES) assert.ok(sql.includes(`('${g.key}',`), g.key);
  assert.equal(GAME_BY_KEY.size, GAMES.length, "keys are unique");
});

test("training paths only use real games, and a session is three different ones", () => {
  for (const g of GOALS) {
    for (const k of g.games) assert.ok(GAME_BY_KEY.has(k), k);
    for (let d = 1; d <= 28; d++) {
      const s = sessionFor(g, `2027-02-${String(d).padStart(2, "0")}`);
      assert.equal(new Set(s).size, 3);
      for (const k of s) assert.ok(g.games.includes(k) && GAME_BY_KEY.get(k)!.kind === "arcade", k);
    }
    assert.notDeepEqual(sessionFor(g, "2027-01-01"), sessionFor(g, "2027-01-02"));
  }
});

test("a streak counts finished sessions and survives until the day is over", () => {
  const g = GOALS[0]; let log: TrainingLog = {};
  const finish = (day: string) => { for (const k of sessionFor(g, day)) log = recordPlay(log, g, k, day); };
  finish("2026-12-31"); finish("2027-01-01");
  assert.equal(streak(log, "2027-01-01"), 2);
  assert.equal(streak(log, "2027-01-02"), 2);
  assert.equal(streak(log, "2027-01-03"), 0);
  assert.equal(recordPlay(log, g, sessionFor(g, "2027-01-01")[0], "2027-01-01"), log, "no double counting");
  assert.equal(recordPlay(log, g, "snake", "2027-01-01"), log, "games outside the session do not count");
});

test("tracks, composed files, scenes and posters all exist", () => {
  assert.equal(new Set(TRACKS.map((t) => t.id)).size, TRACKS.length);
  for (const t of TRACKS) {
    assert.ok(trackScene(t) in FRAG, t.id);
    if (t.song) assert.ok(existsSync("public" + t.song.src), t.song.src);
  }
  for (const v of VIDEOS) { const t = TRACKS.find((x) => x.id === v.track); assert.ok(t, v.track); assert.ok(existsSync(`public/sound/${trackScene(t!)}.jpg`)); }
});
