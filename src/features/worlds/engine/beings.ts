// The beings: rigged bodies loaded from /games/worlds, moved by recorded steps
// that are stretched to the speed of the body, so that a foot on the ground stays where it is.
import * as THREE from "three";
import { BEINGS, type BeingKey } from "../data";
import type { Gesture } from "../online";
import type { Wear } from "../shop";
import { dressUp, measure, suitOf, suitTime, type Worn } from "./style";
import { BONES, LOOPS, ROWS } from "./motion";
import { loadModel, clamp, damp, lerp, smooth, type Mats } from "./util";

/** Which body to use. Without one, the body of the kind itself. */
export type Dress = { model?: string; wear?: Wear };
export type Pose = { speed: number; air: boolean; fly?: boolean; down?: boolean; reach?: boolean; /** At the wheel of a car. */ sit?: boolean; /** How far the wheel is turned. */ steer?: number; psi?: boolean; held?: boolean; /** A gesture, and how long it has been going on. */ act?: { k: Gesture; t: number } | null };
export type Figure = { root: THREE.Group; height: number; ready: Promise<void>; pose: (dt: number, p: Pose) => void; /** How far one full step of both feet goes at a speed. */ stride: (speed: number) => number; land: (hard: number) => void; shadow: (v: boolean) => void; free: () => void };

const TALL: Record<string, number> = { ...Object.fromEntries(BEINGS.map((b) => [b.key, b.height])), human_f: 1.72, officer: 1.94, p1: 1.7, p2: 1.75, p3: 1.72, p4: 1.83, p5: 1.63, p6: 1.78, p7: 1.69, p8: 1.74 };
export const PEOPLE = ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"];
/** An officer of the Galactic Federation. */
export const AGENT: Dress = { model: "officer" };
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

