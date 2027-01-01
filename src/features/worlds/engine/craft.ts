// Things that move: cars, ships, the Federation's helicopters and patrol ships, and cows.
import * as THREE from "three";
import { canvasTex } from "./signs";
import type { ShipKind } from "../data";
import { CASE_KEYS, type CaseKey } from "../cases";
import { caseShip } from "./caseships";
import { finishOf, hullOf, underglow } from "./style";
import { loadModel, Shape, box, cap, clamp, cone, cyl, glow, lerp, sph, type Mats } from "./util";

import type { CarLook } from "../garage";
import { WINGED, editionOf, type OwnCar } from "../estate";
export type { CarLook };
export type Mirror = { value: THREE.CubeTexture | null };
export type CarMesh = { root: THREE.Group; body: THREE.Group; wheels: THREE.Object3D[]; siren?: THREE.Object3D[]; len: number; wide: number; top: number; r: number; /** Weight: leans on its springs. Called every frame while it is near. */ feel: (dt: number, go: number, yaw: number) => void; /** Fewer triangles far away. */ far: (metres: number) => void; brake: (on: boolean) => void; /** Whether somebody sits at the wheel. */ driven: (on: boolean, lights?: boolean) => void; /** Where the one at the wheel sits. */ seat: THREE.Vector3 | null; /** Its paint mirrors this picture of what is around it. */ mirror: (sky: Mirror | null) => void };

