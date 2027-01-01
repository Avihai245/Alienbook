// The cities of Earth: what stands in each besides its real streets and buildings, and what lies around it.
import { PLOT } from "../estate";
import * as THREE from "three";
import { wallBox, worn } from "./city";
import type { CityKey } from "./citymap";
import { Metro } from "./metro";
import { desertBase } from "./base";
import { LIBRARY, library } from "./library";
import { newYork, sanFrancisco } from "./landmarks";
import { canvasTex } from "./signs";
import { spaceport } from "./spaceport";
import type { Surface } from "./surface";
import { Shape, box, clamp, cone, cyl, fbm, lerp, noise, smooth } from "./util";
import { strip as vegasStrip } from "./vegas";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** A road outside the city, in a straight line. */
function road(s: Surface, x: number, z: number, len: number, along: "x" | "z") {
  const r = s.r, hw = canvasTex(256, 512, (c) => { c.fillStyle = "#434344"; c.fillRect(0, 0, 256, 512); for (let i = 0; i < 2500; i++) { const v = 20 + r() * 50; c.fillStyle = `rgba(${v},${v},${v},.4)`; c.fillRect(r() * 256, r() * 512, 2, 2); } c.fillStyle = "#c9a23c"; c.fillRect(125, 0, 6, 250); c.fillStyle = "#cfcfd6"; c.fillRect(10, 0, 5, 512); c.fillRect(241, 0, 5, 512); }, true);
  const g = new THREE.PlaneGeometry(14, len), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (len / 24)); const m = new THREE.Mesh(g, worn(new THREE.MeshStandardMaterial({ map: hw, roughness: 0.82 }), 0)); m.rotation.set(-Math.PI / 2, 0, along === "x" ? Math.PI / 2 : 0); m.position.set(x, 0.05, z); m.receiveShadow = true; s.scene.add(m);
}
/** How far a point is outside the map. */
const off = (s: Surface, x: number, z: number) => { const M = s.map!; return Math.hypot(Math.max(M.x0 - x, 0, x - M.x1), Math.max(M.z0 - z, 0, z - M.z1)); };

