// Every World, running: the player, the camera, what the keys do, missions, and moving between worlds.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { MAX_DUST, MISSIONS, PAY, SIGNALS_PER_WORLD, WORLDS, beingOf, galaxyOf, galaxyWith, nextGalaxy, type Being, type BeingKey, type Galaxy, type Mission, type Save, type ShipKind, type WorldKey } from "../data";
import { DEEDS, DROPS, HOMES, PERKS, RENT_MAX, clampKarma, heatFor, jobPay, karmaName, karmaOk, makeJobs, priceFor, rent, shipOf, type Job, type PerkKey, type Site, type Step } from "../economy";
import { Sound } from "./audio";
import { loadBody, makeBeing, stranger, type Figure } from "./beings";
import { loadCar, makeShip, type ShipMesh } from "./craft";
import { Life, Sparks, blob, type Car, type Ctx, type Thing } from "./life";
import { Gates, Port, Traffic, buildHome, homeGround } from "./places";
import { makeTunnel } from "./shaders";
import { HOLE, Space } from "./space";
import { CEILING, EDGE, LINES, PITCH, Surface } from "./surface";
import { clamp, damp, glow, lerp, makeMats, rng, smooth, turn, type Mats } from "./util";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Mode = "foot" | "car" | "ship" | "space" | "tunnel";
export type Action = "enter" | "power" | "call" | "light" | "jump" | "shoot" | "camera";
export type Held = { x: number; y: number; run: boolean; up: boolean; down: boolean; beam: boolean; fire: boolean };
export type Hud = {
  mode: Mode; place: string; credits: number; karma: number; dust: number; heat: number; health: number; speed: number; alt: number; prompt: string | null; power: { name: string; ready: number; on: number };
  goal: { n: number; name: string; text: string; dist: number | null; left: number | null; job: boolean } | null; signals: [number, number]; light: boolean; nearShip: boolean; shipHere: boolean; flying: boolean; carrying: boolean;
};
export type Note = { kind: "say" | "gain" | "big" | "warn"; text: string; sub?: string };
type Opts = { being: BeingKey; save: Save; tier: "high" | "low"; marks: HTMLElement; map: HTMLCanvasElement; hud: (h: Hud) => void; note: (n: Note) => void; saved: (s: Save, why: "auto" | "mission") => void; busy: (label: string | null) => void };

/** Gets the first things you see ready, so nobody appears late. A file that fails is skipped, not waited for. */
export async function warm(being: BeingKey) { await Promise.race([Promise.allSettled([loadBody(being), loadCar("sedan"), loadCar("coupe"), loadCar("pickup")]), new Promise((f) => setTimeout(f, 12000))]); }
/** The lens: things rush past at the edges when you are fast, corners are a little darker, colours a little richer. */
const LENS = { uniforms: { tDiffuse: { value: null }, uRush: { value: 0 }, uHurt: { value: 0 }, uT: { value: 0 } }, vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
  fragmentShader: "varying vec2 u; uniform sampler2D tDiffuse; uniform float uRush,uHurt,uT; void main(){ vec2 d=u-.5; float r=length(d*vec2(1.25,1.)); vec3 c; if(uRush>.01){ c=vec3(0.); float k=uRush*smoothstep(.12,.75,r)*.11, j=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5); for(int i=0;i<9;i++){ float f=(float(i)+j)/9.; c+=texture2D(tDiffuse,u-d*k*f).rgb; } c/=9.; } else c=texture2D(tDiffuse,u).rgb; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.1); c=mix(c,c*c*(3.-2.*c),.22); c*=1.-smoothstep(.45,1.05,r)*.34; c=mix(c,vec3(l*1.1,0.,.02),uHurt*smoothstep(.3,.8,r)*.6); c+=(fract(sin(dot(gl_FragCoord.xy+uT,vec2(12.98,78.23)))*43758.5)-.5)*.018; gl_FragColor=vec4(c,1.); }" };

export class Game {
  held: Held = { x: 0, y: 0, run: false, up: false, down: false, beam: false, fire: false };
  save: Save; sound = new Sound(); mode: Mode = "foot"; paused = false;
  private gl: THREE.WebGLRenderer; private cam = new THREE.PerspectiveCamera(62, 1, 0.25, 9000); private comp: EffectComposer | null = null; private rp: RenderPass | null = null; private bloom: UnrealBloomPass | null = null; private lens: ShaderPass | null = null; private rush = 0; private mats: Mats; private keep: Set<THREE.Material>;
  private s: Surface | null = null; private life: Life | null = null; private sparks: Sparks | null = null; private space: Space | null = null; private tunnel: { scene: THREE.Scene; mesh: ReturnType<typeof makeTunnel>; t: number; to: Galaxy } | null = null; private gal: Galaxy;
  private being: Being; private fig!: Figure; private mask: Figure | null = null; private shade = blob(1.1, 1.1); private pos = V(); private vel = V(); private yaw = 0; private ground = true; private fly = false; private leaping = false;
  private cy = 0; private cp = -0.12; private dist = 5; private idleLook = 0; private shake = 0; private car: Car | null = null; private ship: ShipMesh; private sp = V(); private sv = V(); private sy = 0; private sPitch = 0; private roll = 0; private shipAt: "away" | "coming" | "here" = "away"; private shipTo = V(); private light = false; private psi = 0;
  private beamMesh: THREE.Mesh; private carry: Thing | null = null; private pw = { on: 0, rest: 0 }; private heat = 0; private quiet = 0; private health = 100; private hurtT = 9; private fireT = 0; private caught = 0;
  private sig: { p: THREE.Vector3; o: THREE.Group; i: number }[] = []; private column: THREE.Mesh; private mt = { left: null as number | null, base: 0, wasHot: false }; private t = 0; private raf = 0; private last = 0; private hudT = 0; private saveT = 0; private fps: number[] = []; private ratio: number; private mapBase: HTMLCanvasElement | null = null; private marks: { el: HTMLElement; tag: HTMLElement }[] = []; private busy = false; private spaceT = 0; private r = rng(99); private entry = 0; private dead = false; private lost = false; private entered = 0;
  private kind: ShipKind; private port: Port | null = null; private sky: Traffic | null = null; private gates: Gates; private home: { at: THREE.Vector3; o: THREE.Group } | null = null; private guest: ReturnType<Life["guest"]> | null = null; private deedT = 0; 
  /** The job you are on, the step you are at, and the seconds left. */
  job: { j: Job; i: number; left: number | null } | null = null; offers: Job[] = [];

