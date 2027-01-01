// The beings: rigged bodies loaded from /games/worlds, moved by hand-written gait curves instead of recorded clips,
// so the feet keep up with any speed and one motion runs into the next.
import * as THREE from "three";
import type { BeingKey } from "../data";
import type { Gesture } from "../online";
import type { Wear } from "../shop";
import { dressUp, measure, suitOf, suitTime, type Worn } from "./style";
import { loadModel, clamp, damp, lerp, smooth, type Mats } from "./util";

/** Which body to use. Without one, the body of the kind itself. */
export type Dress = { model?: string; wear?: Wear };
export type Pose = { speed: number; air: boolean; fly?: boolean; down?: boolean; reach?: boolean; /** At the wheel of a car. */ sit?: boolean; /** How far the wheel is turned. */ steer?: number; psi?: boolean; held?: boolean; /** A gesture, and how long it has been going on. */ act?: { k: Gesture; t: number } | null };
export type Figure = { root: THREE.Group; height: number; ready: Promise<void>; pose: (dt: number, p: Pose) => void; land: (hard: number) => void; shadow: (v: boolean) => void; free: () => void };

const TALL: Record<string, number> = { human: 1.84, grey: 1.5, reptilian: 2.15, nordic: 2, mantis: 2.2, blue_avian: 2.05, agent: 1.88, p1: 1.7, p2: 1.75, p3: 1.72, p4: 1.83, p5: 1.63, p6: 1.78, p7: 1.69, p8: 1.74 };
export const PEOPLE = ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"];
export const AGENT: Dress = { model: "agent" };
/** Somebody in the street. */
export const stranger = (r: () => number): Dress => ({ model: PEOPLE[Math.floor(r() * PEOPLE.length)] });

type Body = { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; bones: { name: string; at: THREE.Vector3; parent: number }[]; inverse: THREE.Matrix4[] };
const shelf = new Map<string, Promise<Body>>(), here = new Map<string, Body>();
export function loadBody(name: string): Promise<Body> {
  let p = shelf.get(name);
  if (!p) {
    p = loadModel(name).then((g) => {
      let mesh: THREE.SkinnedMesh | null = null; g.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
      const m = mesh as THREE.SkinnedMesh | null; if (!m) throw new Error(`No body in ${name}`);
      const material = m.material as THREE.MeshStandardMaterial; material.emissiveIntensity = 1.6; material.envMapIntensity = 0.9; flesh(material); for (const t of [material.map, material.normalMap]) if (t) t.anisotropy = 4;
      const list = m.skeleton.bones, body = { geometry: m.geometry, material, bones: list.map((b) => ({ name: b.name, at: b.position.clone(), parent: list.indexOf(b.parent as THREE.Bone) })), inverse: m.skeleton.boneInverses };
      here.set(name, body); return body;
    });
    p.catch(() => shelf.delete(name)); shelf.set(name, p);
  }
  return p;
}

// ——— how a leg moves through one full step, in degrees, from heel strike to heel strike ———
type Curve = number[];
const WALK = { hip: [26, 20, 10, 0, -9, -12, -2, 16, 27, 29], knee: [4, 16, 14, 7, 5, 16, 42, 60, 44, 14], foot: [2, -7, 2, 7, 10, 4, -18, -8, 0, 2] };
const RUN = { hip: [38, 28, 8, -12, -24, -16, 10, 40, 58, 52], knee: [18, 38, 36, 22, 24, 62, 104, 112, 78, 34], foot: [4, 12, 18, 4, -24, -28, -14, -4, 2, 6] };
const at = (c: Curve, x: number) => { const n = c.length, f = ((x % 1) + 1) % 1 * n, i = Math.floor(f), t = f - i, a = c[(i + n - 1) % n], b = c[i], d = c[(i + 1) % n], e = c[(i + 2) % n]; return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))); };
const RAD = Math.PI / 180;