/** Where each sight of the Strip stands, how big it is, and how much room it needs. */
const SIGHTS: Record<string, [number, number, number, number, number]> = {
  lake: [-132, 212, 2.4, 0, 0], pyramid: [-297, 2158, 2.35, 0, 0], sphere: [998, -649, 2.9, 0, 0], golden: [1420, -2830, 1.6, 0, 100], needle: [1542, -3595, 2.4, 0, 0], lucky: [250, -1740, 1.5, 0, 46], little: [-140, 1420, 1.6, 2, 74], paris: [54, 261, 1.6, 0, 0], wheel: [396, -283, 2.2, 0, 0], chapel: [1180, -3130, 1, 0, 30], motel: [830, -3130, 1, 0, 34], sign: [2, 3668, 1, 0, 6],
};
function vegas(s: Surface) {
  const M = s.map!, r = s.r, hi = s.tier === "high", m = s.m; for (const [x, z, , , q] of Object.values(SIGHTS)) if (q) M.clear(x, z, q);
  const P = { x: 1250, z: 2650 }, D = { x: -76, z: -178 }, E = { x: -92, z: -262 }; M.clear(P.x, P.z, 330); M.clear(D.x, D.z, 24); M.clear(LIBRARY.x - 8, LIBRARY.z, 16); M.clear(LIBRARY.x + 12, LIBRARY.z, 14); M.clear(-221, 277, 11); M.clear(E.x, E.z, 26);
  s.metro = new Metro(M, s.scene, m, s.tier, s.shopSigns()); s.box = [-5250, -7480, 6100, 4730]; s.metro.own.push(PLOT, LIBRARY, { x: PLOT.x + 53, z: PLOT.z + 4, hx: 11, hz: 34 });
  // The desert around the city. West: Area 51 and the farm. East: the lake.
  const W = -3500, flat = (x: number, z: number) => Math.max(smooth(170, 60, off(s, x, z)), x < 0 ? Math.max(smooth(110, 40, Math.max(Math.abs(z + 30), Math.max(0, W - 1200 - x))), smooth(330, 230, Math.max(Math.abs(x + 3935) * 0.9, Math.abs(z - 390))), smooth(280, 190, Math.max(Math.abs(x + 3830), Math.abs(z - 1660)))) : Math.max(0, smooth(120, 60, Math.max(Math.abs(z - 46), x - 4760))));
  s.wide(19000, 500, -1400, hi ? 300 : 190);
  s.terrain((x, z) => {
    const o = off(s, x, z); if (o === 0) return Math.min(x - M.x0, M.x1 - x, z - M.z0, M.z1 - z) > 66 ? -5 : -0.05; const f = flat(x, z), d = Math.hypot(x - 500, z + 1400);
    let h = 1 + fbm(x * 0.004 + 3, z * 0.004, 4) * 30 - 9; const mesa = smooth(0.53, 0.6, fbm(x * 0.0021 + 40, z * 0.0021 + 9, 3)) * smooth(250, 700, o); h += mesa * (60 + 50 * noise(x * 0.002, z * 0.002)); const hill = smooth(5600, 8800, d); h += hill * (240 + 900 * fbm(x * 0.0006 + 7, z * 0.0006 + 3, 4)) * (0.6 + 0.8 * Math.abs(fbm(x * 0.0016, z * 0.0016, 4) - 0.5) * 2);
    h = lerp(Math.max(h, 0.4), -0.04, f); const lake = smooth(4590, 4800, x) * smooth(7600, 6900, x) * smooth(3000, 2200, Math.abs(z)); return lerp(h, -24, lake);
  }, (x, z, y, _s, c) => { if (y < 1.5 && x > 4500) c.lerp(new THREE.Color("#d8b888"), 0.7); const d = Math.hypot((x + 3935) * 0.8, z - 390); if (d < 420) c.lerp(new THREE.Color("#d9c8a8"), smooth(420, 240, d) * 0.85); if (Math.hypot(x + 3830, z - 1660) < 220) c.lerp(new THREE.Color("#7a8a3c"), 0.6); if (y > 260) c.lerp(new THREE.Color("#8a7468"), 0.5); });
  s.sea("sea", -2.2);

  // The sights of the Strip.
  let geos: THREE.BufferGeometry[] = [], trim = new Shape();
  const kit = { get scene() { return s.scene; }, m, tier: s.tier, r, places: s.places, crowd: s.crowd, parked: s.parked, add: (o: THREE.Object3D) => void s.add(o), solid: (q: Parameters<Surface["solid"]>[0]) => s.solid(q), tick: (f: (t: number) => void) => void s.ticks.push(f), palms: (at: { p: THREE.Vector3; ry: number; s: number }[]) => s.palms(at),
    at: (name: string, ox: number, oz: number, f: () => void) => { const p = SIGHTS[name]; s.frame(ox, oz, p[0], p[1], p[2], p[3], () => { geos = []; trim = new Shape(); f(); if (geos.length) { s.walls(geos); s.add(trim.mesh(m.rough)); } }); },
    tower: (x: number, z: number, w: number, d: number, y0: number, h: number, kind: number) => {
      const seed = Math.floor(r() * 8) / 8 + r() * 0.01, tint = 0.72 + r() * 0.42, low = y0 === 0 ? 4.2 : 0, g = wallBox(w, h - low, d, kind, seed, tint, y0 + low); g.translate(x, y0 + low + (h - low) / 2, z); geos.push(g); s.solid({ x, z, hx: w / 2, hz: d / 2, y0, y1: y0 + h }); if (y0 === 0) { const q = wallBox(w + 0.36, 4.2, d + 0.36, 4, seed, 1, 0); q.translate(x, 2.1, z); geos.push(q); trim.add(box(w + 0.7, 0.24, d + 0.7), "#8a867e", [x, 4.24, z]); }
      for (const e of [-1, 1]) trim.add(box(w + 0.5, 1.1, 0.4), "#7d7a74", [x, y0 + h + 0.35, z + e * (d / 2 + 0.05)]).add(box(0.4, 1.1, d + 0.5), "#7d7a74", [x + e * (w / 2 + 0.05), y0 + h + 0.35, z]);
    } };
  vegasStrip(kit);
  s.frame(0, 0, E.x, E.z, 1, 0, () => s.plaza(0, 0)); s.frame(0, 6, D.x, D.z, 1, 3, () => s.diner(0, 0));
  s.frame(0, 0, P.x, P.z, 1, 0, () => spaceport(s)); road(s, P.x, (1572 + P.z - 240) / 2, P.z - 240 - 1572, "z"); s.pads.forEach((p) => p.add(V(P.x, 0, P.z))); s.pads.unshift(V(-60, 0, -330));

  // Out of town.
  s.frame(265, 0, W, -30, 1, 2, () => {
    road(s, 265 + 610, 0, 1220, "x"); road(s, 700, -165, 330, "z"); s.area51(700, -430); const way = (x: number, z: number) => Math.min(Math.max(Math.abs(z), Math.max(0, 265 - x)), Math.hypot(Math.max(0, Math.abs(x - 700)), Math.max(0, z, -z - 330)));
    const free = (x: number, z: number, y: number) => x > 285 && y > 0.1 && y < 60 && way(x, z) > 16 && Math.hypot(x - 545, z - 30) > 34 && Math.max(Math.abs(x - 700), Math.abs(z + 430)) > 150;
    const cac = new Shape().add(new THREE.CapsuleGeometry(0.32, 3.4, 4, 9), "#4a6b3a", [0, 1.9, 0]).add(new THREE.CapsuleGeometry(0.2, 0.9, 4, 8), "#4a6b3a", [0.75, 2.2, 0]).add(new THREE.CapsuleGeometry(0.18, 0.5, 4, 8), "#4a6b3a", [0.5, 1.75, 0], 1, [0, 0, 1.5]).add(new THREE.CapsuleGeometry(0.19, 0.7, 4, 8), "#4a6b3a", [-0.68, 2.75, 0]).add(new THREE.CapsuleGeometry(0.17, 0.4, 4, 8), "#4a6b3a", [-0.42, 2.4, 0], 1, [0, 0, 1.5]).geometry();
    s.many(cac, m.rough, s.scatter(hi ? 260 : 110, free, 1500).map((p) => ({ p, s: 0.6 + r() * 0.9, ry: r() * 6 })), hi); const bush = new Shape(); for (let i = 0; i < 9; i++) bush.add(cone(0.16, 0.9, 4), i % 2 ? "#7d7a48" : "#8f8a55", [Math.sin(i * 2.4) * 0.3, 0.34, Math.cos(i * 2.4) * 0.3], 1, [Math.cos(i * 2.4) * 0.6, 0, -Math.sin(i * 2.4) * 0.6]);
    s.many(bush.geometry(), m.rough, s.scatter(hi ? 1100 : 340, free, 1500).map((p) => ({ p, s: 0.6 + r() * 1.2, ry: r() * 6 })), false); s.rocks(hi ? 320 : 150, ["#8a5f45", "#b98a68"], free, 6);
    const pole = new Shape().add(cyl(0.14, 0.2, 9, 7), "#4a3526", [0, 4.5, 0]).add(box(0.16, 0.16, 3), "#4a3526", [0, 8.2, 0]).geometry(), pp: THREE.Vector3[] = []; for (let x = 290; x < 1400; x += 46) pp.push(V(x, s.height(x, 20), 20)); s.many(pole, m.rough, pp.map((p) => ({ p })));
    const wires: number[] = []; for (let i = 1; i < pp.length; i++) for (const o of [-1.4, 1.4]) for (let q = 0; q < 6; q++) for (const t of [q / 6, (q + 1) / 6]) { const a = pp[i - 1], b = pp[i]; wires.push(lerp(a.x, b.x, t), lerp(a.y, b.y, t) + 8.3 - Math.sin(t * Math.PI) * 1.1, 20 + o); } s.scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(wires, 3)), new THREE.LineBasicMaterial({ color: "#1a1412" })));
    ([[420, -20, "YOU ARE NOT ALONE", "#d3f82b"], [620, 33, "alienbook.io", "#d3f82b"], [860, -20, "LAST GAS BEFORE MARS", "#ff7a3a"], [330, 33, "AREA 51 DOES NOT EXIST", "#ff3a5a"]] as const).forEach(([x, z, t, c]) => s.billboard(V(x, s.height(x, z), z), t, c)); s.highway(way);
  });
  if (s.guarded) { s.guarded = { x: W - 435, z: 400, hx: 125, hz: 100 }; desertBase(s, W - 435, 400); }
  road(s, -3490 - 110, 1590, 220, "x"); s.frame(190, 560, -3790, 1660, 1, 0, () => s.farm(190, 560)); road(s, 4500 + 112, 46, 224, "x"); s.frame(-321, 0, 4724, 46, 1, 2, () => s.pier(-321));
  const P2 = (k: string, l: string, top: number) => { const [x, z] = SIGHTS[k]; s.places[k] ??= V(x, 0, z); s.places["sky-" + k] = V(x, 0, z); s.tour.push({ key: "sky-" + k, label: l, top }); };
  P2("sphere", "The ball of light", 150); P2("wheel", "The big wheel", 165); P2("paris", "Little Paris", 190); P2("pyramid", "The pyramid", 150); P2("needle", "The needle", 392);
  for (const [k, l] of [["lake", "The dancing water"], ["paris", "Little Paris"], ["pyramid", "The pyramid"], ["sign", "The old sign"]] as const) { const [x, z] = SIGHTS[k], e = M.nearest(x, z, (q) => M.hasFoot(q), 260); if (!e) continue; const o = M.on(e, x, z), q = M.point(e, clamp(o.s, 5, Math.max(5, e.len - 5)), (o.off > 0 ? 1 : -1) * (e.w / 2 + 1.4), { x: 0, y: 0, z: 0, dx: 0, dz: 0 }); s.places[k + "Card"] = V(q.x, q.y, q.z); s.cards.push({ key: k + "Card", label: l }); }
  s.library = library(s); s.places.tower = V(-221, 0, 285.5); s.places.port = V(P.x - 60, 0, P.z - 40); s.spawn.set(-37, 0, -300); s.face = 0.12; s.spawn.y = s.floor(s.spawn.x, s.spawn.z, 3); s.parked.push({ at: V(-60, 0, -232), yaw: 0.3, look: "one" }, { at: V(-52, 0, -120), yaw: 2.9, look: "hyper" });
}

