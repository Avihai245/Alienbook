// The signs, drawn: no font on a visitor's phone can be trusted to hold cuneiform or Maya numbers.
import { digits, greekNumeral, type NumScript } from "./scripts";

const wedge = (x: number, y: number, k: string) => <path key={k} d={`M${x} ${y} h14 l-5 7 v15 l-2 4 l-2 -4 v-15 z`} />;
const corner = (x: number, y: number, k: string) => <path key={k} d={`M${x + 16} ${y} l-6 14 l6 14 l-3 1 L${x} ${y + 14} L${x + 13} ${y - 1} z`} />;

function babylonDigit(d: number, x0: number) {
  const out = [], t = Math.floor(d / 10), u = d % 10;
  let x = x0;
  for (let i = 0; i < t; i++) { out.push(corner(x + (i % 3) * 14, t > 3 ? 14 + Math.floor(i / 3) * 34 : 30, `t${x0}-${i}`)); }
  if (t) x += Math.min(t, 3) * 14 + 8;
  const rows = Math.ceil(u / 3);
  for (let i = 0; i < u; i++) out.push(wedge(x + (i % 3) * 16, (rows === 1 ? 31 : rows === 2 ? 16 : 3) + Math.floor(i / 3) * 29, `u${x0}-${i}`));
  if (u) x += Math.min(u, 3) * 16;
  return { out, end: x };
}

export function Numeral({ script, n, className = "" }: { script: NumScript; n: number; className?: string }) {
  if (script === "greek") return <span lang="el" className={`font-serif text-[44px] leading-none ${className}`}>{greekNumeral(n)}</span>;
  if (script === "plaque") {
    const d = digits(n, 2);
    return <svg viewBox={`0 0 ${d.length * 24} 40`} height={48} aria-hidden className={`max-w-full ${className}`} fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">{d.map((b, i) => (b ? <path key={i} d={`M${i * 24 + 12} 6 v28 M${i * 24 + 5} 6 h14 M${i * 24 + 5} 34 h14`} /> : <path key={i} d={`M${i * 24 + 3} 20 h18`} />))}</svg>;
  }
  if (script === "maya") {
    const d = digits(n, 20), H = 58;
    return (
      <svg viewBox={`0 0 84 ${d.length * H}`} height={d.length * 64} aria-hidden className={className} fill="currentColor">{d.map((v, i) => {
        const y = i * H, bars = Math.floor(v / 5), dots = v % 5;
        if (!v) return <g key={i} fill="none" stroke="currentColor" strokeWidth="3"><path d={`M8 ${y + 30} q34 -30 68 0 q-34 30 -68 0 z`} /><path d={`M28 ${y + 19} q6 11 0 22 M42 ${y + 15} q6 15 0 30 M56 ${y + 19} q6 11 0 22`} /></g>;
        const top = y + (H - (bars * 13 + (dots ? 15 : 0))) / 2;
        return <g key={i}>{Array.from({ length: dots }, (_, j) => <circle key={j} cx={42 + (j - (dots - 1) / 2) * 19} cy={top + 6} r="6" />)}{Array.from({ length: bars }, (_, j) => <rect key={`b${j}`} x="4" y={top + (dots ? 15 : 0) + j * 13} width="76" height="9" rx="3" />)}</g>;
      })}</svg>
    );
  }
  const parts = []; let x = 2;
  for (const [i, d] of digits(n, 60).entries()) { const p = babylonDigit(d, x); parts.push(<g key={i}>{p.out}</g>); x = p.end + 26; }
  return <svg viewBox={`0 0 ${x - 24} 90`} height={80} aria-hidden className={`max-w-full ${className}`} fill="currentColor">{parts}</svg>;
}

/** One of 26 invented signs for the cipher: each a different frame and stroke, so no two look alike. */
export function CipherSign({ i, size = 26 }: { i: number; size?: number }) {
  const frame = ["M16 4 L28 27 H4 Z", "M16 4 a12 12 0 1 1 -.01 0 Z", "M5 5 H27 V27 H5 Z", "M16 3 L29 16 L16 29 L3 16 Z", "M5 27 V12 Q16 -3 27 12 V27", "M4 8 Q16 34 28 8"][i % 6];
  const mark = ["", "M16 11 V23", "M9 18 H23", "M16 17 h.01", "M11 22 L21 13"][Math.floor(i / 6)];
  return <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d={frame} />{mark ? <path d={mark} strokeWidth={mark.includes("h.01") ? 6 : 2.6} /> : null}</svg>;
}
