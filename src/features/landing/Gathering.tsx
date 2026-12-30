// People on a ridge under the rising Eclipse, seen from behind. One place in the row is lit: the visitor's.
// And one of the people is not quite like the others.
type Look = "plain" | "long" | "child" | "point" | "chair" | "tall";
type One = { x: number; h: number; look: Look; w?: number; d?: number };

const ROW: One[] = [
  { x: 34, h: 92, look: "plain" }, { x: 78, h: 84, look: "long" }, { x: 116, h: 50, look: "child" }, { x: 160, h: 96, look: "point" },
  { x: 214, h: 88, look: "plain", w: 1.12 }, { x: 262, h: 82, look: "long" }, { x: 316, h: 92, look: "plain" }, { x: 380, h: 72, look: "chair" }, { x: 440, h: 90, look: "long", w: 1.08 },
  { x: 552, h: 94, look: "plain" }, { x: 594, h: 52, look: "child" }, { x: 628, h: 86, look: "long" }, { x: 668, h: 97, look: "plain", w: 1.1 }, { x: 708, h: 116, look: "tall" },
  { x: 762, h: 86, look: "plain" }, { x: 812, h: 90, look: "point" }, { x: 864, h: 83, look: "long" }, { x: 910, h: 93, look: "plain", w: 1.06 }, { x: 958, h: 54, look: "child" },
];
const PLAIN = "M-4 -84 C-15 -81 -18 -75 -19 -66 L-21 -43 L-16 -42 L-13 -61 L-12 -40 L-11 0 H-2 L-1 -37 H1 L2 0 H11 L12 -40 L13 -61 L16 -42 L21 -43 L19 -66 C18 -75 15 -81 4 -84 Z";
const BODY: Record<Look, string> = {
  plain: PLAIN, child: PLAIN,
  long: "M-4 -84 C-14 -81 -17 -75 -18 -66 L-20 -43 L-15 -42 L-12 -60 L-19 -8 H-7 L-6 0 H-1 V-8 H1 V0 H6 L7 -8 H19 L12 -60 L15 -42 L20 -43 L18 -66 C17 -75 14 -81 4 -84 Z",
  point: "M-4 -84 C-15 -81 -18 -75 -19 -66 L-21 -43 L-16 -42 L-13 -61 L-12 -40 L-11 0 H-2 L-1 -37 H1 L2 0 H11 L12 -40 L13 -64 L38 -101 L34 -104 L10 -80 L4 -84 Z",
  chair: "M-4 -78 C-15 -75 -18 -68 -19 -58 L-20 -38 H-24 V-44 H-28 V-8 A14 14 0 1 0 -8 -8 H8 A14 14 0 1 0 28 -8 V-44 H24 V-38 H20 L19 -58 C18 -68 15 -75 4 -78 Z",
  tall: "M-2.5 -84 C-10 -82 -12 -76 -12.5 -68 L-15 -34 L-11.5 -33 L-9 -62 L-8 -40 L-7 0 H-1.5 L-1 -40 H1 L1.5 0 H7 L8 -40 L9 -62 L11.5 -33 L15 -34 L12.5 -68 C12 -76 10 -82 2.5 -84 Z",
};

function Figure({ o, lit }: { o: One; lit?: boolean }) {
  const k = o.h / 100, fill = lit ? "#d3f82b" : "#010202", rim = lit ? "none" : "url(#gt-rim)", hy = o.look === "chair" ? -87 : -92.5;
  return (
    <g transform={`translate(${o.x} ${(214 - Math.sin((o.x / 1000) * Math.PI) * 16).toFixed(1)}) scale(${(k * (o.w ?? 1)).toFixed(3)} ${k})`}>
      <g className="ab-stand" style={{ animationDelay: `${-((o.x * 7) % 50) / 10}s` }} fill={fill} stroke={rim} strokeWidth="1.5" strokeLinejoin="round">
        <path d={BODY[o.look]} />
        {o.look === "tall" ? <path d="M-2.5 -83 C-5 -87 -10.5 -94 -9.5 -101 C-8 -109 8 -109 9.5 -101 C10.5 -94 5 -87 2.5 -83 Z" /> : <ellipse cy={hy} rx={o.look === "child" ? 10 : 7.4} ry={o.look === "child" ? 11 : 8.8} />}
        {o.look === "long" ? <path d="M-7.6 -94 C-10 -82 -9 -76 -8 -72 H8 C9 -76 10 -82 7.6 -94" /> : null}
        {o.look === "tall" ? <g className="ab-peek" stroke="none" fill="#d3f82b"><ellipse cx="-4" cy="-97" rx="2" ry="3.6" transform="rotate(-20 -4 -97)" /><ellipse cx="4" cy="-97" rx="2" ry="3.6" transform="rotate(20 4 -97)" /></g> : null}
      </g>
    </g>
  );
}

/** `you` false leaves the lit place empty (the waitlist, before someone joins). */
export function Gathering({ className = "", you = true }: { className?: string; you?: boolean }) {
  return (
    <svg viewBox="0 0 1000 260" preserveAspectRatio="xMidYMax slice" aria-hidden className={`pointer-events-none w-full ${className}`}>
      <defs>
        <linearGradient id="gt-rim" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-118" y2="-10"><stop stopColor="#ecffa0" /><stop offset=".5" stopColor="#d3f82b" stopOpacity=".55" /><stop offset="1" stopColor="#d3f82b" stopOpacity="0" /></linearGradient>
        <radialGradient id="gt-you"><stop stopColor="#d3f82b" stopOpacity=".55" /><stop offset="1" stopColor="#d3f82b" stopOpacity="0" /></radialGradient>
        <linearGradient id="gt-hill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#1a2206" /><stop offset=".25" stopColor="#040502" /><stop offset="1" stopColor="#010202" /></linearGradient>
      </defs>
      {ROW.map((o) => <Figure key={o.x} o={o} />)}
      <ellipse cx="500" cy="160" rx="62" ry="86" fill="url(#gt-you)" className="ab-you" />{you ? <Figure o={{ x: 500, h: 94, look: "plain" }} lit /> : null}
      {you ? <text x="500" y="92" textAnchor="middle" fill="#d3f82b" fontSize="17" fontWeight="700" fontFamily="Figtree, sans-serif">You</text> : null}
      <path d="M0 212 Q500 180 1000 212 V260 H0 Z" fill="url(#gt-hill)" />
    </svg>
  );
}
