// What people wear: suits painted over the body, and things that hang on the head and the back.
import * as THREE from "three";
import type { Wear } from "../shop";
import { box, cap, clamp, cone, cyl, damp, glow, glowTexture, Shape, sph } from "./util";

// ——— suits ———
/** Colour, metal, roughness, and which pattern the shader draws over them. */
const SUITS: Record<string, { c: string; c2: string; metal: number; rough: number; n: number }> = {
  suit_dust: { c: "#8a7a52", c2: "#4c4a30", metal: 0, rough: 0.92, n: 1 }, suit_night: { c: "#0c0d11", c2: "#d3f82b", metal: 0.25, rough: 0.42, n: 2 }, suit_racer: { c: "#b8101f", c2: "#f4f2ec", metal: 0.05, rough: 0.38, n: 3 }, suit_white: { c: "#e9ebee", c2: "#ff6a13", metal: 0, rough: 0.62, n: 4 },
  suit_grid: { c: "#05070b", c2: "#3ae8ff", metal: 0.3, rough: 0.35, n: 5 }, suit_chrome: { c: "#eef2f6", c2: "#ffffff", metal: 1, rough: 0.07, n: 0 }, suit_deep: { c: "#0a0826", c2: "#b04aff", metal: 0.35, rough: 0.3, n: 6 }, suit_gold: { c: "#ffb52e", c2: "#ffffff", metal: 1, rough: 0.2, n: 0 },
};
const NECK = new Set(["neck", "head", "handL", "handR", "curlL", "curlR"]), clock = { value: 0 };
/** Every suit on everybody moves by one clock. */
export const suitTime = (t: number) => { clock.value = t; };
export type Frame = { head: { at: THREE.Vector3; w: number; front: number; back: number; top: number; eye: number; /** Where a hat sits: half as wide, front and back. */ hw: number; hf: number; hb: number; hy: number }; chest: { at: THREE.Vector3; back: number; y: number; w: number } };
const frames = new WeakMap<THREE.BufferGeometry, Frame>();
/** Measures a body once: where the suit goes, how big the head is, and where the back is. */
export function measure(g: THREE.BufferGeometry, bones: { name: string; at: THREE.Vector3; parent: number }[], who: string): Frame {
  const got = frames.get(g); if (got) return got; const at = bones.map(() => new THREE.Vector3()); bones.forEach((b, i) => { at[i].copy(b.at); if (b.parent >= 0) at[i].add(at[b.parent]); });
  const P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight, on = new Float32Array(P.count), H: number[][] = [], C: number[][] = [], hi = bones.findIndex((b) => b.name === "head"), ci = bones.findIndex((b) => b.name === "chest");
  for (let i = 0; i < P.count; i++) {
    let s = 0, best = 0, bi = 0; for (let k = 0; k < 4; k++) { const w = W.getComponent(i, k), b = I.getComponent(i, k); if (!NECK.has(bones[b]?.name) && !bones[b]?.name.startsWith("tail")) s += w; if (w > best) { best = w; bi = b; } } on[i] = s;
    if (bi === hi) H.push([P.getX(i), P.getY(i), P.getZ(i)]); else if (bi === ci) C.push([P.getX(i), P.getY(i), P.getZ(i)]);
  }
  g.setAttribute("aSuit", new THREE.BufferAttribute(on, 1)); const q = (l: number[], f: number) => { l.sort((a, b) => a - b); return l[Math.min(l.length - 1, Math.floor(f * l.length))] ?? 0; };
  const f = FIT[who] ?? {}, lo = q(H.map((p) => p[1]), 0.02), top = q(H.filter((p) => Math.abs(p[0]) < 0.05).map((p) => p[1]), 0.985) + (f.top ?? 0), eye = lo + (top - lo) * (f.eye ?? 0.5), band = H.filter((p) => Math.abs(p[1] - eye) < 0.035), w = q((band.length > 8 ? band : H).map((p) => Math.abs(p[0])), 0.97) * (f.w ?? 1);
  const hat = H.filter((p) => p[1] > lo + (top - lo) * 0.73 && p[1] < top - 0.01 && Math.abs(p[0]) < (f.hat ?? 1)), big = f.big ?? 1, hw = q(hat.map((p) => Math.abs(p[0])), 0.97) * big, z1 = q(hat.map((p) => p[2]), 0.97), z0 = q(hat.map((p) => p[2]), f.crest ?? 0.03), more = ((z1 - z0) * (big - 1)) / 2, hf = z1 + more, hb = z0 - more;
  const mid = C.filter((p) => Math.abs(p[0]) < 0.1), arm = bones.findIndex((b) => b.name === "armL"), y = (arm >= 0 ? at[arm].y : q(C.map((p) => p[1]), 0.9)) - 0.15 * (top / 1.85);
  const r: Frame = { head: { at: at[hi], w, front: q(band.filter((p) => Math.abs(p[0]) < w * 0.75).map((p) => p[2]), 0.96) + (f.front ?? 0), back: q(band.map((p) => p[2]), 0.03), top, eye, hw, hf, hb, hy: lo + (top - lo) * 0.76 }, chest: { at: at[ci], back: q(mid.map((p) => p[2]), 0.04), y, w: q(C.map((p) => Math.abs(p[0])), 0.9) } };
  frames.set(g, r); return r;
}
/** Heads are not all alike. */
const FIT: Record<string, { top?: number; eye?: number; w?: number; front?: number; /** Only this wide counts as head. */ hat?: number; /** How much of the back is a crest. */ crest?: number; /** Round skulls ask for a bigger hat. */ big?: number }> = { grey: { eye: 0.4, big: 1.13 }, mantis: { eye: 0.72, w: 1.25 }, reptilian: { eye: 0.58 }, blue_avian: { eye: 0.56 } };

