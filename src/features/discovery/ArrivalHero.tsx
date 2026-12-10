"use client";
// The first thing a visitor sees: an arrival. A hyperspace jump slows to a stop in front of Earth at night, the sun
// breaks over its edge, and the beings who live here are already in orbit around it. Few words; the scene does the work.
// The world is drawn live in WebGL (arrivalScene.ts); the beings and the HUD are DOM, moved in the same frame loop.
// Reduced motion gets the final still frame. No WebGL2 → a quiet CSS starfield with the beings still in orbit.
import Link from "next/link";
import { useEffect, useRef } from "react";
import { ArrowRight } from "lucide-react";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import type { SpeciesKey } from "@/features/species/species";
import { arrivalFrame, onRing, FRAG, VERT } from "./arrivalScene";

const BEINGS: SpeciesKey[] = ["pleiadian", "sirian", "arcturian", "lyran", "anunnaki", "andromedan", "hathor", "blue_avian"];

function startGL(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  return { gl, u: { res: u("uRes"), t: u("uT"), dpr: u("uDpr"), speed: u("uSpeed"), travel: u("uTravel"), dawn: u("uDawn"), reveal: u("uReveal"), mouse: u("uMouse"), p: u("uP"), ring: u("uRing") } };
}

export function ArrivalHero({ signedIn }: { signedIn: boolean }) {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const faceRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const distRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const section = sectionRef.current, canvas = canvasRef.current;
    if (!section || !canvas) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let scene: ReturnType<typeof startGL> = null;
    try { scene = startGL(canvas); } catch { scene = null; }
    if (!scene) section.dataset.nogl = "1";

    let w = 0, h = 0, dpr = 1;
    const resize = () => {
      const b = section.getBoundingClientRect(); w = b.width; h = b.height;
      dpr = Math.min(window.devicePixelRatio || 1, w < 768 ? 1.5 : 1.75);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    };
    resize();
    const ro = new ResizeObserver(() => { resize(); if (reduce) draw(performance.now()); }); ro.observe(section);

    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 });
    io.observe(section);

    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e: PointerEvent) => {
      const b = section.getBoundingClientRect();
      mouse.tx = ((e.clientX - b.left) / b.width) * 2 - 1; mouse.ty = ((e.clientY - b.top) / b.height) * 2 - 1;
    };
    section.addEventListener("pointermove", onMove);

    const start = performance.now();
    let last = start, lastDraw = 0, travel = 0, raf = 0, shown = "";
    const draw = (now: number) => {
      const t = reduce ? 8 : (now - start) / 1000;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      mouse.x += (mouse.tx - mouse.x) * 0.05; mouse.y += (mouse.ty - mouse.y) * 0.05;
      const f = arrivalFrame(w, h, t);
      travel += f.speed * dt * 7;
      if (scene) {
        const { gl, u } = scene;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(u.res, canvas.width, canvas.height); gl.uniform1f(u.t, t); gl.uniform1f(u.dpr, dpr);
        gl.uniform1f(u.speed, f.speed); gl.uniform1f(u.travel, travel); gl.uniform1f(u.dawn, f.dawn); gl.uniform1f(u.reveal, f.reveal);
        gl.uniform2f(u.mouse, mouse.x, mouse.y);
        gl.uniform3f(u.p, f.cx * dpr, f.cy * dpr, f.r * dpr); gl.uniform3f(u.ring, f.rx * dpr, f.ry * dpr, f.tilt);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      // the beings ride the ring; behind the planet they fade out where its disc covers them
      const n = BEINGS.length;
      faceRefs.current.forEach((el, i) => {
        if (!el) return;
        const base = el.offsetWidth || 48;
        const p = onRing(f, (i / n) * Math.PI * 2 + t * 0.06);
        const x = p.x + mouse.x * 7, y = p.y + mouse.y * 7;
        const dist = Math.hypot(x - f.cx - mouse.x * 7, y - f.cy - mouse.y * 7);
        const hidden = p.front ? 1 : Math.min(1, Math.max(0, (dist - f.r * 0.92) / (f.r * 0.18)));
        const s = (0.62 + 0.5 * p.depth) * (0.4 + 0.6 * f.approach);
        el.style.transform = `translate3d(${x - base / 2}px, ${y - base / 2}px, 0) scale(${s.toFixed(3)})`;
        el.style.opacity = (f.reveal * hidden * (p.front ? 1 : 0.55)).toFixed(3);
        el.style.zIndex = p.front ? "3" : "1";
        el.style.filter = p.front ? "none" : "blur(1px) brightness(.6)";
      });
      // telemetry: distance closing to orbit
      const label = f.approach >= 0.999 ? "IN ORBIT" : `${(4.37 * Math.pow(1 - f.approach, 2)).toFixed(2)} LY`;
      if (label !== shown && distRef.current) { distRef.current.textContent = label; shown = label; }
      lastDraw = now;
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.hidden) return;
      // full frame rate while arriving, then a calm 30 fps
      if ((now - start) / 1000 > 5 && now - lastDraw < 32) return;
      draw(now);
    };
    if (reduce) draw(performance.now());
    else raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      section.removeEventListener("pointermove", onMove);
      scene?.gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  return (
    <section ref={sectionRef} aria-label="Welcome" className="ab-arrival relative isolate flex min-h-[760px] flex-col overflow-hidden border-b border-ab-line bg-black md:min-h-[800px]">
      {/* fallback sky when WebGL is unavailable (shown under the canvas) */}
      <div aria-hidden className="ab-arr-stars absolute inset-0" />
      <canvas ref={canvasRef} aria-hidden className="ab-arr-canvas absolute inset-0 h-full w-full" />

      {/* the beings in orbit */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {BEINGS.map((k, i) => (
          <span key={k} ref={(el) => { faceRefs.current[i] = el; }}
            className="absolute left-0 top-0 h-10 w-10 overflow-hidden rounded-full ring-1 ring-ab-accent/60 shadow-[0_0_24px_rgba(211,248,43,0.35)] will-change-transform md:h-[54px] md:w-[54px]"
            style={{ opacity: 0 }}>
            <LineagePhoto species={k} />
          </span>
        ))}
      </div>

      {/* HUD */}
      <div aria-hidden className="ab-arr-hud pointer-events-none absolute inset-3 z-[4] md:inset-5">
        <span className="absolute left-0 top-0 h-5 w-5 border-l border-t border-ab-accent/50" />
        <span className="absolute right-0 top-0 h-5 w-5 border-r border-t border-ab-accent/50" />
        <span className="absolute bottom-0 left-0 h-5 w-5 border-b border-l border-ab-accent/50" />
        <span className="absolute bottom-0 right-0 h-5 w-5 border-b border-r border-ab-accent/50" />
        <div className="absolute left-4 top-3 font-mono text-[10px] leading-4 tracking-[0.2em] text-white/50">
          <div><span className="text-ab-accent">◉</span> SOL III</div>
          <div ref={distRef}>4.37 LY</div>
        </div>
        <div className="absolute right-4 top-3 text-right font-mono text-[10px] leading-4 tracking-[0.2em] text-white/50">
          <div>EVERY LINEAGE</div>
          <div className="flex items-center justify-end gap-1.5"><span className="ab-arr-live inline-block h-1.5 w-1.5 rounded-full bg-ab-accent" />SIGNAL</div>
        </div>
      </div>
      <div aria-hidden className="ab-arr-scan pointer-events-none absolute inset-x-0 top-0 z-[4] h-px" />

      <div className="relative z-10 mx-auto mt-auto flex w-full max-w-[680px] flex-col items-center px-6 pb-28 text-center md:pb-14">
        <p className="ab-arr-in font-mono text-[11px] font-bold uppercase tracking-[0.45em] text-ab-accent/80" style={{ animationDelay: "3.4s" }}>You’ve arrived</p>
        <h2 className="ab-arr-in mt-3 text-[46px] font-black leading-[1] tracking-[-0.04em] text-white sm:text-[68px]" style={{ animationDelay: "3.6s", textShadow: "0 0 60px rgba(120,170,255,0.35)" }}>Welcome home.</h2>
        <p className="ab-arr-in mt-4 max-w-[34ch] text-[17px] leading-7 text-white/75" style={{ animationDelay: "3.9s" }}>They’ve been waiting for you.</p>
        <div className="ab-arr-in mt-7 flex flex-wrap justify-center gap-3" style={{ animationDelay: "4.2s" }}>
          <Link href={signedIn ? "/feed" : "/auth?mode=signup"} className="group inline-flex h-12 items-center gap-2 rounded-full bg-ab-accent px-7 text-[16px] font-bold text-ab-onaccent shadow-[0_0_40px_rgba(211,248,43,0.4)] transition-shadow hover:bg-ab-accent-hover hover:shadow-[0_0_60px_rgba(211,248,43,0.6)]">
            {signedIn ? "Go in" : "Come in"}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={2.5} />
          </Link>
          {!signedIn ? <Link href="/feed" className="inline-flex h-12 items-center rounded-full border border-white/25 bg-white/5 px-7 text-[16px] font-bold text-white backdrop-blur-md hover:bg-white/10">Look around</Link> : null}
        </div>
      </div>
    </section>
  );
}