/** Light goes a little way into skin and comes out red, so the edge of a shadow on a face is soft and warm. The pictures mark skin with an empty red channel. */
function flesh(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n float skin=1.-smoothstep(.2,.6,texture2D(roughnessMap,vRoughnessMapUv).r);")
      .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>\n #if NUM_DIR_LIGHTS>0\n if(skin>.5){ float nl=dot(geometryNormal,directionalLights[0].direction); reflectedLight.directDiffuse+=directionalLights[0].color*BRDF_Lambert(material.diffuseColor)*vec3(.2,.07,.045)*smoothstep(-.5,.12,nl)*smoothstep(.75,.0,nl); }\n #endif`);
  }; m.customProgramCacheKey = () => "flesh";
}
export function makeBeing(k: BeingKey, _m: Mats, d: Dress = {}): Figure {
  const name = d.model ?? k, height = TALL[name] ?? 1.8, S = height / 1.8, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  let B: Record<string, THREE.Bone> | null = null, skel: THREE.Skeleton | null = null, hipY = 1, gone = false, cast = true, worn: Worn | null = null;
  const tail: THREE.Bone[] = [];
  const attach = (q: Body) => {
    if (gone) return; const bones = q.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; o.position.copy(b.at); return o; }); q.bones.forEach((b, i) => { if (b.parent >= 0) bones[b.parent].add(bones[i]); });
    const f = d.wear && (d.wear.suit || d.wear.head || d.wear.back) ? measure(q.geometry, q.bones, name) : null; skel = new THREE.Skeleton(bones, q.inverse); const mesh = new THREE.SkinnedMesh(q.geometry, f ? suitOf(d.wear!.suit, name, q.material) : q.material); mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height * 0.55, 0), height * 0.95); mesh.userData.shared = true; mesh.castShadow = cast; mesh.receiveShadow = true;
    mesh.add(bones[0]); mesh.bind(skel, new THREE.Matrix4()); body.add(mesh); B = Object.fromEntries(bones.map((b) => [b.name, b])); hipY = bones[0].position.y; for (let i = 0; i < 5; i++) if (B["tail" + i]) tail.push(B["tail" + i]); if (f) { worn = dressUp(d.wear!, f, S, B); for (const o of worn.list) o.traverse((x) => { if ((x as THREE.Mesh).isMesh) x.castShadow = cast && x.castShadow; }); } pose(0.016, last);
  };
  let last: Pose = { speed: 0, air: false };
  let ph = Math.random(), sp = 0, air = 0, fl = 0, dn = 0, rc = 0, ps = 0, hd = 0, t = Math.random() * 60, yaw = NaN, bank = 0, lean = 0, drop = 0, dropV = 0;
  const side = Math.random() < 0.5 ? 1 : -1;
  const pose = (dt: number, p: Pose) => {
    last = p; t += dt; const v0 = sp; sp = damp(sp, p.speed, 12, dt); air = damp(air, p.air && !p.fly ? 1 : 0, p.air ? 9 : 16, dt); fl = damp(fl, p.fly ? 1 : 0, 6, dt); dn = damp(dn, p.down ? 1 : 0, 8, dt); rc = damp(rc, p.reach ? 1 : 0, 12, dt); ps = damp(ps, p.psi ? 1 : 0, 7, dt); hd = damp(hd, p.held ? 1 : 0, 6, dt);
    // Weight: lean into speeding up and into corners, and sink when landing.
    if (Number.isNaN(yaw)) yaw = root.rotation.y; let dy = (root.rotation.y - yaw) % (Math.PI * 2); if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2; yaw = root.rotation.y;
    bank = damp(bank, clamp((dy / Math.max(dt, 0.004)) * sp * 0.012, -0.34, 0.34), 7, dt); lean = damp(lean, clamp(((sp - v0) / Math.max(dt, 0.004)) * 0.012, -0.2, 0.26), 6, dt);
    if (worn) { suitTime(performance.now() / 1000); worn.tick(dt, t, { speed: p.speed, air: p.air, fly: !!p.fly }); } dropV += (-drop * 190 - dropV * 19) * dt; drop += dropV * dt; if (!B) return;
    const g = B, set = (n: string, x: number, y = 0, z = 0) => g[n]?.rotation.set(x, y, z);
    const go = smooth(0.15, 1.1, sp), run = smooth(2.2, 5.2, sp), fast = clamp((sp - 5) / 9, 0, 1), still = (1 - go) * (1 - air) * (1 - fl);
    const stride = S * lerp(0.75 + sp * 0.5, 1.15 + sp * 0.26, run); ph = (ph + (dt * sp) / Math.max(0.5, stride)) % 1; const f = go * (1 - air) * (1 - fl) * (1 - dn) * (1 - hd), amp = lerp(0.62 + 0.38 * Math.min(1, sp / 1.7), 1 + fast * 0.16, run);
    const crouch = Math.max(0, drop) * (1 - fl), br = Math.sin(t * 1.55), sway = Math.sin(t * 0.52 + side) * still;
    for (const [n, x, o] of [["L", 1, 0], ["R", -1, 0.5]] as const) {
      const q = ph + o, hip = lerp(at(WALK.hip, q), at(RUN.hip, q), run) * amp * RAD, knee = lerp(at(WALK.knee, q), at(RUN.knee, q), run) * RAD, foot = lerp(at(WALK.foot, q), at(RUN.foot, q), run) * RAD, front = x === side;
      const jh = front ? 1.05 : -0.35, jk = front ? 1.5 : 0.75; // in the air one knee leads
      set("thigh" + n, -hip * f - jh * air - crouch * 0.95 + fl * (0.1 + (front ? 0.22 : 0)) - hd * (0.5 + Math.sin(t * 5 + x) * 0.3) - (run * 0.06 * f), 0, x * (0.035 + still * 0.02 + dn * 0.22 + hd * 0.2) - sway * 0.02);
      set("shin" + n, knee * f + jk * air + crouch * 1.75 + fl * (front ? 0.55 : 0.12) + hd * (0.8 + Math.sin(t * 5.6 + x * 2) * 0.35) + still * 0.02);
      set("foot" + n, -foot * f + air * 0.45 - crouch * 0.8 + fl * 0.75 + hd * 0.4); set("toe" + n, Math.max(0, -foot) * f * 0.9);
      const arm = lerp(at(WALK.hip, q + 0.5) * 0.85 - 5, at(RUN.hip, q + 0.5) * 0.95 - 16, run) * RAD * amp, elbow = lerp(18 + Math.max(0, arm) * 22, 82 + Math.max(0, arm) * 26, run) * RAD, right = x < 0;
      const aim = right ? rc : 0, mind = ps;
      set("clav" + n, 0, 0, x * (br * 0.008 + mind * 0.12 + air * 0.08)); const free = (1 - aim) * (1 - mind);
      set("arm" + n, (-arm * f * free) + (-0.02 + br * 0.012) * still * free - air * 0.25 * free * (1 - mind) - aim * 1.5 - mind * 2.25 - fl * (right ? 2.85 : -0.25) * free - hd * (1.3 + Math.sin(t * 6 + x) * 0.5),
        aim * 0.1 + mind * x * -0.5, x * (0.13 + run * f * 0.06 + air * 0.72 * free + dn * 1.15 + mind * 0.28 + hd * 0.7) * (1 - aim * 0.7) * (1 - fl * 0.6));
      set("fore" + n, -(0.2 * still + elbow * f + air * 0.55) * free - (1 - aim) * mind * 1.85 - aim * 0.08 - fl * 0.12 - hd * 0.5, x * -0.12 * free, x * mind * 0.35);
      set("hand" + n, aim * -0.1 + mind * 0.2, 0, x * 0.06); set("curl" + n, 0, 0, -x * ((0.42 * (1 - mind) + run * f * 0.75) * (1 - aim * 0.4) * (1 - fl * 0.8)));
    }
    // The trunk: twist against the legs, a dip on every step, and a head that stays level.
    const w = Math.sin(ph * Math.PI * 2), w2 = Math.cos(ph * Math.PI * 4), tw = Math.cos(ph * Math.PI * 2) * f; const fwd = f * (run * 0.13 + fast * 0.1) + lean * (1 - fl) + crouch * 0.42 + air * 0.1;
    g.hips.position.y = hipY * (1 - crouch * 0.3) + f * (lerp(-0.012 - w2 * 0.018, -0.045 - w2 * 0.036, run)) * S + br * 0.0025 * still; g.hips.position.x = (w * 0.018 * f * (1 - run * 0.6) + sway * 0.022) * S;
    set("hips", fwd * 0.35, tw * lerp(0.1, 0.17, run), w * f * 0.035 * (1 - run * 0.4) + sway * 0.02); set("spine", fwd * 0.4 + br * 0.006, -tw * lerp(0.1, 0.17, run), -w * f * 0.03 - sway * 0.03);
    set("chest", fwd * 0.35 + br * 0.012 - ps * 0.12 - fl * 0.12, -tw * lerp(0.1, 0.2, run) - rc * 0.12, 0); const look = still * (Math.sin(t * 0.37 + side * 2) * 0.22 + Math.sin(t * 0.83) * 0.06) * (1 - rc) * (1 - ps);
    set("neck", -fwd * 0.45 - fl * 0.5 - ps * 0.12, look * 0.5 + tw * 0.03, 0); set("head", -fwd * 0.5 - fl * 0.55 - ps * 0.16 + br * 0.006 * still, look * 0.6 + tw * 0.02 + rc * 0.1, bank * 0.5);
    if (p.act) {
      const k = p.act.k, q = p.act.t, e = smooth(0, 0.28, q) * (1 - smooth(2.6, 3.15, q)), mix = (n: string, x: number, y: number, z: number) => { const r = g[n]?.rotation; if (r) r.set(lerp(r.x, x, e), lerp(r.y, y, e), lerp(r.z, z, e)); }, b = Math.sin(q * 9.5), s2 = Math.sin(q * 6.2);
      if (k === "wave") { mix("armR", -0.25, 0, -2.35); mix("foreR", -0.35, 0, -0.45 + b * 0.5); mix("handR", 0, 0, b * 0.25); mix("head", -0.08, 0, 0.1); }
      else if (k === "bow") { const d = smooth(0.1, 0.8, q) * (1 - smooth(1.8, 2.6, q)); mix("spine", d * 0.55, 0, 0); mix("chest", d * 0.45, 0, 0); mix("head", d * 0.35, 0, 0); mix("armR", -0.75 * d, 0, 0.25 * d); mix("foreR", -1.7 * d, 0.4, 0); }
      else if (k === "cheer") { for (const [n, x] of [["L", 1], ["R", -1]] as const) { mix("arm" + n, -2.75 + b * 0.18, 0, x * 0.42); mix("fore" + n, -0.35 - b * 0.3, 0, 0); } mix("head", -0.25, 0, 0); g.hips.position.y += Math.abs(Math.sin(q * 7)) * 0.09 * S * e; }
      else { for (const [n, x] of [["L", 1], ["R", -1]] as const) { mix("arm" + n, -1.1 + x * s2 * 0.9, 0, x * 0.5); mix("fore" + n, -1.35 + x * b * 0.35, 0, 0); mix("thigh" + n, -0.22 - x * s2 * 0.24, 0, x * 0.12); mix("shin" + n, 0.42 + x * s2 * 0.34, 0, 0); } mix("hips", 0, s2 * 0.3, s2 * 0.12); mix("chest", 0.05, -s2 * 0.36, -s2 * 0.1); mix("head", 0.05 + Math.abs(b) * 0.1, s2 * 0.2, 0); g.hips.position.x += s2 * 0.09 * S * e; g.hips.position.y -= (0.05 + Math.abs(s2) * 0.03) * S * e; }
    }
    if (p.sit) { // a fixed seat, and hands that follow the wheel
      const w = clamp(p.steer ?? 0, -1, 1); g.hips.position.set(0, hipY, 0); set("hips", -0.22); set("spine", 0.04 + br * 0.006); set("chest", 0.08); set("neck", 0.05, w * 0.18); set("head", 0.06, w * 0.22);
      for (const [n, x] of [["L", 1], ["R", -1]] as const) { set("thigh" + n, -1.3, 0, x * 0.1); set("shin" + n, 1.12); set("foot" + n, 0.1); set("toe" + n, 0); set("clav" + n, 0); set("arm" + n, -0.62 - x * w * 0.16, 0, x * 0.16); set("fore" + n, -0.92 + x * w * 0.22, x * -0.3); set("hand" + n, 0.1); set("curl" + n, 0, 0, -x * 1.1); } body.rotation.set(0, 0, 0); body.position.y = 0; return;
    }
    body.rotation.set(fl * 1.2 - dn * 1.48, 0, -bank * (1 - fl * 0.2), "YXZ"); body.position.y = fl * 0.55 + dn * 0.14;
    tail.forEach((q, i) => { q.rotation.set(i === 0 ? 0.05 + run * 0.35 * go : -0.04 - i * 0.02 + fl * 0.05, Math.sin(ph * Math.PI * 2 - i * 0.75) * 0.16 * f + Math.sin(t * 1.1 - i * 0.7) * 0.09, 0); });
  };
  const got = here.get(name); if (got) attach(got); const ready = got ? Promise.resolve() : loadBody(name).then(attach);
  ready.catch(() => {});
  return { root, height, ready, pose, land: (hard) => { dropV += clamp(hard, 0, 30) * 0.42; }, free: () => { gone = true; skel?.dispose(); for (const o of worn?.list ?? []) { o.removeFromParent(); o.traverse((x) => { if (!(x as THREE.Sprite).isSprite) (x as THREE.Mesh).geometry?.dispose(); }); } }, shadow: (v) => { cast = v; body.traverse((o) => { o.castShadow = v; }); } };
}