const cloth = new Map<string, THREE.MeshStandardMaterial>();
export function suitOf(k: string | undefined, name: string, base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const s = k ? SUITS[k] : undefined; if (!s) return base; const id = `${name}/${k}`, got = cloth.get(id); if (got) return got; const m = base.clone();
  m.onBeforeCompile = (h) => {
    Object.assign(h.uniforms, { sA: { value: new THREE.Color(s.c) }, sB: { value: new THREE.Color(s.c2) }, sT: clock });
    h.vertexShader = "attribute float aSuit; varying float vSuit; varying vec3 vBind;\n" + h.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vSuit=aSuit; vBind=position;");
    h.fragmentShader = `uniform vec3 sA,sB; uniform float sT; varying float vSuit; varying vec3 vBind; float suitOn; vec3 suitGlow;
float sh(vec3 p){ return fract(sin(dot(p,vec3(12.98,78.23,37.7)))*43758.5); }
float sn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(sh(i),sh(i+vec3(1,0,0)),f.x),mix(sh(i+vec3(0,1,0)),sh(i+vec3(1,1,0)),f.x),f.y),mix(mix(sh(i+vec3(0,0,1)),sh(i+vec3(1,0,1)),f.x),mix(sh(i+vec3(0,1,1)),sh(i+1.),f.x),f.y),f.z); }
vec3 suit(vec3 p){ vec3 c=sA; suitGlow=vec3(0.); float ax=abs(p.x);
${[
      "",
      "float a=sn(p*vec3(11.,9.,11.)),b=sn(p*vec3(17.,13.,17.)+9.); c=mix(c,sB,smoothstep(.5,.54,a)); c=mix(c,vec3(.13,.1,.06),smoothstep(.62,.66,b));",
      "float l=smoothstep(.02,.009,abs(p.z+.012))*step(.06,ax); suitGlow=sB*l*.9; c=mix(c,sB,l); c+=.012*step(.5,fract((p.y+p.z)*90.))*vec3(1.);",
      "float l=smoothstep(.062,.056,ax)*step(0.,p.z+9.); float e=smoothstep(.004,.0,abs(ax-.075)-.004); c=mix(c,sB,max(l,e)); float arm=smoothstep(.3,.31,ax); c=mix(c,sB,arm*smoothstep(.02,.016,abs(fract(ax*5.)-.5)*.2)); c=mix(c,vec3(.03),step(p.y,.16));",
      "float b=smoothstep(.016,.012,abs(p.y-.58))+smoothstep(.016,.012,abs(p.y-1.02))+smoothstep(.014,.01,abs(ax-.44)); c=mix(c,sB,clamp(b,0.,1.)); c*=.86+.14*smoothstep(-.4,.4,sin(p.y*130.)); float pk=smoothstep(.1,.094,ax)*smoothstep(.06,.054,abs(p.y-1.3))*step(0.,p.z); c=mix(c,vec3(.34,.37,.42),pk); c=mix(c,vec3(.45,.48,.53),smoothstep(.004,.0,abs(ax-.012))*step(p.y,1.24)*step(1.04,p.y)*step(0.,p.z)); c=mix(c,vec3(.09,.1,.12),step(p.y,.14));",
      "vec3 q=abs(fract(p*8.5)-.5); float g=smoothstep(.465,.492,max(q.x*step(.02,ax),q.y)); float w=.35+.65*pow(.5+.5*sin(p.y*7.-sT*3.2),4.); suitGlow=sB*g*w*1.5; c=mix(c,sB*.5,g);",
      "float n=sn(p*4.+vec3(0.,sT*.05,0.))*.6+sn(p*9.)*.4; c=mix(c,sB*.55,smoothstep(.45,.8,n)); c=mix(c,vec3(.02,.35,.6),smoothstep(.55,.85,sn(p*5.+20.))*.7); suitGlow=c*.35; vec3 k=floor(p*62.); float s=step(.988,sh(k)); s*=smoothstep(.5,.1,length(fract(p*62.)-.5)); suitGlow+=vec3(1.)*s*(.6+.6*sin(sT*2.+sh(k+3.)*40.));",
    ][s.n]}
 return c; }
` + h.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n suitOn=smoothstep(.35,.75,vSuit); { vec3 bc=diffuseColor.rgb; float lu=dot(bc,vec3(.3,.59,.11)); float det=clamp(.72+lu*1.1,.7,1.18); diffuseColor.rgb=mix(bc,suit(vBind)*mix(det,1.,.35),suitOn); }")
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,${s.rough.toFixed(2)}+(roughnessFactor-.5)*.12,suitOn);`).replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,${s.metal.toFixed(2)},suitOn);`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance=mix(totalEmissiveRadiance,suitGlow,suitOn);");
  };
  m.customProgramCacheKey = () => `suit${k}`; if (s.metal > 0.9) m.envMapIntensity = 1.35; cloth.set(id, m); return m;
}

