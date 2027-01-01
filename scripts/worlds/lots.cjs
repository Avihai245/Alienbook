// Picks the buildings people can buy a place in, from the same map the game draws (run it with a dev server on :3000):
//   node scripts/worlds/lots.cjs > lots.json
// For every city square it takes the building with the best roof: flat, wide enough to stand on, on a named street,
// and not one of the famous places we built ourselves. The address is the street outside the door and the next cross street.
const { chromium } = require("playwright");
const CITIES = { earth: { cell: 330, rate: 1 }, newyork: { cell: 260, rate: 1.7 }, california: { cell: 290, rate: 1.5 } };
const pick = ({ cell, rate }) => {
  const s = window.__world.s, M = s.map, key = s.world.key, best = new Map();
  const inner = (i, x, z) => { const k = M.tiers(i)[M.tiers(i).length - 1][1], a = M.bo[i], n = M.bo[i + 1] - a, q = M.bp; let d = 1e9; for (let j = 0; j < n; j++) { const A = (a + j) * 2, B = (a + ((j + 1) % n)) * 2, ax = M.bx[i] + (q[A] - M.bx[i]) * k, az = M.bz[i] + (q[A + 1] - M.bz[i]) * k, bx = M.bx[i] + (q[B] - M.bx[i]) * k, bz = M.bz[i] + (q[B + 1] - M.bz[i]) * k, ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(x - ax - ex * u, z - az - ez * u)); } return d; };
  const famous = Object.entries(s.places).filter(([k]) => k !== "diner" || key === "earth").map(([, p]) => p);
  for (let i = 0; i < M.n; i++) {
    if (M.gone[i]) continue; const x = M.bx[i], z = M.bz[i], h = M.bh[i]; if (h < 6 || !M.inside(x, z, 150) || !M.over(i, x, z)) continue; const r = inner(i, x, z); if (r < 7.5) continue;
    if (famous.some((p) => Math.hypot(p.x - x, p.z - z) < 75)) continue; const top = M.top(i); if (Math.abs(s.floor(x, z, top + 40) - top) > 0.4) continue; // something of ours stands on it
    const cellKey = Math.floor(x / cell) + "," + Math.floor(z / cell), score = Math.min(r, 14) + Math.min(h, 160) / 14 + ((i * 7919) % 97) / 14, was = best.get(cellKey); if (was && was.score >= score) continue;
    const e = M.nearest(x, z, (q) => !!q.name && q.kind > 1 && q.kind < 7 && !q.high, 110); if (!e) continue;
    // The door: walk from the middle towards that street until the wall is behind you.
    let bx = 0, bz = 0, bd = 1e9; for (let d = 0; d <= e.len; d += 2) { const p = M.point(e, d, 0, { x: 0, y: 0, z: 0, dx: 0, dz: 0 }), q = Math.hypot(p.x - x, p.z - z); if (q < bd) { bd = q; bx = p.x; bz = p.z; } }
    const ux = (bx - x) / bd, uz = (bz - z) / bd; let t = 0; while (t < bd && M.over(i, x + ux * t, z + uz * t)) t += 0.5; t += 1.6; if (t > bd - e.w / 2 - 0.5) continue; const dx = x + ux * t, dz = z + uz * t; if (M.building(dx, dz) >= 0 || M.wet(dx, dz) || Math.abs(s.floor(dx, dz, M.ground(dx, dz) + 3) - M.ground(dx, dz)) > 1.2) continue;
    let cross = ""; { const seen = new Set([e.i]); let ends = [e.a, e.b]; for (let hop = 0; hop < 6 && !cross; hop++) { const next = []; for (const n of ends) for (const j of M.at[n]) { const o = M.edges[j]; if (o.name && o.name !== e.name && o.kind < 7 && !o.link && !cross) cross = o.name; else if (!seen.has(j) && o.name === e.name) { seen.add(j); next.push(o.a === n ? o.b : o.a); } } ends = next; } }
    if (!cross) continue; best.set(cellKey, { score, b: i, x, z, h, r, dx, dz, street: e.name, cross });
  }
  const used = new Set(), out = [];
  for (const q of [...best.values()].sort((a, b) => b.score - a.score)) { const name = q.street + " at " + q.cross; if (used.has(name)) continue; used.add(name); const floors = Math.max(1, Math.min(60, Math.floor(q.h / 3.6))), price = Math.round((rate * (1800 + q.h * 95 + q.r * 90)) / 100) * 100; if (/Vegas Loop/.test(name)) continue; out.push([key, q.b, +q.x.toFixed(1), +q.z.toFixed(1), +q.dx.toFixed(1), +q.dz.toFixed(1), Math.round(Math.min(q.r, 14) * 10) / 10, floors, price, name]); }
  return out;
};
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), all = [];
  for (const [world, o] of Object.entries(CITIES)) {
    const p = await b.newPage({ viewport: { width: 480, height: 300 } }); await p.goto("http://localhost:3000/every-world");
    await p.evaluate((w) => localStorage.setItem("ab_every_world", JSON.stringify({ being: "grey", dust: 500, credits: 500, mission: 4, v: 3, seen: [w], world: w })), world); await p.reload();
    await p.getByRole("button", { name: "Keep playing", exact: true }).click(); await p.waitForFunction("window.__world", null, { timeout: 90000 }); await p.evaluate("__world.paused=true");
    const got = await p.evaluate(pick, o); console.error(world, got.length); all.push(...got); await p.close();
  }
  await b.close(); console.log(JSON.stringify(all));
})().catch((e) => { console.error(e); process.exit(1); });
