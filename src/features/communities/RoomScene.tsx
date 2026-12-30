// A small moving scene for each of Alienbook's own rooms, so its cover shows what happens inside before a word is read.
// SVG and CSS only (globals.css, "Room scenes"); everything holds still with reduced motion.
import type { ReactNode } from "react";

const LIME = "#d3f82b";
const star = (i: number) => ({ x: (i * 247.7) % 400, y: (i * 61.8 + (i % 5) * 17) % 170, r: i % 6 === 0 ? 1.2 : 0.7, o: 0.25 + ((i * 3) % 7) / 10 });
const Stars = ({ n = 50 }: { n?: number }) => <>{Array.from({ length: n }, (_, i) => { const s = star(i); return <circle key={i} cx={s.x.toFixed(1)} cy={s.y.toFixed(1)} r={s.r} fill="#fff" opacity={s.o} />; })}</>;

// Someone on a hill, a light crossing the sky, and a reticle that keeps up with it.
const SkyWatch = (
  <>
    <rect width="400" height="240" fill="#04070d" /><Stars n={64} />
    <g className="ab-room-fly">
      <line x1="-70" y1="24" x2="0" y2="0" stroke="url(#rs-trail)" strokeWidth="2" /><circle r="7" fill={LIME} opacity=".25" /><circle r="2.6" fill="#fbffe6" />
      <g stroke={LIME} strokeWidth="1.3" fill="none" className="ab-room-lock"><path d="M-20 -12 V-20 H-12 M12 -20 H20 V-12 M20 12 V20 H12 M-12 20 H-20 V12" /></g>
    </g>
    <path d="M0 214 Q90 176 190 200 T400 182 V240 H0 Z" fill="#010202" />
    <path d="M96 188 v-13 M96 181 l-5 -5 M96 181 l6 -7 M96 188 l-4 9 M96 188 l4 9" stroke="#5a665c" strokeWidth="2.4" strokeLinecap="round" /><circle cx="96" cy="171" r="3.6" fill="#5a665c" />
    <defs><linearGradient id="rs-trail" x1="0" x2="1"><stop stopColor={LIME} stopOpacity="0" /><stop offset="1" stopColor={LIME} /></linearGradient></defs>
  </>
);
// A file whose black bars lift, line by line.
const W = [150, 178, 120, 166, 140, 172, 96];
const TheRecord = (
  <>
    <rect width="400" height="240" fill="#060805" />
    <g transform="rotate(-7 200 120)">
      <rect x="92" y="-6" width="216" height="270" fill="#11150d" stroke="#3d4a1a" />
      <rect x="110" y="16" width="70" height="7" fill={LIME} opacity=".85" />
      {W.map((w, i) => (
        <g key={i} transform={`translate(110 ${42 + i * 24})`}>
          <rect width={w} height="4" fill="#cfd8b0" opacity=".75" /><rect y="8" width={w * 0.7} height="4" fill="#cfd8b0" opacity=".45" />
          {i % 2 === 0 || i === 3 ? <rect x="-3" y="-4" width={w + 8} height="20" fill="#000" className="ab-room-bar" style={{ animationDelay: `${i * 0.5}s` }} /> : null}
        </g>
      ))}
    </g>
    <rect width="400" height="34" fill={LIME} opacity=".07" className="ab-room-scan" />
  </>
);
// The star that rose over Egypt, a pyramid, and rows of wedges.
const Ancient = (
  <>
    <rect width="400" height="240" fill="#0a0703" /><Stars n={40} />
    <g className="ab-room-rise"><g className="ab-room-rays" stroke="#ffcf70" strokeWidth="1">{Array.from({ length: 12 }, (_, i) => <line key={i} x1="0" y1="-14" x2="0" y2={i % 3 ? -30 : -52} transform={`rotate(${i * 30})`} opacity={i % 3 ? 0.4 : 0.8} />)}</g><circle r="16" fill="#ffb84d" opacity=".3" /><circle r="5" fill="#fff6dc" /></g>
    <path d="M200 74 L64 222 H336 Z" fill="#130d05" stroke="#ffb84d" strokeWidth="1.2" /><path d="M200 74 L244 222 H336 Z" fill="#241706" stroke="#ffb84d" strokeWidth=".8" />
    <g fill="#ffb84d">{Array.from({ length: 26 }, (_, i) => <path key={i} d="M0 0 h7 l-3.5 6 z M3 5 h1 v8 h-1 z" transform={`translate(${10 + i * 15} 224) rotate(${(i * 37) % 3 === 0 ? -90 : 0} 3.5 5)`} className="ab-room-wedge" style={{ animationDelay: `${i * 0.16}s` }} />)}</g>
  </>
);
// Homes among the stars, joined, turning slowly.
const HOME = [[0, 0], [62, -34], [96, 22], [30, 58], [-52, 50], [-98, 4], [-46, -52]], HUE = [LIME, "#8ea2ff", "#ff8ad8", "#5cc8ff", "#b79bff", "#2dd4bf", "#ffb84d"];
const Lineages = (
  <>
    <rect width="400" height="240" fill="#05040c" /><Stars n={56} />
    <g transform="translate(200 112)"><g className="ab-room-turn">
      {HOME.slice(1).map(([x, y], i) => <line key={i} x2={x} y2={y} stroke="#fff" strokeOpacity=".25" />)}
      {HOME.slice(1).map(([x, y], i) => { const [a, b] = HOME[1 + ((i + 1) % 6)]; return <line key={i} x1={x} y1={y} x2={a} y2={b} stroke={HUE[i + 1]} strokeOpacity=".55" strokeWidth="1.2" />; })}
      {HOME.map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}><circle r={i ? 13 : 20} fill={HUE[i]} opacity=".22" className="ab-room-pulse" style={{ animationDelay: `${i * 0.45}s` }} /><circle r={i ? 4 : 6} fill={HUE[i]} /></g>)}
    </g></g>
  </>
);
// One slow breath.
const Mind = (
  <>
    <rect width="400" height="240" fill="#03080a" />
    <g transform="translate(200 108)">{[96, 76, 56, 38, 22].map((r, i) => <circle key={r} r={r} fill={i === 4 ? LIME : "none"} fillOpacity=".85" stroke={i % 2 ? "#2dd4bf" : LIME} strokeOpacity={0.25 + i * 0.13} strokeWidth="1.4" className="ab-room-breath" style={{ animationDelay: `${(4 - i) * 0.16}s` }} />)}</g>
    <path className="ab-room-wave" d={`M-200 206 ${Array.from({ length: 10 }, (_, i) => `q 25 ${i % 2 ? 22 : -22} 50 0 t 50 0`).join(" ")}`} fill="none" stroke="#2dd4bf" strokeOpacity=".7" strokeWidth="1.6" />
  </>
);

export const ROOM_SCENES: Record<string, ReactNode> = { "sky-watch": SkyWatch, "the-record": TheRecord, "ancient-records": Ancient, lineages: Lineages, "mind-practice": Mind };

export function RoomScene({ slug, className = "" }: { slug: string; className?: string }) {
  const s = ROOM_SCENES[slug];
  return s ? <svg aria-hidden viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" className={`pointer-events-none ${className}`}>{s}</svg> : null;
}