// ——— things on the head and the back ———
const mat = (o: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...o }); m.userData.keep = true; return m; };
let mats: { cloth: THREE.Material; gold: THREE.Material; dark: THREE.Material; metal: THREE.Material; light: THREE.Material } | null = null;
const M = () => (mats ??= { cloth: mat({ roughness: 0.86 }), gold: mat({ roughness: 0.18, metalness: 1, envMapIntensity: 1.3 }), dark: mat({ roughness: 0.06, metalness: 0.6, envMapIntensity: 1.6 }), metal: mat({ roughness: 0.3, metalness: 0.85 }), light: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) });
type Tick = (dt: number, t: number, s: { speed: number; air: boolean; fly: boolean }) => void;
export type Worn = { tick: Tick; list: THREE.Object3D[] };
const own = (o: THREE.Object3D) => { o.traverse((x) => { x.userData.shared = true; x.castShadow = (x as THREE.Mesh).isMesh && (x as THREE.Mesh).material !== mats?.light; }); return o; };

function onHead(k: string, f: Frame["head"]): { o: THREE.Object3D; tick?: Tick } | null {
  const m = M(), g = new THREE.Group(), w = f.w, d = (f.front - f.back) / 2, zc = (f.front + f.back) / 2, y = (v: number) => v - f.at.y, z = (v: number) => v - f.at.z, top = y(f.top), eye = y(f.eye), Z = z(zc), W = f.hw, D = (f.hf - f.hb) / 2, ZH = z((f.hf + f.hb) / 2), hy = y(f.hy), up = top - hy, add = (s: Shape, q: THREE.Material) => { const n = s.mesh(q); g.add(n); return n; };
  if (k === "head_cap") { const s = new Shape().add(new THREE.SphereGeometry(1, 32, 16, 0, 6.3, 0, 1.62), "#101216", [0, hy, ZH], [W * 1.07, up + W * 0.12, D * 1.07]).add(sph(0.075, 10, 8), "#d3f82b", [0, top + W * 0.12, ZH], [W, W * 0.6, W]); s.add(new THREE.CylinderGeometry(1, 1, 0.045, 40, 1, false, -1, 2), "#d3f82b", [0, hy, ZH + D * 0.52], [W * 0.98, W * 0.7, D * 1.12], [0.2, 0, 0]); add(s, m.cloth); }
  else if (k === "head_cowboy") { const r = (p: [number, number][]) => new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), 40), brim = r([[0.9, 0], [1.5, -0.05], [2.05, 0.1], [2.06, 0.14], [1.5, 0.0], [0.9, 0.06]]), P = brim.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) + (Math.abs(P.getX(i)) / 2) ** 2.4 * 0.62); brim.computeVertexNormals(); add(new Shape().add(brim, "#7a4a26", [0, hy + W * 0.02, ZH], [W * 0.98, W * 0.8, D * 0.98]).add(r([[1.04, 0], [1.0, 0.5], [0.86, 0.9], [0.62, 1], [0.3, 0.9], [0.01, 0.86]]), "#7a4a26", [0, hy, ZH], [W, up + W * 0.42, D]).add(r([[1.06, 0.04], [1.045, 0.22], [1.0, 0.22]]), "#2a1810", [0, hy, ZH], [W, W * 0.86, D]), m.cloth); }
  else if (k === "head_shades") { const s = new Shape(), e = w * 0.62; for (const x of [-1, 1]) s.add(cap(0.5, 0.32, 14), "#07080b", [x * w * 0.5, eye, z(f.front) + 0.008], [e * 0.8, e * 1.05, 0.028], [0, x * 0.22, x * (Math.PI / 2 - 0.1)]).add(box(0.012, 0.014, d * 1.2), "#d3f82b", [x * w * 0.98, eye + e * 0.1, z(f.front) - d * 0.6]); s.add(box(w * 0.4, 0.014, 0.012), "#d3f82b", [0, eye + e * 0.12, z(f.front) + 0.014]); add(s, m.dark); }
  else if (k === "head_visor") { const v = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true, -1.45, 2.9), n = new THREE.Mesh(v, new THREE.MeshPhysicalMaterial({ color: "#0a0f12", roughness: 0.05, metalness: 0.5, side: THREE.DoubleSide, emissive: "#d3f82b", emissiveIntensity: 0.03 })); n.scale.set(w * 1.1, w * 0.5, d * 1.12 + 0.012); n.position.set(0, eye, Z); g.add(n); const l = new THREE.TorusGeometry(1, 0.03, 8, 48, 2.9); add(new Shape().add(l, "#d3f82b", [0, eye, Z], [w * 1.12, d * 1.14 + 0.012, w * 0.42], [Math.PI / 2, 0, Math.PI / 2 - 1.45]), m.light).rotation.set(0, 0, 0); }
  else if (k === "head_phones") { add(new Shape().add(new THREE.TorusGeometry(1, 0.06, 10, 40, Math.PI), "#15161a", [0, eye, Z], [w * 1.12, top - eye + w * 0.05, w]).add(cyl(0.38, 0.42, 0.3, 28), "#20104a", [w * 1.12, eye, Z], w, [0, 0, Math.PI / 2]).add(cyl(0.42, 0.38, 0.3, 28), "#20104a", [-w * 1.12, eye, Z], w, [0, 0, Math.PI / 2]), m.metal); add(new Shape().add(new THREE.TorusGeometry(0.28, 0.035, 8, 32), "#ff8ae8", [w * 1.28, eye, Z], w, [0, Math.PI / 2, 0]).add(new THREE.TorusGeometry(0.28, 0.035, 8, 32), "#ff8ae8", [-w * 1.28, eye, Z], w, [0, Math.PI / 2, 0]), m.light); }
  else if (k === "head_antenna") { const a = [-1, 1].map((x) => { const q = new THREE.Group(); q.position.set(x * w * 0.42, top - w * 0.12, Z); q.rotation.z = -x * 0.28; q.add(new Shape().add(cyl(0.007, 0.011, w * 1.5, 8), "#2a2c31", [0, w * 0.75, 0]).mesh(m.metal), new Shape().add(sph(0.12, 16, 12), "#d3f82b", [0, w * 1.55, 0], w).mesh(m.light)); g.add(q); return q; }); return { o: own(g), tick: (_, t, s) => a.forEach((q, i) => { q.rotation.x = Math.sin(t * (3 + s.speed * 1.4) + i) * (0.05 + Math.min(0.2, s.speed * 0.03)); }) }; }
  else if (k === "head_halo") { const h = new THREE.Group(); h.position.set(0, top + w * 0.62, Z - d * 0.1); h.add(new Shape().add(new THREE.TorusGeometry(w * 0.95, w * 0.07, 12, 64), "#fff0a8", [0, 0, 0], 1, [Math.PI / 2, 0, 0]).mesh(m.light)); const q = glow("#ffd76a", w * 4.2, 0.28); h.add(q); g.add(h); return { o: own(g), tick: (_, t) => { h.position.y = top + w * (0.62 + Math.sin(t * 1.7) * 0.05); h.rotation.set(0.1 + Math.sin(t * 0.9) * 0.05, 0, Math.sin(t * 1.2) * 0.05); } }; }
  else if (k === "head_crown") { const s = new Shape(), r = 0.86, Y = top - W * 0.2; s.add(new THREE.CylinderGeometry(r, r * 0.94, 0.34, 40, 1, true), "#ffc23a", [0, Y + W * 0.1, ZH], [W, W, D]).add(new THREE.CylinderGeometry(r * 0.95, r * 0.9, 0.34, 40, 1, true).scale(-1, 1, 1), "#c98a14", [0, Y + W * 0.1, ZH], [W, W, D]).add(new THREE.TorusGeometry(r, 0.05, 8, 48), "#ffd76a", [0, Y - W * 0.06, ZH], [W, D, W], [Math.PI / 2, 0, 0]); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, tall = i % 3 ? 0.42 : 0.66; s.add(cone(0.15, tall, 5), "#ffc23a", [Math.sin(a) * r * W, Y + W * (0.26 + tall / 2), ZH + Math.cos(a) * r * D], W).add(sph(0.06, 10, 8), "#fff0c0", [Math.sin(a) * r * W, Y + W * (0.3 + tall), ZH + Math.cos(a) * r * D], W); } add(s, m.gold); const j = new Shape(); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; j.add(sph(0.07, 10, 8), i % 3 ? "#3ae8ff" : "#d3f82b", [Math.sin(a) * r * W * 1.02, Y + W * 0.1, ZH + Math.cos(a) * r * D * 1.02], W); } add(j, m.light); }
  else return null; return { o: own(g) };
}

