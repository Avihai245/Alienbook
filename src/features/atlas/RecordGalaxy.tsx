"use client";
// The Record as a galaxy you can play: a sweep lights every entry from 1561 to this month, then the reader takes over
// with the slider or by touching a light. Every light is a real entry with its own page; nothing is decorative data.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { timelineSlug } from "@/features/briefs/slug";
import { useCanvasLoop } from "@/features/brand/useCanvasLoop";
import { LEDGER_LINE } from "@/features/share/record";
import { TIMELINE } from "./timeline";
import { LEDGER } from "./Ledger";
import { eventDate } from "./format";
import { LIGHT, project, spiral } from "./galaxy";
import type { Ledger } from "./types";

const N = TIMELINE.length, SWEEP = 7;
const DUST = Array.from({ length: 620 }, (_, i) => {
  const r = (k: number) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
  return { u: r(1), dx: (r(2) + r(3) - 1) * 0.17, dy: (r(4) + r(5) - 1) * 0.17, a: 0.08 + r(6) * 0.4, s: 0.5 + r(7) * 0.9 };
});

export function RecordGalaxy({ className = "", height = "h-[340px] sm:h-[420px]" }: { className?: string; height?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [cur, setCur] = useState(N - 1);
  const [only, setOnly] = useState<Ledger | null>(null);
  const kinds = useMemo(() => (Object.keys(LIGHT) as Ledger[]).filter((k) => TIMELINE.some((e) => e.kind === k)), []);
  const head = useRef<{ from: number; at: number; sweeping: boolean }>({ from: 0, at: 0, sweeping: true });
  const clock = useRef(0), spots = useRef<{ x: number; y: number }[]>([]), lit = useRef(-1), born = useRef<number[]>([]);
  const curRef = useRef(cur); curRef.current = cur;

  useCanvasLoop(ref, (c, w, h, t, still) => {
    clock.current = t;
    const hd = head.current;
    let pos = curRef.current;
    if (hd.sweeping && !still) {
      pos = Math.min(N - 1, ((t - hd.at) / SWEEP) * (N - 1));
      const i = Math.floor(pos);
      if (i !== lit.current) { lit.current = i; setCur(i); }
      if (pos >= N - 1) hd.sweeping = false;
    }
    const spin = still ? 0.6 : 0.6 + t * 0.018;
    c.globalCompositeOperation = "lighter";
    // the core
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.min(w, h) * 0.42);
    g.addColorStop(0, "rgba(211,248,43,.30)"); g.addColorStop(0.35, "rgba(126,224,129,.08)"); g.addColorStop(1, "rgba(45,212,191,0)");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (const d of DUST) {
      const p = spiral(d.u, spin), q = project({ x: p.x + d.dx, y: p.y + d.dy }, w, h);
      c.globalAlpha = d.a; c.fillStyle = "#dfeee0"; c.fillRect(q.x, q.y, d.s, d.s);
    }
    // the arm
    c.globalAlpha = 1; c.lineWidth = 1; c.beginPath();
    for (let i = 0; i <= 260; i++) { const q = project(spiral(i / 260, spin), w, h); if (i) c.lineTo(q.x, q.y); else c.moveTo(q.x, q.y); }
    c.strokeStyle = "rgba(211,248,43,.14)"; c.stroke();
    c.beginPath();
    const end = pos / (N - 1);
    for (let i = 0; i <= 260 * end; i++) { const q = project(spiral(i / 260, spin), w, h); if (i) c.lineTo(q.x, q.y); else c.moveTo(q.x, q.y); }
    c.strokeStyle = "rgba(211,248,43,.5)"; c.stroke();
    // the entries
    spots.current = TIMELINE.map((e, i) => {
      const q = project(spiral(i / (N - 1), spin), w, h);
      const on = i <= pos, dim = only !== null && e.kind !== only;
      if (on && born.current[i] === undefined) born.current[i] = still ? -9 : t;
      if (!on) born.current[i] = undefined as unknown as number;
      const age = on ? t - born.current[i] : 9, r = (on ? 2.6 : 1.4) * q.scale;
      c.globalAlpha = dim ? 0.12 : on ? 1 : 0.35; c.fillStyle = LIGHT[e.kind];
      if (on && !dim) {
        const R = r * (5 + 9 * Math.max(0, 1 - age / 0.7)), k = c.createRadialGradient(q.x, q.y, 0, q.x, q.y, R);
        k.addColorStop(0, LIGHT[e.kind] + "b0"); k.addColorStop(1, LIGHT[e.kind] + "00");
        c.fillStyle = k; c.beginPath(); c.arc(q.x, q.y, R, 0, 7); c.fill();
        c.fillStyle = "#fbffe6";
      }
      c.beginPath(); c.arc(q.x, q.y, r, 0, 7); c.fill();
      return q;
    });
    // the one being read
    const q = spots.current[Math.round(pos)];
    if (q) {
      const col = LIGHT[TIMELINE[Math.round(pos)].kind], pulse = still ? 0.4 : (t * 0.6) % 1;
      c.globalAlpha = 1; c.strokeStyle = col; c.lineWidth = 1.5; c.beginPath(); c.arc(q.x, q.y, 9, 0, 7); c.stroke();
      c.globalAlpha = 1 - pulse; c.beginPath(); c.arc(q.x, q.y, 9 + pulse * 22, 0, 7); c.stroke();
    }
    c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
  }, `${cur}:${only}`);

  useEffect(() => () => { head.current.sweeping = false; }, []);
  const pick = (i: number) => { head.current.sweeping = false; setCur(i); };
  const touch = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let best = -1, dist = 26;
    spots.current.forEach((s, i) => { if (only && TIMELINE[i].kind !== only) return; const d = Math.hypot(s.x - x, s.y - y); if (d < dist) { dist = d; best = i; } });
    if (best >= 0) pick(best);
  };
  const replay = () => { born.current = []; lit.current = -1; head.current = { from: 0, at: clock.current, sweeping: true }; };
  const e = TIMELINE[cur];

  return (
    <div className={`relative overflow-hidden bg-[#030504] text-white ${className}`}>
      <div className={`relative ${height}`}>
        <canvas ref={ref} onPointerDown={touch} aria-hidden className="absolute inset-0 h-full w-full cursor-pointer touch-pan-y" />
        <p aria-hidden className="pointer-events-none absolute inset-x-0 top-3 mx-auto max-w-[1240px] px-5 tabular-nums text-white sm:top-5 sm:px-8" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 300, fontSize: "clamp(52px,9vw,104px)", lineHeight: 0.9, letterSpacing: "-.04em" }}>{e.year}</p>
      </div>
      <div className="relative mx-auto max-w-[1240px] px-5 pb-6 sm:px-8">
        <div className="flex items-center gap-3">
          <input type="range" min={0} max={N - 1} value={cur} onChange={(x) => pick(Number(x.target.value))} aria-label="Move through the Record" aria-valuetext={`${eventDate(e.date)}: ${e.title}`} className="h-6 min-w-0 flex-1 cursor-pointer" />
          <button type="button" onClick={replay} aria-label="Play from the beginning" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 text-white hover:bg-white/10"><RotateCcw className="h-4 w-4" /></button>
        </div>
        <Link href={`/atlas/timeline/${timelineSlug(e)}`} className="group mt-3 block min-h-[104px]">
          <span className="flex flex-wrap items-center gap-x-2 text-[13px] font-semibold" style={{ color: LIGHT[e.kind] }}><span>{LEDGER[e.kind].label}</span><span className="text-white/60">{eventDate(e.date)}</span></span>
          <span className="mt-1 line-clamp-2 block text-[19px] font-bold leading-6 text-white group-hover:underline">{e.title}</span>
          <span className="mt-1.5 inline-flex items-center gap-1 text-[14px] font-semibold text-white/75">Read the entry<ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" /></span>
        </Link>
        <div role="group" aria-label="What each light rests on" className="mt-3 flex flex-wrap gap-2">
          {kinds.map((k) => (
            <button key={k} type="button" aria-pressed={only === k} title={LEDGER_LINE[k]} onClick={() => setOnly(only === k ? null : k)} className={`flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] font-semibold ${only === k ? "border-white bg-white text-black" : "border-white/25 text-white hover:bg-white/10"}`}>
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: LIGHT[k], boxShadow: `0 0 8px ${LIGHT[k]}` }} />{LEDGER[k].label}<span className={only === k ? "text-black/60" : "text-white/55"}>{TIMELINE.filter((x) => x.kind === k).length}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
