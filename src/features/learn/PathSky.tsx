// The learning sky: every path is a constellation and every lesson a star. Unread stars are faint; finishing a lesson
// lights its star, and a finished path keeps its whole figure lit. Drawn in SVG, so it works before any script runs.
import { CONSTELLATIONS } from "./constellations";
import type { LearnPath } from "./paths";

export function ConstellationArt({ id, lit, color, demo = false, className = "" }: { id: string; lit: boolean[]; color: string; demo?: boolean; className?: string }) {
  const c = CONSTELLATIONS[id];
  if (!c) return null;
  return (
    <svg viewBox="-8 -8 116 116" aria-hidden className={`overflow-visible ${className}`}>
      {c.lines.map(([a, b], i) => {
        const on = lit[a] && lit[b], [x1, y1] = c.stars[a], [x2, y2] = c.stars[b];
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} pathLength={1} stroke={on || demo ? color : "#fff"} strokeOpacity={on ? 0.9 : demo ? 0.7 : 0.45} strokeWidth={on ? 1.1 : 0.8} className="ab-sky-line" style={{ animationDelay: `${0.25 + i * 0.16}s` }} />;
      })}
      {c.stars.map(([x, y], i) => (
        <g key={i} className={demo ? "ab-sky-demo" : undefined} style={demo ? { animationDelay: `${0.4 + i * 0.45}s` } : undefined}>
          {lit[i] || demo ? <circle cx={x} cy={y} r={8} fill={color} opacity={0.28} className="ab-sky-glow" style={{ animationDelay: `${i * 0.4}s` }} /> : null}
          <circle cx={x} cy={y} r={lit[i] || demo ? 3.1 : 2} fill={lit[i] || demo ? "#fbffe6" : "#fff"} opacity={lit[i] || demo ? 1 : 0.85} />
        </g>
      ))}
    </svg>
  );
}

const SPECKS = Array.from({ length: 90 }, (_, i) => ({ x: (i * 61.8034) % 100, y: (i * 38.1966 + (i % 7) * 11) % 100, s: i % 9 === 0 ? 2 : 1, o: 0.15 + ((i * 7) % 10) / 22 }));

export function PathSky({ paths, isLit, hrefOf, className = "" }: { paths: LearnPath[]; isLit?: (ref: string) => boolean; hrefOf: (p: LearnPath) => string; className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-[#030504] ${className}`} style={{ backgroundImage: "radial-gradient(80% 60% at 50% 110%, rgba(211,248,43,.20), transparent 70%)" }}>
      {SPECKS.map((s, i) => <span key={i} aria-hidden className="absolute rounded-full bg-white" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, opacity: s.o }} />)}
      <ul className="relative grid grid-cols-2 gap-x-4 gap-y-6 p-5 sm:grid-cols-3 sm:gap-x-8 sm:p-8">
        {paths.map((p) => {
          const lit = p.steps.map((s) => isLit?.(s.ref) ?? false), n = lit.filter(Boolean).length;
          return (
            <li key={p.id}>
              <a href={hrefOf(p)} className="group block rounded-xl p-2 text-center">
                <ConstellationArt id={p.id} lit={lit} color={p.color} demo={!isLit} className="mx-auto h-[104px] w-[104px] transition-transform duration-500 group-hover:scale-110 sm:h-[132px] sm:w-[132px]" />
                <span className="mt-2 block text-[15px] font-bold leading-5 text-white group-hover:underline">{p.title}</span>
                <span className="mt-0.5 block text-[13px] text-white/65">{isLit && n ? `${n} of ${p.steps.length} stars lit` : `${p.steps.length} lessons`}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
