"use client";
// The Eclipse: Alienbook's logo as a real thing in the sky. A black disc crosses its star, the lime corona is the speech
// bubble (its tail is a flare to the lower right), and then two almond eyes open in the dark and follow the pointer.
// Same proportions as AlienbookLogo. WebGL; without it, or before it starts, the same picture as a still SVG.
import { useEffect, useId, useRef } from "react";
import { reducedMotion } from "./useCanvasLoop";

/** Where the disc sits, as fractions of the box: centre x and y, and its radius as a fraction of the shorter side. */
export type Place = { x: number; y: number; r: number };

const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a,0.,1.); }";
const FRAG = `precision highp float;
uniform vec2 uRes; uniform float uT, uOpen, uRise; uniform vec2 uLook; uniform vec3 uP;
const vec3 LIME = vec3(.827,.973,.169);
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s; }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
float stars(vec2 p, float cell, float cut){
  vec2 q=p/cell, i=floor(q), f=fract(q); float h=h21(i+cell);
  if(h<cut) return 0.;
  vec2 o=vec2(h21(i+3.1),h21(i+8.7))*.8+.1; float d=length(f-o)*cell;
  return exp(-d*d/1.1)*(.55+.45*sin(uT*(.6+h*2.)+h*50.))*(.35+(h-cut)/(1.-cut)*.65);
}
float eye(vec2 q, float side){
  vec2 c = vec2(side*.4,.143)+uLook*.05;
  vec2 e = rot(side*.349)*(q-c);
  e /= vec2(.211, max(.008,.349*uOpen));
  return length(e);
}
void main(){
  vec2 sp = vec2(gl_FragCoord.x, uRes.y-gl_FragCoord.y);
  vec2 q = (sp-uP.xy)/uP.z; float r = length(q);
  vec2 dir = q/max(r,1e-4);
  vec3 col = vec3(.004,.006,.008);
  float neb = fbm(sp/uRes.y*2.1+vec2(uT*.006,3.));
  col += vec3(.03,.05,.045)*pow(neb,2.5);
  vec2 drift = -uLook*6.;
  col += vec3(.92,.96,1.)*(stars(sp+drift,46.,.86)*.9+stars(sp+drift*1.8+300.,86.,.8)*1.1);
  if(r > .985){
    float d = max(0., r-1.);
    float ray = fbm(dir*2.6+vec2(uT*.035,-uT*.02));
    float fine = fbm(dir*9.+vec2(-uT*.05,uT*.03)+d*.6);
    float reach = mix(1.1,4.6,ray*ray*1.7)/max(.001,uRise);
    float cor = exp(-d*reach*3.1)*(.5+.75*fine);
    // the tail of the speech bubble: a flare to the lower right
    float tail = pow(max(0.,dot(dir,normalize(vec2(.675,.775)))),70.);
    cor += tail*exp(-d*2.4)*1.05*uRise*(.7+.5*fine);
    vec3 c = mix(LIME, vec3(.12,.85,.62), smoothstep(.1,1.6,d)*.6);
    col += c*cor*uRise*.95;
    col += vec3(1.,1.,.86)*exp(-d*34.)*1.25*uRise;
    // the last bead of light
    float bead = pow(max(0.,dot(dir,normalize(vec2(.62,-.78)))),900.);
    col += vec3(1.,1.,.92)*bead*exp(-d*7.)*1.8*uRise;
  }
  float inside = smoothstep(1.,1.-2.2/uP.z,r);
  vec3 disc = vec3(.008,.011,.008)+LIME*pow(r,14.)*.10*uRise;
  float e = min(eye(q,-1.),eye(q,1.));
  float lid = smoothstep(.02,.35,uOpen);
  disc += LIME*exp(-max(0.,e-1.)*2.1)*.20*lid;
  float body = smoothstep(1.,.93,e)*lid;
  col = 1.-exp(-mix(col,disc,inside)*1.35);
  // the eyes keep the logo's exact lime, brighter towards the middle
  col = mix(col, mix(LIME, vec3(.98,1.,.84), smoothstep(.8,.05,e)*.7), body*inside);
  col += (h21(sp+fract(uT)*91.)-.5)*.014;
  gl_FragColor = vec4(col,1.);
}`;