function onBack(k: string, f: Frame["chest"], S: number): { o: THREE.Object3D; tick?: Tick } | null {
  const m = M(), g = new THREE.Group(); g.position.set(0, f.y - f.at.y, f.back - f.at.z + 0.025);
  if (k === "back_pack") { const r = (x: number, y: number, z: number) => cap(0.5, 0.35, 16).scale(x, y / 1.35, z); g.add(own(new Shape().add(r(0.34, 0.46, 0.2), "#4c5a34", [0, -0.1, -0.09], S).add(r(0.26, 0.2, 0.12), "#3a4628", [0, -0.2, -0.19], S).add(cap(0.06, 0.3, 14), "#b08a4a", [0, 0.17, -0.1], S, [0, 0, Math.PI / 2]).add(box(0.03, 0.34, 0.012), "#1c1e18", [0.09, -0.08, -0.195], S).add(box(0.03, 0.34, 0.012), "#1c1e18", [-0.09, -0.08, -0.195], S).mesh(m.cloth))); return { o: g }; }
  if (k === "back_jet") { const s = new Shape(), fire: THREE.Sprite[] = []; for (const x of [-1, 1]) { s.add(cap(0.075, 0.3, 20), "#c9ced6", [x * 0.105, -0.06, -0.09], S).add(cyl(0.05, 0.075, 0.1, 20), "#2a2c31", [x * 0.105, -0.3, -0.09], S).add(cone(0.05, 0.1, 16), "#d3f82b", [x * 0.105, 0.2, -0.09], S); const q = glow("#6ad8ff", 0.5 * S, 0); q.position.set(x * 0.105 * S, -0.42 * S, -0.09 * S); g.add(q); fire.push(q); } s.add(box(0.2, 0.16, 0.06), "#1c1e22", [0, -0.02, -0.05], S); g.add(s.mesh(m.metal)); let p = 0; return { o: own(g), tick: (dt, t, u) => { p = damp(p, u.air || u.fly ? 1 : u.speed > 5 ? 0.3 : 0, 9, dt); fire.forEach((q, i) => { q.material.opacity = p * 0.95; q.scale.set(0.34 * S, (0.5 + p * 0.6 + Math.sin(t * 47 + i) * 0.08) * S, 1); }); } }; }
  if (k === "back_cape") {
    const c = new THREE.PlaneGeometry(1, 1, 14, 18); c.translate(0, -0.5, 0); const u = { uT: { value: 0 }, uV: { value: 0 } }, q = new THREE.MeshStandardMaterial({ color: "#5a0f1e", roughness: 0.7, side: THREE.DoubleSide });
    q.onBeforeCompile = (h) => { Object.assign(h.uniforms, u); h.vertexShader = "uniform float uT,uV;\n" + h.vertexShader.replace("#include <begin_vertex>", "vec3 transformed=position; float k=-position.y; transformed.x*=.8+k*.62; transformed.z+=.02+cos(position.x*3.1)*-.05-k*.04-k*k*uV*.8+sin(k*5.-uT*(3.+uV*7.)+position.x*3.)*(.018+uV*.05)*k; transformed.z-=abs(sin(position.x*16.))*.022*k; transformed.y*=1.-uV*.24;"); };
    const n = new THREE.Mesh(c, q); n.scale.set(f.w * 2.3, 1.14 * S, 1.0 * S); n.position.set(0, 0.17 * S, -0.03); g.add(n, new Shape().add(cap(0.024, f.w * 1.85, 12), "#ffc23a", [0, 0.18 * S, -0.03], 1, [0, 0, Math.PI / 2]).mesh(m.gold)); own(g); n.userData.shared = false; let v = 0; return { o: g, tick: (dt, t, s) => { v = damp(v, clamp(s.speed / 11, 0, 1) * 0.85 + (s.air ? 0.2 : 0), 5, dt); u.uT.value = t; u.uV.value = v; } };
  }
  if (k === "back_wings") {
    const w = [-1, 1].map((x) => { const p = new THREE.Group(); p.position.set(x * 0.05 * S, 0.06 * S, -0.04 * S); const l: THREE.Group[] = []; for (let i = 0; i < 8; i++) { const h = new THREE.Group(), len = (1.05 - Math.abs(i - 2.4) * 0.1) * S, q = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.17 * S).translate(x * len * 0.5, 0, 0), feather()); h.add(q); h.position.z = -i * 0.004; p.add(h); l.push(h); } g.add(p); return { x, p, l }; }); let o = 0.3;
    own(g); for (const q of w) for (const h of q.l) h.children[0].userData.shared = false; return { o: g, tick: (dt, t, s) => { o = damp(o, s.air || s.fly ? 1 : s.speed > 5 ? 0.5 : 0.3, 6, dt); const flap = s.air || s.fly ? Math.sin(t * 7) * 0.28 : Math.sin(t * 1.6) * 0.04; for (const q of w) { q.p.rotation.set(0, q.x * (0.75 - o * 0.5 + flap), 0); q.l.forEach((h, i) => { h.rotation.z = q.x * (1.18 - o * 0.42 - i * (0.13 + o * 0.17)); }); } } };
  }
  return null;
}
let fm: THREE.MeshBasicMaterial | null = null;
function feather() {
  if (fm) return fm; const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d")!, g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.5, "rgba(160,230,255,.75)"); g.addColorStop(1, "rgba(120,120,255,0)"); x.fillStyle = g; x.beginPath(); x.moveTo(0, 32); x.bezierCurveTo(60, -6, 190, 4, 256, 32); x.bezierCurveTo(190, 54, 60, 62, 0, 32); x.fill(); x.fillStyle = "rgba(255,255,255,.9)"; x.fillRect(0, 31, 200, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; fm = new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); return fm;
}

