"use client";
// The lens camera engine: camera (or a photo or video) in, 720×1280 picture out, live. Everything runs on the device.
import { CANON, EYE_TRIS, OVAL, SKIN_TRIS } from "./mesh";
import { BAKE_FS, BODY_FS, EYE_FS, FINAL_FS, MESH_FS, MESH_VS, QUAD_VS } from "./shaders";
import { ROULETTE, lensById, type Lens, type LensId, type Look } from "./lenses";
import { getTracker, type Tracker } from "./tracker";

export const W = 720, H = 1280;
const PLAIN: Look = { dark: [0, 0, 0], mid: [0, 0, 0], light: [0, 0, 0], scales: 0, gloss: 0, detail: 1, eyes: 0, iris: [0, 0, 0], marks: 0, glow: [0.7, 0.85, 1], crown: 0, jaw: 0, eyeSize: 0, cover: 0 };
const N = 468;
const SCENES = { none: 0, universe: 1, stardust: 2, abduction: 3, evidence: 4 } as const;
const TOP = 12, BOTTOM = -14;          // the change runs from above the forehead to below the chin (cm)

export type EngineState = { face: boolean; tracking: "off" | "loading" | "on" | "failed"; result: LensId | null };
type Source = HTMLVideoElement | HTMLImageElement;
type Prog = { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null };

/** Best container for sharing: MP4 opens everywhere (WhatsApp, Instagram, iPhone); WebM is the fallback. */
export function recorderMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
}

export class LensEngine {
  private gl: WebGL2RenderingContext;
  private src: Source | null = null; private mirror = false;
  private lens: Lens = lensById("none")!; private look: Look = PLAIN; private result: LensId | null = null;
  private body: Prog; private mesh: Prog; private eye: Prog; private fin: Prog;
  private cam: WebGLTexture; private mask: WebGLTexture; private cells: WebGLTexture; private sky: WebGLTexture; private inkT: WebGLTexture; private frameT: WebGLTexture;
  private fbo: WebGLFramebuffer; private depth: WebGLRenderbuffer; private quad: WebGLVertexArrayObject; private faceVao: WebGLVertexArrayObject; private posB: WebGLBuffer; private norB: WebGLBuffer;
  private ink = document.createElement("canvas"); private ix: CanvasRenderingContext2D; private inkKey = "";
  private small = document.createElement("canvas"); private smallX: CanvasRenderingContext2D;
  private raf = 0; private alive = true; private t0 = performance.now();
  private tracker: Tracker | null = null; private state: EngineState = { face: false, tracking: "off", result: null };
  private pts = new Float32Array(478 * 3); private pos = new Float32Array(N * 3); private nor = new Float32Array(N * 3); private seen = 0; private stamp = 0; private frame = 0; private lastVideoTime = -1;
  private maskOn = false; private skyRatio = 1; private cost = 0; private gap = 33; private skip = 0;
  private open = [1, 1]; private mouth = 0; private smile = 0; private shut = 0; private shutFor = 0;
  private wipe = BOTTOM; private wipeAt = 0; private spinAt = 0; private spinTo: LensId = "reptilian"; private flash = 0; private last = 0;
  private skyLoaded = false;
  private recorder: MediaRecorder | null = null;
  /** Off while the finished shot is on screen. */
  paused = false;