  constructor(private canvas: HTMLCanvasElement, private o: Opts) {
    this.save = o.save; this.being = beingOf(o.being); this.save.being = this.being.key; this.kind = this.save.ship ?? this.being.ship; this.gal = galaxyWith(o.save.world);
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); this.gl.toneMapping = THREE.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.1; this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.info.autoReset = true;
    this.ratio = Math.min(window.devicePixelRatio || 1, o.tier === "high" ? 1.75 : 1.35); this.mats = makeMats(); this.keep = new Set(Object.values(this.mats));
    if (o.tier === "high") { this.comp = new EffectComposer(this.gl, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 })); this.rp = new RenderPass(new THREE.Scene(), this.cam); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.6, 1); this.comp.addPass(this.rp); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass()); this.lens = new ShaderPass(LENS); this.comp.addPass(this.lens); }
    this.fig = makeBeing(this.being.key, this.mats); this.ship = makeShip(this.kind, this.shipColor(), this.mats); this.gates = new Gates(this.mats);
    const bg = new THREE.CylinderGeometry(1.2, 8, 1, 32, 1, true); bg.translate(0, -0.5, 0);
    this.beamMesh = new THREE.Mesh(bg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(this.being.color) } }, vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying vec2 u; uniform float uT; uniform vec3 uC; void main(){ float r=.5+.5*sin(u.y*34.-uT*14.); float a=(.16+.2*r)*smoothstep(0.,.25,u.y)*(.6+.6*u.y); gl_FragColor=vec4(uC*1.4,a); }" })); this.beamMesh.visible = false;
    const cg = new THREE.CylinderGeometry(3.2, 3.2, 260, 28, 1, true); cg.translate(0, 130, 0);
    this.column = new THREE.Mesh(cg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 } }, vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying vec2 u; uniform float uT; void main(){ float a=pow(1.-u.y,3.)*(.2+.1*sin(u.y*90.-uT*5.)); gl_FragColor=vec4(.83,.97,.17,a); }" }));
    for (let i = 0; i < 7; i++) { const el = document.createElement("div"), tag = document.createElement("span"); el.className = "ew-mark"; el.append(document.createElement("i"), tag); el.style.display = "none"; o.marks.append(el); this.marks.push({ el, tag }); }
    this.resize(); this.load(this.save.world, "start"); this.missionStart(true);
    canvas.addEventListener("webglcontextlost", this.onLost);
  }
  private onLost = (e: Event) => { e.preventDefault(); this.lost = true; this.o.note({ kind: "warn", text: "The graphics stopped. Reload the page to go on. Your progress is saved." }); };

  // ——— worlds ———
  private load(key: WorldKey, how: "start" | "fall") {
    this.s?.free(this.keep); this.space?.free(this.keep); this.space = null; this.life = null;
    const s = (this.s = new Surface(key, this.mats, this.o.tier, this.gl)); this.life = new Life(s, this.mats, this.o.tier); this.life.onDown = (x) => { if (x.agent) { if (this.has("dread")) this.gain(60, "They fear you"); } else this.deed("hit"); }; this.guest = null; this.port = new Port(s, this.mats, this.o.tier, this.kind); this.sky = new Traffic(s.scene, this.mats, this.o.tier === "high" ? 6 : 3, (i, r) => ({ c: V((r() - 0.5) * 300, s.city ? 150 + i * 22 : 70 + i * 24, (r() - 0.5) * 300), r: 210 + r() * 330, speed: 24 + r() * 26 })); this.gates.into(s.scene); this.home = null; this.raiseHome(); this.makeOffers(); this.sparks = new Sparks(s.scene); this.save.world = key; this.gal = galaxyWith(key);
    s.scene.add(this.fig.root, this.shade, this.ship.root, this.beamMesh, this.column); this.ship.root.visible = false; this.shipAt = "away"; this.car = null; this.carry = null; this.heat = 0; this.light = false; this.fly = false; if (this.mask) s.scene.add(this.mask.root);
    const got = new Set(this.save.signals[key] ?? []); this.sig = s.signals.flatMap((p, i) => { if (got.has(i)) return []; const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), new THREE.MeshBasicMaterial({ color: "#e8ff7a", toneMapped: false })); c.scale.y = 1.6; g.add(c, glow("#d3f82b", 6, 0.75)); g.position.copy(p); s.scene.add(g); return [{ p, o: g, i }]; });
    if (how === "start") { this.mode = "foot"; this.pos.copy(this.atHomeDoor() ?? s.spawn); this.pos.y = s.floor(this.pos.x, this.pos.z, this.pos.y + 3); this.vel.set(0, 0, 0); this.yaw = this.cy = s.face; this.cp = -0.1; this.fig.root.visible = true; }
    else { this.mode = "ship"; this.shipAt = "here"; this.sp.set(s.spawn.x - 60, CEILING - 130, s.spawn.z + 170); this.cy = this.sy = Math.atan2(s.spawn.x - this.sp.x, s.spawn.z - this.sp.z); this.cp = -0.55; this.sv.set(Math.sin(this.cy) * 60, -45, Math.cos(this.cy) * 60); this.fig.root.visible = false; this.ship.root.visible = true; this.entry = 1; }
    this.drawMap(); this.entered = this.t;
    if (!this.save.seen.includes(key)) { this.save.seen.push(key); if (how === "fall" || key !== "earth") { this.gain(PAY.world, ""); this.o.note({ kind: "big", text: WORLDS[key].name, sub: `${WORLDS[key].say}. New world, +${PAY.world}` }); } } else if (how === "fall") this.o.note({ kind: "big", text: WORLDS[key].name, sub: WORLDS[key].say });
  }
  /** Heavy work behind a short fade, so the picture never freezes half way. */
  private change(label: string, f: () => void) { if (this.busy) return; this.busy = true; this.o.busy(label); setTimeout(() => { if (this.dead) return; try { f(); this.frame(0); } finally { this.busy = false; this.last = performance.now(); setTimeout(() => this.o.busy(null), 120); } }, 420); }
  private toSpace() {
    const key = this.s!.world.key; this.change("Leaving " + WORLDS[key].name, () => {
      const env = this.s!.env; this.detach(); this.s!.env = null; this.s!.free(this.keep); this.s = null; this.life = null; const b = this.gal.bodies.find((x) => x.land === key)!; const m = this.mission?.ask, to = this.gal.bodies.find((x) => x.land && x.land !== key && m && "world" in m && x.land === m.world);
      // Come out with the world you left on one side, looking at where you go next.
      const from = V(...b.at), dir = (to ? V(...to.at) : V(...this.gal.hole)).sub(from).normalize(), side = V(-dir.z, 0, dir.x).normalize(); this.enterSpace(this.gal, env, from.addScaledVector(side, b.r * 1.75).addScaledVector(dir, -b.r * 2.1).add(V(0, b.r * 0.35, 0)), dir);
    });
  }
  private detach() { for (const x of [this.fig.root, this.shade, this.ship.root, this.beamMesh, this.column, this.mask?.root]) x?.removeFromParent(); this.beamMesh.visible = false; }
  private enterSpace(g: Galaxy, env: THREE.Texture | null, at: THREE.Vector3, dir: THREE.Vector3) {
    this.gal = g; this.space = new Space(g, this.o.tier, env); this.space.scene.add(this.ship.root); { const land = g.bodies.filter((b) => b.land); this.sky = new Traffic(this.space.scene, this.mats, this.o.tier === "high" ? 6 : 3, (i, r) => { const b = land[i % land.length]; return { c: V(...b.at), r: b.r * (1.6 + r() * 1.3), speed: 26 + r() * 20 }; }); } this.ship.root.visible = true; this.mode = "space"; this.sp.copy(at); this.cy = this.sy = Math.atan2(dir.x, dir.z); this.cp = this.sPitch = Math.asin(dir.y); this.sv.copy(dir).multiplyScalar(60); this.heat = 0; this.light = false; this.spaceT = 0; this.mapBase = null; this.o.note({ kind: "big", text: g.name, sub: g.say });
  }
  private intoHole() {
    const to = nextGalaxy(this.gal.key), mesh = makeTunnel(), scene = new THREE.Scene(); scene.add(mesh); this.tunnel = { scene, mesh, t: 0, to }; this.mode = "tunnel"; this.light = false; this.sound.cue("hole"); this.o.note({ kind: "say", text: "Do not be afraid. You are not falling. You are being read." });
  }
  private outOfHole() {
    const g = this.tunnel!.to, env = this.space!.scene.environment; this.ship.root.removeFromParent(); this.space!.free(this.keep); this.tunnel!.mesh.material.dispose(); this.tunnel!.mesh.geometry.dispose(); this.tunnel = null; const b = g.bodies[0]; const at = V(b.at[0] - b.r * 1.2, b.at[1] + b.r * 1.1, b.at[2] + b.r * 5.2); this.enterSpace(g, env, at, V(...b.at).sub(at).normalize()); this.gain(0, "");
  }

  // ——— what the player asks for ———
  look(dx: number, dy: number) { const k = this.mode === "space" ? 0.8 : 1; this.cy -= dx * k; this.cp = clamp(this.cp - dy * k, this.mode === "foot" && !this.fly ? -1.2 : -1.4, this.mode === "foot" && !this.fly ? 0.75 : 1.4); this.idleLook = 0; }
  private aim() { return V(Math.sin(this.cy) * Math.cos(this.cp), Math.sin(this.cp), Math.cos(this.cy) * Math.cos(this.cp)); }
  act(a: Action) {
    this.sound.wake(); if (this.paused || this.busy || this.caught > 0) return;
    if (a === "jump") { if (this.mode === "foot" && this.ground) { this.vel.y = this.being.jump * (this.has("spring") ? 1.33 : 1) * Math.sqrt(this.s!.world.gravity / 20) * 1.05; this.ground = false; this.sound.cue("jump"); } }
    else if (a === "enter") this.enter(); else if (a === "power") this.power(); else if (a === "call") this.callShip(); else if (a === "shoot") this.shoot();
    else if (a === "light" && this.mode === "space") { if (this.light) this.light = false; else if (this.space!.limit(this.sp) < 170) this.o.note({ kind: "warn", text: "Too close to a world. Get some distance first." }); else { this.light = true; this.sound.cue("light"); this.done("light"); } }
  }
  private shoot() {
    if (this.fireT > 0 || !this.s || this.mode === "space" || this.mode === "tunnel") return; this.fireT = this.has("twin") ? 0.12 : 0.24; const d = this.aim(), from = this.mode === "ship" ? this.sp.clone().addScaledVector(d, 4.6).add(V(0, -0.6, 0)) : this.mode === "car" ? this.car!.pos.clone().add(V(0, 1.6, 0)).addScaledVector(d, 2.4) : this.pos.clone().add(V(0, this.fig.height * 0.75, 0)).addScaledVector(d, 0.8);
    // Aim at what the middle of the screen looks at.
    const c = this.cam.position, far = c.clone().addScaledVector(d, 90); const t = this.s.blocked(c, far, 0.08); const to = t ? c.clone().lerp(far, t) : far; let dir = to.sub(from).normalize(); if (dir.dot(d) < 0.6) dir = d; let best: Thing | null = null, bd = 0.985; for (const x of this.life!.things()) { const q = V(x.pos.x, x.pos.y + x.tall * 0.5, x.pos.z).sub(from), l = q.length(); if (l > 70 || (x.kind === "car" && x.role === "yours")) continue; const k = q.normalize().dot(dir); if (k > bd) { bd = k; best = x; } } for (const h of this.life!.helis) { const q = h.pos.clone().sub(from).normalize(); if (q.dot(dir) > 0.975) { dir = q; best = null; } } if (best) dir = V(best.pos.x, best.pos.y + best.tall * 0.5, best.pos.z).sub(from).normalize();
    this.life!.shoot(from, dir, true, this.being.color); this.sound.cue("shot"); if (this.mode === "foot") this.yaw = this.cy;
  }
  private enter() {
    const s = this.s; if (!s) return;
    if (this.mode === "car") { const c = this.car!; if (Math.hypot(c.vel.x, c.vel.z) > 16) { this.o.note({ kind: "warn", text: "Slow down first." }); return; } this.pos.set(c.pos.x + Math.cos(c.yaw) * 2, c.pos.y + 0.2, c.pos.z - Math.sin(c.yaw) * 2); s.push(this.pos, 0.45, 1.6); c.role = "parked"; c.go = 0; this.car = null; this.onFoot(); this.sound.cue("door"); return; }
    if (this.mode === "ship") { this.drop(); this.pos.set(this.sp.x, this.sp.y - 1.6, this.sp.z); this.onFoot(); this.vel.set(0, -3, 0); this.ground = false; this.shipAt = "here"; this.shipTo.copy(this.sp); this.sound.cue("door"); return; }
    if (this.mode !== "foot") return;
    if (this.nearShip()) { this.board(); return; }
    const berth = this.port?.near(this.pos); if (berth) { this.port!.take(berth); this.swapShip(berth.kind); this.sp.copy(berth.pos); this.sy = berth.yaw; this.ship.root.visible = true; if (!this.owns(berth.kind)) { this.deed("ship"); this.noticed(1.2); this.o.note({ kind: "gain", text: `You took the ${shipOf(berth.kind).name}` }); } this.board(); return; }
    const c = this.nearCar(); if (!c) return;
    if (c.role === "traffic") { this.noticed(0.55); this.deed("take"); } if (c.role === "agent") this.noticed(1);
    if (c.mesh.siren) c.mesh.siren.forEach((q) => (q.visible = false)); c.role = "yours"; c.loose = false; c.vel.set(Math.sin(c.yaw) * c.go, 0, Math.cos(c.yaw) * c.go); this.car = c; this.mode = "car"; this.fig.root.visible = false; if (this.mask) this.mask.root.visible = false; this.fly = false; this.cy = c.yaw; this.cp = -0.16; this.sound.cue("door"); this.done("drive");
  }
  private onFoot() { this.mode = "foot"; this.vel.set(0, 0, 0); (this.mask ?? this.fig).root.visible = true; this.yaw = this.cy; }
  private board() { this.mode = "ship"; this.shipAt = "here"; this.fig.root.visible = false; if (this.mask) this.mask.root.visible = false; this.fly = false; this.sv.set(0, 9, 0); this.cp = -0.12; this.sound.cue("arrive"); this.done("board"); }
  private nearShip() { return this.shipAt === "here" && this.ship.root.visible && Math.hypot(this.sp.x - this.pos.x, this.sp.z - this.pos.z) < this.ship.size + 3.8 && Math.abs(this.sp.y - this.pos.y) < 11; }
  private nearCar() { let b: Car | null = null, d = 4.4; for (const c of this.life?.cars ?? []) { const q = c.pos.distanceTo(this.pos); if (q < d && !c.held && !c.gone) { d = q; b = c; } } return b; }
  private callShip() {
    if (!this.s || this.mode === "ship") return; if (this.mode === "car") { this.o.note({ kind: "warn", text: "Get out of the car first." }); return; } if (this.shipAt === "coming") return;
    this.psi = 2.1; this.sound.cue("call"); this.sparks!.at(this.pos.clone().add(V(0, this.fig.height + 0.3, 0)), 5, this.being.color); this.o.note({ kind: "say", text: "Your ship heard you." });
    if (this.shipAt === "away") this.sp.set(this.pos.x - Math.sin(this.cy) * 160, Math.min(CEILING - 80, this.pos.y + 330), this.pos.z - Math.cos(this.cy) * 160); this.shipAt = "coming"; this.ship.root.visible = true; this.sv.set(0, 0, 0);
    // A free place to hover, close by and in view.
    let best = V(this.pos.x, this.pos.y + 34, this.pos.z), bs = 1e9; for (let i = 0; i < 24; i++) { const a = this.cy + ((i % 12) - 6) * 0.52, d = i < 12 ? 9 : 16, x = this.pos.x + Math.sin(a) * d, z = this.pos.z + Math.cos(a) * d, f = this.s.floor(x, z, 999), p = V(x, f + (this.kind === "orb" ? 4 : 3.4), z), q = p.clone(); if (f < -50 || (this.s.liquid && f < this.s.liquid.y) || this.s.push(q, 3.6, 4) || Math.abs(f - this.pos.y) > 7) continue; const k = Math.abs(a - this.cy) + d * 0.05 + Math.abs(f - this.pos.y); if (k < bs) { bs = k; best = p; } } this.shipTo.copy(best);
  }
  private power() {
    const b = this.being; if (this.mode !== "foot" || !this.s) { this.o.note({ kind: "warn", text: `${b.powerName} works on foot.` }); return; }
    if (b.power === "lift" && this.carry) { this.throwIt(); return; } if (this.pw.on > 0) { this.pw.on = 0; this.endPower(); return; } if (this.pw.rest > 0) return;
    if (b.power === "lift") { let best: Thing | null = null, bd = 30; for (const x of this.life!.things()) { const q = V(x.pos.x - this.pos.x, x.pos.y - this.pos.y, x.pos.z - this.pos.z), d = q.length(), k = q.normalize().dot(this.aim()); if (d > 34 || (k < 0.35 && d > 7)) continue; const w = d * (1.7 - k) * (x.kind === "car" ? 0.7 : 1); if (w < bd) { bd = w; best = x; } } if (!best) { this.o.note({ kind: "warn", text: "Nothing near enough to lift." }); return; } this.carry = best; best.held = true; best.loose = false; if (best.kind === "car" && best.role === "traffic") best.role = "parked"; this.noticed(0.4); }
    if (b.power === "shift") { this.mask = makeBeing("human", this.mats, stranger(this.r)); this.s.scene.add(this.mask.root); this.fig.root.visible = false; this.heat = 0; this.sparks!.at(this.pos.clone().add(V(0, 1, 0)), 5, b.color); this.o.note({ kind: "gain", text: "Nobody knows you" }); }
    if (b.power === "fly") { this.fly = true; this.vel.y = 6; this.ground = false; }
    if (b.power === "leap") { const d = this.aim(); this.vel.set(Math.sin(this.cy) * 26, 25 * Math.sqrt(this.s.world.gravity / 20) + Math.max(0, d.y) * 14, Math.cos(this.cy) * 26); this.ground = false; this.leaping = true; this.blast(this.pos, 5, 10); }
    if (b.power === "blink") { const from = this.pos.clone(); let to: THREE.Vector3 | null = null; for (let d = 30; d >= 6 && !to; d -= 2) { const p = V(from.x + Math.sin(this.cy) * d, from.y + Math.max(0, Math.sin(this.cp)) * d, from.z + Math.cos(this.cy) * d), h = this.s.height(p.x, p.z); p.y = Math.max(p.y, h); const q = p.clone(); if (h > -60 && !this.s.push(q, 0.5, 1.8)) to = p; } if (!to) { this.o.note({ kind: "warn", text: "No room over there." }); return; } this.sparks!.at(from.add(V(0, 1, 0)), 6, b.color); this.pos.copy(to); this.sparks!.at(to.clone().add(V(0, 1, 0)), 6, b.color); }
    this.pw.on = b.lasts; if (!b.lasts) this.pw.rest = this.restTime(); this.sound.cue(b.power === "blink" ? "blink" : "power");
  }
  private restTime() { return this.being.rest * (this.has("mind") ? 0.5 : 1); }
  private endPower() { this.pw.rest = this.restTime(); this.pw.on = 0; this.fly = false; if (this.mask) { this.mask.root.removeFromParent(); this.mask.free(); this.mask = null; if (this.mode === "foot") this.fig.root.visible = true; this.sparks?.at(this.pos.clone().add(V(0, 1, 0)), 5, this.being.color); } if (this.being.power === "lift") this.drop(); }
  private throwIt() { const x = this.carry!; this.carry = null; const d = this.aim(); d.y += 0.18; this.life!.fling(x, d.normalize().multiplyScalar(x.kind === "car" ? 34 : 30)); this.sound.cue("shot"); this.pw.on = 0; this.pw.rest = this.restTime(); }
  private drop() { if (this.carry) { this.life?.fling(this.carry, this.sv.clone().multiplyScalar(0.4)); this.carry = null; } }
  private blast(p: THREE.Vector3, rad: number, f: number) { this.life!.blast(p.clone(), rad, f, this.ctx(), this.car); this.sparks!.at(p.clone().add(V(0, 0.4, 0)), rad * 0.9, this.being.color); }

  // ——— being noticed ———
  private noticed(n: number) { if (!this.s?.city || this.mask) return; const was = Math.ceil(this.heat); if (this.atHome()) return; this.heat = Math.min(5, this.heat + n * heatFor(this.save.karma)); this.quiet = 0; if (was === 0 && this.heat > 0) this.o.note({ kind: "warn", text: "You have been noticed" }); }
  private hurt(n: number) { if (this.caught > 0 || (this.pw.on > 0 && this.being.power === "shift")) return; this.health -= n * (this.mode === "ship" ? 0.7 / shipOf(this.kind).hull : 1) * (this.has("heart") ? 0.5 : 1); this.hurtT = 0; this.shake = Math.min(1, this.shake + 0.35); if (this.health <= 0) { this.health = 0; this.caught = 3; this.sound.cue("caught"); this.o.note({ kind: "big", text: "Caught", sub: "They let you go. They kept some of your credits." }); } }
  private release() { this.drop(); if (this.pw.on > 0) this.endPower(); if (this.car) { this.car.role = "parked"; this.car.go = 0; this.car = null; } this.heat = 0; this.health = 100; this.save.credits = Math.max(0, this.save.credits - Math.min(250, Math.floor(this.save.credits * 0.1))); if (this.job) this.dropJob(); this.shipAt = "away"; this.ship.root.visible = false; this.onFoot(); this.pos.copy(this.s!.spawn); this.pos.y = this.s!.floor(this.pos.x, this.pos.z, this.pos.y + 3); this.cy = this.yaw = this.s!.face; this.mt.left = null; }
  private ctx(): Ctx {
    const m = this.mode === "ship" ? "ship" : this.mode === "car" ? "car" : "foot", at = m === "ship" ? this.sp : m === "car" ? this.car!.pos : this.pos, v = m === "ship" ? this.sv : m === "car" ? this.car!.vel : this.vel;
    return { me: at, meVel: v, mode: m, car: this.car, heat: this.heat, hidden: !!this.mask || this.caught > 0, calm: this.has("grace"), hurt: (n) => this.hurt(n), noticed: (n) => this.noticed(n), boom: (p, z, c) => this.sparks!.at(p, z, c), sound: (k, p) => this.sound.cue(k, clamp(1.1 - p.distanceTo(this.cam.position) / 90, 0, 1)) };
  }

  // ——— missions ———
  /** The world you stand on, if any, and the ship you fly now. */
  get world(): WorldKey | null { return this.s?.world.key ?? null; }
  get flying() { return this.kind; }
  private has(k: PerkKey) { return this.save.perks.includes(k); }
  private get run() { return this.being.run * (this.has("spring") ? 1.25 : 1); }
  private shipColor() { return this.kind === this.being.ship ? this.being.color : shipOf(this.kind).color; }
  // ——— credits, karma, ships and home ———
  private deed(k: keyof typeof DEEDS) {
    const n = DEEDS[k]; if (!n || (n < 0 && k === "hit" && this.t - this.deedT < 1.2)) return; if (k === "hit") this.deedT = this.t; this.addKarma(n);
  }
  private addKarma(n: number) { const was = this.save.karma, now = (this.save.karma = clampKarma(was + n)); if (now === was) return; if (karmaName(now) !== karmaName(was)) this.o.note({ kind: "big", text: karmaName(now), sub: now > was ? "They heard what you did. Doors open, and things cost less." : "Word gets around. Trouble comes faster now." }); else this.o.note({ kind: n > 0 ? "gain" : "warn", text: `Karma ${n > 0 ? "+" : ""}${now - was}` }); }
  /** Pays if there is enough. */
  private pay(n: number) { if (this.save.credits < n) return false; this.save.credits -= n; this.sound.cue("mission"); this.o.saved(this.save, "mission"); return true; }
  /** Every one of these gives back what went wrong, or null when it worked. */
  buyShip(k: ShipKind): string | null {
    const x = shipOf(k), cost = priceFor(x.price, this.save.karma); if (this.owns(k)) return this.useShip(k); if (!karmaOk(x.karma, this.save.karma)) return x.karma! > 0 ? `They only sell it to the kind. You need ${x.karma} karma.` : `They only sell it to the feared. You need ${x.karma} karma.`; if (!this.pay(cost)) return `You need ${(cost - this.save.credits).toLocaleString("en-US")} more credits.`; this.save.ships.push(k); return this.useShip(k);
  }
  owns(k: ShipKind) { return k === this.being.ship || this.save.ships.includes(k); }
  useShip(k: ShipKind): string | null { if (!this.owns(k)) return "You do not own this ship."; this.save.ship = k === this.being.ship ? null : k; this.swapShip(k); this.o.saved(this.save, "auto"); return null; }
  private swapShip(k: ShipKind) { if (k === this.kind) return; this.kind = k; const old = this.ship.root, to = old.parent, vis = old.visible; old.removeFromParent(); this.ship = makeShip(k, this.shipColor(), this.mats); this.ship.root.visible = vis; to?.add(this.ship.root); (this.beamMesh.material as THREE.ShaderMaterial).uniforms.uC.value.set(this.shipColor()); }
  buyPerk(k: PerkKey): string | null { const x = PERKS.find((q) => q.key === k)!, cost = priceFor(x.price, this.save.karma); if (this.has(k)) return null; if (!karmaOk(x.karma, this.save.karma)) return `You need ${x.karma} karma for this.`; if (!this.pay(cost)) return `You need ${(cost - this.save.credits).toLocaleString("en-US")} more credits.`; this.save.perks.push(k); return null; }
  /** Builds a home in front of you, or makes the one you have bigger. */
  growHome(): string | null {
    const s = this.s; if (!s) return "Land on a world first."; const w = s.world.key, h = this.save.homes[w], step = HOMES[h?.level ?? 0]; if (!step) return "Your home is as big as it gets."; const cost = priceFor(step.price, this.save.karma);
    if (this.save.credits < cost) return `You need ${(cost - this.save.credits).toLocaleString("en-US")} more credits.`; let x = h?.x ?? 0, z = h?.z ?? 0; if (!h) { if (this.mode !== "foot") return "Stand on the ground where you want to live."; x = this.pos.x + Math.sin(this.cy) * 17; z = this.pos.z + Math.cos(this.cy) * 17; const g = homeGround(s, x, z); if ("why" in g) return g.why; }
    this.pay(cost); this.save.homes[w] = { x, z, level: (h?.level ?? 0) + 1 }; this.raiseHome(); if (this.home) this.sparks!.at(this.home.at.clone().add(V(0, 5, 0)), 14, this.being.color); this.o.note({ kind: "big", text: step.name, sub: `Your home on ${s.world.name}` }); this.o.saved(this.save, "mission"); return null;
  }
  private raiseHome() { const s = this.s!, h = this.save.homes[s.world.key]; if (!h) return; this.homeY ??= new Map(); let y = this.homeY.get(s); if (y === undefined) { const g = homeGround(s, h.x, h.z); y = "y" in g ? g.y : s.height(h.x, h.z) + 1; this.homeY.set(s, y); } this.home?.o.removeFromParent(); this.home = { at: V(h.x, y, h.z), o: buildHome(s, this.mats, h, y, this.being.color, this.o.tier === "high") }; }
  private homeY: Map<Surface, number> | undefined;
  private atHomeDoor() { return this.home ? this.home.at.clone().add(V(0, 1, 3)) : null; }
  private atHome() { return !!this.home && Math.hypot(this.home.at.x - this.pos.x, this.home.at.z - this.pos.z) < 13 && Math.abs(this.home.at.y - this.pos.y) < 9; }
  private living(dt: number) { // homes save up credits, and nobody follows you in
    let per = 0; for (const h of Object.values(this.save.homes)) per += rent(h.level); if (per) { this.owed += (per * dt) / 60; if (this.owed >= 1) { const n = Math.floor(this.owed); this.owed -= n; this.save.safe = Math.min(RENT_MAX, this.save.safe + n); } }
    if (this.mode === "foot" && this.atHome()) { if (this.save.safe >= 10) { const n = this.save.safe; this.save.safe = 0; this.gain(n, "Your home saved up"); } if (this.heat > 0) { this.heat = 0; this.o.note({ kind: "gain", text: "Safe at home" }); this.done("escape"); } }
  }
  private owed = 0;

  // ——— jobs ———
  private site(): Site { const s = this.s!, r = this.r, from = this.pos.lengthSq() > 1 ? this.pos : s.spawn; return { world: s.world.key, city: s.city, from: { x: from.x, y: from.y, z: from.z }, places: s.places, ground: (x, z) => Math.max(...[[0, 0], [15, 0], [-15, 0], [0, 15], [0, -15]].map(([a, b]) => s.floor(x + a, z + b, 999))),
    street: () => { const a = (Math.floor(r() * (2 * LINES + 1)) - LINES) * PITCH, k = (Math.floor(r() * 2 * LINES) - LINES + 0.25 + r() * 0.5) * PITCH; return r() < 0.5 ? { x: a, y: 0, z: k } : { x: k, y: 0, z: a }; },
    spot: (n, lo, hi) => { for (let i = 0; i < 400; i++) { const a = r() * 6.283, d = lo + r() * (hi - lo), x = n.x + Math.cos(a) * d, z = n.z + Math.sin(a) * d, y = s.world.key === "nimbus" ? s.floor(x, z, 999) : s.height(x, z); if (y < -50 || Math.hypot(x, z) > EDGE - 80 || (s.liquid && y < s.liquid.y + 1.5) || s.push(V(x, y, z), 1.5, 2)) continue; return { x, y, z }; } return { x: s.spawn.x, y: s.spawn.y, z: s.spawn.z }; } }; }
  makeOffers() { if (this.s) this.offers = makeJobs(this.site(), this.r); }
  startJob(i: number): string | null { const j = this.offers[i]; if (!j || !this.s) return "Land on a world to find work."; if (this.caught > 0) return "Not now."; this.endGuest(); this.job = { j, i: 0, left: j.within ?? null }; if (j.heat) this.noticed(j.heat); this.stepOn(); this.o.note({ kind: "say", text: j.line }); return null; }
  dropJob() { this.job = null; this.endGuest(); this.makeOffers(); }
  private endGuest() { if (this.guest) { this.life?.remove(this.guest); this.guest = null; } }
  private stepOn() { const b = this.job; if (!b || !this.s) return; const p = b.j.steps[b.i]; this.endGuest(); if (p.world !== this.s.world.key) return; if ((b.j.kind === "taxi" || b.j.kind === "rescue") && b.i === 0) this.guest = this.life!.guest(V(p.x + (b.j.kind === "taxi" ? 7 : 0), p.y, p.z), V(this.pos.x, 0, this.pos.z)); }
  private stepAt(p: Step) { if (p.x || p.y || p.z) return V(p.x, p.y, p.z); const q = this.s && this.s.world.key === p.world ? this.s.places[DROPS[p.world].place] : null; return q ? q.clone() : V(); }
  private working(dt: number) {
    const b = this.job, s = this.s; if (!b || !s) return; if (b.left !== null && (b.left -= dt) <= 0) { this.o.note({ kind: "warn", text: `${b.j.name}: out of time` }); this.sound.cue("caught"); this.dropJob(); return; }
    const p = b.j.steps[b.i]; if (p.world !== s.world.key) return; const at = this.stepAt(p), me = this.ctx().me, d = Math.hypot(at.x - me.x, at.z - me.z), v = this.ctx().meVel.length();
    if (p.by !== "any" && this.mode !== p.by) return; if (p.ring ? Math.hypot(d, p.by === "ship" ? at.y - me.y : 0) > p.r : d > p.r || Math.abs(at.y - me.y) > 11 || this.mode === "ship") return; if (p.stop && v > 3.5) return;
    b.i++; this.sound.cue("signal"); this.sparks!.at(at.clone().add(V(0, 1, 0)), 6, "#d3f82b"); if (b.i < b.j.steps.length) { if (!p.ring) this.o.note({ kind: "gain", text: b.j.kind === "taxi" ? "They got in" : b.j.kind === "rescue" ? "They are with you" : "Got it" }); this.stepOn(); return; }
    const pay = jobPay(b.j, b.left, shipOf(this.kind).pay); this.job = null; this.endGuest(); if (b.j.kind === "taxi") this.life!.guest(V(at.x + 7, at.y, at.z), me); this.save.jobs++; this.gain(pay, ""); if (b.j.karma) this.save.karma = clampKarma(this.save.karma + b.j.karma); this.o.note({ kind: "big", text: b.j.name, sub: `Done, +${pay.toLocaleString("en-US")} credits${b.j.karma ? `, ${b.j.karma > 0 ? "+" : ""}${b.j.karma} karma` : ""}` }); this.sound.cue("mission"); this.makeOffers(); this.o.saved(this.save, "mission");
  }
  /** Where to go for something on another world: that planet, or the black hole on the way to it. */
  private towards(world: WorldKey): { at: THREE.Vector3; r: number; label: string } | null { if (!this.space) return null; const b = this.gal.bodies.find((x) => x.land === world); return b ? { at: V(...b.at), r: b.r, label: b.name } : { at: this.space.hole, r: 0, label: "Black hole" }; }
  /** A picture of what you see now, without the buttons. */
  photo(): Promise<Blob | null> { this.draw(); return new Promise((f) => this.canvas.toBlob(f, "image/jpeg", 0.92)); }

  // ——— the story ———
  get mission(): Mission | undefined { return MISSIONS[this.save.mission]; }
  private missionStart(first = false) { const m = this.mission; if (!m) return; this.mt = { left: null, base: this.save.beamed, wasHot: false }; if (m.heat && this.s?.city && !first) this.heat = Math.max(this.heat, m.heat); this.o.note({ kind: "say", text: m.say }); }
  private done(what: Mission["ask"]["do"], extra?: string) {
    const m = this.mission; if (!m || m.ask.do !== what) return; if (m.ask.do === "land" && m.ask.world !== extra) return; if (m.ask.do === "galaxy" && m.ask.galaxy !== extra) return;
    this.save.mission++; this.mt.left = null; this.sound.cue("mission"); this.save.dust = Math.min(MAX_DUST, this.save.dust + m.pay); this.save.credits = Math.min(MAX_DUST, this.save.credits + m.pay); this.save.karma = clampKarma(this.save.karma + DEEDS.mission); const end = this.save.mission >= MISSIONS.length; this.o.note({ kind: "big", text: end ? "Every world is yours" : m.name, sub: end ? `You finished the story, +${m.pay}. The universe stays open.` : `Done, +${m.pay} credits` }); this.o.saved(this.save, "mission"); setTimeout(() => { if (!this.dead) this.missionStart(); }, 2600);
  }
  private target(): { at: THREE.Vector3; r: number; label: string } | null { // where the marker stands now
    if (this.job) { const p = this.job.j.steps[this.job.i]; if (this.s) return p.world === this.s.world.key ? { at: this.stepAt(p), r: p.r, label: p.label } : null; return this.towards(p.world); }
    const m = this.mission; if (!m) return null; const a = m.ask, s = this.s;
    const world = a.do === "reach" || a.do === "land" ? a.world : a.do === "drive" || a.do === "board" || a.do === "beam" || a.do === "escape" ? "earth" : null;
    if (s) { if (a.do === "reach" && s.world.key === a.world) return { at: s.places[a.at], r: a.r, label: m.name }; if (a.do === "beam" && s.city) return { at: s.places.farm, r: 0, label: "Farm" }; return null; }
    if (this.space) { if (world) { const b = this.gal.bodies.find((x) => x.land === world); if (b) return { at: V(...b.at), r: b.r, label: b.name }; return { at: this.space.hole, r: 0, label: "Black hole" }; } if (a.do === "galaxy") return { at: this.space.hole, r: 0, label: "Black hole" }; }
    return null;
  }
  private missions(dt: number) {
    const m = this.mission; if (!m || !this.s) return; const a = m.ask, me = this.ctx().me;
    if (a.do === "escape") { if (this.heat > 0) this.mt.wasHot = true; else if (this.mt.wasHot) this.done("escape"); else if (this.s.city && this.t % 3 < dt) this.heat = m.heat ?? 2; }
    if (a.do === "beam" && this.save.beamed - this.mt.base >= a.n) this.done("beam");
    if (m.within && a.do === "reach") { if (this.mt.left === null) { if (this.mode === "car") this.mt.left = m.within; } else if ((this.mt.left -= dt) <= 0) { this.mt.left = null; this.o.note({ kind: "warn", text: "Too slow. The clock starts again." }); this.mt.left = m.within; } }
    if (a.do === "reach" && this.s.world.key === a.world) { const p = this.s.places[a.at]; if (Math.hypot(p.x - me.x, p.z - me.z) < a.r && Math.abs(p.y - me.y) < 9 && this.mode !== "ship") { this.done("reach"); if (a.at === "hangar") this.noticed(3.5); } }
  }
  private gain(n: number, text: string) { this.save.dust = Math.min(MAX_DUST, this.save.dust + n); this.save.credits = Math.min(MAX_DUST, this.save.credits + n); if (text) this.o.note({ kind: "gain", text: `${text} +${n}` }); }

  // ——— every frame ———
  start() { this.last = performance.now(); const f = (n: number) => { if (this.dead) return; this.raf = requestAnimationFrame(f); const raw = (n - this.last) / 1000; this.last = n; if (this.paused || this.busy || this.lost || document.visibilityState !== "visible") return; this.pace(raw); this.frame(Math.min(0.05, Math.max(0.001, raw))); }; this.raf = requestAnimationFrame(f); }
  private pace(raw: number) { // keep it smooth: draw fewer pixels first, then drop the shadows
    if (raw > 0.5) return; this.fps.push(raw); if (this.fps.length < 90) return; const a = [...this.fps].sort((x, y) => x - y)[45]; this.fps = []; if (this.t < 3) return;
    if (a > 0.027 && this.ratio > 0.62) { this.ratio = Math.max(0.6, this.ratio * 0.82); this.resize(); } else if (a > 0.032 && this.gl.shadowMap.enabled) { this.gl.shadowMap.enabled = false; this.s?.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m)) m.needsUpdate = true; }); } else if (a > 0.036 && this.bloom?.enabled) this.bloom.enabled = false;
  }
  setPaused(v: boolean) { this.paused = v; this.sound.pause(v); this.last = performance.now(); if (v) { this.held = { x: 0, y: 0, run: false, up: false, down: false, beam: false, fire: false }; this.o.saved(this.save, "auto"); } }
  resize() { const w = this.canvas.clientWidth || 2, h = this.canvas.clientHeight || 2; this.gl.setPixelRatio(this.ratio); this.gl.setSize(w, h, false); this.comp?.setPixelRatio(this.ratio); this.comp?.setSize(w, h); this.bloom?.resolution.set((w * this.ratio) / 2, (h * this.ratio) / 2); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  /** For checks: run the world without drawing it. */
  step(dt: number, n = 1) { for (let i = 0; i < n; i++) this.update(dt); }
  private frame(dt: number) { if (dt) this.update(dt); this.view(dt || 0.016); this.draw(); if (this.t > this.hudT) { this.hudT = this.t + 0.1; this.tellHud(); this.paintMap(); } if (this.t > this.saveT) { this.saveT = this.t + 12; this.o.saved(this.save, "auto"); } }
  private draw() { const sc = this.tunnel ? this.tunnel.scene : this.space ? this.space.scene : this.s!.scene; if (this.comp) { const v = this.mode === "car" && this.car ? smooth(16, 58, Math.hypot(this.car.vel.x, this.car.vel.z)) * 0.8 : this.mode === "ship" ? smooth(45, 175, this.sv.length()) : this.mode === "space" ? (this.space?.warp ?? 0) * 0.9 : this.fly ? smooth(20, 46, this.vel.length()) * 0.6 : 0; this.rush = lerp(this.rush, v, 0.12); const u = this.lens!.uniforms; u.uRush.value = this.rush; u.uHurt.value = clamp(1 - this.hurtT * 2.2, 0, 1); u.uT.value = this.t % 7; this.rp!.scene = sc; this.comp.render(); } else this.gl.render(sc, this.cam); }

  private update(dt: number) {
    if (this.busy) return; this.t += dt; this.idleLook += dt; this.fireT -= dt; if (this.held.fire) this.shoot();
    if (this.tunnel) { const q = this.tunnel; q.t += dt; const u = q.mesh.material.uniforms; u.uT.value = q.t; u.uK.value = smooth(5, 6.8, q.t); u.uAs.value = this.cam.aspect; u.uLook.value.set(-this.held.x * 0.4, this.held.y * 0.3); if (q.t > 6.9) { const g = q.to; this.change(g.name, () => { this.outOfHole(); this.done("galaxy", g.key); }); } this.sound.tick({ mode: "tunnel", speed: 200, gas: 1, heat: 0, beam: false, light: 1, song: 0 }); return; }
    if (this.space) { this.flySpace(dt); this.sound.tick({ mode: "space", speed: Math.min(220, this.sv.length()), gas: 1, heat: 0, beam: false, light: this.space?.warp ?? 0, song: 1 }); return; }
    const s = this.s!; if (this.caught > 0) { this.caught -= dt; if (this.caught <= 0) this.release(); }
    const slow = this.pw.on > 0 && this.being.power === "slow" ? 0.26 : 1, ndt = dt * slow; this.psi = Math.max(0, this.psi - dt);
    if (this.pw.on > 0) { this.pw.on -= dt; if (this.pw.on <= 0) this.endPower(); } else this.pw.rest = Math.max(0, this.pw.rest - dt);
    if (this.mode === "foot") this.walk(dt); else if (this.mode === "car") this.drive(dt); else this.flyShip(dt);
    if (!this.s || this.busy) return; this.shipComes(dt); this.beam(dt); const c = this.ctx(); this.life!.step(ndt, c); this.sparks!.step(ndt); s.tick(this.t, ndt, this.cam.position, c.me);
    if (this.carry && this.mode === "foot") { const h = this.carry, d = this.aim(), to = this.pos.clone().add(V(Math.sin(this.cy) * 7.5, 3 + Math.max(0, d.y) * 7, Math.cos(this.cy) * 7.5)); h.pos.lerp(to, 1 - Math.exp(-6 * dt)); h.yaw += dt * 0.7; h.root.rotation.x = Math.sin(this.t * 1.7) * 0.2; h.root.rotation.z = Math.cos(this.t * 1.3) * 0.2; if (h.gone) this.carry = null; }
    // Heat cools when nobody can see you.
    if (this.heat > 0) { const seen = this.life!.seen > 0; this.quiet = seen ? 0 : this.quiet + dt; if (this.quiet > (this.has("trail") ? 4.5 : 9)) { this.heat = Math.max(0, this.heat - dt * (this.has("trail") ? 0.84 : 0.42)); if (this.heat === 0) { this.gain(PAY.escape, "You lost them"); this.done("escape"); } } }
    this.hurtT += dt; if ((this.hurtT > 5 || (this.has("grace") && this.mode === "ship")) && this.caught <= 0) this.health = Math.min(100, this.health + dt * 9);
    for (const g of this.sig) { g.o.rotation.y += dt * 1.6; g.o.position.y = g.p.y + Math.sin(this.t * 2 + g.i) * 0.18; const dx = g.p.x - c.me.x, dy = g.p.y - c.me.y - (this.mode === "ship" ? -1 : 1), dz = g.p.z - c.me.z; if (Math.hypot(dx, dy * 0.7, dz) < (this.mode === "ship" ? 8 : this.mode === "car" ? 3.6 : 2.4)) { g.o.removeFromParent(); this.sig = this.sig.filter((x) => x !== g); (this.save.signals[s.world.key] ??= []).push(g.i); this.sound.cue("signal"); this.sparks!.at(g.p, 5, "#d3f82b"); const n = this.save.signals[s.world.key]!.length; this.gain(n === SIGNALS_PER_WORLD ? 500 : PAY.signal, n === SIGNALS_PER_WORLD ? `All signals on ${s.world.name}` : `Signal ${n} of ${SIGNALS_PER_WORLD}`); break; } }
    this.missions(dt); this.working(dt); this.living(dt); this.port!.tick(this.t, this.cam.position); this.sky!.tick(this.t); const t = this.target(); { const b = this.job, p = b?.j.steps[b.i], n = b?.j.steps[b.i + 1], show = !!p?.ring && p.world === s.world.key; this.gates.show(show ? { p: V(p.x, p.y + (p.by === "car" ? 2 : 0), p.z), r: p.r * 0.8, from: c.me } : null, show && n?.ring ? { p: V(n.x, n.y + (n.by === "car" ? 2 : 0), n.z), r: n.r * 0.8 } : null, this.t); } this.column.visible = !!t && !!this.s && !(this.job?.j.steps[this.job.i].ring && this.job.j.kind === "rings"); if (t && this.s) { this.column.position.copy(t.at); (this.column.material as THREE.ShaderMaterial).uniforms.uT.value = this.t; this.column.scale.set(Math.max(1, t.r / 5), 1, Math.max(1, t.r / 5)); }
    this.sound.tick({ mode: this.mode, speed: this.mode === "car" ? Math.hypot(this.car!.vel.x, this.car!.vel.z) : this.sv.length(), gas: Math.abs(this.held.y), heat: this.heat, beam: this.beamMesh.visible, light: 0, song: s.city ? 0 : ["moon", "veya", "nimbus"].includes(s.world.key) ? 1 : 2 });
  }
  private walk(dt: number) {
    const s = this.s!, h = this.held, f = V(Math.sin(this.cy), 0, Math.cos(this.cy)), r = V(-f.z, 0, f.x), mv = f.multiplyScalar(h.y).add(r.multiplyScalar(h.x)), on = Math.min(1, mv.length()); if (on > 0.05) mv.normalize(); const stuck = this.psi > 1.2 || this.caught > 0;
    if (this.fly) { const d = this.aim(), sp = h.run ? 46 : 26, to = d.multiplyScalar(h.y * sp).add(V(-Math.cos(this.cy), 0, Math.sin(this.cy)).multiplyScalar(h.x * sp * 0.6)); to.y += (h.up ? 13 : 0) - (h.down ? 13 : 0); this.vel.x = damp(this.vel.x, to.x, 3.2, dt); this.vel.y = damp(this.vel.y, to.y, 3.2, dt); this.vel.z = damp(this.vel.z, to.z, 3.2, dt); }
    else { const sp = stuck ? 0 : on * (h.run ? this.run : this.run * 0.44), k = this.ground ? 11 : this.leaping ? 0.6 : 2.6; this.vel.x = damp(this.vel.x, mv.x * sp, k, dt); this.vel.z = damp(this.vel.z, mv.z * sp, k, dt); this.vel.y -= s.world.gravity * dt; }
    this.pos.addScaledVector(this.vel, dt); s.push(this.pos, 0.42, this.fig.height); const fl = s.floor(this.pos.x, this.pos.z, this.pos.y + (this.vel.y < 0 ? -this.vel.y * dt : 0));
    if (this.pos.y <= fl + 0.001) { if (!this.ground && this.vel.y < -6) { this.sound.cue("land"); if (this.leaping) { this.blast(this.pos, 11, 17); this.shake = 0.7; this.sound.cue("hit"); } } if (!this.ground) (this.mask ?? this.fig).land(-this.vel.y); this.pos.y = fl; this.vel.y = Math.max(0, this.vel.y); this.ground = true; this.leaping = false; if (h.up && !this.fly) this.act("jump"); } else if (this.ground && this.vel.y <= 0 && this.pos.y - fl < 0.55 && !this.fly) this.pos.y = fl; else this.ground = false;
    this.edge(this.pos, this.vel); if ((s.liquid && this.pos.y < s.liquid.y - 0.3) || this.pos.y < -200) { this.sparks!.at(this.pos.clone().setY(s.liquid?.y ?? -40), 8, s.liquid?.kind === "lava" ? "#ff8a3a" : "#cfeaff"); this.sp.set(this.pos.x, Math.max(18, (s.liquid?.y ?? 0) + 22), this.pos.z); if (s.liquid?.kind === "cloud") this.sp.y = 40; this.ship.root.visible = true; if (this.pw.on > 0) this.endPower(); this.mode = "ship"; this.shipAt = "here"; this.fig.root.visible = false; this.sv.set(0, 6, 0); this.o.note({ kind: "say", text: "Your ship caught you." }); this.sound.cue("arrive"); return; }
    const v = Math.hypot(this.vel.x, this.vel.z); if (v > 0.4 && this.fireT < 0.05) this.yaw = turn(this.yaw, Math.atan2(this.vel.x, this.vel.z), 11, dt); const g = this.mask ?? this.fig; g.root.position.copy(this.pos); g.root.rotation.y = this.yaw; g.pose(dt, { speed: v, air: !this.ground, fly: this.fly && this.vel.length() > 8, reach: this.fireT > 0 || !!this.carry, psi: this.psi > 0 });
    this.shade.visible = true; this.shade.position.set(this.pos.x, s.floor(this.pos.x, this.pos.z, this.pos.y) + 0.05, this.pos.z); (this.shade.material as THREE.MeshBasicMaterial).opacity = clamp(1 - (this.pos.y - this.shade.position.y) / 14, 0, 1);
  }
  private edge(p: THREE.Vector3, v: THREE.Vector3) { const d = Math.hypot(p.x, p.z); if (d > EDGE) { const k = EDGE / d; p.x *= k; p.z *= k; const n = V(p.x / EDGE, 0, p.z / EDGE), o = v.dot(n); if (o > 0) v.addScaledVector(n, -o * 1.4); } }
  private drive(dt: number) {
    const c = this.car!, h = this.held, s = this.s!, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), top = c.look === "coupe" ? 54 : c.look === "agent" ? 50 : c.look === "rover" ? 34 : 43; let vf = c.vel.x * fx + c.vel.z * fz, vr = c.vel.x * -fz + c.vel.z * fx; const hand = h.up, gas = this.caught > 0 ? 0 : h.y;
    if (!c.airborne) { if (gas > 0) vf += gas * (vf < 0 ? 34 : (h.run ? 24 : 17) * (1 - Math.max(0, vf) / (h.run ? top * 1.18 : top))) * dt; else if (gas < 0) vf += gas * (vf > 0 ? 36 : 13 * (1 + vf / 15)) * dt; else vf *= Math.exp(-0.45 * dt); if (hand) vf *= Math.exp(-1.1 * dt); vr *= Math.exp(-(hand ? 1.5 : Math.abs(vf) > 24 ? 4.6 : 7.5) * dt); c.steer = damp(c.steer, -h.x, 7, dt); c.yaw += c.steer * (hand ? 2.9 : 2.25) * clamp(vf / 11, -1, 1) * (1 - Math.min(0.62, Math.abs(vf) / 92)) * dt; }
    const nx = Math.sin(c.yaw), nz = Math.cos(c.yaw); c.vel.x = fx * vf - fz * vr; c.vel.z = fz * vf + fx * vr; { const q = c.vel.x * nx + c.vel.z * nz, w = c.vel.x * -nz + c.vel.z * nx, k = hand ? 0.02 : 0.2; void w; c.vel.x = lerp(c.vel.x, nx * q, k); c.vel.z = lerp(c.vel.z, nz * q, k); }
    c.pos.x += c.vel.x * dt; c.pos.z += c.vel.z * dt; const y = c.vel.y; let hit = false; for (const o of [1.5, -1.5]) { const p = V(c.pos.x + nx * o, c.pos.y, c.pos.z + nz * o), q = p.clone(); if (s.push(p, 1.0, 1.4)) { c.pos.x += p.x - q.x; c.pos.z += p.z - q.z; const n = V(p.x - q.x, 0, p.z - q.z).normalize(), into = c.vel.x * n.x + c.vel.z * n.z; if (into < 0) { c.vel.x -= n.x * into * 1.25; c.vel.z -= n.z * into * 1.25; if (into < -11) hit = true; } } } c.vel.y = y; if (hit) { this.sound.cue("hit"); this.shake = 0.6; this.sparks!.at(V(c.pos.x + nx * 2, c.pos.y + 0.7, c.pos.z + nz * 2), 4, "#ffd08a"); }
    const air = c.airborne; this.life!.ground(c, dt); if (air && !c.airborne) { this.sound.cue("land"); this.shake = Math.max(this.shake, 0.25); } this.edge(c.pos, c.vel); c.go = vf; c.root.position.copy(c.pos); c.root.rotation.order = "YXZ"; c.root.rotation.y = c.yaw; c.mesh.far(0); c.mesh.feel(dt, vf, c.yaw); c.mesh.brake((gas < 0 && vf > 0.5) || hand); c.mesh.wheels.forEach((w, i) => { w.children[0].rotation.x += (vf * dt) / c.mesh.r; if (i < 2) w.rotation.y = c.steer * 0.5; }); c.mesh.root.visible = true; this.shade.visible = false; this.pos.copy(c.pos);
    if (s.liquid && c.pos.y < s.liquid.y - 0.6) { this.sparks!.at(c.pos.clone(), 9, "#cfeaff"); c.role = "parked"; this.car = null; this.life!.remove(c); this.sp.set(this.pos.x, 24, this.pos.z); this.ship.root.visible = true; this.mode = "ship"; this.shipAt = "here"; this.sv.set(0, 6, 0); this.o.note({ kind: "say", text: "Your ship caught you. The car did not float." }); }
  }
  private flyShip(dt: number) {
    const s = this.s!, h = this.held, d = this.aim(), fast = shipOf(this.kind).speed, top = (h.run ? 175 : 62) * fast, side = V(-Math.cos(this.cy), 0, Math.sin(this.cy)), beaming = this.beamMesh.visible, k = this.caught > 0 ? 0 : 1, to = d.multiplyScalar(h.y * top * (beaming ? 0.4 : 1) * k).addScaledVector(side, h.x * top * 0.42 * k); to.y += ((h.up ? 1 : 0) - (h.down ? 1 : 0)) * (h.run ? 95 : 30);
    for (const a of ["x", "y", "z"] as const) this.sv[a] = damp(this.sv[a], to[a], h.run ? 1.7 : 2.4, dt); this.sp.addScaledVector(this.sv, dt); const f = Math.max(s.floor(this.sp.x, this.sp.z, this.sp.y), s.liquid ? s.liquid.y : -9999) + 2.4; if (this.sp.y < f) { this.sp.y = damp(this.sp.y, f, 14, dt); this.sv.y = Math.max(0, this.sv.y); } const q = V(this.sp.x, this.sp.y - 1, this.sp.z), o = q.clone(); if (s.push(q, 3.4, 2.4, 0)) { this.sp.x += q.x - o.x; this.sp.z += q.z - o.z; const sp = Math.hypot(this.sv.x, this.sv.z); if (sp > 40) { this.shake = 0.5; this.sound.cue("hit", 0.6); this.sparks!.at(this.sp.clone(), 4, "#ffd08a"); } this.sv.x *= 0.7; this.sv.z *= 0.7; }
    this.edge(this.sp, this.sv); this.poseShip(dt, h.run ? 1 : 0.4 * Math.abs(h.y)); this.pos.copy(this.sp); this.shade.visible = false; this.entry = Math.max(0, this.entry - dt * 0.3); if (this.sp.y > CEILING) { this.done("space"); this.toSpace(); }
  }
  private poseShip(dt: number, th: number) {
    const was = this.sy; this.sy = turn(this.sy, this.cy, 5 * shipOf(this.kind).turn, dt); this.sPitch = damp(this.sPitch, this.mode === "space" || this.held.y > 0.2 ? this.cp * (this.mode === "space" ? 1 : 0.55) : 0, 4, dt); this.roll = damp(this.roll, clamp(-(this.sy - was) / Math.max(dt, 0.001) * 0.24 + this.held.x * 0.34, -0.9, 0.9), 5, dt); const r = this.ship.root; r.position.copy(this.sp); r.position.y += Math.sin(this.t * 1.9) * 0.12; r.rotation.set(-this.sPitch + (this.mode === "ship" ? this.held.y * 0.1 : 0), this.sy, this.roll, "YXZ"); this.ship.tick(this.t, th);
  }
  private shipComes(dt: number) {
    if (this.mode === "ship") return; if (this.shipAt === "coming") { const d = this.shipTo.clone().sub(this.sp), l = d.length(), sp = clamp(l * 1.9, 3, 230); this.sp.addScaledVector(d.normalize(), Math.min(l, sp * dt)); if (l < 0.5) { this.shipAt = "here"; this.sound.cue("arrive"); this.o.note({ kind: "gain", text: "Your ship is here" }); } this.sy = turn(this.sy, this.cy, 2, dt); }
    if (this.shipAt === "away") return; const r = this.ship.root; r.position.copy(this.sp); r.position.y += Math.sin(this.t * 1.6) * 0.16; r.rotation.set(0, this.sy + this.t * 0.0, 0, "YXZ"); this.ship.tick(this.t, this.shipAt === "coming" ? 0.8 : 0); if (this.shipAt === "here" && this.sp.distanceTo(this.pos) > 480) { this.shipAt = "away"; r.visible = false; }
  }
  private beam(dt: number) {
    const on = this.mode === "ship" && this.held.beam && this.caught <= 0, b = this.beamMesh, s = this.s!; b.visible = on; if (!on) { if (this.mode === "ship") this.drop(); return; }
    const y = Math.max(s.floor(this.sp.x, this.sp.z, this.sp.y - 1), s.liquid?.y ?? -999), len = clamp(this.sp.y - y, 3, 75); b.position.set(this.sp.x, this.sp.y - 0.7, this.sp.z); b.scale.set(1, len, 1); (b.material as THREE.ShaderMaterial).uniforms.uT.value = this.t;
    if (!this.carry) { let best: Thing | null = null, bd = 11; for (const x of this.life!.things()) { const d = Math.hypot(x.pos.x - this.sp.x, x.pos.z - this.sp.z); if (d < bd && this.sp.y - x.pos.y < 78 && x.pos.y < this.sp.y) { bd = d; best = x; } } if (best) { this.carry = best; best.held = true; best.loose = false; if (best.kind === "car" && best.role === "traffic") best.role = "parked"; if (best.kind === "cow") this.sound.cue("moo", 0.7); } }
    const c = this.carry; if (!c) return; if (c.gone) { this.carry = null; return; } c.pos.x = damp(c.pos.x, this.sp.x, 4, dt); c.pos.z = damp(c.pos.z, this.sp.z, 4, dt); c.pos.y += dt * (c.kind === "car" ? 12 : 16); c.yaw += dt * 2.2; c.root.rotation.x = Math.sin(this.t * 2.1) * 0.4; c.root.rotation.z = Math.cos(this.t * 1.7) * 0.4;
    if (c.pos.y > this.sp.y - 2.6) { this.life!.remove(c); this.carry = null; this.sparks!.at(this.sp.clone().add(V(0, -1.4, 0)), 5, this.being.color); this.sound.cue("signal"); if (c.kind === "cow") { this.save.beamed++; this.gain(PAY.cow, "Cow on board"); this.noticed(0.25); } else if (c.kind === "car") { this.gain(PAY.car, "Car on board"); this.noticed(0.7); this.deed("car"); } else { this.gain(PAY.person, "They will be home by morning"); this.noticed(0.8); this.deed("person"); } }
  }
  private flySpace(dt: number) {
    this.sky?.tick(this.t); const sp = this.space!, h = this.held, d = this.aim(), lim = sp.limit(this.sp); this.spaceT += dt; const near = sp.nearest(this.sp), hole = this.sp.distanceTo(sp.hole);
    if (this.light && (lim < 130 || h.y < -0.2)) { this.light = false; this.o.note({ kind: "gain", text: near.d < 400 ? `Arriving at ${near.b.name}` : "Back to normal speed" }); }
    const top = this.light ? lim : h.run ? Math.min(230, Math.max(110, lim)) * shipOf(this.kind).speed : 78, to = d.clone().multiplyScalar(this.light ? top : h.y * top).add(V(-Math.cos(this.cy), 0, Math.sin(this.cy)).multiplyScalar(this.light ? 0 : h.x * 46)); if (!this.light) to.y += ((h.up ? 1 : 0) - (h.down ? 1 : 0)) * 42; const k = this.light ? 1.5 : 1.9; for (const a of ["x", "y", "z"] as const) this.sv[a] = damp(this.sv[a], to[a], k, dt);
    if (hole < HOLE * 9) { const g = sp.hole.clone().sub(this.sp).normalize(); this.sv.addScaledVector(g, dt * 150 * Math.pow((HOLE * 9) / Math.max(hole, HOLE), 1.3)); this.shake = Math.max(this.shake, smooth(HOLE * 7, HOLE * 2, hole) * 0.5); }
    this.sp.addScaledVector(this.sv, dt); for (const b of this.gal.bodies) { const c = V(...b.at), q = this.sp.clone().sub(c), l = q.length(); if (!b.land && l < b.r * 1.12) { this.sp.copy(c).addScaledVector(q.normalize(), b.r * 1.12); this.shake = 0.3; } if (b.land && l < b.r * 1.13 && this.spaceT > 1.5) { if (q.dot(this.sv) < 0 || l < b.r * 1.03) { this.descend(b.land); return; } } }
    const far = this.sp.length(); if (far > 9000) this.sp.multiplyScalar(9000 / far); this.poseShip(dt, this.light ? 1 : h.run ? 0.8 : 0.35 * Math.abs(h.y)); const v = this.sv.length(); sp.tick(this.t, dt, this.cam.position, this.sp, v > 5 ? this.sv.clone().normalize() : d, this.sv, this.light ? smooth(200, 900, v) : 0); if (hole < HOLE * 2.4) this.intoHole();
  }
  private descend(w: WorldKey) { this.change("Entering " + WORLDS[w].name, () => { this.ship.root.removeFromParent(); this.load(w, "fall"); this.done("land", w); }); }

  // ——— the camera ———
  private view(dt: number) {
    const c = this.cam, d = this.aim(); this.shake = Math.max(0, this.shake - dt * 1.6); let focus: THREE.Vector3, dist: number, fov = 62;
    if (this.mode === "car" && this.car) { const v = Math.hypot(this.car.vel.x, this.car.vel.z); if (this.idleLook > 1.1 && v > 3) { const back = this.car.go < -2; this.cy = turn(this.cy, this.car.yaw + (back ? Math.PI : 0), back ? 1.2 : 3.2, dt); this.cp = damp(this.cp, -0.17, 2, dt); } focus = this.car.pos.clone().add(V(0, 1.75, 0)); dist = 7.4 + v * 0.045; fov = 62 + Math.min(20, v * 0.42); }
    else if (this.mode === "ship") { focus = this.sp.clone().add(V(0, 1.7, 0)); dist = (this.beamMesh.visible ? 21 : 14.5) * (0.55 + this.ship.size * 0.122); fov = 64 + smooth(50, 175, this.sv.length()) * 20; } else if (this.mode === "space") { focus = this.sp.clone().add(V(0, 1.9, 0)); dist = 14 * (0.55 + this.ship.size * 0.122); fov = 64 + (this.space?.warp ?? 0) * 34 + (this.held.run ? 7 : 0); }
    else { focus = this.pos.clone().add(V(0, this.fig.height * 0.93, 0)).addScaledVector(V(-Math.cos(this.cy), 0, Math.sin(this.cy)), 0.42); dist = this.fly ? 7 : 3.1 + this.fig.height * 0.75; if (this.held.run) fov = 67; if (this.psi > 0) dist += 2.4 * smooth(0, 0.6, this.psi); }
    const want = focus.clone().addScaledVector(d, -dist); if (this.s) { const h = this.s.blocked(focus, want), g = h ? Math.max(0.7, dist * h - 0.5) : dist; this.dist = g < this.dist ? damp(this.dist, g, 30, dt) : damp(this.dist, g, 5, dt); } else this.dist = damp(this.dist, dist, 5, dt);
    c.position.copy(focus).addScaledVector(d, -this.dist); if (this.s) c.position.y = Math.max(c.position.y, this.s.height(c.position.x, c.position.z) + 0.35, (this.s.liquid?.y ?? -999) + 0.4); if (this.shake > 0) c.position.add(V(this.r() - 0.5, this.r() - 0.5, this.r() - 0.5).multiplyScalar(this.shake * 0.5)); c.lookAt(focus.addScaledVector(d, 6)); c.rotateZ(this.mode === "ship" || this.mode === "space" ? -this.roll * 0.16 : 0); if (Math.abs(c.fov - fov) > 0.05) { c.fov = damp(c.fov, fov, 3.5, dt); c.updateProjectionMatrix(); } c.updateMatrixWorld(); this.showMarks();
  }
  /** Names over places that are far away. */
  private showMarks() {
    const list: { at: THREE.Vector3; label: string; hot?: boolean }[] = [], w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!this.tunnel) { const t = this.target(); if (t) list.push({ at: this.space ? t.at.clone() : t.at.clone().add(V(0, 4, 0)), label: t.label, hot: true }); if (this.space) { for (const b of this.gal.bodies) if (!t || t.label !== b.name) list.push({ at: V(...b.at).add(V(0, b.r * 1.25, 0)), label: b.name }); if (t?.label !== "Black hole") list.push({ at: this.space.hole, label: "Black hole" }); } else if (this.home && this.mode !== "foot") list.push({ at: this.home.at.clone().add(V(0, 12, 0)), label: "Home" }); if (this.shipAt === "here" && this.mode !== "ship") list.push({ at: this.sp.clone().add(V(0, 3, 0)), label: "Your ship" }); }
    const me = this.space ? this.sp : this.pos; const taken: [number, number][] = []; this.marks.forEach((m, i) => { const q = list[i]; if (!q || (this.s && this.mode === "foot" && q.at.distanceTo(me) < 7)) { m.el.style.display = "none"; return; } const p = q.at.clone().project(this.cam), back = p.z > 1; let x = (p.x * 0.5 + 0.5) * w, y = (-p.y * 0.5 + 0.5) * h; if (!q.hot && (back || x < 0 || x > w || y < 0 || y > h)) { m.el.style.display = "none"; return; } if (back) { x = w - x; y = h; } const px = Math.min(w * 0.4, 34 + q.label.length * 4.4); x = clamp(x, px, w - px); y = clamp(y, w < 700 ? 176 : 150, h - Math.min(150, h * 0.24)); if (!q.hot && taken.some(([a, b]) => Math.abs(a - x) < 120 && Math.abs(b - y) < 40)) { m.el.style.display = "none"; return; } taken.push([x, y]); const dd = q.at.distanceTo(me); m.el.style.display = ""; m.el.className = q.hot ? "ew-mark ew-hot" : "ew-mark"; m.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; const s = this.space ? `${q.label} · ${dd > 999 ? (dd / 1000).toFixed(1) + "M" : Math.round(dd) + "k"} km` : `${q.label} · ${Math.round(dd)} m`; if (m.tag.textContent !== s) m.tag.textContent = s; });
  }
  private tellHud() {
    const m = this.mission, t = this.target(), me = this.space ? this.sp : this.pos, s = this.s; let prompt: string | null = null, goal: Hud["goal"] = null;
    if (this.mode === "foot") prompt = this.nearShip() ? "Board your ship" : this.nearCar() ? (this.nearCar()!.role === "traffic" ? "Take this car" : "Get in") : this.port?.near(this.pos) ? (() => { const k = this.port!.near(this.pos)!.kind; return this.owns(k) ? `Fly your ${shipOf(k).name}` : `Take the ${shipOf(k).name}`; })() : null; else if (this.mode === "car" && this.car!.vel.length() < 5) prompt = "Get out"; else if (this.mode === "ship" && this.t - this.entered > 4 && this.sp.y - s!.floor(this.sp.x, this.sp.z, this.sp.y) < 14 && this.sv.length() < 14) prompt = "Beam down";
    if (m) { const a = m.ask; let text = m.goal; const on = a.do === "reach" || a.do === "land" ? a.world : ["drive", "board", "beam", "escape"].includes(a.do) ? "earth" : null; if (a.do === "beam") text = `${m.goal} (${Math.min(a.n, this.save.beamed - this.mt.base)} of ${a.n})`; if (on && ((s && s.world.key !== on) || (this.space && !this.gal.bodies.some((b) => b.land === on)))) text = s ? `${m.goal}. Fly up to space first` : `${m.goal}. ${galaxyWith(on).name} is through the black hole`; if (s && (a.do === "light" || a.do === "galaxy")) text = `${m.goal}. Fly up to space first`; goal = { job: false, n: this.save.mission + 1, name: m.name, text, dist: t ? Math.max(0, t.at.distanceTo(me) - (this.space ? t.r : 0)) : null, left: this.mt.left }; }
    if (this.job) { const { j, i, left } = this.job, p = j.steps[i], here = s?.world.key === p.world; let text = p.label; if (!here) text = s ? `${p.label}. Fly up to space first` : this.gal.bodies.some((x) => x.land === p.world) ? p.label : `${p.label}. ${galaxyWith(p.world).name} is through the black hole`; else if (p.by !== "any" && p.by !== this.mode) text = p.by === "car" ? `${p.label}. Get a car first` : p.by === "ship" ? `${p.label}. Get in your ship first` : `${p.label}. Go on foot`; goal = { job: true, n: i + 1, name: j.name, text, dist: t ? Math.max(0, t.at.distanceTo(me) - (this.space ? t.r : 0)) : null, left }; }
    const b = this.being, on = this.pw.on > 0 ? this.pw.on / Math.max(1, b.lasts) : 0; this.o.hud({ mode: this.mode, place: s ? s.world.name : this.gal.name, dust: this.save.dust, credits: this.save.credits, karma: this.save.karma, heat: this.heat, health: this.health, speed: this.mode === "car" ? Math.hypot(this.car!.vel.x, this.car!.vel.z) * 3.6 : this.mode === "foot" ? Math.hypot(this.vel.x, this.vel.z) * 3.6 : this.sv.length() * 3.6, alt: this.mode === "ship" ? Math.max(0, this.sp.y) : 0, prompt, power: { name: b.powerName, ready: 1 - this.pw.rest / this.restTime(), on }, goal, signals: [s ? (this.save.signals[s.world.key]?.length ?? 0) : 0, SIGNALS_PER_WORLD], light: this.light, nearShip: this.mode === "foot" && this.nearShip(), shipHere: this.shipAt !== "away", flying: this.fly, carrying: !!this.carry });
  }

  // ——— the map ———
  private drawMap() {
    const s = this.s!, N = 480, c = document.createElement("canvas"); c.width = c.height = N; const x = c.getContext("2d")!, im = x.createImageData(N, N), k = 2400 / N, A = new THREE.Color(s.world.ground[1]), q = new THREE.Color(); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const wx = (i - N / 2) * k, wz = (j - N / 2) * k, h = s.height(wx, wz), wet = s.liquid && h < s.liquid.y; if (wet) q.set(s.liquid!.kind === "lava" ? "#a83208" : s.liquid!.kind === "glow" ? "#0f7a72" : s.liquid!.kind === "cloud" ? "#4a3a6a" : "#123a5a"); else q.copy(A).multiplyScalar(clamp(0.24 + (h - s.height(wx + 8, wz + 8)) * 0.045 + h * 0.0012, 0.08, 0.62)); im.data.set([q.r * 400, q.g * 400, q.b * 400, 255], (j * N + i) * 4); } x.putImageData(im, 0, 0); const at = (v: number) => (v + 1200) / k;
    if (s.city) { x.strokeStyle = "#8a8894"; x.lineWidth = 14 / k; const L = LINES * PITCH; x.beginPath(); for (let i = -LINES; i <= LINES; i++) { x.moveTo(at(i * PITCH), at(-L)); x.lineTo(at(i * PITCH), at(L)); x.moveTo(at(-L), at(i * PITCH)); x.lineTo(at(L), at(i * PITCH)); } x.moveTo(at(-470), at(0)); x.lineTo(at(1040), at(0)); x.moveTo(at(148), at(0)); x.lineTo(at(148), at(470)); x.moveTo(at(700), at(0)); x.lineTo(at(700), at(-330)); x.stroke(); }
    for (const b of s.solids) { if (b.hx < 4) continue; x.fillStyle = s.world.key === "nimbus" ? "#7aa858" : "rgba(30,28,38,.9)"; if (b.round) { x.beginPath(); x.arc(at(b.x), at(b.z), b.hx / k, 0, 7); x.fill(); } else x.fillRect(at(b.x - b.hx), at(b.z - b.hz), (b.hx * 2) / k, (b.hz * 2) / k); } this.mapBase = c;
  }
  private paintMap() {
    const c = this.o.map, x = c.getContext("2d"); if (!x) return; const W = c.width, R = W / 2; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, W); x.save(); x.beginPath(); x.arc(R, R, R - 2, 0, 7); x.clip(); x.fillStyle = "#06060c"; x.fillRect(0, 0, W, W); const me = this.space ? this.sp : this.pos, span = this.space ? 3600 : this.mode === "ship" ? 460 : this.mode === "car" ? 270 : 170, k = R / span; const dot = (p: { x: number; z: number }, col: string, r: number, pin = false) => { const dx = p.x - me.x, dz = p.z - me.z, ca = Math.cos(this.cy), sa = Math.sin(this.cy); let a = (-dx * ca + dz * sa) * k, b = -(dx * sa + dz * ca) * k; const l = Math.hypot(a, b), m = R - 9; if (l > m) { if (!pin) return; a *= m / l; b *= m / l; } x.fillStyle = col; x.beginPath(); x.arc(R + a, R + b, r, 0, 7); x.fill(); };
    if (this.mapBase && this.s) { x.save(); x.translate(R, R); x.rotate(this.cy + Math.PI); x.scale(k, k); x.translate(-me.x, -me.z); x.imageSmoothingEnabled = true; x.drawImage(this.mapBase, -1200, -1200, 2400, 2400); x.restore(); }
    if (this.space) { for (const b of this.gal.bodies) dot({ x: b.at[0], z: b.at[2] }, b.colors[1], Math.max(4, b.r * k * 1.6), true); dot(this.space.hole, "#ff9a4a", 6, true); }
    else { for (const g of this.sig) dot(g.p, "#e8ff7a", 3); for (const a of this.life!.cars) if (a.role === "agent") dot(a.pos, "#ff3a4a", 4); for (const p of this.life!.people) if (p.agent) dot(p.pos, "#ff3a4a", 3); for (const h of this.life!.helis) dot(h.pos, "#ff3a4a", 5); for (const w of this.life!.cows) dot(w.pos, "#ffffff", 2.4); for (const b of this.port!.berths) dot(b.pos, "#7ad0ff", 4); if (this.home) dot(this.home.at, "#ffcf7a", 6, true); if (this.shipAt !== "away" && this.mode !== "ship") dot(this.sp, this.being.color, 6, true); }
    const t = this.target(); if (t) { dot(t.at, "#0b0e0a", 8.5, true); dot(t.at, "#d3f82b", 6.5, true); } x.restore(); x.save(); x.translate(R, R); x.fillStyle = "#fff"; x.strokeStyle = "#000"; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -11); x.lineTo(8, 9); x.lineTo(0, 4); x.lineTo(-8, 9); x.closePath(); x.stroke(); x.fill(); x.restore();
  }
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.canvas.removeEventListener("webglcontextlost", this.onLost); this.o.saved(this.save, "auto"); this.sound.stop(); this.detach(); this.s?.free(this.keep); this.space?.free(this.keep); for (const m of this.marks) m.el.remove(); for (const m of this.keep) m.dispose(); this.comp?.dispose(); this.gl.dispose(); }
  /** Lets a check, or a mission replay, start somewhere else. */
  goTo(w: WorldKey) { this.load(w, "start"); } galaxy(k: string) { const g = galaxyOf(k); const env = this.s?.env ?? this.space?.scene.environment ?? null; this.detach(); if (this.s) { this.s.env = null; this.s.free(this.keep); this.s = null; this.life = null; } this.space?.free(this.keep); this.enterSpace(g, env, V(-60, 70, 420), V(0.1, -0.12, -1).normalize()); }
}
