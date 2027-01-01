// The chart as a wheel. The inner ring is the old zodiac, twelve equal signs. The outer ring is the sky as it is: thirteen
// constellations of their own sizes, which have moved almost a whole sign since the old zodiac was fixed.
import { useId } from "react";
import type { Place } from "./chart";
import { EDGES } from "./figure";
import { PLANETS, REAL, SIGNS } from "./signs";

const R = Math.PI / 180, C = 210;
export function Wheel({ places, rising = null, year = 2000, className = "" }: { places: Place[]; rising?: number | null; year?: number; className?: string }) {
  const id = useId(), turn = rising ?? 0;
  const ang = (l: number) => 180 + (l - turn);                                   // the rising sign on the left, then against the clock
  const at = (l: number, r: number): [number, number] => { const a = ang(l) * R; return [+(C + r * Math.cos(a)).toFixed(2), +(C - r * Math.sin(a)).toFixed(2)]; };
  const band = (a: number, b: number, r0: number, r1: number) => { const big = b - a > 180 ? 1 : 0, p = (l: number, r: number) => at(l, r).join(" "); return `M${p(a, r1)}A${r1} ${r1} 0 ${big} 0 ${p(b, r1)}L${p(b, r0)}A${r0} ${r0} 0 ${big} 1 ${p(a, r0)}Z`; };
  // A curved line to write on: along the top half one way, along the bottom half the other, so no name is upside down.
  const line = (a: number, b: number, r: number) => { const top = Math.sin(ang((a + b) / 2) * R) >= 0, [s, e] = top ? [b, a] : [a, b], q = top ? r - 4 : r + 4; return `M${at(s, q).join(" ")}A${q} ${q} 0 0 ${top ? 1 : 0} ${at(e, q).join(" ")}`; };
  const shift = ((year - 2000) * 50.29) / 3600;
  const real = EDGES.map(([con, from], i) => ({ con, a: from + shift, b: (EDGES[(i + 1) % EDGES.length][1] + (i === EDGES.length - 1 ? 360 : 0)) + shift }));
  // Names of planets that stand close together are spread until they can be read.
  const spread = places.map((p) => ({ p, l: p.lon })).sort((a, b) => a.l - b.l);
  for (let n = 0; n < 60; n++) for (let i = 0; i < spread.length; i++) { const a = spread[i], b = spread[(i + 1) % spread.length], gap = ((b.l - a.l + 540) % 360) - 180; if (gap < 9.5) { a.l -= (9.5 - gap) / 2; b.l += (9.5 - gap) / 2; } }
  return (
    <svg viewBox="-10 -10 440 440" role="img" aria-label={places.map((p) => `${p.key} in ${p.sign.name}`).join(", ")} className={className} style={{ fontFamily: "Figtree, sans-serif" }}>
      <circle cx={C} cy={C} r="208" fill="#05060b" />
      {real.map((s, i) => { const mine = places[0]?.con === s.con; return (
        <g key={s.con}><path d={band(s.a, s.b, 176, 206)} fill={mine ? "#d3f82b" : i % 2 ? "#1a1d2e" : "#12141f"} stroke="#05060b" />
          {s.b - s.a > 14 ? <><path id={`${id}r${i}`} d={line(s.a, s.b, 191)} fill="none" /><text fontSize={s.b - s.a < 21 ? 10 : 12} fontWeight="700" fill={mine ? "#000" : "#fff"} textAnchor="middle"><textPath href={`#${id}r${i}`} startOffset="50%">{REAL[s.con].name}</textPath></text></> : null}</g>); })}
      {SIGNS.map((s, i) => { const mine = places[0]?.sign.key === s.key; return (
        <g key={s.key}><path d={band(i * 30, i * 30 + 30, 142, 173)} fill={s.color} fillOpacity={mine ? 1 : 0.17} stroke="#05060b" /><path id={`${id}s${i}`} d={line(i * 30, i * 30 + 30, 157.5)} fill="none" /><text fontSize="12" fontWeight="700" fill={mine ? "#000" : s.color} textAnchor="middle"><textPath href={`#${id}s${i}`} startOffset="50%">{s.name}</textPath></text></g>); })}
      {spread.map(({ p, l }) => {
        const o = PLANETS.find((x) => x.key === p.key)!, [x, y] = at(p.lon, 134), [mx, my] = at(l, 121), [tx, ty] = at(l, 115), a = ((-ang(l) % 360) + 360) % 360, flip = a > 90 && a < 270;
        return <g key={p.key}><path d={`M${x} ${y}L${mx} ${my}`} stroke={o.color} strokeOpacity=".6" /><circle cx={x} cy={y} r={p.key === "Sun" || p.key === "Moon" ? 6 : 4.2} fill={o.color} /><text x={tx} y={ty} fontSize="13" fontWeight="700" fill={o.color} dominantBaseline="central" textAnchor={flip ? "start" : "end"} transform={`rotate(${flip ? a + 180 : a} ${tx} ${ty})`}>{o.name}</text></g>;
      })}
      {rising !== null ? <g><path d={`M${at(rising, 207).join(" ")}L${at(rising - 2.6, 218).join(" ")}L${at(rising + 2.6, 218).join(" ")}Z`} fill="#fff" stroke="#05060b" /></g> : null}
    </svg>
  );
}