  constructor(private canvas: HTMLCanvasElement, private onState: (s: EngineState) => void) {
    canvas.width = W; canvas.height = H;
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    if (!gl) throw new Error("webgl2_unavailable");
    this.gl = gl;
    this.body = this.program(QUAD_VS, BODY_FS); this.mesh = this.program(MESH_VS, MESH_FS); this.eye = this.program(MESH_VS, EYE_FS); this.fin = this.program(QUAD_VS, FINAL_FS);
    // full-screen quad
    this.quad = gl.createVertexArray()!; gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // the face
    this.faceVao = gl.createVertexArray()!; gl.bindVertexArray(this.faceVao);
    const attr = (loc: number, size: number, data: Float32Array, usage: number) => { const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); return b; };
    this.posB = attr(0, 3, this.pos, gl.DYNAMIC_DRAW); this.norB = attr(1, 3, this.nor, gl.DYNAMIC_DRAW);
    attr(2, 3, new Float32Array(CANON.map((v) => v / 100)), gl.STATIC_DRAW);
    const fade = new Float32Array(N).fill(1); OVAL.forEach((i) => (fade[i] = 0)); attr(3, 1, fade, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([...SKIN_TRIS, ...EYE_TRIS]), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.cam = this.texture(true); this.mask = this.texture(false); this.sky = this.texture(true, gl.MIRRORED_REPEAT); this.inkT = this.texture(false);
    gl.bindTexture(gl.TEXTURE_2D, this.mask); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]));
    gl.bindTexture(gl.TEXTURE_2D, this.sky); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([8, 8, 24, 255])); gl.generateMipmap(gl.TEXTURE_2D);
    this.ink.width = W; this.ink.height = H; this.ix = this.ink.getContext("2d")!; this.smallX = this.small.getContext("2d")!;
    // off-screen frame with depth, so the nose hides the far cheek
    this.frameT = this.texture(true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.frameT, 0);
    const depth = (this.depth = gl.createRenderbuffer()!); gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    // the pattern of the scales, drawn once
    this.cells = this.texture(true, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1024, 1024, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const bake = this.program(QUAD_VS, BAKE_FS), bf = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, bf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.cells, 0);
    gl.viewport(0, 0, 1024, 1024); gl.useProgram(bake.p); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.deleteFramebuffer(bf); gl.deleteProgram(bake.p); gl.bindTexture(gl.TEXTURE_2D, this.cells); gl.generateMipmap(gl.TEXTURE_2D);
    this.tick = this.tick.bind(this); this.raf = requestAnimationFrame(this.tick);
  }

  private program(vs: string, fs: string): Prog {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, code] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!; gl.shaderSource(s, code); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error("shader: " + gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    ["p", "n", "c", "a"].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error("link: " + gl.getProgramInfoLog(p));
    const cache = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n) => { if (!cache.has(n)) cache.set(n, gl.getUniformLocation(p, n)); return cache.get(n)!; } };
  }
  private texture(mip: boolean, wrap?: number) {
    const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); const w = wrap ?? gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }
  private emit(p: Partial<EngineState>) {
    const n = { ...this.state, ...p }; if (n.face === this.state.face && n.tracking === this.state.tracking && n.result === this.state.result) return;
    this.state = n; this.onState(n);
  }

  // ── what is shown ────────────────────────────────────────────────────────────────────────────
  setSource(el: Source | null, mirror: boolean) { this.src = el; this.mirror = mirror; this.seen = 0; this.maskOn = false; this.lastVideoTime = -1; }
  setLens(id: LensId) {
    this.lens = lensById(id) ?? this.lens; this.result = null; this.look = this.lens.look ?? PLAIN; this.inkKey = ""; this.emit({ result: null });
    if (id !== "none") this.needTracker();
    if (this.lens.scene === "universe" || this.lens.scene === "stardust") this.loadSky();
    if (id === "which") this.spin(); else { this.spinAt = 0; this.transform(); }
  }
  /** Runs the change down the face again. */
  transform() { if (this.look === PLAIN) { this.wipe = BOTTOM; return; } this.wipe = TOP; this.wipeAt = performance.now(); }
  spin() {
    const prev = this.spinTo; do { this.spinTo = ROULETTE[Math.floor(Math.random() * ROULETTE.length)]; } while (this.spinTo === prev);
    this.result = null; this.look = PLAIN; this.spinAt = performance.now(); this.emit({ result: null });
  }
  private needTracker() {
    if (this.tracker || this.state.tracking === "loading") return;
    this.emit({ tracking: "loading" });
    getTracker().then((t) => { if (this.alive) { this.tracker = t; this.emit({ tracking: "on" }); if (this.spinAt) this.spinAt = performance.now(); this.wipeAt = performance.now(); } }, () => this.alive && this.emit({ tracking: "failed" }));
  }
  private loadSky() {
    if (this.skyLoaded) return; this.skyLoaded = true; const img = new Image();
    img.onload = () => { if (!this.alive) return; const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.sky); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); this.skyRatio = img.height / img.width; };
    img.onerror = () => { this.skyLoaded = false; };
    img.src = "/guides/photos/nebula.jpg";
  }

  // ── tracking ─────────────────────────────────────────────────────────────────────────────────
  private track(now: number, sw: number, sh: number) {
    const t = this.tracker; if (!t || this.lens.id === "none") return;
    // Slow devices: follow the face on every second or third picture and keep the preview smooth.
    if (this.skip > 0) { this.skip--; return; }
    const ts = Math.max(this.stamp + 1, Math.round(now)); this.stamp = ts; const begin = performance.now();
    try {
      if (this.frame++ % 2 === 0 || !this.maskOn) t.person.segmentForVideo(this.small, ts, (r) => {
        const m = r.confidenceMasks?.[0]; if (!m) return; const f = m.getAsFloat32Array(), u = new Uint8Array(f.length); for (let i = 0; i < f.length; i++) u[i] = f[i] * 255;
        const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.mask); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, m.width, m.height, 0, gl.RED, gl.UNSIGNED_BYTE, u); this.maskOn = true;
      });
      const lm = t.face.detectForVideo(this.small, ts).faceLandmarks[0];
      if (lm) { this.place(lm, sw, sh, now - this.seen > 400); this.seen = now; }
    } catch { /* one bad picture: the next one tries again */ }
    this.cost = this.cost * 0.8 + (performance.now() - begin) * 0.2; this.skip = this.cost > 60 ? 2 : this.cost > 28 ? 1 : 0;
  }
  private cover(sw: number, sh: number) { const k = Math.max(W / sw, H / sh); return [W / (sw * k), H / (sh * k)]; }
  private place(lm: { x: number; y: number; z: number }[], sw: number, sh: number, jump: boolean) {
    const [cx, cy] = this.cover(sw, sh), P = this.pts, face = Math.hypot((lm[263].x - lm[33].x) / cx * W, (lm[263].y - lm[33].y) / cy * H) || 1;
    for (let i = 0; i < 478 && i < lm.length; i++) {
      let u = (lm[i].x - 0.5) / cx + 0.5; if (this.mirror) u = 1 - u;
      const x = u * W, y = ((lm[i].y - 0.5) / cy + 0.5) * H, z = (lm[i].z / cx) * W, j = i * 3;
      // Still face: steady. Moving face: no lag.
      const k = jump ? 1 : Math.min(1, 0.35 + (Math.hypot(x - P[j], y - P[j + 1]) / face) * 14);
      P[j] += (x - P[j]) * k; P[j + 1] += (y - P[j + 1]) * k; P[j + 2] += (z - P[j + 2]) * k;
    }
    const p = this.pos, n = this.nor; p.set(P.subarray(0, N * 3)); n.fill(0);
    for (let i = 0; i < SKIN_TRIS.length; i += 3) {
      const a = SKIN_TRIS[i] * 3, b = SKIN_TRIS[i + 1] * 3, c = SKIN_TRIS[i + 2] * 3;
      const ux = p[b] - p[a], uy = p[a + 1] - p[b + 1], uz = p[a + 2] - p[b + 2], vx = p[c] - p[a], vy = p[a + 1] - p[c + 1], vz = p[a + 2] - p[c + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const q of [a, b, c]) { n[q] += nx; n[q + 1] += ny; n[q + 2] += nz; }
    }
    const flip = n[4 * 3 + 2] < 0 ? -1 : 1;
    for (let i = 0; i < n.length; i += 3) { const l = (Math.hypot(n[i], n[i + 1], n[i + 2]) || 1) * flip; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
    const d = (a: number, b: number) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1]);
    const lid = (v: number) => Math.min(1, Math.max(0, (v - 0.1) / 0.14));
    this.open = [lid(d(159, 145) / (d(33, 133) || 1)), lid(d(386, 374) / (d(263, 362) || 1))];
    this.mouth += (Math.min(1, Math.max(0, (d(13, 14) / (d(78, 308) || 1) - 0.12) / 0.5)) - this.mouth) * 0.5;
    this.smile += (Math.min(1, Math.max(0, (d(61, 291) / (d(33, 263) || 1) - 0.62) / 0.2)) - this.smile) * 0.3;
  }

  // ── the drawn layer: roulette, file marks, signature ─────────────────────────────────────────
  private drawInk(now: number) {
    const x = this.ix, spinning = this.lens.id === "which" && this.spinAt > 0, ev = this.lens.scene === "evidence", face = this.hasFace(now);
    const key = spinning ? "spin" + Math.floor(now / 33) : ev ? "ev" + Math.floor(now / 60) : `${this.lens.id}:${this.result}`;
    if (key === this.inkKey) return; this.inkKey = key;
    x.clearRect(0, 0, W, H);
    const head = face ? { x: this.pts[10 * 3], y: this.pts[10 * 3 + 1], r: Math.hypot(this.pts[10 * 3] - this.pts[152 * 3], this.pts[10 * 3 + 1] - this.pts[152 * 3 + 1]) } : { x: W / 2, y: H * 0.36, r: 300 };
    x.textAlign = "center"; x.textBaseline = "middle";
    const pill = (text: string, y: number, size: number, cx: number, bg: string, fg: string) => {
      x.font = `800 ${size}px Figtree, system-ui, sans-serif`; const w = x.measureText(text).width + size * 1.5, h = size * 1.75; cx = Math.min(W - w / 2 - 80, Math.max(w / 2 + 80, cx));
      x.fillStyle = bg; x.beginPath(); x.roundRect(cx - w / 2, y - h / 2, w, h, h / 2); x.fill(); x.fillStyle = fg; x.fillText(text, cx, y + size * 0.04);
    };
    if (spinning) {
      const k = Math.min(1, (now - this.spinAt) / 2800), y = Math.max(230, head.y - head.r * 0.42);
      if (this.state.tracking !== "loading") {
        // slows down like a wheel; the last name shown is the one that stays
        const step = Math.floor(18 * (1 - Math.pow(1 - k, 2.4))), i = (ROULETTE.indexOf(this.spinTo) - 18 + step + ROULETTE.length * 9) % ROULETTE.length;
        pill("Which being are you?", y - 78, 34, head.x, "rgba(8,8,16,.72)", "#fff"); pill(k >= 1 ? lensById(this.spinTo)!.name : lensById(ROULETTE[i])!.name, y, 58, head.x, "#d3f82b", "#0b0b12");
      }
    } else if (this.lens.id === "which" && this.result) {
      pill("I am", Math.max(152, head.y - head.r * 0.42 - 78), 34, head.x, "rgba(8,8,16,.72)", "#fff"); pill(lensById(this.result)!.name, Math.max(230, head.y - head.r * 0.42), 58, head.x, "#d3f82b", "#0b0b12");
    }
    if (ev) {
      const g = "rgba(190,255,205,.92)"; x.strokeStyle = g; x.fillStyle = g; x.lineWidth = 3; x.textAlign = "left"; x.font = "500 25px 'IBM Plex Mono', ui-monospace, monospace";
      const d = new Date(), z = (n: number) => String(n).padStart(2, "0");
      x.fillText(`${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`, 96, 190); x.fillText("CAM 04  NIGHT", 96, 226);
      if (Math.floor(now / 600) % 2) { x.fillStyle = "#ff5a5a"; x.beginPath(); x.arc(W - 256, 226, 9, 0, 7); x.fill(); } x.fillStyle = g; x.fillText("REC", W - 234, 226);
      if (face) {
        const cx = (this.pts[234 * 3] + this.pts[454 * 3]) / 2, cy = (this.pts[10 * 3 + 1] + this.pts[152 * 3 + 1]) / 2, r = head.r * 0.72, c = Math.min(r, 260) * 0.3, l0 = Math.max(92, cx - r), r0 = Math.min(W - 92, cx + r), t0 = Math.max(262, cy - r), b0 = Math.min(H * 0.68, cy + r);
        x.beginPath(); for (const [px, py, a, b] of [[l0, t0, 1, 1], [r0, t0, -1, 1], [r0, b0, -1, -1], [l0, b0, 1, -1]]) { x.moveTo(px, py + b * c); x.lineTo(px, py); x.lineTo(px + a * c, py); } x.stroke();
        const left = l0, top = b0 + 34; x.fillText("SUBJECT 01", left, top); x.fillText("SPECIES: UNCONFIRMED", left, top + 34); if (Math.floor(now / 400) % 3) x.fillText("DO NOT APPROACH", left, top + 68);
      }
    }
    if (this.lens.id !== "none") { x.textAlign = ev ? "right" : "left"; x.font = "800 26px Figtree, system-ui, sans-serif"; x.shadowColor = "rgba(0,0,0,.55)"; x.shadowBlur = 8; x.fillStyle = "rgba(255,255,255,.88)"; x.fillText("alienbook.io", ev ? W - 92 : 92, H * 0.705); x.shadowBlur = 0; }
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.inkT); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.ink); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }
  /** Phones that can't keep up get a smaller picture instead of a stuttering one. Never while recording. */
  private size = 1; private slow = 0; keepSize = false;
  private pace() {
    this.slow = this.gap > 46 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow < 45 || this.keepSize || this.recording || this.size < 0.6 || this.state.tracking === "loading") return;
    this.slow = 0; this.size *= 0.75; const w = Math.round((W * this.size) / 2) * 2, h = Math.round((H * this.size) / 2) * 2, gl = this.gl; this.canvas.width = w; this.canvas.height = h;
    gl.bindTexture(gl.TEXTURE_2D, this.frameT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
  }
  private hasFace(now: number) { return this.seen > 0 && now - this.seen < Math.max(450, this.gap * 3); }

  // ── one picture ──────────────────────────────────────────────────────────────────────────────
  private tick(now: number) {
    if (!this.alive) return; this.raf = requestAnimationFrame(this.tick);
    if (this.paused || this.gl.isContextLost()) return;
    this.draw(now);
  }
  private draw(now: number) {
    const s = this.src; if (!s) return;
    const video = s instanceof HTMLVideoElement, sw = video ? s.videoWidth : s.naturalWidth, sh = video ? s.videoHeight : s.naturalHeight;
    if (!sw || (video && s.readyState < 2)) return;
    const gl = this.gl, dt = Math.min(0.1, (now - (this.last || now)) / 1000); this.gap = Math.min(2500, now - (this.last || now)); this.last = now; this.pace();
    if (!video || s.currentTime !== this.lastVideoTime) {
      gl.bindTexture(gl.TEXTURE_2D, this.cam); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s); gl.generateMipmap(gl.TEXTURE_2D);
      // The trackers read a small copy of this very picture: the video moves on while they work, and the lens would trail the face.
      if (this.tracker && this.lens.id !== "none" && this.skip === 0) { const k = Math.min(1, 640 / Math.max(sw, sh)), w = Math.round(sw * k), h = Math.round(sh * k); if (this.small.width !== w || this.small.height !== h) { this.small.width = w; this.small.height = h; } this.smallX.drawImage(s, 0, 0, w, h); }
      if (video) this.lastVideoTime = s.currentTime;
      this.track(now, sw, sh);
    }
    const face = this.hasFace(now); this.emit({ face });
    // roulette → result
    if (this.spinAt && this.state.tracking !== "loading" && now - this.spinAt > 3050) { this.spinAt = 0; this.result = this.spinTo; this.look = lensById(this.spinTo)!.look!; this.flash = 0.75; this.transform(); this.emit({ result: this.spinTo }); }
    this.flash *= Math.pow(0.02, dt);
    if (this.wipe > BOTTOM) { if (!face && this.look !== PLAIN) this.wipeAt = now; const k = Math.min(1, (now - this.wipeAt) / 1100); this.wipe = TOP + (BOTTOM - TOP) * (k * k * (3 - 2 * k)); }
    const done = (TOP - this.wipe) / (TOP - BOTTOM);
    this.shutFor = face && (this.open[0] + this.open[1]) / 2 < 0.22 ? this.shutFor + dt : 0; this.shut += ((this.shutFor > 0.12 ? 1 : 0) - this.shut) * Math.min(1, dt * (this.shutFor ? 5 : 2.2));
    this.drawInk(now);

    const L = this.look, P = this.pts, [cx, cy] = this.cover(sw, sh);
    const ax = (P[33 * 3] + P[263 * 3]) / 2, ay = (P[33 * 3 + 1] + P[263 * 3 + 1]) / 2, dir = this.mirror ? -1 : 1;
    let ex = (P[263 * 3] - P[33 * 3]) * dir, ey = (P[263 * 3 + 1] - P[33 * 3 + 1]) * dir; const el = Math.hypot(ex, ey) || 1; ex /= el; ey /= el;
    // turned heads look narrower: take the larger of the two measures of size
    const cm = Math.max(el / 8.9, Math.hypot(P[10 * 3] - P[152 * 3], P[10 * 3 + 1] - P[152 * 3 + 1]) / 17.66) || 1;
    const cheek = (i: number) => { let u = P[i * 3] / W; if (this.mirror) u = 1 - u; return [(u - 0.5) * cx + 0.5, (P[i * 3 + 1] / H - 0.5) * cy + 0.5]; };
    const iris = (c: number, a: number, b: number): [number, number, number] => [P[c * 3], P[c * 3 + 1], Math.max(3, Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1]) / 2)];
    const time = ((now - this.t0) / 1000) % 1000;
    const common = (g: Prog) => {
      const { u } = g; gl.useProgram(g.p);
      const tex = (n: string, unit: number, t: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u(n), unit); };
      tex("uCam", 0, this.cam); tex("uMask", 1, this.mask); tex("uTex", 2, this.cells);
      gl.uniform2f(u("uRes"), W, H); gl.uniform2f(u("uCover"), cx, cy); gl.uniform1f(u("uMirror"), this.mirror ? 1 : 0); gl.uniform1f(u("uT"), time);
      gl.uniform1f(u("uLod"), Math.max(1, Math.log2(cm * 1.1 * (sw * cx) / W))); gl.uniform1f(u("uFace"), face ? 1 : 0); gl.uniform1f(u("uWipe"), this.wipe);
      gl.uniform2f(u("uO"), ax, ay); gl.uniform2f(u("uEx"), ex * cm, ey * cm); gl.uniform2f(u("uEy"), ey * cm, -ex * cm);
      gl.uniform2fv(u("uCheekL"), cheek(50)); gl.uniform2fv(u("uCheekR"), cheek(280));
      gl.uniform3fv(u("uGlow"), L.glow); gl.uniform1f(u("uFlare"), Math.max(this.mouth, this.smile)); gl.uniform1f(u("uShut"), L.third ? this.shut : 0); gl.uniform1f(u("uThird"), L.third ? 1 : 0);
      return { u, tex };
    };
    const paint = (g: Prog) => {
      const { u } = common(g);
      gl.uniform3fv(u("uDark"), L.dark); gl.uniform3fv(u("uMid"), L.mid); gl.uniform3fv(u("uLight"), L.light); gl.uniform3fv(u("uIrisC"), L.iris);
      gl.uniform1f(u("uScales"), L.scales); gl.uniform1f(u("uGloss"), L.gloss); gl.uniform1f(u("uDetail"), L.detail); gl.uniform1f(u("uMarks"), L.marks); gl.uniform1f(u("uCoverA"), L.cover); gl.uniform1f(u("uEyes"), L.eyes); gl.uniform2fv(u("uOpenEye"), this.open);
      return u;
    };
    // 1. camera + repainted skin, off screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    paint(this.body); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (face && L !== PLAIN) {
      gl.bindVertexArray(this.faceVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.posB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pos); gl.bindBuffer(gl.ARRAY_BUFFER, this.norB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.nor);
      gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      paint(this.mesh); gl.drawElements(gl.TRIANGLES, SKIN_TRIS.length, gl.UNSIGNED_SHORT, 0);
      const u = paint(this.eye); gl.uniform3fv(u("uIrisL"), iris(468, 469, 471)); gl.uniform3fv(u("uIrisR"), iris(473, 474, 476)); gl.drawElements(gl.TRIANGLES, EYE_TRIS.length, gl.UNSIGNED_SHORT, SKIN_TRIS.length * 2);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.frameT); gl.generateMipmap(gl.TEXTURE_2D);
    // 2. bones, scene, light, drawn layer
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.bindVertexArray(this.quad);
    const { u, tex } = common(this.fin); tex("uA", 3, this.frameT); tex("uSky", 4, this.sky); tex("uInk", 5, this.inkT); gl.activeTexture(gl.TEXTURE0);
    const cut = this.lens.scene === "universe" || this.lens.scene === "stardust";
    gl.uniform1f(u("uScene"), cut && !this.maskOn ? 0 : SCENES[this.lens.scene ?? "none"]); gl.uniform1f(u("uSkyR"), this.skyRatio);
    gl.uniform1f(u("uCrown"), L.crown * done); gl.uniform1f(u("uJaw"), L.jaw * done); gl.uniform1f(u("uEyeSize"), L.eyeSize * done); gl.uniform1f(u("uOpen"), this.mouth); gl.uniform1f(u("uTongue"), L.tongue ? 1 : 0);
    gl.uniform1f(u("uTint"), face && L.cover > 0.5 ? done : 0); gl.uniform1f(u("uFlash"), this.flash);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ── keeping it ───────────────────────────────────────────────────────────────────────────────
  photo(): Promise<Blob> { this.draw(performance.now()); return new Promise((ok, no) => this.canvas.toBlob((b) => (b ? ok(b) : no(new Error("encode_failed"))), "image/jpeg", 0.92)); }
  get recording() { return this.recorder?.state === "recording"; }
  startRecording(audio: MediaStreamTrack[]): Promise<Blob> {
    const mime = recorderMime(); if (!mime || typeof this.canvas.captureStream !== "function") return Promise.reject(new Error("recording_unsupported"));
    const st = this.canvas.captureStream(30), video = st.getVideoTracks(); audio.forEach((t) => st.addTrack(t));
    const rec = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: 5_000_000, audioBitsPerSecond: 128_000 }), chunks: Blob[] = []; this.recorder = rec;
    return new Promise((ok, no) => {
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onerror = () => { video.forEach((t) => t.stop()); no(new Error("recording_failed")); };
      rec.onstop = () => { video.forEach((t) => t.stop()); const b = new Blob(chunks, { type: (rec.mimeType || mime).split(";")[0] }); if (b.size) ok(b); else no(new Error("recording_failed")); };
      rec.start(500);
    });
  }
  stopRecording() { if (this.recorder && this.recorder.state !== "inactive") this.recorder.stop(); }
  destroy() { this.alive = false; cancelAnimationFrame(this.raf); this.stopRecording(); this.src = null; this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}
