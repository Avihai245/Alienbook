import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { ITEMS, KINDS, inMoney, packFor, readWear, toggle, itemOf } from "../../src/features/worlds/shop";
import { GARAGE } from "../../src/features/worlds/garage";

const sql = readFileSync("supabase/migrations/20270101220000_world_shop.sql", "utf8");
const packs = [...sql.matchAll(/\('(\w+)', '(\w+)', (\d+), (\d+)\)/g)].map((m) => ({ key: m[1], name: m[2], credits: Number(m[3]), cents: Number(m[4]), currency: "usd" }));

test("the shop and the database sell the same things at the same prices", () => {
  const rows = [...sql.matchAll(/\('((?:suit|head|back|glow|car|finish)_\w+)', '(\w+)', (\d+)\)/g)].map((m) => `${m[1]} ${m[2]} ${m[3]}`).sort();
  assert.deepEqual(ITEMS.map((i) => `${i.key} ${i.kind} ${i.price}`).sort(), rows);
});
test("every item has a picture, and every car can be driven", () => { for (const i of ITEMS) { assert.ok(existsSync(`public/games/worlds/shop/${i.key}.webp`), i.key); if (i.kind === "car") assert.ok(i.look && Object.hasOwn(GARAGE, i.look), i.key); } for (const k of KINDS) assert.ok(ITEMS.some((i) => i.kind === k.key)); });
test("the price in money is never made to look smaller than the dearest pack makes it", () => { assert.equal(packs.length, 4); for (const p of packs) for (const price of [1500, 9000, 45000]) assert.ok(Number(inMoney(price, packs)!.slice(1)) * 100 >= Math.floor((price * p.cents) / p.credits)); assert.equal(inMoney(100, null), null); });
test("a bigger pack never gives less for the money", () => { for (let i = 1; i < packs.length; i++) assert.ok(packs[i].credits / packs[i].cents >= packs[i - 1].credits / packs[i - 1].cents); });
test("the pack that is offered covers what is missing", () => { assert.equal(packFor(25000, packs)!.key, "bag"); assert.equal(packFor(10, packs)!.key, "pocket"); assert.equal(packFor(1e6, packs)!.key, "vault"); assert.equal(packFor(10, []), null); });
test("only real things can be worn, each in its place", () => {
  assert.deepEqual(readWear({ suit: "suit_gold", head: "suit_gold", back: "__proto__", paint: "#c8102e", x: 1 }), { suit: "suit_gold", paint: "#c8102e" }); assert.deepEqual(readWear("no"), {}); assert.deepEqual(readWear({ paint: "red" }), {});
  const cap = itemOf("head_cap")!; assert.deepEqual(toggle({}, cap), { head: "head_cap" }); assert.deepEqual(toggle({ head: "head_cap" }, cap), {});
});
