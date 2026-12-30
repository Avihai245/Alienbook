"use client";
// The way in. Scrolling flies into the Eclipse's eye, and behind it lies time: eight moments of people looking up,
// each passing the viewer, until today. One loop reads the scroll position and moves everything. Without motion
// (or script) the same words and drawings stand in a plain list.
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Eclipse } from "@/features/brand/Eclipse";
import { reducedMotion, useCanvasLoop } from "@/features/brand/useCanvasLoop";
import { StopDrawing } from "./StopDrawing";
import { STOPS, passing } from "./journey";

const DIVE = 1.1, STEP = 0.6;                       // screens of scrolling for the dive, and for each stop
const COUNT = STOPS.length + 1;                     // the opening line, then the stops
const SCREENS = 1 + DIVE + STEP * COUNT;
const display = { fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" } as const;
const TINTS = ["#ffffff", "#ffffff", "#ffffff", "#e9ffb0", "#d3f82b", "#9fdcff", "#ffd9a0"];
type Speck = { x: number; y: number; z: number; c: string };

export function Voyage({ children }: { children: ReactNode }) {
  const root = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null), hero = useRef<HTMLDivElement>(null), skip = useRef<HTMLAnchorElement>(null);
  const items = useRef<(HTMLLIElement | null)[]>([]), dive = useRef(0), at = useRef(0), specks = useRef<Speck[]>([]);
  const [calm, setCalm] = useState(false);
  useEffect(() => { setCalm(reducedMotion()); }, []);

  useCanvasLoop(cv, (c, w, h, t, still) => {
    const el = root.current; if (!el || still) return;
    const gone = -el.getBoundingClientRect().top / (window.innerHeight || 1), before = at.current;
    at.current += (gone - at.current) * (Math.abs(gone - at.current) > 3 ? 1 : 0.14);
    const s = at.current, k = Math.min(1, Math.max(0, s / DIVE)), pos = (s - DIVE) / STEP;
    dive.current = k;
    if (hero.current) { const o = Math.max(0, 1 - k * 4.5); hero.current.style.opacity = String(o); hero.current.style.transform = `scale(${1 + k * 0.9})`; hero.current.style.visibility = o > 0 ? "visible" : "hidden"; }
    if (skip.current) skip.current.style.opacity = k > 0.5 && pos < COUNT - 0.6 ? "1" : "0";
    items.current.forEach((li, i) => {
      if (!li) return;
      const p = passing(i + 0.35 - pos, i === COUNT - 1);
      li.style.opacity = p.opacity.toFixed(3); li.style.transform = `scale(${p.scale.toFixed(4)})`; li.style.visibility = p.opacity > 0.01 ? "visible" : "hidden";
    });
    if (k < 0.15) return;                            // nothing to see yet: the eye is still shut to us
    if (!specks.current.length) specks.current = Array.from({ length: w < 700 ? 480 : 1100 }, (_, i) => ({ x: (Math.random() - 0.5) * 3.4, y: (Math.random() - 0.5) * 3.4, z: 0.05 + Math.random() * 2.4, c: TINTS[i % TINTS.length] }));
    const go = Math.min(0.11, Math.max(-0.11, (s - before) * 0.95)) + 0.0012, f = Math.max(w, h) * 0.62;
    // A far light ahead, which warms from the cold of deep time to our own lime.
    const age = Math.min(1, Math.max(0, pos / COUNT)), glow = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, f * 0.85);
    glow.addColorStop(0, `rgba(${Math.round(40 + 130 * age)},${Math.round(120 + 90 * age)},${Math.round(130 - 80 * age)},.34)`); glow.addColorStop(0.35, `rgba(${Math.round(16 + 60 * age)},${Math.round(60 + 40 * age)},${Math.round(70 - 45 * age)},.2)`); glow.addColorStop(1, "rgba(1,2,2,0)");
    c.fillStyle = glow; c.fillRect(0, 0, w, h);
    c.lineCap = "round";
    for (const p of specks.current) {
      const far = p.z; p.z -= go;
      if (p.z < 0.05) { p.z += 2.35; p.x = (Math.random() - 0.5) * 3.4; p.y = (Math.random() - 0.5) * 3.4; continue; }
      if (p.z > 2.42) { p.z -= 2.35; continue; }
      const x = w / 2 + (p.x / p.z) * f, y = h / 2 + (p.y / p.z) * f;
      if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
      const near = 1 - p.z / 2.45, x0 = w / 2 + (p.x / far) * f, y0 = h / 2 + (p.y / far) * f;
      c.globalAlpha = Math.min(1, near * 1.25 + 0.12); c.strokeStyle = p.c; c.lineWidth = 0.8 + near * 2.1;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x + 0.4, y); c.stroke();
    }
    // Every stop lies behind a gate in the shape of the eye.
    for (let i = 0; i < COUNT; i++) {
      const d = i + 0.05 - pos; if (d < -0.62 || d > 3.2) continue;
      const scale = 1 / (d + 0.72), H = Math.min(h * 0.62, w * 0.95) * scale, W = H * 0.72, a = Math.min(1, (3.2 - d) / 2.2) * Math.min(1, (d + 0.62) / 0.35);
      c.save(); c.translate(w / 2, h / 2); c.rotate(Math.sin(i * 1.7 + t * 0.05) * 0.16 + (i % 2 ? 0.3 : -0.3));
      c.globalAlpha = 0.5 * a; c.strokeStyle = "#d3f82b"; c.lineWidth = Math.min(5, 1.1 * scale); c.shadowColor = "#d3f82b"; c.shadowBlur = 18;
      c.beginPath(); c.ellipse(0, 0, W, H, 0, 0, 7); c.stroke(); c.restore();
    }
    c.globalAlpha = 1;
  });

  const li = "absolute inset-0 flex flex-col items-center justify-center px-6 text-center opacity-0 motion-reduce:static motion-reduce:py-10 motion-reduce:opacity-100";
  return (
    <section ref={root} aria-label="Alienbook" className="relative motion-reduce:!h-auto" style={{ height: `${SCREENS * 100}svh` }}>
      <div className="sticky top-0 h-[100svh] overflow-hidden bg-[#010202] motion-reduce:static motion-reduce:h-auto">
        <canvas ref={cv} aria-hidden className="absolute inset-0 h-full w-full motion-reduce:hidden" />
        <div className="relative h-full motion-reduce:h-[100svh]">
          <Eclipse desktop={{ x: 0.7, y: 0.47, r: 0.27 }} mobile={{ x: 0.5, y: 0.285, r: 0.22 }} dive={calm ? undefined : dive} />
          <div ref={hero} className="relative flex h-full flex-col">{children}</div>
        </div>
        <ol className="pointer-events-none absolute inset-0 list-none motion-reduce:static">
          <li ref={(e) => { items.current[0] = e; }} className={li}><p className="max-w-[78vw] text-balance text-[clamp(38px,7.5vw,104px)] leading-[.98] text-white" style={display}>Humans have always looked up.</p></li>
          {STOPS.map((s, i) => (
            <li key={s.when} ref={(e) => { items.current[i + 1] = e; }} className={li}>
              <StopDrawing art={s.art} className="h-[min(30svh,260px)] w-auto text-[#d3f82b] drop-shadow-[0_0_18px_rgba(211,248,43,.35)]" />
              <p className="mt-4 text-[clamp(52px,12vw,160px)] leading-[.9] tabular-nums text-white" style={{ ...display, fontWeight: 300 }}>{s.when}</p>
              <p className="mt-4 max-w-[min(560px,78vw)] text-balance text-[18px] leading-[26px] text-white/90 sm:text-[21px] sm:leading-[30px]">{s.line}</p>
              <Link href={s.href} {...(s.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})} className="pointer-events-auto mt-3 inline-flex min-h-11 items-center text-[15px] font-bold text-[#d3f82b] hover:text-[#d3f82b] hover:underline">See the source</Link>
            </li>
          ))}
        </ol>
        <a ref={skip} href="#arrive" className="absolute bottom-5 right-5 z-10 flex h-11 items-center rounded-full border border-white/30 bg-black/50 px-5 text-[15px] font-bold text-white opacity-0 transition-opacity hover:bg-white/10 hover:text-white focus:opacity-100 motion-reduce:hidden sm:right-8">Skip</a>
      </div>
    </section>
  );
}
