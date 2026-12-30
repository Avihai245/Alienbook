// Drawn art for the three orders: a mark for small places and a full background for cards. Plain SVG, seeded by the
// post, so every post has its own picture without a download.
import type { OrderKey } from "./guides";
import { ORDERS } from "./guides";

const r1 = (n: number) => Math.round(n * 10) / 10;

export function OrderMark({ order, size = 18, className = "" }: { order: OrderKey; size?: number | string; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} fill="none" stroke={ORDERS[order].color} strokeWidth="2.2" aria-hidden className={`shrink-0 ${className}`}>
      {order === "navigators" ? <><circle cx="24" cy="24" r="6.5" fill={ORDERS[order].color} stroke="none" /><ellipse cx="24" cy="24" rx="21" ry="8" transform="rotate(-28 24 24)" /><circle cx="24" cy="24" r="14" opacity=".45" /></>
        : order === "keepers" ? <><path d="M3 24 C11 10 37 10 45 24 C37 38 11 38 3 24 Z" /><circle cx="24" cy="24" r="7.5" /><circle cx="24" cy="24" r="2.6" fill={ORDERS[order].color} stroke="none" /></>
        : <>{[0, 60, 120].map((a) => <ellipse key={a} cx="24" cy="24" rx="8" ry="20" transform={`rotate(${a} 24 24)`} />)}<circle cx="24" cy="24" r="2.6" fill={ORDERS[order].color} stroke="none" /></>}
    </svg>
  );
}

function random(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

export function OrderArt({ order, seed, className = "" }: { order: OrderKey; seed: string; className?: string }) {
  const rnd = random(seed), color = ORDERS[order].color;
  const stars = Array.from({ length: 46 }, () => ({ x: r1(rnd() * 400), y: r1(rnd() * 400), r: r1(0.4 + rnd() * 1.2), o: r1(0.3 + rnd() * 0.7) }));
  const cx = r1(230 + rnd() * 110), cy = r1(90 + rnd() * 90), tilt = Math.round(-40 + rnd() * 60), petals = 5 + Math.floor(rnd() * 5);
  const id = `oa-${seed.replace(/[^a-z0-9]/gi, "")}`;
  return (
    <svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" aria-hidden className={className}>
      <defs><radialGradient id={id} cx={cx / 400} cy={cy / 400} r="0.75"><stop offset="0" stopColor={color} stopOpacity=".42" /><stop offset=".5" stopColor={color} stopOpacity=".1" /><stop offset="1" stopColor={color} stopOpacity="0" /></radialGradient></defs>
      <rect width="400" height="400" fill="#05070a" /><rect width="400" height="400" fill={`url(#${id})`} />
      {stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} />)}
      <g fill="none" stroke={color} className="ab-guide-turn" style={{ transformOrigin: `${cx}px ${cy}px` }}>
        {order === "navigators" ? [46, 78, 118, 168].map((r, i) => <ellipse key={r} cx={cx} cy={cy} rx={r} ry={r1(r * 0.42)} transform={`rotate(${tilt} ${cx} ${cy})`} opacity={r1(0.8 - i * 0.16)} />)
          : order === "keepers" ? <>{[36, 72, 112, 158, 210].map((r, i) => <circle key={r} cx={cx} cy={cy} r={r} opacity={r1(0.7 - i * 0.12)} strokeDasharray={i % 2 ? "2 7" : undefined} />)}<path d={`M${cx} ${cy} L${cx + 210} ${cy} M${cx} ${cy} L${cx} ${cy - 210}`} opacity=".4" /></>
          : Array.from({ length: petals * 2 }, (_, i) => <ellipse key={i} cx={cx} cy={cy} rx="38" ry="150" transform={`rotate(${r1((180 / (petals * 2)) * i)} ${cx} ${cy})`} opacity=".38" />)}
      </g>
      {order === "navigators" ? <circle cx={cx} cy={cy} r="20" fill={color} opacity=".85" /> : null}
    </svg>
  );
}
