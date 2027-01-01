// The tower that everybody builds together. Every week that reaches the goal leaves a floor with its date on it, for good.
// On top stands this week's floor, as far as it has come.
import * as THREE from "three";
import { GOAL, type Week } from "../turf";
import { canvasTex, neon } from "./signs";
import type { Surface } from "./surface";
import { Shape, box, cyl } from "./util";

export const TOWER = { x: -221, z: 277 };
const PI = Math.PI, F = 4.6, R = 4.4;
const label = (a: string, b: string) => canvasTex(512, 128, (c) => { c.fillStyle = "#101216"; c.fillRect(0, 0, 512, 128); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#d3f82b"; c.font = "800 46px Figtree, Arial, sans-serif"; c.fillText(a, 256, 44); c.fillStyle = "#ffffff"; c.font = "600 34px Figtree, Arial, sans-serif"; c.fillText(b, 256, 94); });
const said = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export class Tower {
  private g = new THREE.Group(); private key = "";
  constructor(private s: Surface) { const y = s.height(TOWER.x, TOWER.z); this.g.position.set(TOWER.x, y, TOWER.z); s.scene.add(this.g); s.solid({ x: TOWER.x, z: TOWER.z, hx: 6, hz: 6, y0: y - 1, y1: y + 0.5, round: true }); s.solid({ x: TOWER.x, z: TOWER.z, hx: R, hz: R, y0: y, y1: y + F + 1, round: true }); }
  show(w: Week) {
    const key = `${w.floors.length}/${Math.min(GOAL, w.total)}/${w.week}`; if (key === this.key) return; this.key = key; this.g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || m.userData.shared) return; m.geometry.dispose(); if (m.userData.own) { const t = m.material as THREE.MeshBasicMaterial; t.map?.dispose(); t.dispose(); } }); this.g.clear();
    const sh = new Shape().add(cyl(6, 6.4, 0.6, 8), "#6e6a62", [0, 0.2, 0]), li = new Shape(), n = w.floors.length, seen = w.floors.slice(-24), low = n - seen.length, plate = (a: string, b: string, y: number) => { for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshBasicMaterial({ map: label(a, b) })); t.userData.own = true; const q = (i * PI) / 2; t.position.set(Math.sin(q) * (R + 0.3), y, Math.cos(q) * (R + 0.3)); t.rotation.y = q; this.g.add(t); } };
    for (let i = 0; i < seen.length; i++) { const y = 0.5 + i * F; sh.add(cyl(R * 0.8, R * 0.8, F, 8), i % 2 ? "#39404c" : "#434b59", [0, y + F / 2, 0], 1, [0, PI / 8, 0]).add(cyl(R, R, 0.4, 8), "#c9c2b2", [0, y + F - 0.2, 0], 1, [0, PI / 8, 0]); for (let k = 0; k < 8; k++) { const q = (k * PI) / 4 + PI / 8; sh.add(box(0.34, F, 0.34), "#c9c2b2", [Math.sin(q) * R * 0.9, y + F / 2, Math.cos(q) * R * 0.9], 1, [0, q, 0]); } li.add(cyl(R + 0.03, R + 0.03, 0.09, 8), "#d3f82b", [0, y + F - 0.48, 0], 1, [0, PI / 8, 0]); plate(`Floor ${low + i + 1}`, `Week of ${said(seen[i].week)}`, y + 2.1); }
    // This week: poles and boards around it, and as much wall as there is work in it.
    const y = 0.5 + seen.length * F, k = Math.min(1, w.total / GOAL); for (let i = 0; i < 8; i++) { const q = (i * PI) / 4; sh.add(cyl(0.06, 0.06, F + 1, 8), "#c98a2a", [Math.sin(q) * (R + 0.5), y + F / 2 + 0.5, Math.cos(q) * (R + 0.5)]); for (const h of [1.5, 3.1, 4.7]) sh.add(box(3.9, 0.07, 0.5), "#8a6a44", [Math.sin(q + PI / 8) * (R + 0.35), y + h, Math.cos(q + PI / 8) * (R + 0.35)], 1, [0, q + PI / 8, 0]); }
    if (k > 0) { sh.add(cyl(R * 0.8, R * 0.8, F * k, 8), "#4a5363", [0, y + (F * k) / 2, 0], 1, [0, PI / 8, 0]); li.add(cyl(R * 0.82, R * 0.82, 0.08, 8), "#d3f82b", [0, y + F * k, 0], 1, [0, PI / 8, 0]); }
    plate(k >= 1 ? "This week is done" : "This week", `${Math.min(w.total, GOAL)} of ${GOAL}`, y + 2.3); const t = neon("BUILT BY EVERYBODY", "#d3f82b", { h: 0.9 }); t.position.set(0, y + F + 2.5, 0); this.g.add(t, sh.mesh(this.s.m.rough), li.mesh(this.s.m.glow));
  }
}
