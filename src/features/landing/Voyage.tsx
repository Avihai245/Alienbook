"use client";
// The way in. Scrolling flies into the Eclipse's eye, and behind it is not space but life: people of every species, each
// with something from an ordinary day, passing the viewer until it is their turn. One loop reads the scroll position and
// moves everything. Without motion (or script) the same faces and words stand in a plain list.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Eclipse } from "@/features/brand/Eclipse";
import { reducedMotion, useCanvasLoop } from "@/features/brand/useCanvasLoop";
import { passing } from "./journey";
import { MOMENTS, face, kind } from "./life";

const DIVE = 1.1, STEP = 0.6;                       // screens of scrolling for the dive, and for each stop
const COUNT = MOMENTS.length + 1;                   // the opening line, then the moments
const SCREENS = 1 + DIVE + STEP * COUNT;
const display = { fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" } as const;
const TINTS = ["#ffffff", "#ffffff", "#ffffff", "#e9ffb0", "#d3f82b", "#9fdcff", "#ffd9a0"];
type Speck = { x: number; y: number; z: number; c: string };

export function Voyage({ children }: { children: ReactNode }) {
  const root = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null), hero = useRef<HTMLDivElement>(null), skip = useRef<HTMLAnchorElement>(null), note = useRef<HTMLParagraphElement>(null);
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
    if (note.current) note.current.style.opacity = pos > 0.6 ? "1" : "0";
    items.current.forEach((li, i) => {
      if (!li) return;
      const p = passing(i + 0.35 - pos, i === COUNT - 1);
      li.style.opacity = p.opacity.toFixed(3); li.style.transform = `scale(${p.scale.toFixed(4)})`; li.style.visibility = p.opacity > 0.01 ? "visible" : "hidden";
    });
    if (k < 0.15) return;                            // nothing to see yet: the eye is still shut to us
    if (!specks.current.length) specks.current = Array.from({ length: w < 700 ? 480 : 1100 }, (_, i) => ({ x: (Math.random() - 0.5) * 3.4, y: (Math.random() - 0.5) * 3.4, z: 0.05 + Math.random() * 2.4, c: TINTS[i % TINTS.length] }));
    const go = Math.min(0.11, Math.max(-0.11, (s - before) * 0.95)) + 0.0012, f = Math.max(w, h) * 0.62;
    // A far light ahead, which warms from cold space to our own lime.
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
    // Every moment lies behind a gate in the shape of the eye.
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
          <li ref={(e) => { items.current[0] = e; }} className={li}><p className="max-w-[78vw] text-balance text-[clamp(38px,7.5vw,104px)] leading-[.98] text-white" style={display}>Come as you are. Whatever you are.</p></li>
          {MOMENTS.map((m, i) => (
            <li key={m.who} ref={(e) => { items.current[i + 1] = e; }} className={li}>
              <div className={`flex w-full max-w-[1040px] flex-col items-center md:gap-4 ${i % 2 ? "md:flex-row-reverse" : "md:flex-row"}`}>
                <img src={face(m.who)} alt="" width={560} height={560} decoding="async" className="aspect-square h-[min(42svh,360px)] w-auto [mask-image:radial-gradient(closest-side,#000_62%,transparent)] md:h-[min(62svh,520px)]" />
                <div className={`-mt-6 w-full max-w-[400px] text-left md:mt-0 md:max-w-[460px] ${i % 2 ? "md:-mr-16" : "md:-ml-16"}`}>
                  <div className="rounded-[26px] rounded-tl-[8px] border border-[#d3f82b]/45 bg-[#070a07]/90 px-6 py-5 shadow-[0_0_70px_rgba(211,248,43,.2)] md:px-8 md:py-7">
                    <p className="text-[16px] font-bold text-[#d3f82b] md:text-[18px]">{kind(m.who)}</p>
                    <p className="mt-1.5 text-balance text-[22px] font-semibold leading-[28px] text-white md:text-[32px] md:leading-[38px]">{m.text}</p>
                  </div>
                  {m.reply ? <div className="ml-10 mt-3 flex items-center gap-3 rounded-[22px] rounded-tl-[8px] bg-[#d3f82b] px-4 py-3 text-black"><img src={face(m.reply.who)} alt="" width={560} height={560} decoding="async" className="h-10 w-10 rounded-full object-cover" /><p className="text-[16px] leading-[21px] md:text-[18px] md:leading-6"><b className="block">{kind(m.reply.who)}</b>{m.reply.text}</p></div> : null}
                </div>
              </div>
            </li>
          ))}
        </ol>
        <p ref={note} className="pointer-events-none absolute bottom-5 left-5 max-w-[210px] text-[13px] leading-[18px] text-white/65 opacity-0 transition-opacity motion-reduce:static motion-reduce:max-w-none motion-reduce:pb-8 motion-reduce:text-center motion-reduce:opacity-100 sm:left-8 sm:max-w-none">Example posts, not real members. Portraits made with AI.</p>
        <a ref={skip} href="#life" className="absolute bottom-5 right-5 z-10 flex h-11 items-center rounded-full border border-white/30 bg-black/50 px-5 text-[15px] font-bold text-white opacity-0 transition-opacity hover:bg-white/10 hover:text-white focus:opacity-100 motion-reduce:hidden sm:right-8">Skip</a>
      </div>
    </section>
  );
}
