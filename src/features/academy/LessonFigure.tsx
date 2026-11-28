import type { LessonVisual } from "./content";

/**
 * Static SVG versions of the design's <ab-diagram> lesson visuals (galaxy, torus, helix, grid, timeline,
 * scale, precession). Decorative illustrations; the caption carries the meaning.
 */
export function LessonFigure({ v, color }: { v: LessonVisual; color: string }) {
  return (
    <figure className="mb-8 overflow-hidden rounded-2xl border border-ab-line bg-black">
      <svg viewBox="0 0 620 240" className="block h-auto w-full" role="img" aria-label={v.caption ?? "Lesson illustration"}>
        <defs>
          <radialGradient id="lf-glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor={color} stopOpacity="0.35" /><stop offset="100%" stopColor={color} stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="620" height="240" fill="url(#lf-glow)" />
        <Shape type={v.type} color={color} arms={v.arms ?? 3} />
      </svg>
      {v.caption ? <figcaption className="border-t border-ab-line px-4 py-2.5 text-[13px] leading-5 text-ab-muted">{v.caption}</figcaption> : null}
    </figure>
  );
}

function Shape({ type, color, arms }: { type: string; color: string; arms: number }) {
  const cx = 310, cy = 120;
  switch (type) {
    case "galaxy":
      return <g>{Array.from({ length: 260 }, (_, s) => { const arm = s % arms, d = (s / 260) * 150, an = d * 0.05 + arm * ((Math.PI * 2) / arms); return <circle key={s} cx={cx + Math.cos(an) * d * 1.5} cy={cy + Math.sin(an) * d * 0.6} r={s % 9 === 0 ? 1.8 : 1.1} fill={s % 5 === 0 ? color : "#fff"} opacity={0.25 + 0.65 * (1 - s / 260)} />; })}<circle cx={cx} cy={cy} r={10} fill="#fff" opacity={0.8} /></g>;
    case "torus":
      return <g fill="none" stroke={color}>{Array.from({ length: 9 }, (_, i) => <ellipse key={i} cx={cx} cy={cy} rx={40 + i * 16} ry={14 + i * 9} strokeOpacity={0.75 - i * 0.07} strokeWidth={1.3} />)}<ellipse cx={cx} cy={cy} rx={20} ry={90} strokeOpacity={0.35} /></g>;
    case "helix":
      return <g fill="none" strokeWidth={2}>{[0, Math.PI].map((ph, k) => <path key={k} stroke={k ? "#fff" : color} strokeOpacity={0.8} d={"M 40 " + Array.from({ length: 108 }, (_, i) => `${40 + i * 5} ${cy + Math.sin(i * 0.22 + ph) * 60}`).join(" L ")} />)}{Array.from({ length: 18 }, (_, i) => { const x = 50 + i * 30; return <line key={i} x1={x} x2={x} y1={cy + Math.sin((x - 40) / 5 * 0.22) * 60} y2={cy + Math.sin((x - 40) / 5 * 0.22 + Math.PI) * 60} stroke={color} strokeOpacity={0.35} />; })}</g>;
    case "grid":
      return <g stroke={color} strokeOpacity={0.35}>{Array.from({ length: 16 }, (_, i) => <line key={"v" + i} x1={70 + i * 32} x2={70 + i * 32} y1={30} y2={210} />)}{Array.from({ length: 6 }, (_, i) => <line key={"h" + i} x1={70} x2={550} y1={30 + i * 36} y2={30 + i * 36} />)}{Array.from({ length: 22 }, (_, i) => <path key={"w" + i} d={`M ${80 + (i % 11) * 44} ${50 + Math.floor(i / 11) * 90} l 12 10 l -12 10`} fill="none" stroke="#fff" strokeOpacity={0.7} strokeWidth={2} />)}</g>;
    case "timeline":
      return <g><line x1={50} x2={570} y1={cy} y2={cy} stroke={color} strokeOpacity={0.7} strokeWidth={2} />{Array.from({ length: 7 }, (_, i) => <g key={i}><circle cx={70 + i * 80} cy={cy} r={i === 6 ? 9 : 6} fill={i === 6 ? color : "#000"} stroke={color} strokeWidth={2} /><line x1={70 + i * 80} x2={70 + i * 80} y1={cy - 30} y2={cy - 12} stroke="#fff" strokeOpacity={0.5} /></g>)}</g>;
    case "scale":
      return <g fill="none">{Array.from({ length: 7 }, (_, i) => <circle key={i} cx={120} cy={cy} r={6 * Math.pow(1.85, i)} stroke={i % 2 ? "#fff" : color} strokeOpacity={0.7 - i * 0.07} strokeWidth={1.3} />)}<circle cx={120} cy={cy} r={4} fill={color} /></g>;
    case "precession":
      return <g fill="none" stroke={color}><ellipse cx={cx} cy={60} rx={70} ry={16} strokeOpacity={0.6} strokeDasharray="4 4" /><line x1={cx} y1={cy + 60} x2={cx + 40} y2={58} stroke="#fff" strokeOpacity={0.8} strokeWidth={2} /><circle cx={cx} cy={cy + 20} r={60} strokeOpacity={0.8} strokeWidth={1.5} /><ellipse cx={cx} cy={cy + 20} rx={60} ry={14} strokeOpacity={0.45} /></g>;
    default:
      return <circle cx={cx} cy={cy} r={60} fill="none" stroke={color} strokeOpacity={0.6} />;
  }
}