/** Hangs everything somebody wears on their bones. */
export function dressUp(w: Wear, f: Frame, S: number, bones: Record<string, THREE.Bone>): Worn {
  const list: THREE.Object3D[] = [], ticks: Tick[] = [];
  for (const [q, bone] of [[w.head ? onHead(w.head, f.head) : null, "head"], [w.back ? onBack(w.back, f.chest, S) : null, "chest"]] as const) if (q && bones[bone]) { bones[bone].add(q.o); list.push(q.o); if (q.tick) ticks.push(q.tick); }
  return { list, tick: (dt, t, s) => { for (const k of ticks) k(dt, t, s); } };
}

// ——— cars and ships ———
/** Light on the road under a car. */
export function underglow(color: string, wide: number, long: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wide * 2.7, long * 1.7), new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); (m.material as THREE.MeshBasicMaterial).color.multiplyScalar(2.2); m.rotation.x = -Math.PI / 2; m.position.y = 0.07; return m;
}
const AURORA = "vec3 au_n=normalize(vNormal), au_v=normalize(vViewPosition); float au=dot(au_n,au_v)*1.5+au_n.y*.55+au_n.x*.35; vec3 aurora=.5+.5*cos(6.283*(au+vec3(.0,.33,.62)));";
export type Finish = "finish_matte" | "finish_chrome" | "finish_aurora" | "finish_gold";
/** How a finish changes car paint: the colour it asks for, its metal and its roughness. */
export const FINISH: Record<Finish, { color: string | null; metal: number; rough: number | null; coat: number; pre: string; tint: string }> = {
  finish_matte: { color: null, metal: 0.1, rough: 0.78, coat: 0, pre: "", tint: "uPaint" }, finish_chrome: { color: "#f2f5f8", metal: 1, rough: 0.04, coat: 1, pre: "", tint: "uPaint" }, finish_gold: { color: "#ffb52e", metal: 1, rough: 0.16, coat: 1, pre: "", tint: "uPaint" }, finish_aurora: { color: null, metal: 0.85, rough: 0.16, coat: 1, pre: AURORA, tint: "aurora" },
};
export const finishOf = (k: string | undefined | null) => (k && Object.hasOwn(FINISH, k) ? FINISH[k as Finish] : null);
const hulls = new Map<string, THREE.MeshPhysicalMaterial>();
/** One material for the whole hull of a ship. */
export function hullOf(k: string, color: string) {
  const f = finishOf(k)!, id = k + (f.color ?? color), got = hulls.get(id); if (got) return got; const m = new THREE.MeshPhysicalMaterial({ color: k === "finish_matte" ? new THREE.Color(color).multiplyScalar(0.35) : (f.color ?? "#ffffff"), metalness: f.metal, roughness: f.rough ?? 0.3, clearcoat: f.coat, clearcoatRoughness: 0.03, envMapIntensity: 1.35, side: THREE.DoubleSide });
  if (f.pre) { m.onBeforeCompile = (h) => { h.fragmentShader = h.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n ${f.pre} diffuseColor.rgb=aurora;`); }; m.customProgramCacheKey = () => k; } hulls.set(id, m); return m;
}