/** How much longer each half of a limousine is. */
const LONG = 1.2;
const SIZE: Record<CarLook, { file: string; w: number; len: number; axle: number; r: number; top: number; wheel: string }> = {
  tank: { file: "", w: 3.5, len: 6.7, axle: 1.4, r: 0.3, top: 2.6, wheel: "off" },
  one: { file: "one", w: 1.97, len: 4.96, axle: 1.48, r: 0.365, top: 1.42, wheel: "aero" }, hyper: { file: "hyper", w: 2.04, len: 4.62, axle: 1.38, r: 0.365, top: 1.14, wheel: "sport" }, mini: { file: "mini", w: 1.76, len: 3.74, axle: 1.22, r: 0.335, top: 1.52, wheel: "aero" },
  sedan: { file: "sedan", w: 1.86, len: 4.78, axle: 1.41, r: 0.345, top: 1.45, wheel: "five" }, coupe: { file: "coupe", w: 1.94, len: 4.56, axle: 1.34, r: 0.355, top: 1.28, wheel: "sport" },
  taxi: { file: "sedan", w: 1.86, len: 4.78, axle: 1.41, r: 0.345, top: 1.45, wheel: "five" }, limo: { file: "sedan", w: 1.86, len: 4.78 + LONG * 2, axle: 1.41 + LONG, r: 0.345, top: 1.45, wheel: "five" }, suv: { file: "suv", w: 2.02, len: 5.1, axle: 1.52, r: 0.42, top: 1.86, wheel: "off" }, bus: { file: "", w: 2.6, len: 11, axle: 3.3, r: 0.52, top: 4.2, wheel: "five" },
  pursuit: { file: "hyper", w: 2.04, len: 4.62, axle: 1.38, r: 0.365, top: 1.14, wheel: "sport" },
  pickup: { file: "pickup", w: 1.98, len: 5.35, axle: 1.66, r: 0.42, top: 1.84, wheel: "off" }, agent: { file: "suv", w: 2.02, len: 5.1, axle: 1.52, r: 0.42, top: 1.86, wheel: "off" }, rover: { file: "", w: 2.1, len: 4.4, axle: 1.45, r: 0.58, top: 2, wheel: "off" },
};
type Geo = THREE.BufferGeometry;
type Word = { text: string; at: [number, number, number]; lean: number; high: number; color: string; back: boolean };
type Body = { body: Geo; trim: Geo; glass: Geo; mid: Geo; far: Geo; driver: Geo; info: { words: Word[]; lamp: number[]; tail: number[]; seat: number[]; wheel: [number, number, number] }; maps: { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture; emissiveMap: THREE.Texture } };
const bodies = new Map<string, Body>(), waiting = new Map<string, Promise<Body>>(), paints = new Map<string, THREE.MeshPhysicalMaterial>();
let wheelSet: Record<string, Geo> | null = null, wheelWait: Promise<void> | null = null;
const loadWheels = () => (wheelWait ??= loadModel("wheels").then((g) => { const q: Record<string, Geo> = {}; g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) q[o.name] = (o as THREE.Mesh).geometry; }); wheelSet = q; }).catch((e) => { wheelWait = null; throw e; }));
/** The sculpted bodies (scripts/worlds/cars.py) are loaded once and shared by every car. */
export function loadCar(look: CarLook): Promise<Body | null> {
  const f = SIZE[look].file; if (!f) return loadWheels().then(() => null); const key = look === "limo" ? "limo" : f, got = waiting.get(key); if (got) return got;
  const p = Promise.all([look === "limo" ? loadCar("sedan") : loadModel(f), loadWheels()]).then(([g]) => {
    let b: Body; if (!g) throw new Error(`No car in ${f}`);
    if ("scene" in g) { const q: Record<string, THREE.Mesh> = {}; g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) q[o.name] = o as THREE.Mesh; }); const m = q.body.material as THREE.MeshStandardMaterial; for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 16; b = { body: q.body.geometry, trim: q.trim.geometry, glass: q.glass.geometry, mid: q.mid.geometry, far: q.far.geometry, driver: q.driver.geometry, info: g.scene.userData as Body["info"], maps: { map: m.map!, normalMap: m.normalMap!, roughnessMap: m.roughnessMap!, emissiveMap: m.emissiveMap! } }; }
    else { // the long car: the same one, pulled apart in the middle
      const pull = (v: number) => v + LONG * clamp(v / 0.5, -1, 1), long = (q: Geo) => { const c = q.clone(), at = c.attributes.position as THREE.BufferAttribute; for (let i = 0; i < at.count; i++) at.setZ(i, pull(at.getZ(i))); c.computeBoundingSphere(); c.computeBoundingBox(); return c; }, move = (v: number[]) => [v[0], v[1], pull(v[2])], i = g.info;
      b = { ...g, body: long(g.body), trim: long(g.trim), glass: long(g.glass), mid: long(g.mid), far: long(g.far), info: { ...i, lamp: move(i.lamp), tail: move(i.tail), wheel: [i.wheel[0], i.wheel[1] + LONG, i.wheel[2]], words: i.words.map((w) => ({ ...w, at: move(w.at) as Word["at"] })) } };
    }
    bodies.set(key, b); return b;
  }); waiting.set(key, p); p.catch(() => waiting.delete(key)); return p;
}
/** The wheel houses are cut out of the body exactly, whatever the triangles do. */
const HOUSE = "if(length(vec2(vAt.y-uHouse.x,abs(vAt.z)-uHouse.y))<uHouse.x+.05&&abs(vAt.x)>uHouse.z*.5-.36) discard;";
const placed = (s: { vertexShader: string }) => { s.vertexShader = "varying vec3 vAt;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vAt=position;"); };
/** Car paint: the red channel of the roughness picture says where the colour goes, and a clear coat lies over it. Near by, windows and lamps are cut out of it. */
function paintOf(look: CarLook, color: string, b: Body, finish?: string, open = false, sky: Mirror | null = null, edition?: string) {
  const law = look === "agent" || look === "pursuit", low = look === "pursuit";
  const ed = editionOf(edition), fin = finishOf(finish), k = `${look}${color}${fin ? finish : ""}${open}${edition ?? ""}`, got = sky ? undefined : paints.get(k); if (got) return got; const c = new THREE.Color(fin?.color ?? color);
  const m = new THREE.MeshPhysicalMaterial({ ...b.maps, roughness: 1, metalness: 1, metalnessMap: b.maps.roughnessMap, emissive: "#ffffff", emissiveIntensity: 1.5, vertexColors: true, clearcoat: fin?.coat ?? 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uPaint = { value: c }; s.uniforms.uHouse = { value: new THREE.Vector3(...b.info.wheel) }; if (sky) s.uniforms.uSky = sky; if (law) s.uniforms.uMark = { value: livery() }; if (ed) s.uniforms.uTwo = { value: new THREE.Color(ed.second) }; placed(s);
    s.fragmentShader = `uniform vec3 uPaint,uHouse; varying vec3 vAt; ${sky ? "uniform samplerCube uSky;" : ""} ${law ? "uniform sampler2D uMark;" : ""} ${ed ? "uniform vec3 uTwo;" : ""}\n` + s.fragmentShader.replace("#include <map_fragment>", `${fin?.pre ?? ""} vec4 mt=texture2D(map,vMapUv); ${open ? "if(vColor.a>.5){ if(mt.a<.5) discard;" : "{"} ${HOUSE} } float coat=texture2D(roughnessMap,vRoughnessMapUv).r; vec3 pc=uPaint; ${ed ? ART[ed.art] : ""} diffuseColor.rgb*=mt.rgb+${fin?.tint ?? "pc"}*coat; ${law ? (low ? LOW : MARKS) : ""}`).replace("#include <metalnessmap_fragment>", `float metalnessFactor=mix(texture2D(metalnessMap,vMetalnessMapUv).b,${(fin?.metal ?? 0.42).toFixed(2)},coat);`);
    if (fin?.rough != null) s.fragmentShader = s.fragmentShader.replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,${fin.rough.toFixed(2)},coat);`);
    s.fragmentShader = s.fragmentShader.replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n material.clearcoat*=mix(.2,1.,coat)*smoothstep(.1,.8,vColor.r);\n#endif");
    if (sky) s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_maps>", `#include <lights_fragment_maps>\n#ifdef USE_CLEARCOAT\n ${LIVE}\n#endif`);
  }; m.customProgramCacheKey = () => `paint${fin ? finish : ""}${open}${!!sky}${law}${low}${ed?.art ?? 0}`;
  if (!sky) paints.set(k, m); return m;
}
/** The Federation's colours on a car: words and stripes along both sides, and the emblem on the bonnet and the roof. */
const MARKS = "{ vec3 fn=normalize(cross(dFdx(vAt),dFdy(vAt))); vec4 q=vec4(0.); float side=smoothstep(.45,.7,abs(fn.x)); vec2 a=vec2(.5-sign(vAt.x)*(vAt.z+.05)/5.1,(vAt.y-.42)/1.02); if(a.y>0.&&a.y<1.) q=texture2D(uMark,vec2(a.x,.5+a.y*.5))*side; float up=smoothstep(.6,.85,abs(fn.y)); vec2 h=(vec2(vAt.x,vAt.z)-vec2(0.,1.62))/vec2(.92,.92)+.5, f=(vec2(vAt.x,vAt.z)-vec2(0.,-.75))/vec2(1.1,1.1)+.5; if(vAt.y>.7&&h.x>0.&&h.x<1.&&h.y>0.&&h.y<1.) q=texture2D(uMark,vec2(.5-h.x*.5,h.y*.5))*up; if(vAt.y>1.4&&f.x>0.&&f.x<1.&&f.y>0.&&f.y<1.) q=texture2D(uMark,vec2(.5-f.x*.5,f.y*.5))*up; diffuseColor.rgb=mix(diffuseColor.rgb,q.rgb/max(q.a,.001),q.a*coat); }";
/** The same on the low car. */
const LOW = "{ vec3 fn=normalize(cross(dFdx(vAt),dFdy(vAt))); vec4 q=vec4(0.); float side=smoothstep(.45,.7,abs(fn.x)); vec2 a=vec2(.5-sign(vAt.x)*(vAt.z-.25)/2.36,(vAt.y-.26)/.62); if(a.y>0.&&a.y<1.) q=texture2D(uMark,vec2(a.x,.5+a.y*.5))*side; float up=smoothstep(.6,.85,abs(fn.y)); vec2 h=(vec2(vAt.x,vAt.z)-vec2(0.,1.5))/vec2(.8,.8)+.5, f=(vec2(vAt.x,vAt.z)-vec2(0.,-.2))/vec2(.7,.7)+.5; if(vAt.y>.5&&h.x>0.&&h.x<1.&&h.y>0.&&h.y<1.) q=texture2D(uMark,vec2(.5-h.x*.5,h.y*.5))*up; if(vAt.y>1.02&&f.x>0.&&f.x<1.&&f.y>0.&&f.y<1.) q=texture2D(uMark,vec2(.5-f.x*.5,f.y*.5))*up; diffuseColor.rgb=mix(diffuseColor.rgb,q.rgb/max(q.a,.001),q.a*coat); }";
/** What is painted over a limited edition: stripes, two colours, a V of lights, beams, facets or waves. */
const ART: Record<number, string> = {
  1: "{ float a=abs(vAt.x-.3); pc=mix(pc,uTwo,smoothstep(.17,.16,a)*step(.5,vAt.y)); pc=mix(pc,uTwo,smoothstep(.03,.022,abs(vAt.x-.06))*step(.5,vAt.y)); }",
  2: "{ float e=.62+.06*sin(vAt.z*1.1); pc=mix(pc,uTwo,smoothstep(e+.006,e-.006,vAt.y)); }",
  3: "{ float d=abs(abs(vAt.x)*1.55-(1.95-vAt.z)*.62); float up=step(.55,vAt.y); pc=mix(pc,uTwo,smoothstep(.055,.035,d)*up*step(vAt.z,2.05)); float s=abs(fract(vAt.z*1.7+abs(vAt.x))-.5); pc=mix(pc,vec3(1.,.93,.75),smoothstep(.12,.06,s)*smoothstep(.055,.04,d)*up); }",
  4: "{ float u=vAt.z*.55+vAt.y*1.5; float a=abs(fract(u+.2)-.5); float w=.05+.05*fract(floor(u+.2)*.37); pc=mix(pc,uTwo,smoothstep(w,w-.012,a)*smoothstep(-2.3,1.4,vAt.z)*.85); }",
  5: "{ vec3 q=vAt*vec3(2.6,3.4,2.1); q.x=abs(q.x); vec2 g=vec2(q.z+q.y*.5+q.x*.5,q.z-q.y*.5-q.x*.5); vec2 c=floor(g); float h=fract(sin(dot(c,vec2(12.98,78.23)))*437.5); float h2=fract(h*17.3); pc=mix(pc,uTwo,step(.62,h)*.9); pc*=.82+.36*h2; }",
  6: "{ float w=sin(vAt.z*2.1+sin(vAt.x*2.4)*.7)*.13+.66; float k=(vAt.y-w)*7.; pc=mix(uTwo,pc,smoothstep(-.06,.06,k)); pc=mix(pc,uTwo,smoothstep(.07,.04,abs(k-.55))); pc=mix(pc,uTwo,smoothstep(.05,.03,abs(k-.95))*.7); }",
};
/** What is really around the car, mirrored in its clear coat. */
const LIVE = "{ vec3 rv=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix); vec4 live=textureCube(uSky,vec3(-rv.x,rv.yz)); clearcoatRadiance=mix(clearcoatRadiance,live.rgb,live.a); }";
/** Everything on a car that is not paint: every piece carries its own colour, roughness (u), metal (v) and light (1 - alpha). */
let trimMat: THREE.MeshStandardMaterial | null = null, glassMat: THREE.MeshStandardMaterial | null = null;
function trimOf() {
  if (trimMat) return trimMat; const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => { s.vertexShader = "varying vec2 vKind;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vKind=uv;"); s.fragmentShader = "varying vec2 vKind;\n" + s.fragmentShader.replace("#include <roughnessmap_fragment>", "float roughnessFactor=vKind.x;").replace("#include <metalnessmap_fragment>", "float metalnessFactor=vKind.y;").replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=vColor.rgb*(1.-vColor.a)*3.;"); };
  m.customProgramCacheKey = () => "trim"; return (trimMat = m);
}
/** Dark panes and clear lenses. What they mirror stays visible however clear they are. */
function glassOf() {
  if (glassMat) return glassMat; const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.1 });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", "float lens=vColor.r; diffuseColor.rgb=vec3(.006,.009,.011)*(1.-lens);").replace("#include <opaque_fragment>", "{ vec3 sp=totalSpecular; float veil=mix(.6,.03,lens); diffuseColor.a=clamp(veil+max(sp.r,max(sp.g,sp.b)),0.,1.); outgoingLight=(totalDiffuse*veil+sp)/max(diffuseColor.a,.02); }\n#include <opaque_fragment>"); };
  m.customProgramCacheKey = () => "glass"; return (glassMat = m);
}
export const PARKED = ["sedan", "suv", "one", "pickup", "mini"] as const;
/** Whole cars for the car parks: body and wheels in one shape, painted per car. */
export async function lotCars() {
  const out: { near: THREE.BufferGeometry; paint: THREE.Material; wheels: THREE.BufferGeometry }[] = []; for (const l of PARKED) {
    const b = await loadCar(l); if (!b) continue; const m = paintOf(l, "#ffffff", b).clone() as THREE.MeshPhysicalMaterial;
    m.onBeforeCompile = (s) => { s.uniforms.uHouse = { value: new THREE.Vector3(...b.info.wheel) }; placed(s); s.fragmentShader = "uniform vec3 uHouse; varying vec3 vAt;\n" + s.fragmentShader.replace("#include <map_fragment>", `${HOUSE} vec4 mt=texture2D(map,vMapUv); float coat=texture2D(roughnessMap,vRoughnessMapUv).r; diffuseColor.rgb=mt.rgb+vColor.rgb*coat;`).replace("#include <color_fragment>", "").replace("#include <metalnessmap_fragment>", "float metalnessFactor=mix(texture2D(metalnessMap,vMetalnessMapUv).b,.42,coat);"); }; m.customProgramCacheKey = () => "lot"; m.emissiveIntensity = 0;
    const z = SIZE[l], w = new Shape(); for (const x of [-1, 1]) for (const e of [-1, 1]) w.add(cyl(z.r, z.r, 0.24, 14), "#0f0f11", [x * (z.w / 2 - 0.14), z.r, e * z.axle], 1, [0, 0, Math.PI / 2]).add(cyl(z.r * 0.66, z.r * 0.66, 0.26, 10), "#8d9299", [x * (z.w / 2 - 0.14), z.r, e * z.axle], 1, [0, 0, Math.PI / 2]); out.push({ near: b.far, paint: m, wheels: w.geometry() });
  } return out;
}
const signs = new Map<string, { m: THREE.MeshStandardMaterial; g: THREE.PlaneGeometry }>();
/** The name on the tail and the plates. */
function word(w: Word) {
  const k = w.text + w.color; let q = signs.get(k); if (!q) { const W = 512, H = 64, t = canvasTex(W, H, (x) => { x.clearRect(0, 0, W, H); x.fillStyle = w.color; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "800 50px Figtree, Arial, sans-serif"; x.fillText(w.text, W / 2, H / 2 + 3, W - 8); }); q = { m: new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.35, roughness: 0.35, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2 }), g: new THREE.PlaneGeometry(8, 1) }; signs.set(k, q); }
  const o = new THREE.Mesh(q.g, q.m), h = w.high * 1.28; o.scale.set(h, h, 1); o.position.set(w.at[0], w.at[1], w.at[2] + (w.back ? -0.007 : 0.007)); o.rotation.set(w.back ? w.lean : w.lean, w.back ? Math.PI : 0, 0, "YXZ"); o.userData.shared = true; return o;
}
/** What the owner of a car or a ship chose for it. */
export type Trim = { finish?: string; glow?: string | null; /** From how near all of it is drawn. */ near?: number } & Partial<Pick<OwnCar, "rims" | "wing" | "light" | "edition">>;
/** A wing for the back of a car, in metres from the edge of its tail. */
function wingOf(k: NonNullable<Trim["wing"]>, w: number) {
  const s = new Shape(), C = "#101216"; if (k === "lip") s.add(loft([[0.05, w * 0.35, 0.012, 0.01, 3], [-0.06, w * 0.35, 0.026, 0.03, 3], [-0.16, w * 0.335, 0.012, 0.085, 3]], 28, 12), C);
  else { const up = k === "tall" ? 0.34 : 0.17, half = w * (k === "tall" ? 0.46 : 0.38); s.add(wing(half, (u) => ({ front: 0.16 - u * 0.05, back: -0.17, y: up + (k === "tall" ? 0 : -u * u * u * 0.09), thick: 0.05 }), 32, 12), C); for (const x of [-1, 1]) { s.add(box(0.03, up, 0.15), "#1c1e23", [x * half * 0.56, up / 2, 0.02], 1, [-0.12, 0, 0]); if (k === "tall") s.add(box(0.018, 0.2, 0.42), C, [x * half, up, -0.01]); } }
  return s;
}
export function makeCar(look: CarLook, color: string, m: Mats, trim: Trim = {}): CarMesh {
  const b = SIZE[look], root = new THREE.Group(), body = new THREE.Group(), near = new THREE.Group(), mid = new THREE.Mesh(), far = new THREE.Mesh(), wheels: THREE.Object3D[] = []; let ready = !SIZE[look].file, who: THREE.Mesh | null = null, skin: (() => void) | null = null, sky: Mirror | null = null, level = -1, at = 0; root.add(body); body.add(near, mid, far); near.visible = mid.visible = far.visible = false; for (const q of [mid, far]) { q.userData.shared = true; q.castShadow = q.receiveShadow = true; }
  let later = () => {}, driven = true, lights = true; const seat = b.file ? new THREE.Vector3(0.37, 0.5, 0) : null; const stop: THREE.Sprite[] = [], turning: THREE.Mesh[] = [], fast = trim.near ?? 17;
  const show = (d: number) => { at = d; const n = !ready ? -1 : d < fast ? 0 : d < 55 ? 1 : 2; if (n === level) return; level = n; if (b.file) { near.visible = n === 0; mid.visible = n === 1; far.visible = n === 2; } if (wheelSet && n >= 0) for (const w of turning) w.geometry = wheelSet[(trim.rims ?? b.wheel) + (n ? "-mid" : "")]; };
  if (look === "rover") {
    const f = new Shape(); f.add(box(1.7, 0.24, 3.9), "#2a2c31", [0, 0.86, 0]).add(box(1.5, 0.3, 1.1), color, [0, 1.12, 1.45]).add(box(1.6, 0.42, 1.3), color, [0, 1.16, -1.35]).add(box(0.62, 0.16, 0.6), "#1c1d21", [0.4, 1.08, 0.15]).add(box(0.62, 0.16, 0.6), "#1c1d21", [-0.4, 1.08, 0.15]).add(box(0.62, 0.7, 0.14), "#1c1d21", [0.4, 1.45, -0.2], 1, [-0.18, 0, 0]).add(box(0.62, 0.7, 0.14), "#1c1d21", [-0.4, 1.45, -0.2], 1, [-0.18, 0, 0]);
    for (const x of [-0.82, 0.82]) f.add(cap(0.045, 1.05, 8), "#c9ccd2", [x, 1.62, 0.72], 1, [-0.42, 0, 0]).add(cap(0.045, 1.05, 8), "#c9ccd2", [x, 1.62, -0.66], 1, [0.14, 0, 0]).add(cap(0.045, 1.1, 8), "#c9ccd2", [x, 2.14, -0.02], 1, [Math.PI / 2, 0, 0]); f.add(box(1.7, 0.06, 1.2), color, [0, 2.18, -0.02]).add(cyl(0.42, 0.06, 0.16, 20), "#d8dbe0", [0.45, 2.62, -1.3], 1, [0.7, 0, 0]).add(cyl(0.03, 0.03, 1.2, 6), "#c9ccd2", [0.45, 1.95, -1.35]);
    const q = f.mesh(m.paint); q.castShadow = true; body.add(q, new Shape().add(box(1.3, 0.08, 0.05), "#fff4d8", [0, 1.16, 2.02]).add(box(1.3, 0.06, 0.05), "#ff2036", [0, 1.2, -2.02]).mesh(m.glow));
  } else if (look === "tank") {
    const f = new Shape(), t = new Shape(), tr = new Shape(), d = "#23262b", belt = new THREE.Shape(); belt.moveTo(-2.3, 0); belt.lineTo(2.3, 0); belt.quadraticCurveTo(3.1, 0.1, 3.25, 0.72); belt.quadraticCurveTo(3.2, 1.12, 2.7, 1.14); belt.lineTo(-2.7, 1.14); belt.quadraticCurveTo(-3.2, 1.12, -3.25, 0.72); belt.quadraticCurveTo(-3.1, 0.1, -2.3, 0); const dark = new THREE.Color(color).multiplyScalar(0.62); for (const x of [-1, 1]) { const e = new THREE.ExtrudeGeometry(belt, { depth: 0.66, bevelEnabled: false }); e.translate(0, 0, -0.33); e.rotateY(Math.PI / 2); tr.add(e, "#1b1d21", [x * 1.32, 0, 0]); f.add(box(0.82, 0.16, 6.3), color, [x * 1.32, 1.24, 0]).add(box(0.1, 0.42, 5.6), dark, [x * 1.73, 1.02, 0]); for (let i = -3; i <= 3; i++) tr.add(cyl(0.38, 0.38, 0.3, 20), "#4a5059", [x * 1.54, 0.46, i * 0.78], 1, [0, 0, Math.PI / 2]); for (let i = -13; i <= 13; i++) tr.add(box(0.74, 0.05, 0.1), "#2a2d32", [x * 1.32, 1.14, i * 0.19]); for (const [z, y, a] of [[3.2, 0.6, 1.4], [3.02, 0.25, 0.8], [3.18, 0.95, 1.9], [2.72, 0.07, 0.35]]) for (const e of [-1, 1]) tr.add(box(0.74, 0.05, 0.12), "#2a2d32", [x * 1.32, y, z * e], 1, [-a * e, 0, 0]); }
    f.add(box(2, 0.7, 5.6), color, [0, 1, 0]).add(box(2.5, 0.5, 1.9), color, [0, 1.12, 2.35], 1, [0.42, 0, 0]).add(box(2.4, 0.34, 3.2), dark, [0, 1.42, -0.9]); for (let i = 0; i < 5; i++) f.add(box(1.5, 0.05, 0.12), d, [0, 1.61, -2.3 + i * 0.24]);
    t.add(new THREE.CylinderGeometry(1.02, 1.32, 0.74, 8), color, [0, 0.36, -0.1], [1, 1, 1.25], [0, Math.PI / 8, 0]).add(cyl(0.15, 0.18, 3.5, 24), dark, [0, 0.4, 2.9], 1, [Math.PI / 2, 0, 0]).add(cyl(0.23, 0.23, 0.55, 24), d, [0, 0.4, 4.6], 1, [Math.PI / 2, 0, 0]).add(box(0.7, 0.42, 0.7), dark, [0, 0.4, 1.3]).add(cyl(0.36, 0.38, 0.16, 24), dark, [-0.4, 0.8, -0.4]).add(cyl(0.02, 0.02, 1.7, 6), d, [0.7, 1.5, -1]); const q = f.mesh(m.paint), u = new THREE.Group(), v = t.mesh(m.paint); q.castShadow = v.castShadow = true; u.name = "turret"; u.position.y = 1.6; u.add(v, new Shape().add(box(0.5, 0.08, 0.04), "#5aa8ff", [0.34, 0.56, 1.13]).mesh(m.glow)); body.add(q, u, tr.mesh(m.rough), new Shape().add(box(0.34, 0.12, 0.05), "#fff4d8", [-0.9, 1.2, 3.26]).add(box(0.34, 0.12, 0.05), "#fff4d8", [0.9, 1.2, 3.26]).mesh(m.glow));
  } else if (look === "bus") {
    const f = new Shape().add(box(2.55, 3.75, 10.9), color, [0, 2.35, 0]).add(box(2.6, 0.95, 10.2), "#12161c", [0, 1.95, 0]).add(box(2.6, 0.95, 10.2), "#12161c", [0, 3.45, 0]).add(box(2.3, 1.1, 0.1), "#12161c", [0, 1.95, 5.46]).add(box(2.3, 0.95, 0.1), "#12161c", [0, 3.45, 5.46]).add(box(2.58, 0.4, 10.95), "#1c1d22", [0, 0.55, 0]).add(box(2.2, 0.1, 9), "#d8d4cc", [0, 4.26, 0]); for (let i = 0; i < 7; i++) for (const y of [1.95, 3.45]) f.add(box(2.63, 1, 0.12), color, [0, y, -4.2 + i * 1.4]);
    const q = f.mesh(m.paint); q.castShadow = q.receiveShadow = true; const t = canvasTex(1024, 96, (x) => { x.fillStyle = "#0b0e0a"; x.fillRect(0, 0, 1024, 96); x.fillStyle = "#d3f82b"; x.font = "800 62px Figtree, Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("THE STRIP, ALL DAY. ALIENBOOK.IO", 512, 52, 980); }), side = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, color: "#d8d8d8" });
    body.add(q, new Shape().add(box(1.9, 0.12, 0.05), "#fff4d8", [0, 0.86, 5.5]).add(box(2, 0.12, 0.05), "#ff2036", [0, 0.9, -5.5]).add(box(1.7, 0.28, 0.05), "#ffb040", [0, 2.7, 5.5]).mesh(m.glow)); for (const x of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 0.55), side); p.position.set(x * 1.33, 2.7, 0); p.rotation.y = (x * Math.PI) / 2; body.add(p); }
  } else {
    const put = (q: Body) => {
      ready = true; level = -1; seat!.fromArray(q.info.seat); mid.geometry = q.mid; far.geometry = q.far; mid.material = far.material = paintOf(look, color, q, trim.finish, false, null, trim.edition);
      const add = (g: Geo, mat: THREE.Material, cast = false) => { const o = new THREE.Mesh(g, mat); o.userData.shared = true; o.castShadow = cast; o.receiveShadow = cast; near.add(o); return o; };
      const shell = add(q.body, paintOf(look, color, q, trim.finish, true, null, trim.edition), true); let own: THREE.Material | null = null; skin = () => { shell.material = sky ? (own ??= paintOf(look, color, q, trim.finish, true, sky, trim.edition)) : paintOf(look, color, q, trim.finish, true, null, trim.edition); if (!sky) { own?.dispose(); own = null; } }; skin(); add(q.trim, trimOf()); who = add(q.driver, trimOf()); who.visible = driven; add(q.glass, glassOf()).renderOrder = 2; for (const w of q.info.words) if (look === "pursuit" ? false : look !== "taxi" || !w.text.includes(" ")) near.add(word(trim.edition && w.text === "ALIENBOOK ONE" ? { ...w, text: `ONE  ${editionOf(trim.edition)!.name.toUpperCase()}` } : w));
      if (trim.wing && !WINGED.includes(look)) { const p = q.mid.attributes.position, z0 = -b.len / 2 + (trim.wing === "lip" ? 0.26 : 0.34); let y = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < b.w * 0.3 && Math.abs(p.getZ(i) - z0) < 0.14) y = Math.max(y, p.getY(i)); const f = wingOf(trim.wing, b.w).mesh(m.gloss); f.position.set(0, (y || b.top * 0.7) - 0.012, z0); f.castShadow = true; body.add(f); }
      stop.forEach((g, n) => g.position.set((n ? 1 : -1) * Math.max(0.5, q.info.tail[0]), q.info.tail[1], q.info.tail[2] - 0.08)); show(at);
    };
    if (look === "taxi") { const s = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.17, 0.17), new THREE.MeshBasicMaterial({ map: taxiTex(), toneMapped: false })); s.position.set(0, 1.52, -0.15); body.add(s); }
    later = () => { const got = bodies.get(look === "limo" ? "limo" : b.file); if (got && wheelSet) put(got); else void loadCar(look).then((q) => { if (q) put(q); }).catch(() => {}); };
  }
  if (trim.glow) root.add(underglow(trim.glow, b.w, b.len));
  // Light on the road in front.
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 11), new THREE.MeshBasicMaterial({ map: beamTex(), color: "#ffe9c4", transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); beam.rotation.x = -Math.PI / 2; beam.position.set(0, 0.09, b.len / 2 + 5.3); root.add(beam);
  if (trim.light) { const u = new THREE.Mesh(new THREE.PlaneGeometry(b.w * 2, b.len * 1.45), new THREE.MeshBasicMaterial({ map: underTex(), color: trim.light, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); u.rotation.x = -Math.PI / 2; u.position.y = 0.07; root.add(u); }
  stop.push(...[-1, 1].map((x) => { const g = glow("#ff1a26", 1.7, 0.7); g.position.set(x * b.w * 0.34, look === "rover" ? 1.2 : b.top * 0.6, -b.len / 2 - 0.12); g.visible = false; body.add(g); return g; }));
  for (const z of [b.axle, -b.axle]) for (const x of [-1, 1]) { const w = new THREE.Mesh(undefined, trimOf()); w.userData.shared = true; w.visible = look !== "tank"; w.castShadow = true; w.scale.setScalar(b.r); w.rotation.y = x > 0 ? 0 : Math.PI; const g = new THREE.Group(); g.position.set(x * (b.w / 2 - 0.145 - (b.file === "hyper" ? (z > 0 ? 0.05 : 0.02) : 0)), b.r, z); g.add(w); root.add(g); wheels.push(g); turning.push(w); }
  later(); if (!b.file) { if (wheelSet) show(0); else void loadWheels().then(() => { level = -1; show(at); }).catch(() => {}); }
  let siren: THREE.Object3D[] | undefined; if (look === "agent") {
    body.add(new Shape().add(box(1.24, 0.07, 0.3), "#0c0f16", [0, 1.9, -0.1]).add(box(0.05, 0.05, 1.2), "#0c0f16", [0.6, 1.87, -0.3]).add(box(0.05, 0.05, 1.2), "#0c0f16", [-0.6, 1.87, -0.3]).mesh(m.gloss), new Shape().add(box(0.5, 0.1, 0.24), "#a01424", [-0.35, 1.97, -0.1]).add(box(0.5, 0.1, 0.24), "#1838b0", [0.35, 1.97, -0.1]).add(box(0.16, 0.1, 0.2), "#dfe9ff", [0, 1.97, -0.1]).mesh(m.glow));
    siren = [glow("#ff2a3a", 3), glow("#3a6aff", 3)]; siren.forEach((s, i) => { s.position.set(i ? 0.4 : -0.4, 2, -0.1); s.visible = false; body.add(s); });
  }
  if (look === "pursuit") { // light under the sills, a thin bar on the roof and a wing
    const g = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 6), new THREE.MeshBasicMaterial({ map: underTex(), color: "#2f7bff", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); g.rotation.x = -Math.PI / 2; g.position.y = 0.05; root.add(g);
    body.add(new Shape().add(box(0.9, 0.035, 0.13), "#0c0f16", [0, 1.15, -0.28]).mesh(m.gloss), new Shape().add(box(0.4, 0.05, 0.1), "#a01424", [-0.24, 1.185, -0.28]).add(box(0.4, 0.05, 0.1), "#1838b0", [0.24, 1.185, -0.28]).mesh(m.glow));
    const w = new Shape().add(loft([[0.2, 0.9, 0.012, 0, 5], [0, 0.94, 0.035, 0.015, 5], [-0.24, 0.94, 0.012, 0.05, 5]], 32, 16), "#10141f", [0, 1.13, -2.02]); for (const x of [-1, 1]) w.add(box(0.04, 0.3, 0.2), "#10141f", [x * 0.62, 0.98, -1.95], 1, [0.3, 0, 0]).add(box(0.03, 0.2, 0.42), "#1b46ac", [x * 0.94, 1.15, -2.03]); body.add(w.mesh(m.gloss));
    siren = [glow("#ff2a3a", 2.6), glow("#3a6aff", 2.6)]; siren.forEach((s, i) => { s.position.set(i ? 0.3 : -0.3, 1.22, -0.28); s.visible = false; body.add(s); });
  }
  let was = 0, wasYaw = NaN, ro = 0, roV = 0, pi = 0, piV = 0, bump = 0; const soft = look === "coupe" || look === "hyper" || look === "pursuit" ? 0.6 : look === "one" ? 0.75 : look === "sedan" ? 1 : 1.35;
  return { root, body, wheels, seat, siren, len: b.len, wide: b.w, top: b.top, r: b.r, brake: (on) => { for (const g of stop) g.visible = on; }, far: (d) => { show(d); for (const w of wheels) w.visible = ready && !!wheelSet && d < 120; beam.visible = lights && d < 90; }, mirror: (q) => { if (q === sky) return; sky = q; skin?.(); }, driven: (on, l = on) => { lights = l; driven = on; if (who) who.visible = on; }, feel: (dt, go, yaw) => {
    const k = Math.max(dt, 0.004); if (Number.isNaN(wasYaw)) wasYaw = yaw; const dy = Math.atan2(Math.sin(yaw - wasYaw), Math.cos(yaw - wasYaw)); wasYaw = yaw; const side = clamp((dy / k) * go, -26, 26), push = clamp((go - was) / k, -30, 24); was = go; bump += go * dt;
    roV += ((side * 0.0042 * soft - ro) * 120 - roV * 11) * dt; ro += roV * dt; piV += ((-push * 0.0021 * soft - pi) * 110 - piV * 10) * dt; pi += piV * dt; body.rotation.set(pi, 0, ro); body.position.y = Math.sin(bump * 0.9) * 0.006 * Math.min(1, Math.abs(go) / 10);
  } };
}
let tt: THREE.Texture | null = null; const taxiTex = () => (tt ??= canvasTex(256, 80, (x) => { x.fillStyle = "#fff2c8"; x.fillRect(0, 0, 256, 80); x.fillStyle = "#15130c"; x.font = "800 62px Figtree, Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("TAXI", 128, 44); }));
let ut: THREE.Texture | null = null;
/** Light that spills out from under a car. */
function underTex() { if (ut) return ut; const c = canvas(64, 128), x = c.getContext("2d")!; x.fillStyle = "#000"; x.fillRect(0, 0, 64, 128); x.filter = "blur(8px)"; x.fillStyle = "#fff"; x.fillRect(16, 18, 32, 92); return (ut = new THREE.CanvasTexture(c)); }
let bt: THREE.Texture | null = null;
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function beamTex() { if (bt) return bt; const c = canvas(64, 128), x = c.getContext("2d")!, g = x.createLinearGradient(0, 128, 0, 0); g.addColorStop(0, "#fff"); g.addColorStop(1, "#000"); x.filter = "blur(7px)"; x.fillStyle = g; x.beginPath(); x.moveTo(24, 124); x.lineTo(40, 124); x.lineTo(56, 10); x.lineTo(8, 10); x.fill(); return (bt = new THREE.CanvasTexture(c)); }

/** A long body from cross sections: where along it, half width, half height, height of the middle, and how square it is (2 is round). */
export function loft(cut: [number, number, number, number, number?][], seg = 40, steps = 56) {
  const p: number[] = [], ix: number[] = [], n = cut.length - 1, get = (i: number, k: number) => cut[clamp(i, 0, n)][k] ?? 2;
  for (let s = 0; s <= steps; s++) { const f = (s / steps) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i, v = [0, 1, 2, 3, 4].map((k) => { const a = get(i - 1, k), b = get(i, k), c = get(i + 1, k), d = get(i + 2, k); return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); });
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, e = 2 / Math.max(1.4, v[4]), x = Math.cos(a), y = Math.sin(a); p.push(Math.sign(x) * Math.pow(Math.abs(x), e) * Math.max(0.004, v[1]), v[3] + Math.sign(y) * Math.pow(Math.abs(y), e) * Math.max(0.004, v[2]), v[0]); if (s < steps && j < seg) { const q = s * (seg + 1) + j; ix.push(q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(cut[0][0] < cut[n][0] ? ix.reverse() : ix); g.computeVertexNormals(); const N = g.attributes.normal; for (let s = 0; s <= steps; s++) { const a = s * (seg + 1), b = a + seg, v = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } return g;
}
/** A wing: for every place across it (-1 to 1) its front, back, height and thickness. */
export function wing(span: number, f: (u: number) => { front: number; back: number; y: number; thick: number }, across = 64, along = 20) {
  const p: number[] = [], ix: number[] = [], M = along * 2; for (let i = 0; i <= across; i++) { const u = (i / across) * 2 - 1, q = f(Math.abs(u)); for (let j = 0; j <= M; j++) { const a = (j / M) * Math.PI * 2, t = 0.5 - 0.5 * Math.cos(a), h = 2.6 * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t * t * t - 0.1036 * t * t * t * t); p.push(u * span, q.y + (j <= along ? 1.25 : -0.75) * h * q.thick, lerp(q.front, q.back, t)); if (i < across && j < M) { const o = i * (M + 1) + j; ix.push(o, o + 1, o + M + 1, o + 1, o + M + 2, o + M + 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
let panelTex: THREE.Texture | null = null; const hulls = new Map<string, THREE.MeshPhysicalMaterial>();
/** Plates, seams and small hatches, drawn once. */
function panels() {
  if (panelTex) return panelTex; const S = 1024, c = canvas(S, S), x = c.getContext("2d")!; let q = 7; const r = () => ((q = (q * 16807) % 2147483647) / 2147483647); x.fillStyle = "#bcbcbc"; x.fillRect(0, 0, S, S);
  const cut = (a: number, b: number, w: number, h: number, d: number) => { if (d > 0 && (w > 260 || h > 260 || r() < 0.72)) { const v = w > h ? true : h > w ? false : r() < 0.5, k = 0.3 + r() * 0.4; if (v) { cut(a, b, w * k, h, d - 1); cut(a + w * k, b, w * (1 - k), h, d - 1); } else { cut(a, b, w, h * k, d - 1); cut(a, b + h * k, w, h * (1 - k), d - 1); } return; }
    const g = 168 + Math.floor(r() * 74); x.fillStyle = `rgb(${g},${g},${g})`; x.fillRect(a, b, w, h); x.strokeStyle = "#2c2c2c"; x.lineWidth = 3; x.strokeRect(a + 1, b + 1, w - 2, h - 2); x.strokeStyle = "rgba(255,255,255,.3)"; x.lineWidth = 1.5; x.strokeRect(a + 4, b + 4, w - 8, h - 8);
    if (w > 70 && h > 70 && r() < 0.35) { x.fillStyle = "#6a6a6a"; const n = 3 + Math.floor(r() * 4); for (let i = 0; i < n; i++) x.fillRect(a + 18, b + 18 + i * 9, Math.min(w - 36, 60), 4); } if (r() < 0.4) { x.fillStyle = "#4a4a4a"; for (let i = a + 12; i < a + w - 8; i += 22) { x.fillRect(i, b + 8, 3, 3); x.fillRect(i, b + h - 11, 3, 3); } } };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) cut(i * 256, j * 256, 256, 256, 3); for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(20,18,16,${r() * 0.06})`; x.beginPath(); x.ellipse(r() * S, r() * S, 10 + r() * 70, 4 + r() * 20, r() * 3, 0, 7); x.fill(); }
  panelTex = new THREE.CanvasTexture(c); panelTex.wrapS = panelTex.wrapT = THREE.RepeatWrapping; panelTex.anisotropy = 16; return panelTex;
}
/** A hull of plates laid on from three sides, so no shape needs its own drawing. */
export function hull(scale: number, rough: number, metal: number) {
  const k = `${scale}/${rough}/${metal}`, got = hulls.get(k); if (got) return got; const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: rough, metalness: metal, clearcoat: 0.5, clearcoatRoughness: 0.18, envMapIntensity: 1.35, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.uniforms.uP = { value: panels() }; s.uniforms.uK = { value: scale };
    s.vertexShader = "varying vec3 vO,vON;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vO=position; vON=normal;");
    s.fragmentShader = "uniform sampler2D uP; uniform float uK; uniform mat3 normalMatrix; varying vec3 vO,vON; float plate,fine; vec3 sides(){ vec3 n=pow(abs(normalize(vON)),vec3(8.)); return n/(n.x+n.y+n.z); } float plateAt(vec3 q){ vec3 n=sides(); return texture2D(uP,q.zy).r*n.x+texture2D(uP,q.xz).r*n.y+texture2D(uP,q.xy).r*n.z; }\n" + s.fragmentShader
      .replace("#include <color_fragment>", "#include <color_fragment>\n plate=plateAt(vO*uK); fine=plateAt(vO*uK*4.3+.37); diffuseColor.rgb*=(.34+plate*.86)*(.86+fine*.19);").replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(roughness+(.78-plate)*.55+(.74-fine)*.16,.05,1.);")
      .replace("#include <normal_fragment_maps>", "{ vec3 q=vO*uK; float e=.0011; vec3 g=vec3(plateAt(q+vec3(e,0.,0.)),plateAt(q+vec3(0.,e,0.)),plateAt(q+vec3(0.,0.,e)))-plate, n=normalize(vON); normal=normalize(normal-normalMatrix*(g-n*dot(g,n))*.9); }"); };
  hulls.set(k, m); return m;
}
export type ShipMesh = { root: THREE.Group; tick: (t: number, thrust: number) => void; /** Metres from the middle to the edge. */ size: number };
export function makeShip(kind: ShipKind, color: string, m: Mats, trim: Trim = {}): ShipMesh {
  color = trim.glow ?? color;
  const root = new THREE.Group(), spin = new THREE.Group(), fire: { g: THREE.Sprite; s: number }[] = [], rings: THREE.Object3D[] = []; root.add(spin); let size = 3.7, core: THREE.Sprite | null = null, turning: THREE.Object3D | null = null;
  const glass = new THREE.MeshPhysicalMaterial({ color: "#05080d", roughness: 0.03, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8, emissive: new THREE.Color(color), emissiveIntensity: 0.05 });
  const lathe = (p: [number, number][], n = 96) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n), flat: [number, number, number] = [Math.PI / 2, 0, 0];
  const put = (s: Shape, scale = 0.16, rough = 0.3, metal = 0.85) => { const q = s.mesh(hull(scale, rough, metal)); q.userData.keepMaterial = true; root.add(q); return q; }, shine = (s: Shape, to: THREE.Object3D = root) => to.add(s.mesh(m.glow));
  const canopy = (g: THREE.BufferGeometry, p: number[], s = [1, 1, 1]) => { const q = new THREE.Mesh(g, glass); q.position.set(p[0], p[1], p[2]); q.scale.set(s[0], s[1], s[2]); root.add(q); };
  const jet = (x: number, y: number, z: number, r: number, h: Shape, l: Shape) => { h.add(lathe([[r * 0.7, 0.1], [r, 0], [r * 1.12, 0.35], [r * 1.05, 0.9], [r * 0.8, 1.3]], 36), "#3a3d44", [x, y, z], 1, [Math.PI / 2, 0, 0]); l.add(cyl(r * 0.72, r * 0.72, 0.05, 28), color, [x, y, z + 0.16], 1, [Math.PI / 2, 0, 0]).add(cyl(r * 0.4, r * 0.4, 0.06, 24), "#ffffff", [x, y, z + 0.15], 1, [Math.PI / 2, 0, 0]); const g = glow(color, r * 5, 0); g.position.set(x, y, z - 0.3); root.add(g); fire.push({ g, s: r * 5 }); };
  let more: ((t: number, th: number) => void) | null = null;
  if ((CASE_KEYS as readonly string[]).includes(kind)) { const q = caseShip(kind as CaseKey, color, { root, spin, glass, put, shine, canopy, jet, lathe }); size = q.size; more = q.tick ?? null; }
  else if (kind === "saucer") {
    put(new Shape().add(lathe([[0.01, -0.66], [1.0, -0.64], [1.25, -0.5], [1.9, -0.4], [2.9, -0.19], [3.55, -0.07], [3.7, 0.0], [3.72, 0.04], [3.62, 0.11], [3.0, 0.25], [2.2, 0.43], [1.72, 0.6], [1.5, 0.74], [1.42, 0.78]], 128), "#b9c0ca").add(new THREE.TorusGeometry(1.45, 0.09, 14, 96), "#767c86", [0, 0.76, 0], 1, flat).add(new THREE.TorusGeometry(2.62, 0.035, 8, 96), "#565c66", [0, 0.345, 0], 1, flat));
    canopy(new THREE.SphereGeometry(1.4, 48, 24, 0, 6.3, 0, Math.PI / 2), [0, 0.74, 0], [1, 0.8, 1]);
    const li = new Shape(); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; li.add(sph(0.07, 10, 8), i % 6 ? color : "#ffffff", [Math.cos(a) * 3.3, 0.2, Math.sin(a) * 3.3], [1, 0.5, 1]); } shine(li, spin); shine(new Shape().add(new THREE.TorusGeometry(1.12, 0.07, 10, 64), color, [0, -0.62, 0], 1, flat).add(cyl(0.55, 0.55, 0.05, 32), "#ffffff", [0, -0.665, 0]));
  } else if (kind === "delta") {
    const h = new Shape(), l = new Shape(); h.add(wing(3.9, (u) => ({ front: 4.6 - u * 7.0, back: -2.3 - Math.sin(u * 9) * 0.22 - u * 0.4, y: 0.02 - u * 0.12, thick: 1.5 * (1 - u) ** 1.25 + 0.1 })), "#2b3037").add(loft([[4.7, 0.05, 0.03, 0.02], [3, 0.5, 0.3, 0.14], [0.8, 0.95, 0.62, 0.26, 2.4], [-1.4, 0.95, 0.56, 0.24, 2.8], [-2.5, 0.7, 0.36, 0.16, 3]]), "#343a42"); for (const x of [-1, 1]) h.add(box(0.07, 1.1, 1.3), "#2b3037", [x * 1.9, 0.55, -2.0], 1, [-0.5, 0, x * -0.3]);
    for (const x of [-0.62, 0.62]) jet(x, 0.16, -3.05, 0.38, h, l); put(h, 0.19, 0.42, 0.6); canopy(sph(1, 36, 24), [0, 0.62, 1.7], [0.42, 0.36, 1.45]); for (const x of [-1, 1]) l.add(cyl(0.3, 0.3, 0.05, 28), color, [x * 2.0, -0.2, -1.1]).add(box(0.035, 0.03, 5.6), color, [x * 1.78, 0.17, 0.9], 1, [0.035, -x * 0.505, 0]); l.add(cyl(0.5, 0.5, 0.05, 32), "#ffffff", [0, -0.46, -0.6]); shine(l); size = 4.2;
  } else if (kind === "arrow") {
    const h = new Shape(), l = new Shape(); h.add(loft([[4.9, 0.03, 0.03, 0.02], [3.6, 0.36, 0.28, 0.06], [1.8, 0.74, 0.6, 0.12], [-0.6, 0.86, 0.72, 0.14, 2.2], [-2.6, 0.62, 0.55, 0.16, 2.4], [-3.3, 0.45, 0.42, 0.16]]), "#e6e9ee").add(wing(4.3, (u) => ({ front: 0.4 - u * 2.6, back: -2.3 - u * 1.5, y: -0.06 + u * u * 0.65, thick: 0.42 * (1 - u) + 0.07 })), "#d5dae2").add(wing(1.7, (u) => ({ front: -2.0 - u * 0.9, back: -3.2 - u * 0.5, y: 0.6 + u * 0.85, thick: 0.16 })), "#d5dae2");
    for (const x of [-1, 1]) { h.add(loft([[0.5, 0.05, 0.05, 0], [0, 0.32, 0.32, 0], [-1.6, 0.36, 0.36, 0], [-2.4, 0.24, 0.24, 0]]), "#c2c8d2", [x * 1.75, -0.08, -0.6]); jet(x * 1.75, -0.08, -3.25, 0.26, h, l); } jet(0, 0.16, -3.7, 0.4, h, l); put(h, 0.15, 0.2, 0.35); canopy(sph(1, 36, 24), [0, 0.52, 1.55], [0.44, 0.44, 1.5]); l.add(box(5.4, 0.03, 0.05), color, [0, 0.17, -0.98]).add(cyl(0.42, 0.42, 0.05, 28), color, [0, -0.56, -0.4]); shine(l); size = 4.6;
  } else if (kind === "jet") {
    const h = new Shape(), l = new Shape(), a = "#565e69", b = "#474e58"; h.add(loft([[6.3, 0.03, 0.03, 0], [4.8, 0.34, 0.27, 0.04], [2.6, 0.66, 0.56, 0.12], [0, 1.05, 0.66, 0.14, 2.6], [-3, 1.12, 0.56, 0.12, 2.8], [-4.6, 0.95, 0.4, 0.1, 2.8]]), a).add(wing(4.7, (u) => ({ front: 1.5 - u * 3.9, back: -3.3 - u * 0.5, y: 0.1 - u * 0.1, thick: 0.28 * (1 - u) + 0.05 })), b).add(wing(2.5, (u) => ({ front: -3.5 - u * 1.3, back: -5.2 - u * 0.6, y: 0.1, thick: 0.1 })), b);
    for (const x of [-1, 1]) { h.add(box(0.07, 1.7, 1.5), b, [x * 1.35, 0.95, -3.8], 1, [-0.35, 0, -x * 0.42]).add(box(0.62, 0.66, 1.8), a, [x * 1.05, -0.06, 1], 1, [0, x * 0.05, 0]).add(box(0.5, 0.5, 0.06), "#0a0c10", [x * 1.1, -0.06, 1.92]).add(cyl(0.03, 0.03, 0.9, 6), "#9aa2ae", [x * 1.1, -0.95, -1.2]); jet(x * 0.5, 0.08, -4.7, 0.38, h, l); l.add(sph(0.07, 8, 6), x > 0 ? "#3aff7a" : "#ff3a4a", [x * 4.6, 0.05, -2.9]); } h.add(cyl(0.03, 0.03, 0.9, 6), "#9aa2ae", [0, -0.85, 3.3]); put(h, 0.18, 0.42, 0.55); canopy(sph(1, 36, 24), [0, 0.5, 2.7], [0.44, 0.46, 1.55]); shine(l); size = 5.4;
  } else if (kind === "orb") {
    const q = new THREE.Mesh(sph(1.9, 64, 48), new THREE.MeshPhysicalMaterial({ color: "#ffffff", metalness: 1, roughness: 0.02, envMapIntensity: 1.5 })); root.add(q); for (let i = 0; i < 3; i++) { const g = new THREE.Group(), s = new Shape().add(new THREE.TorusGeometry(2.5 + i * 0.42, 0.075, 14, 128), "#8f97a3").geometry(), w = new THREE.Mesh(s, hull(0.3, 0.2, 0.95)); w.userData.keepMaterial = true; g.add(w, new Shape().add(new THREE.TorusGeometry(2.5 + i * 0.42, 0.03, 8, 128), color, [0, 0, 0.075]).mesh(m.glow)); root.add(g); rings.push(g); }
    core = glow(color, 9, 0.35); root.add(core); size = 3.4;
  } else if (kind === "manta") {
    const h = new Shape(), l = new Shape(); h.add(wing(5.2, (u) => ({ front: 3.4 * Math.cos(u * 1.35) - u * 1.5, back: -1.9 - Math.cos(u * 1.5) * 0.6 + u * 0.2, y: Math.sin(u * 2.6) * 0.75, thick: 2.0 * (1 - u * u) ** 1.6 + 0.08 }), 96, 24), "#1d2c3a").add(loft([[-1.8, 0.5, 0.3, 0.1], [-4, 0.13, 0.1, 0.12], [-7.2, 0.012, 0.012, 0.35]], 16), "#1d2c3a"); for (const x of [-1, 1]) { h.add(loft([[0, 0.24, 0.12, 0], [1.3, 0.14, 0.09, -0.06], [2, 0.02, 0.02, -0.18]], 16), "#1d2c3a", [x * 0.85, 0, 2.6], 1, [0, -x * 0.2, 0]); for (let i = 0; i < 5; i++) l.add(sph(0.09, 10, 8), color, [x * (1.3 + i * 0.7), 0.52 - Math.abs(i - 1) * 0.09 + Math.sin((1.3 + i * 0.7) / 5.2 * 2.6) * 0.5, 0.9 - i * 0.5], [1, 0.4, 2.6]); jet(x * 0.7, 0.05, -3.1, 0.24, h, l); }
    put(h, 0.12, 0.34, 0.5); canopy(sph(1, 36, 24), [0, 0.9, 1.5], [0.6, 0.34, 1.1]); l.add(cyl(0.6, 0.6, 0.05, 28), color, [0, -0.74, 0.4]); shine(l); size = 5.4;
  } else if (kind === "hauler") {
    const h = new Shape(), l = new Shape(); h.add(loft([[5.2, 0.5, 0.35, 0.3, 4], [4.4, 1.2, 0.9, 0.35, 4], [3, 1.45, 1.2, 0.4, 5], [2.5, 1.2, 0.9, 0.35, 5], [-3.4, 1.2, 0.8, 0.35, 6], [-4.2, 0.9, 0.6, 0.35, 5]]), "#c98a2a").add(box(5.4, 0.34, 1), "#4a4d54", [0, 0.5, 1.4]).add(box(5.4, 0.34, 1), "#4a4d54", [0, 0.5, -2.7]);
    ["#8a3a2c", "#2f5a6a", "#5a5e66"].forEach((c, i) => { for (const x of [-1, 1]) h.add(box(1.25, 1.3, 1.75), c, [x * 1.86, -0.05, 0.55 - i * 1.85]); }); for (const x of [-1, 1]) for (const z of [1.4, -2.7]) { h.add(loft([[1.2, 0.3, 0.3, 0], [0.8, 0.62, 0.62, 0], [-0.8, 0.66, 0.66, 0], [-1.2, 0.5, 0.5, 0]], 32), "#5d626b", [x * 3.25, 0.5, z]); jet(x * 3.25, 0.5, z - 1.9, 0.46, h, l); }
    put(h, 0.13, 0.55, 0.45); canopy(sph(1, 36, 24), [0, 0.95, 3.7], [0.95, 0.5, 1]); for (const x of [-0.8, 0.8]) l.add(box(0.5, 0.12, 0.06), "#fff4d8", [x, 0.0, 4.86]); l.add(cyl(0.7, 0.7, 0.05, 28), color, [0, -0.5, 0]); shine(l); size = 5;
  } else if (kind === "needle") {
    const h = new Shape(), l = new Shape(); h.add(loft([[8.6, 0.01, 0.01, 0], [5, 0.2, 0.18, 0], [1.6, 0.46, 0.44, 0.03], [-1.6, 0.6, 0.55, 0.05], [-3.4, 0.4, 0.4, 0.05]], 44, 72), "#dfe3ea").add(new THREE.TorusGeometry(2.3, 0.16, 18, 128), "#aab0ba", [0, 0.05, -2.2], [1, 1, 2.4]); for (let i = 0; i < 3; i++) { const a = i * 2.094 + Math.PI / 2; h.add(box(1.8, 0.07, 0.9), "#aab0ba", [Math.cos(a) * 1.4, 0.05 + Math.sin(a) * 1.4, -2.2], 1, [0, 0, a]); } jet(0, 0.05, -4.1, 0.42, h, l); put(h, 0.17, 0.12, 0.92); canopy(sph(1, 36, 24), [0, 0.32, 1.2], [0.3, 0.32, 1.4]); l.add(new THREE.TorusGeometry(2.3, 0.05, 8, 128), color, [0, 0.05, -2.62]); shine(l); size = 5.2;
  } else if (kind === "sentinel") {
    // Two long blades with a cockpit hung between them, wings that sweep forward, four engines and a wheel of light.
    const h = new Shape(), l = new Shape(), W = "#e6ebf2", N = "#121a2e", B = "#1b46ac";
    h.add(loft([[5.2, 0.05, 0.05, 0], [3.9, 0.42, 0.3, 0.04, 2.3], [2.0, 0.82, 0.62, 0.12, 2.6], [-0.4, 1.02, 0.78, 0.16, 3], [-2.8, 0.82, 0.62, 0.18, 3.2], [-4.0, 0.5, 0.36, 0.18, 3]]), W).add(loft([[2.6, 0.1, 0.05, 0], [0.8, 0.34, 0.2, 0.05, 3], [-2.6, 0.42, 0.26, 0.08, 3], [-3.9, 0.2, 0.12, 0.04]]), N, [0, 0.84, 0]);
    for (const x of [-1, 1]) {
      h.add(loft([[8.4, 0.02, 0.05, -0.12], [6.2, 0.15, 0.24, -0.06, 2.4], [3.0, 0.32, 0.46, 0, 2.8], [-0.6, 0.46, 0.6, 0.05, 3], [-3.4, 0.42, 0.52, 0.06, 3], [-4.3, 0.26, 0.34, 0.06]]), W, [x * 2.05, -0.1, 0]).add(loft([[7.0, 0.02, 0.03, 0], [4.5, 0.06, 0.1, 0.03, 3], [-2.8, 0.12, 0.13, 0.08, 3], [-3.8, 0.05, 0.06, 0.06]]), B, [x * 2.05, 0.34, 0]).add(box(1.5, 0.2, 1.5), N, [x * 1.3, 0.06, 1.0], 1, [0, -x * 0.35, 0]).add(box(1.5, 0.24, 1.9), N, [x * 1.3, 0.08, -2.0], 1, [0, x * 0.25, 0]);
      // The wing: back at the root, forward at the tip, and a fin that stands on it.
      h.add(loft([[0, 1.35, 0.13, 0, 2.2], [1.6, 1.0, 0.1, 0, 2.2], [3.4, 0.5, 0.05, 0, 2.2], [3.9, 0.12, 0.03, 0]], 28, 24), W, [x * 2.3, 0.02, -2.5], 1, [0, x * 1.02, 0]).add(box(0.05, 0.05, 2.5), B, [x * 3.9, 0.13, -1.5], 1, [0, x * 1.02, 0]).add(loft([[1.0, 0.03, 0.05, -0.1], [0, 0.07, 0.95, 0.5, 2.4], [-1.3, 0.04, 0.5, 1.25]], 20, 24), N, [x * 2.35, 0.5, -3.3], 1, [0, 0, -x * 0.42]);
      l.add(box(0.035, 0.05, 6.2), color, [x * 1.76, -0.06, 3.1], 1, [0, x * 0.045, 0]).add(box(0.04, 0.05, 1.7), color, [x * 2.52, 0.06, -3.0]).add(sph(0.1, 10, 8), x > 0 ? "#3aff8a" : "#ff3a4a", [x * 5.6, 0.06, -0.45]);
      jet(x * 2.05, -0.04, -4.35, 0.36, h, l); jet(x * 0.5, 0.18, -4.1, 0.3, h, l);
    }
    put(h, 0.15, 0.24, 0.35); canopy(loft([[4.1, 0.05, 0.04, 0.3], [3.1, 0.36, 0.26, 0.4, 2.2], [1.8, 0.56, 0.38, 0.62, 2.3], [0.5, 0.4, 0.2, 0.8, 2.3], [-0.1, 0.1, 0.05, 0.84]]), [0, 0, 0]); shine(l);
    const ring = new THREE.Group(); ring.position.set(0, 0.1, -2.5); for (const [r, w, c] of [[1.62, 0.07, "#8f9bb0"], [1.62, 0.03, color]] as const) ring.add(new Shape().add(new THREE.TorusGeometry(r, w, 12, 96), c, [0, 0, c === color ? 0.07 : 0]).mesh(c === color ? m.glow : m.paint)); for (let i = 0; i < 3; i++) { const g = glow(color, 0.9, 0.9); g.position.set(Math.cos(i * 2.094) * 1.62, Math.sin(i * 2.094) * 1.62, 0.08); ring.add(g); } root.add(ring); turning = ring;
    for (const x of [-1, 1]) root.add(lettering("GALACTIC FEDERATION", 3.3, 0.33, [x * (2.05 + 0.5), 0.02, 1.9], x, 0.055)); const e = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (x) => emblem(x, 128, 128, 122, "#16306e", "#2f6bff", "#e6ebf2")), roughness: 0.4, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })); e.position.set(0, 1.125, -0.9); e.rotation.x = -Math.PI / 2; e.userData.keepMaterial = true; root.add(e); size = 6;
  } else {
    const h = new Shape().add(lathe([[0.01, -1.5], [1.8, -1.45], [2.4, -1.1], [4.2, -0.8], [6.4, -0.35], [7.5, -0.05], [7.6, 0.08], [7.2, 0.3], [5.4, 0.7], [5.1, 1.05], [3.9, 1.25], [3.6, 1.7], [2.4, 1.95], [2.1, 2.25], [1.9, 2.35]], 160), "#8d929c"), l = new Shape(); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; h.add(box(0.5, 0.35, 3.0), "#5b6069", [Math.cos(a) * 5.4, 0.62, Math.sin(a) * 5.4], 1, [0.22, Math.PI / 2 - a, 0]).add(cyl(0.05, 0.24, 1.7, 8), "#a8adb6", [Math.cos(a) * 2.5, 2.7, Math.sin(a) * 2.5], 1, [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35]); }
    put(h, 0.1, 0.36, 0.8); canopy(new THREE.SphereGeometry(1.95, 48, 24, 0, 6.3, 0, Math.PI / 2), [0, 2.3, 0], [1, 0.62, 1]); for (const [q, y, n] of [[5.27, 0.88, 90], [3.76, 1.48, 60], [7.52, 0.02, 48]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; if ((i * 7) % 11 > 2) l.add(box(0.16, 0.1, 0.05), q > 7 ? color : "#ffe6b8", [Math.cos(a) * q, y, Math.sin(a) * q], 1, [0, Math.PI / 2 - a, 0]); }
    const u = new Shape(); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; u.add(cyl(0.34, 0.34, 0.06, 24), color, [Math.cos(a) * 3.4, -0.98, Math.sin(a) * 3.4]); } shine(u, spin); l.add(cyl(1.3, 1.3, 0.06, 40), "#ffffff", [0, -1.51, 0]); shine(l); size = 7.6;
  }
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = (o as THREE.Mesh).material !== m.glow; if (o.userData.keepMaterial && finishOf(trim.finish)) (o as THREE.Mesh).material = hullOf(trim.finish!, color); } });
  const under = glow(color, size * 1.9, 0.3); under.position.y = -0.9; root.add(under);
  return { root, size, tick: (t, th) => { more?.(t, th); spin.rotation.y = t * (1 + th * 3); under.material.opacity = 0.2 + Math.sin(t * 5) * 0.05; if (core) core.material.opacity = 0.3 + th * 0.3 + Math.sin(t * 3) * 0.06; if (turning) turning.rotation.z = t * (1.4 + th * 5); rings.forEach((g, i) => g.rotation.set(t * (0.5 + i * 0.23) + th * i, t * (0.35 - i * 0.2), 0)); for (const q of fire) { q.g.material.opacity = 0.12 + th * 0.85; q.g.scale.setScalar(q.s * (0.7 + th * 0.75 + Math.sin(t * 43 + q.s) * 0.06)); } } };
}

export type HeliMesh = { root: THREE.Group; rotor: THREE.Object3D; tailRotor: THREE.Object3D; light: THREE.Mesh; /** Red and blue. */ lamps: THREE.Object3D[]; size: number; tick?: ShipMesh["tick"] };
/** A helicopter of the Federation: a closed tail fan, a wide glass nose and a searchlight. */
export function makeHeli(m: Mats): HeliMesh {
  const root = new THREE.Group(), h = new Shape(), W = "#dfe5ec", N = "#141d33", B = "#1b46ac";
  h.add(loft([[3.1, 0.05, 0.05, -0.28], [2.5, 0.62, 0.5, -0.16, 2.3], [1.2, 1.0, 0.95, 0.06, 2.5], [-0.6, 1.02, 1.05, 0.12, 2.6], [-1.9, 0.72, 0.72, 0.32, 2.4], [-3.2, 0.34, 0.36, 0.5], [-6.2, 0.2, 0.24, 0.66], [-6.9, 0.05, 0.08, 0.7]]), W).add(loft([[0.9, 0.3, 0.16, 0], [-0.4, 0.5, 0.3, 0, 2.6], [-2.2, 0.34, 0.2, 0], [-2.9, 0.1, 0.08, 0]]), N, [0, 1.25, 0]).add(new THREE.TorusGeometry(0.82, 0.17, 14, 40), W, [0, 0.95, -6.5], [1, 1, 1], [0, Math.PI / 2, 0]).add(loft([[0.5, 0.05, 0.05, 0], [0, 0.07, 0.5, 0.2], [-0.7, 0.03, 0.4, 0.5]], 20, 24), B, [0, 1.95, -6.5]).add(box(2.3, 0.07, 0.5), N, [0, 0.55, -4.7]).add(cyl(0.11, 0.18, 0.7), N, [0, 1.75, -0.3]);
  for (const x of [-1, 1]) h.add(cap(0.055, 3.1), N, [x * 1.0, -1.42, 0.3], 1, [Math.PI / 2, 0, 0]).add(cyl(0.045, 0.045, 0.9), N, [x * 0.82, -1.05, 1.1], 1, [0, 0, x * 0.5]).add(cyl(0.045, 0.045, 0.9), N, [x * 0.82, -1.05, -0.6], 1, [0, 0, x * 0.5]).add(box(0.03, 0.2, 5.4), B, [x * 1.0, -0.12, -0.9], [0.5, 1, 0.42]);
  const q = h.mesh(hull(0.24, 0.3, 0.3)); q.userData.keepMaterial = true; root.add(q);
  root.add(new Shape().add(loft([[3.0, 0.1, 0.1, -0.12], [2.5, 0.6, 0.42, 0.02, 2.3], [1.4, 0.97, 0.7, 0.26, 2.4], [0.5, 1.03, 0.6, 0.42, 2.6], [0.1, 0.8, 0.3, 0.5]]), "#060a10").mesh(m.gloss));
  for (const x of [-1, 1]) root.add(lettering("GALACTIC FEDERATION", 2.9, 0.3, [x * 0.62, 0.42, -2.55], x, -0.13));
  const rotor = new Shape().add(cyl(0.3, 0.3, 0.16, 20), N); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; rotor.add(box(0.3, 0.035, 5.4), "#1a1d24", [Math.sin(a) * 2.8, 0.05, Math.cos(a) * 2.8], 1, [0, a, 0]); } const r = new THREE.Group(); r.add(rotor.mesh(m.paint)); const disc = new THREE.Mesh(new THREE.CircleGeometry(5.5, 64), new THREE.MeshBasicMaterial({ color: "#aab4c4", transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false })); disc.rotation.x = -Math.PI / 2; r.add(disc); r.position.y = 2.1; root.add(r);
  const fan = new Shape(); for (let i = 0; i < 9; i++) fan.add(box(0.03, 1.45, 0.1), "#1a1d24", [0, 0, 0], 1, [(i / 9) * Math.PI, 0, 0]); const tailRotor = fan.mesh(m.paint); tailRotor.position.set(0, 0.95, -6.5); root.add(tailRotor);
  const light = searchlight(5.5, 34); light.position.set(0, -0.95, 1.9); root.add(light); const a = glow("#ff2a3a", 2.4), b = glow("#3a6aff", 2.4); a.position.set(-0.6, -0.95, 0.9); b.position.set(0.6, -0.95, 0.9); root.add(a, b);
  return { root, rotor: r, tailRotor, light, lamps: [a, b], size: 5.5 };
}
/** A cone of light, soft at the edges. */
export function searchlight(r: number, l: number) { const g = new THREE.ConeGeometry(r, l, 36, 1, true); g.translate(0, -l / 2, 0); return new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: "varying vec2 u; varying vec3 n,e; void main(){ u=uv; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }", fragmentShader: "varying vec2 u; varying vec3 n,e; void main(){ float k=pow(abs(dot(normalize(n),normalize(e))),1.6); gl_FragColor=vec4(.72,.85,1.,k*pow(u.y,1.7)*.34); }" })); }
const signsOf = new Map<string, THREE.MeshStandardMaterial>();
/** Words on a hull. `side` is 1 on the left of the craft and -1 on the right. */
function lettering(text: string, w: number, h: number, at: [number, number, number], side: number, lean = 0, color = "#16306e") {
  const k = text + color; let m = signsOf.get(k); if (!m) { m = new THREE.MeshStandardMaterial({ map: canvasTex(1024, 104, (x) => { x.clearRect(0, 0, 1024, 104); x.fillStyle = color; x.font = "800 78px Figtree, Arial, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 512, 56, 1004); }), transparent: true, alphaTest: 0.3, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }); signsOf.set(k, m); }
  const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(...at); q.rotation.set(0, side * (Math.PI / 2 + lean), 0); q.userData.keepMaterial = true; return q;
}
/** The emblem of the Galactic Federation: one star, and three paths round it. */
export function emblem(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, line: string, star: string, back?: string) {
  x.save(); x.translate(cx, cy); if (back) { x.fillStyle = back; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); } x.strokeStyle = line; x.lineWidth = r * 0.075; x.beginPath(); x.arc(0, 0, r * 0.94, 0, 7); x.stroke(); x.lineWidth = r * 0.05;
  for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; x.beginPath(); x.ellipse(0, 0, r * 0.76, r * 0.27, a, 0, 7); x.stroke(); x.fillStyle = line; x.beginPath(); x.arc(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76, r * 0.075, 0, 7); x.fill(); }
  x.fillStyle = star; x.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, d = i % 2 ? r * 0.1 : r * 0.36; x.lineTo(Math.cos(a) * d, Math.sin(a) * d); } x.closePath(); x.fill(); x.restore();
}
let mk: THREE.Texture | null = null;
/** The picture on the Federation's cars: the side in the upper half, the emblem in the lower left. */
function livery() {
  if (mk) return mk; mk = canvasTex(2048, 1024, (x) => { x.clearRect(0, 0, 2048, 1024); x.fillStyle = "#16306e"; x.beginPath(); x.moveTo(0, 398); x.lineTo(2048, 398); x.lineTo(2048, 512); x.lineTo(0, 512); x.fill(); x.fillStyle = "#2f6bff"; x.fillRect(0, 380, 2048, 12); x.fillStyle = "#16306e"; x.font = "800 118px Figtree, Arial, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("GALACTIC FEDERATION", 1024, 262, 1240); emblem(x, 512, 768, 236, "#16306e", "#2f6bff"); }); mk.anisotropy = 16; return mk;
}
/** A patrol ship of the Federation: the Sentinel, with red and blue on its back and a searchlight under its nose. */
export function makePatrol(m: Mats): HeliMesh {
  const q = makeShip("sentinel", "#6fc4ff", m), a = glow("#ff2a3a", 5), b = glow("#3a6aff", 5); a.position.set(-0.9, 1.35, -1.9); b.position.set(0.9, 1.35, -1.9); const light = searchlight(6, 40); light.position.set(0, -0.6, 2); q.root.add(a, b, light);
  const none = new THREE.Group(); return { root: q.root, rotor: none, tailRotor: none, light, lamps: [a, b], size: 5.6, tick: q.tick };
}

export function makeCow(m: Mats, r: () => number) {
  const s = new Shape(), w = "#efe9df", b = r() < 0.5 ? "#1c1714" : "#5a3420";
  s.add(cap(0.42, 1.0, 14), w, [0, 1.02, 0], [0.95, 1, 1.05], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 5; i++) s.add(sph(0.26), b, [(r() < 0.5 ? -1 : 1) * 0.24, 1.0 + r() * 0.3, -0.6 + r() * 1.2], [0.75, 0.9 + r() * 0.3, 0.9]);
  for (const x of [-0.25, 0.25]) for (const z of [-0.6, 0.55]) s.add(cyl(0.085, 0.065, 0.75), w, [x, 0.4, z]).add(cyl(0.075, 0.08, 0.1), "#1a1512", [x, 0.05, z]);
  s.add(cap(0.16, 0.34), w, [0, 1.35, 0.92], 1, [0.95, 0, 0]).add(sph(0.2), b, [0, 1.52, 1.18], [0.85, 0.95, 1.2]).add(sph(0.14), "#e0a79a", [0, 1.42, 1.4], [0.95, 0.75, 0.8]);
  for (const x of [-1, 1]) s.add(sph(0.09), b, [x * 0.24, 1.6, 1.08], [1.5, 0.5, 0.8]).add(cone(0.035, 0.16, 7), "#d8ccb0", [x * 0.11, 1.74, 1.12], 1, [0, 0, -x * 0.5]).add(sph(0.025, 8, 6), "#000", [x * 0.135, 1.57, 1.31]);
  s.add(sph(0.16), "#e0a79a", [0, 0.66, -0.35], [1, 0.7, 1]).add(cyl(0.02, 0.02, 0.7, 5), w, [0, 0.95, -0.98], 1, [0.15, 0, 0]);
  const g = new THREE.Group(), me = s.mesh(m.rough); me.castShadow = true; g.add(me); return g;
}