/** The still picture: what shows before WebGL starts, without it, and to anyone who asked for less motion on old machines. */
function Still({ place }: { place: Place }) {
  const id = useId().replace(/:/g, "");
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-[#010202] [container-type:size]">
      <svg viewBox="-3 -3 6 6" className="absolute -translate-x-1/2 -translate-y-1/2 overflow-visible" style={{ left: `${place.x * 100}%`, top: `${place.y * 100}%`, width: `${place.r * 600}cqmin`, height: `${place.r * 600}cqmin` }}>
        <defs>
          <radialGradient id={id}><stop offset=".32" stopColor="#f4ffc2" /><stop offset=".38" stopColor="#d3f82b" stopOpacity=".7" /><stop offset=".6" stopColor="#7ee081" stopOpacity=".16" /><stop offset="1" stopColor="#2dd4bf" stopOpacity="0" /></radialGradient>
        </defs>
        <circle r="3" fill={`url(#${id})`} /><circle r="1" fill="#030403" />
        <ellipse cx="-.4" cy=".143" rx=".211" ry=".349" fill="#d3f82b" transform="rotate(-20 -.4 .143)" />
        <ellipse cx=".4" cy=".143" rx=".211" ry=".349" fill="#d3f82b" transform="rotate(20 .4 .143)" />
      </svg>
    </div>
  );
}

export function Eclipse({ desktop, mobile, className = "" }: { desktop: Place; mobile?: Place; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const m = mobile ?? desktop;
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const gl = cv.getContext("webgl", { antialias: false, powerPreference: "low-power" }); if (!gl) return;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(pr, n);
    const uRes = u("uRes"), uT = u("uT"), uOpen = u("uOpen"), uRise = u("uRise"), uLook = u("uLook"), uP = u("uP");

    const still = reducedMotion();
    let raf = 0, seen = true, t = 0, last = 0, W = 0, H = 0, d = 1, lost = false;
    const place = () => (W < 768 ? m : desktop);
    const look = { x: 0, y: 0, tx: 0, ty: 0, at: -9 };
    const size = () => {
      const r = cv.getBoundingClientRect(); W = r.width; H = r.height;
      d = Math.min(W > 1000 ? 1.25 : 1.75, devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(W * d)); cv.height = Math.max(1, Math.round(H * d));
      gl.viewport(0, 0, cv.width, cv.height);
    };
    const ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
    const frame = () => {
      const p = place(), s = still ? 60.4 : t;
      // Eyes open once the corona is up, then blink now and again.
      const beat = s % 6.7, blink = s > 5 && beat < 0.24 ? Math.abs(beat - 0.12) / 0.12 : 1;
      gl.uniform2f(uRes, cv.width, cv.height); gl.uniform1f(uT, s);
      gl.uniform1f(uRise, still ? 1 : 0.12 + 0.88 * ease((t - 0.1) / 2)); gl.uniform1f(uOpen, still ? 1 : ease((t - 1.5) / 0.9) * blink);
      gl.uniform2f(uLook, look.x, look.y);
      gl.uniform3f(uP, W * p.x * d, H * p.y * d, Math.min(W, H) * p.r * d);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const tick = (now: number) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now; t += dt;
      if (t - look.at > 4) { look.tx = Math.sin(t * 0.43) * 0.7; look.ty = Math.sin(t * 0.31 + 1) * 0.35; }   // nobody there: look around
      look.x += (look.tx - look.x) * Math.min(1, dt * 5); look.y += (look.ty - look.y) * Math.min(1, dt * 5);
      frame(); raf = requestAnimationFrame(tick);
    };
    const run = () => { cancelAnimationFrame(raf); last = 0; if (lost) return; if (still) frame(); else if (seen && !document.hidden) raf = requestAnimationFrame(tick); };
    const move = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect(), p = place();
      const x = (e.clientX - r.left - W * p.x) / (W * 0.5), y = (e.clientY - r.top - H * p.y) / (H * 0.5), l = Math.max(1, Math.hypot(x, y));
      look.tx = x / l; look.ty = y / l; look.at = t;
    };
    const drop = (e: Event) => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); cv.style.opacity = "0"; };
    size(); run(); cv.style.opacity = "1";
    const ro = new ResizeObserver(() => { size(); if (!lost) frame(); }); ro.observe(cv);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }); io.observe(cv);
    document.addEventListener("visibilitychange", run);
    cv.addEventListener("webglcontextlost", drop);
    if (!still) window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", run);
      cv.removeEventListener("webglcontextlost", drop); window.removeEventListener("pointermove", move);
    };
  }, [desktop.x, desktop.y, desktop.r, m.x, m.y, m.r]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#010202] ${className}`}>
      <div className="absolute inset-0 md:hidden"><Still place={m} /></div>
      <div className="absolute inset-0 hidden md:block"><Still place={desktop} /></div>
      <canvas ref={ref} className="absolute inset-0 h-full w-full opacity-0" />
    </div>
  );
}
