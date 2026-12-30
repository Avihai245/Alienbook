"use client";
// Draws one of the living pictures (scenes.ts) on a WebGL canvas. Falls back to the mandala where WebGL is missing, and
// stays still for people who prefer reduced motion.
import { useEffect, useRef, useState } from "react";
import { FRAG, VERT, type SceneKey } from "./scenes";
import { LivingMandala, CUE, type Breath } from "./LivingMandala";
import { breathAt, type BreathPhase } from "./sound-engine";

/** Any CSS colour as 0..1 RGB. */
function rgb(css: string): [number, number, number] {
  const x = document.createElement("canvas").getContext("2d"); if (!x) return [0.5, 0.4, 1];
  x.fillStyle = css; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255];
}

export function LivingScene({ scene, color, level, playing, breath, breathe = false, className = "" }: { scene: SceneKey; color: string; level: () => number; playing: boolean; breath?: () => Breath | null; breathe?: boolean; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [phase, setPhase] = useState<BreathPhase>("in");
  const on = useRef(playing); on.current = playing;
  useEffect(() => {
    const box = host.current; if (!box) return;
    const el = document.createElement("canvas"); // a fresh canvas per scene, so its context can be released fully
    el.className = "absolute inset-0 h-full w-full"; el.setAttribute("aria-hidden", "true"); box.prepend(el);
    const gl = el.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) { el.remove(); setFailed(true); return; }
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram()!; gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG[scene])); gl.linkProgram(pr);
    const free = () => { gl.getExtension("WEBGL_lose_context")?.loseContext(); el.remove(); };
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { free(); setFailed(true); return; }
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const U = (k: string) => gl.getUniformLocation(pr, k); const ur = U("r"), ut = U("t"), ul = U("l"), ub = U("b"); gl.uniform3f(U("c"), ...rgb(color));
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, clock = 40, last = performance.now(), lv = 0.2, was: BreathPhase = "in", scale = Math.min(1.5, window.devicePixelRatio || 1), slow = 0;
    const draw = (now: number) => {
      const dt = Math.min(100, now - last); last = now; if (on.current && !still) clock += dt / 1000;
      // Slow graphics: lower the resolution step by step until the picture is smooth.
      if (dt > 45 && scale > 0.5) { if (++slow > 12) { scale = Math.max(0.5, scale * 0.75); slow = 0; } } else slow = Math.max(0, slow - 0.25);
      const w = Math.max(1, Math.round(box.clientWidth * scale)), h = Math.max(1, Math.round(box.clientHeight * scale));
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; gl.viewport(0, 0, w, h); }
      const b = breath?.() ?? breathAt([5, 0, 5], clock); if (b.phase !== was) { was = b.phase; setPhase(b.phase); } // the track's rhythm, or six breaths a minute
      lv += ((on.current ? Math.min(1, level() / 1.4) : 0.1) - lv) * 0.04;
      gl.uniform2f(ur, w, h); gl.uniform1f(ut, clock); gl.uniform1f(ul, lv); gl.uniform1f(ub, b.full); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const ro = still ? new ResizeObserver(() => { raf = requestAnimationFrame(draw); }) : null; ro?.observe(box);
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); free(); };
  }, [scene, color, level, breath]);
  if (failed) return <LivingMandala color={color} level={level} breath={breath} playing={playing} className={className} />;
  return (
    <div ref={host} className={`relative overflow-hidden bg-black ${className}`}>
      {breathe ? <p aria-live="off" className="absolute inset-x-0 bottom-4 text-center text-[13px] font-bold uppercase tracking-[0.3em] text-white/80 drop-shadow">{CUE[phase]}</p> : null}
    </div>
  );
}