// ——— recorded motion: every row holds the turn of every bone, and the rows run into each other ———
type Clip = { n: number; stride: number; q: Float32Array; hip: Float32Array; mean: Float32Array };
const N = BONES.length, CLIPS = (() => {
  const raw = Uint8Array.from(atob(ROWS), (c) => c.charCodeAt(0)), v = new DataView(raw.buffer), out = {} as Record<keyof typeof LOOPS, Clip>; let o = 0; const next = () => { const x = v.getInt16(o, true); o += 2; return x; };
  for (const k of Object.keys(LOOPS) as (keyof typeof LOOPS)[]) { const [n, stride] = LOOPS[k], q = new Float32Array(n * N * 4), hip = new Float32Array(n * 3), mean = new Float32Array(N * 4); for (let f = 0; f < n; f++) { for (let i = 0; i < 3; i++) hip[f * 3 + i] = next() / 20000; for (let i = 0; i < N * 4; i++) { q[f * N * 4 + i] = next() / 32767; } }
    for (let b = 0; b < N; b++) { for (let f = 0; f < n; f++) { let s = 1, d = 0; for (let i = 0; i < 4; i++) d += q[(f * N + b) * 4 + i] * q[b * 4 + i]; if (d < 0) s = -1; for (let i = 0; i < 4; i++) { q[(f * N + b) * 4 + i] *= s; mean[b * 4 + i] += q[(f * N + b) * 4 + i] / n; } } }
    out[k] = { n, stride, q, hip, mean }; }
  return out;
})();
const ID = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<(typeof BONES)[number], number>;
/** Mixes a moment of a loop into `to` by `w`. `k` is how big the movement is: 1 as recorded, less is smaller. */
function mix(c: Clip, ph: number, k: number, to: Float32Array, hip: Float32Array, w: number) {
  const f = (((ph % 1) + 1) % 1) * c.n, a = Math.floor(f) % c.n, b = (a + 1) % c.n, t = f - Math.floor(f), A = a * N * 4, B = b * N * 4;
  for (let i = 0; i < N * 4; i += 4) { let d = 0; const x = [0, 0, 0, 0]; for (let j = 0; j < 4; j++) { const m = c.mean[i + j], r = c.q[A + i + j] + (c.q[B + i + j] - c.q[A + i + j]) * t; x[j] = m + (r - m) * k; d += x[j] * to[i + j]; } const s = d < 0 ? -1 : 1; for (let j = 0; j < 4; j++) to[i + j] = to[i + j] * (1 - w) + x[j] * s * w; }
  for (let j = 0; j < 3; j++) hip[j] = hip[j] * (1 - w) + (c.hip[a * 3 + j] + (c.hip[b * 3 + j] - c.hip[a * 3 + j]) * t) * k * w;
}
/** How a body moves at a speed: how much of it is running, and how big the steps are. */
const gait = (v: number) => ({ run: smooth(2, 3.3, v), walk: clamp(0.72 + 0.28 * (v / 1.15), 0.5, 1.22), sprint: clamp(0.56 + 0.44 * ((v - 3.2) / 5), 0.5, 1.06) });
const strideAt = (v: number) => { const g = gait(v); return lerp(CLIPS.walk.stride * g.walk, CLIPS.run.stride * g.sprint, g.run); };
const e0 = new THREE.Euler(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), v0_ = new THREE.Vector3(), v1_ = new THREE.Vector3();
/** Arms that hang further out, for bodies with armour or muscle in the way. */
const WIDE: Record<string, number> = { reptilian: 0.16, draconian: 0.16, anunnaki: 0.14, officer: 0.1, orion: 0.06, lyran: 0.06, felinoid: 0.06 };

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
    mesh.add(bones[0]); mesh.bind(skel, new THREE.Matrix4()); body.add(mesh); B = Object.fromEntries(bones.map((b) => [b.name, b])); hipY = bones[0].position.y; leg = hipY / 1.0; { const f = B.thighL.position.y + B.shinL.position.y + B.footL.position.y + hipY; sole = f; ball = f + B.toeL.position.y; } for (let i = 0; i < 5; i++) if (B["tail" + i]) tail.push(B["tail" + i]); if (f) { worn = dressUp(d.wear!, f, S, B); for (const o of worn.list) o.traverse((x) => { if ((x as THREE.Mesh).isMesh) x.castShadow = cast && x.castShadow; }); } pose(0.016, last);
  };
  let last: Pose = { speed: 0, air: false };
  let ph = Math.random(), sp = 0, air = 0, fl = 0, dn = 0, rc = 0, ps = 0, hd = 0, t = Math.random() * 60, yaw = NaN, bank = 0, lean = 0, steps = 0, sole = 0.1, ball = 0.02, drop = 0, dropV = 0;
  const side = Math.random() < 0.5 ? 1 : -1, street = PEOPLE.includes(name), own = street ? 0.9 + Math.random() * 0.24 : 1, swing = street ? 0.75 + Math.random() * 0.5 : 1, slouch = street ? (Math.random() - 0.35) * 0.12 : 0, out = WIDE[name] ?? 0.03, now = new Float32Array(N * 4), hip = new Float32Array(3); let leg = 1;
  const stride = (v: number) => strideAt(v) * leg * own;
  const pose = (dt: number, p: Pose) => {
    last = p; t += dt; const was = sp; sp = damp(sp, p.speed, 9, dt); air = damp(air, p.air && !p.fly ? 1 : 0, p.air ? 9 : 16, dt); fl = damp(fl, p.fly ? 1 : 0, 6, dt); dn = damp(dn, p.down ? 1 : 0, 8, dt); rc = damp(rc, p.reach ? 1 : 0, 12, dt); ps = damp(ps, p.psi ? 1 : 0, 7, dt); hd = damp(hd, p.held ? 1 : 0, 6, dt);
    // Weight: lean into speeding up and into corners, and sink when landing.
    if (Number.isNaN(yaw)) yaw = root.rotation.y; let dy = (root.rotation.y - yaw) % (Math.PI * 2); if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2; yaw = root.rotation.y; const rate = dy / Math.max(dt, 0.004);
    bank = damp(bank, clamp(rate * sp * 0.012, -0.3, 0.3), 7, dt); lean = damp(lean, clamp(((sp - was) / Math.max(dt, 0.004)) * 0.014, -0.24, 0.3), 6, dt); steps = damp(steps, Math.min(1.1, Math.abs(rate) * 0.3), 6, dt);
    if (worn) { suitTime(performance.now() / 1000); worn.tick(dt, t, { speed: p.speed, air: p.air, fly: !!p.fly }); } dropV += (-drop * 190 - dropV * 19) * dt; drop += dropV * dt; if (!B) return;
    const g = B, v = Math.max(sp, steps), G = gait(v), go = smooth(0.06, 0.75, v), run = G.run * go, still = (1 - go) * (1 - air) * (1 - fl), crouch = Math.max(0, drop) * (1 - fl), br = Math.sin(t * 1.55);
    ph = (ph + (dt * v) / Math.max(0.5, stride(v))) % 1;
    // What the feet do comes from the recordings: standing, walking, and the run on top of it. Turning on the spot takes small steps.
    now.fill(0); hip.fill(0); mix(CLIPS.idle, t * 0.4, 1, now, hip, 1); if (go > 0) { mix(CLIPS.walk, ph, G.walk * own, now, hip, go * (1 - G.run)); if (run > 0) mix(CLIPS.run, ph, G.sprint * own, now, hip, run); }
    for (const b of BONES) { const o = ID[b] * 4, n = g[b]; if (n) n.quaternion.set(now[o], now[o + 1], now[o + 2], now[o + 3]).normalize(); }
    const set = (n: string, w: number, x: number, y = 0, z = 0) => { if (w > 0.002 && g[n]) g[n].quaternion.slerp(q0.setFromEuler(e0.set(x, y, z)), Math.min(1, w)); }, add = (n: string, x: number, y = 0, z = 0) => { if (g[n]) g[n].quaternion.premultiply(q0.setFromEuler(e0.set(x, y, z))); };
    if (still > 0.01) { const k = still * 0.85, z = Math.sin(t * 0.21 + side) * 0.5 + 0.5; for (const [n, x] of [["L", 1], ["R", -1]] as const) { const rest = x === side ? z : 1 - z; set("thigh" + n, k, -0.05 - rest * 0.13, x * 0.1, x * (0.05 + rest * 0.03)); set("shin" + n, k, 0.06 + rest * 0.24); set("foot" + n, k, -0.02 - rest * 0.1, x * 0.1); set("toe" + n, k, 0); } set("hips", k, 0); }   // at ease, with the weight on one leg and then the other
    const mind = ps, off = Math.max(air, fl, hd);
    for (const [n, x] of [["L", 1], ["R", -1]] as const) {
      const front = x === side, right = x < 0, aim = right ? rc : 0;
      if (off > 0.002) { const k = 1 / (air + fl + hd || 1), a = air * k, f = fl * k, h = hd * k;
        set("thigh" + n, off, a * (front ? -1.05 : 0.35) + f * (0.1 + (front ? 0.22 : 0)) - h * (0.5 + Math.sin(t * 5 + x) * 0.3), 0, x * (0.035 + h * 0.2)); set("shin" + n, off, a * (front ? 1.5 : 0.75) + f * (front ? 0.55 : 0.12) + h * (0.8 + Math.sin(t * 5.6 + x * 2) * 0.35)); set("foot" + n, off, a * 0.45 + f * 0.75 + h * 0.4); set("toe" + n, off, 0);
        set("arm" + n, off, -a * 0.25 - f * (right ? 2.85 : -0.25) - h * (1.3 + Math.sin(t * 6 + x) * 0.5), 0, x * (0.13 + a * 0.72 + h * 0.7)); set("fore" + n, off, -a * 0.75 - f * 0.12 - h * 0.5, x * -0.12); set("hand" + n, off, 0, 0, x * 0.06); }
      if (dn > 0.002) { set("thigh" + n, dn, 0, 0, x * 0.26); set("shin" + n, dn, 0.1); set("arm" + n, dn, 0, 0, x * 1.28); set("fore" + n, dn, -0.3); }
      if (crouch > 0.002) { add("thigh" + n, -crouch * 0.95); add("shin" + n, crouch * 1.75); add("foot" + n, -crouch * 0.8); }
      if (go > 0 && swing !== 1) { const o = ID[`arm${n}`] * 4, c = CLIPS.walk.mean; q1.set(c[o], c[o + 1], c[o + 2], c[o + 3]).normalize(); g["arm" + n].quaternion.slerp(q1, (1 - swing) * go * (1 - run) * (1 - off)); }
      add("arm" + n, 0, 0, x * out * (1 - dn) * (1 - aim)); set("arm" + n, aim, -1.5, 0.1, x * 0.05); set("fore" + n, aim, -0.08); set("hand" + n, aim, -0.1, 0, x * 0.06);
      set("arm" + n, mind, -2.25, x * -0.5, x * 0.41); set("fore" + n, mind, -1.85, 0, x * 0.35); set("hand" + n, mind, 0.2); if (g["clav" + n]) add("clav" + n, 0, 0, x * (br * 0.008 + mind * 0.12 + air * 0.08));
      g["curl" + n]?.rotation.set(0, 0, -x * ((0.42 * (1 - mind) + run * 0.75) * (1 - aim * 0.4) * (1 - fl * 0.8)));
    }
    // The trunk leans into what you do, and the head stays level and looks around.
    const fwd = lean * (1 - fl) + crouch * 0.42 + air * 0.1 + slouch * 0.5, look = still * (Math.sin(t * 0.37 + side * 2) * 0.26 + Math.sin(t * 0.83) * 0.08) * (1 - rc) * (1 - ps);
    set("spine", off, 0); set("chest", off, 0); add("spine", fwd * 0.6 + br * 0.005, 0, bank * 0.3); add("chest", fwd * 0.5 + br * 0.012 - ps * 0.12 - fl * 0.12, -rc * 0.12, 0); add("neck", -fwd * 0.5 - fl * 0.5 - ps * 0.12, look * 0.5, 0); add("head", -fwd * 0.5 - fl * 0.55 - ps * 0.16, look * 0.6 + rc * 0.1, bank * 0.5 - bank * 0.3);
    if (p.act) {
      const k = p.act.k, q = p.act.t, e = smooth(0, 0.28, q) * (1 - smooth(2.6, 3.15, q)), mix = (n: string, x: number, y: number, z: number) => { const r = g[n]?.rotation; if (r) r.set(lerp(r.x, x, e), lerp(r.y, y, e), lerp(r.z, z, e)); }, b = Math.sin(q * 9.5), s2 = Math.sin(q * 6.2);
      if (k === "wave") { mix("armR", -0.25, 0, -2.35); mix("foreR", -0.35, 0, -0.45 + b * 0.5); mix("handR", 0, 0, b * 0.25); mix("head", -0.08, 0, 0.1); }
      else if (k === "bow") { const d = smooth(0.1, 0.8, q) * (1 - smooth(1.8, 2.6, q)); mix("spine", d * 0.55, 0, 0); mix("chest", d * 0.45, 0, 0); mix("head", d * 0.35, 0, 0); mix("armR", -0.75 * d, 0, 0.25 * d); mix("foreR", -1.7 * d, 0.4, 0); }
      else if (k === "cheer") { for (const [n, x] of [["L", 1], ["R", -1]] as const) { mix("arm" + n, -2.75 + b * 0.18, 0, x * 0.42); mix("fore" + n, -0.35 - b * 0.3, 0, 0); } mix("head", -0.25, 0, 0); g.hips.position.y += Math.abs(Math.sin(q * 7)) * 0.09 * S * e; }
      else { for (const [n, x] of [["L", 1], ["R", -1]] as const) { mix("arm" + n, -1.1 + x * s2 * 0.9, 0, x * 0.5); mix("fore" + n, -1.35 + x * b * 0.35, 0, 0); mix("thigh" + n, -0.22 - x * s2 * 0.24, 0, x * 0.12); mix("shin" + n, 0.42 + x * s2 * 0.34, 0, 0); } mix("hips", 0, s2 * 0.3, s2 * 0.12); mix("chest", 0.05, -s2 * 0.36, -s2 * 0.1); mix("head", 0.05 + Math.abs(b) * 0.1, s2 * 0.2, 0); g.hips.position.x += s2 * 0.09 * S * e; g.hips.position.y -= (0.05 + Math.abs(s2) * 0.03) * S * e; }
    }
    if (p.sit) { // a fixed seat, and hands that follow the wheel
      const w = clamp(p.steer ?? 0, -1, 1), put = (n: string, x: number, y = 0, z = 0) => g[n]?.rotation.set(x, y, z); g.hips.position.set(0, hipY, 0); put("hips", -0.22); put("spine", 0.04 + br * 0.006); put("chest", 0.08); put("neck", 0.05, w * 0.18); put("head", 0.06, w * 0.22);
      for (const [n, x] of [["L", 1], ["R", -1]] as const) { put("thigh" + n, -1.3, 0, x * 0.1); put("shin" + n, 1.12); put("foot" + n, 0.1); put("toe" + n, 0); put("clav" + n, 0); put("arm" + n, -0.62 - x * w * 0.16, 0, x * 0.16); put("fore" + n, -0.92 + x * w * 0.22, x * -0.3); put("hand" + n, 0.1); put("curl" + n, 0, 0, -x * 1.1); } body.rotation.set(0, 0, 0); body.position.y = 0; return;
    }
    // The lower foot stands on the ground, whatever the legs are doing and however long they are.
    const ground = (1 - off) * (1 - dn); let low = 0; if (ground > 0.01) { low = 1e9; for (const n of ["L", "R"]) { q1.copy(g.hips.quaternion); v0_.copy(g["thigh" + n].position).applyQuaternion(q1); q1.multiply(g["thigh" + n].quaternion); v0_.add(v1_.copy(g["shin" + n].position).applyQuaternion(q1)); q1.multiply(g["shin" + n].quaternion); v0_.add(v1_.copy(g["foot" + n].position).applyQuaternion(q1)); q1.multiply(g["foot" + n].quaternion); low = Math.min(low, v0_.y + v1_.set(0, -sole, -0.05 * leg).applyQuaternion(q1).y, v0_.y + v1_.copy(g["toe" + n].position).applyQuaternion(q1).y - ball); } }
    g.hips.position.set(hip[0] * leg * ground, lerp(hipY, hip[1] * leg - low, ground), hip[2] * leg * ground);
    body.rotation.set(fl * 1.2 - dn * 1.48, 0, -bank * (1 - fl * 0.2), "YXZ"); body.position.y = fl * 0.55 + dn * 0.14;
    tail.forEach((q, i) => { q.rotation.set(i === 0 ? 0.05 + run * 0.35 : -0.04 - i * 0.02 + fl * 0.05, Math.sin(ph * Math.PI * 2 - i * 0.75) * 0.16 * go + Math.sin(t * 1.1 - i * 0.7) * 0.09, 0); });
  };
  const got = here.get(name); if (got) attach(got); const ready = got ? Promise.resolve() : loadBody(name).then(attach);
  ready.catch(() => {});
  return { root, height, ready, pose, stride, land: (hard) => { dropV += clamp(hard, 0, 30) * 0.42; }, free: () => { gone = true; skel?.dispose(); for (const o of worn?.list ?? []) { o.removeFromParent(); o.traverse((x) => { if (!(x as THREE.Sprite).isSprite) (x as THREE.Mesh).geometry?.dispose(); }); } }, shadow: (v) => { cast = v; body.traverse((o) => { o.castShadow = v; }); } };
}