/** The sea, and low land on the far shores. */
function shores(s: Surface, land: (x: number, z: number) => number, tint: string) {
  const M = s.map!, hi = s.tier === "high"; s.wide(24000, (M.x0 + M.x1) / 2, (M.z0 + M.z1) / 2, hi ? 300 : 190);
  s.terrain((x, z) => { const o = off(s, x, z); if (o === 0) return Math.min(x - M.x0, M.x1 - x, z - M.z0, M.z1 - z) > 90 ? -14 : Math.min(-0.3, M.ground(clamp(x, M.x0 + 1, M.x1 - 1), clamp(z, M.z0 + 1, M.z1 - 1)) - 0.4); return land(x, z); }, (x, z, y, sl, c) => { c.lerp(new THREE.Color(tint), 0.75); if (y < 1) c.lerp(new THREE.Color("#8a7a60"), 0.5); void x; void z; void sl; }); s.sea("sea", -1.6);
}
function newyork(s: Surface) {
  const M = s.map!; for (const [x, z, q] of [[1, 1058, 40], [870, 703, 26], [-2359, 4988, 34], [52, -115, 11]]) M.clear(x, z, q);
  for (let u = -140; u <= 140; u += 35) M.clear(-1540 + u * Math.cos(0.506), -520 + u * Math.sin(0.506), 40);
  s.metro = new Metro(M, s.scene, s.m, s.tier, s.shopSigns()); s.box = [-5600, -5600, 5200, 8400];
  shores(s, (x, z) => { const w = x < 0 ? smooth(1300, 1900, M.x0 - x) : 1; return lerp(-12, 6 + fbm(x * 0.001, z * 0.001, 4) * 60, z > M.z1 && x < 1500 ? smooth(3200, 4200, z - M.z1) : x < 0 ? w : smooth(0, 60, off(s, x, z))); }, "#5d6a48");
  newYork(s); s.spawn.set(12, 0, -36); s.spawn.y = s.floor(12, -36, 3); s.face = 0.5; s.places.diner = s.places.square.clone();
}
function california(s: Surface) {
  const M = s.map!; for (const [x, z, q] of [[1469, -1128, 26], [1198, -1929, 12], [-2551, -1995, 34], [-2938, 3306, 30]]) M.clear(x, z, q);
  for (let u = -90; u <= 140; u += 45) M.clear(2935 + u, -150, 50);
  s.metro = new Metro(M, s.scene, s.m, s.tier, s.shopSigns()); s.box = [-9200, -7800, 6000, 4800];
  shores(s, (x, z) => { const n = z < M.z0 ? smooth(300, 1500, M.z0 - z) * smooth(-2500, -4200, x) : 0, e = smooth(5200, 7000, x), w = z > M.z1 && x > -7500 ? smooth(0, 80, z - M.z1) : 0; const h = 40 + fbm(x * 0.0009 + 4, z * 0.0009, 5) * 420; return lerp(-14, h, Math.max(n, e, w)); }, "#6f6a42");
  sanFrancisco(s); const f = s.places.ferry; s.spawn.set(f.x, 0, f.z); s.spawn.y = s.floor(f.x, f.z, f.y + 3); s.face = 2.4; s.places.diner = f.clone();
}
export const TOWNS: Record<CityKey, (s: Surface) => void> = { vegas, nyc: newyork, sf: california };
