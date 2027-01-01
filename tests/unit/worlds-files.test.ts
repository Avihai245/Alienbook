import assert from "node:assert/strict";
import test from "node:test";
import { MISSIONS, freshSave, readSave } from "@/features/worlds/data";
import { ENDS, FILES, fileIn, owed, readFiles, readTold } from "@/features/worlds/files";
import { joinSaves } from "@/features/worlds/online";
import { BASES } from "@/features/worlds/raids";

test("every file stands in a base, and the story asks for each of them before you decide", () => {
  for (const f of FILES) { assert.ok(BASES.some((b) => b.w === f.w), f.key); assert.equal(fileIn(f.w), f); }
  const asked = MISSIONS.flatMap((m) => (m.ask.do === "file" ? [m.ask.file] : [])); assert.deepEqual(asked, FILES.map((f) => f.key)); assert.equal(MISSIONS[MISSIONS.length - 1].ask.do, "choose");
});
test("somebody who finished the story before goes on with the next question", () => { assert.equal(MISSIONS[readSave(JSON.stringify({ v: 4, mission: 25 })).mission].key, "doubt"); });
test("files and the end survive a save and two devices, and nonsense is dropped", () => {
  const s = { ...freshSave(), files: readFiles(["f9", "f51"]), told: readTold("kept") }, r = readSave(JSON.stringify(s)); assert.deepEqual([r.files, r.told], [["f51", "f9"], "kept"]); assert.deepEqual([readFiles(["x", 3]), readFiles(null), readTold("maybe")], [[], [], null]);
  const j = joinSaves({ ...freshSave(), dust: 9, files: readFiles(["f4"]) }, s, true); assert.deepEqual([j.files, j.told], [["f51", "f4", "f9"], "kept"]);
});
test("both ends leave something behind", () => { assert.ok(ENDS.open.karma > 0 && ENDS.kept.karma < 0); assert.equal(owed("open"), 1); assert.ok(owed("kept") < 1); for (const e of Object.values(ENDS)) assert.equal(e.screens.length, 2); });
