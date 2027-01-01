import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { FRAMES, LOOKS, darePath, matrix, readDare, readSpot, spotPath, tint, worldPlay } from "@/features/worlds/looks";
import { KEEP, Replay, type Shot } from "@/features/worlds/engine/replay";

test("a link to a place leads back to the same place, and nothing else gets in", () => {
  const q = { w: "newyork" as const, x: -109.4, z: 212.2 }, path = spotPath(q);
  assert.equal(path, "/every-world?at=newyork.-109.212"); assert.deepEqual(readSpot(path.split("at=")[1]), { w: "newyork", x: -109, z: 212 });
  for (const bad of [null, "", "nowhere.1.2", "earth.1", "earth.99999.0", "earth.1.2.3", "earth.NaN.2", "earth.1e9.2", "constructor.1.2"]) assert.equal(readSpot(bad), null, String(bad));
  assert.equal(spotPath(null), "/every-world"); assert.match(worldPlay(path)!, /New York/); assert.equal(worldPlay("/every-world"), null); assert.equal(worldPlay("/feed?at=earth.1.2"), null);
});
test("a dare names the track and the time to beat", () => {
  const p = darePath({ key: "avenues", time: 83.456 }); assert.equal(p, "/street-race?beat=avenues.8346"); assert.deepEqual(readDare("avenues.8346"), { key: "avenues", time: 83.46 }); assert.match(darePath({ key: "dust", time: 50 }), /^\/star-race/);
  for (const bad of ["avenues.1", "avenues", "nope.8346", "avenues.99999999", null]) assert.equal(readDare(bad), null, String(bad)); assert.match(worldPlay(p)!, /^Beat /);
});
test("looks: plain changes nothing, noir has no color, and every shape is a real size", () => {
  const px = () => new Uint8ClampedArray([200, 100, 50, 255]), a = px(); tint(a, LOOKS[0].steps); assert.deepEqual([...a], [200, 100, 50, 255]);
  const b = px(); tint(b, LOOKS.find((l) => l.key === "noir")!.steps); assert.ok(Math.abs(b[0] - b[1]) <= 1 && Math.abs(b[1] - b[2]) <= 1); assert.equal(b[3], 255);
  for (const l of LOOKS) assert.equal(matrix(l.steps).length, 12); for (const f of FRAMES) assert.ok(f.w >= 1080 && f.h >= 1080);
});
test("a replay shows where things were, and puts everything back", () => {
  const scene = new THREE.Scene(), car = new THREE.Group(), late = new THREE.Group(), body = new THREE.Group(), you = new THREE.Group(); scene.add(car, late, you); car.add(body); const r = new Replay();
  const rest = (x: number): Omit<Shot, "t" | "things" | "d"> => ({ me: { how: "car", x, y: 0, z: 0, yaw: 0, tall: 2, size: 4 }, cam: [x, 2, -8, 0, 0, 0, 1, 60], ears: {} as never, crowd: null });
  for (let i = 0; i <= 400; i++) { const t = i / 20; car.position.x = i; if (r.due(t)) r.add(t, [{ root: car }, { root: you, scale: 1 }], rest(i)); }
  assert.ok(Math.abs(r.secs - KEEP) < 0.2); body.add(you); you.scale.setScalar(0.5); you.position.set(1, 2, 3); car.position.x = 777;
  r.open(scene, [car, late, you]); assert.equal(late.visible, false); r.show(0, 0); const first = car.position.x; r.show(1, 0); assert.ok(Math.abs(car.position.x - first - 20) < 0.6); assert.equal(you.parent, scene); assert.equal(you.scale.x, 1);
  r.close(); assert.equal(car.position.x, 777); assert.equal(late.visible, true); assert.equal(you.parent, body); assert.equal(you.scale.x, 0.5); assert.deepEqual(you.position.toArray(), [1, 2, 3]);
});
