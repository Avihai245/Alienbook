// Line drawings for the stops of the journey: one lime line each, as if scratched into the dark.
import type { ReactNode } from "react";
import type { StopArt } from "./journey";

const S = 1.8;
const DRAW: Record<StopArt, ReactNode> = {
  pillar: <>
    <path d="M58 44 H142 V66 H114 V172 H86 V66 H58 Z" /><path d="M92 92 q10 -10 18 0 q-4 12 -16 10 M93 128 q8 12 16 0 M93 128 l-4 -7 M109 128 l4 -7" />
    <path d="M22 96 H54 V108 H44 V172 H32 V108 H22 Z M146 96 H178 V108 H168 V172 H156 V108 H146 Z" opacity=".55" /><path d="M8 172 H192" />
  </>,
  passage: <>
    <path d="M10 160 Q100 34 190 160 Z" /><path d="M10 160 H190" /><path d="M86 160 V126 H114 V160" /><path d="M80 126 H120 V118 H80 Z" />
    <path d="M100 143 L176 70 M100 143 L186 88" strokeWidth="1.1" /><circle cx="184" cy="62" r="9" fill="currentColor" stroke="none" />
    <path d="M44 146 a6 6 0 1 1 6 6 M58 140 a6 6 0 1 1 6 6 M136 146 a6 6 0 1 1 6 6" opacity=".6" />
  </>,
  pyramid: <>
    <path d="M100 58 L182 164 H18 Z M100 58 L126 164" /><path d="M100 58 V12" strokeDasharray="3 5" /><path d="M100 4 l2.6 6 6 .4 -4.7 4 1.6 6 -5.5 -3.4 -5.5 3.4 1.6 -6 -4.7 -4 6 -.4 Z" fill="currentColor" stroke="none" />
    <path d="M68 100 H130 M44 131 H158" opacity=".4" />
  </>,
  disc: <>
    <circle cx="100" cy="100" r="78" /><circle cx="72" cy="98" r="20" fill="currentColor" stroke="none" /><path d="M132 66 a32 32 0 1 0 14 56 a40 40 0 0 1 -14 -56" fill="currentColor" stroke="none" />
    <path d="M46 156 Q100 178 154 156" /><g fill="currentColor" stroke="none">{[[92, 52], [104, 46], [110, 58], [98, 62], [86, 60], [104, 70], [94, 44], [58, 60], [150, 142], [60, 134], [100, 146], [48, 78], [160, 92], [84, 128]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3" />)}</g>
  </>,
  broadsheet: <>
    <path d="M40 18 H160 V182 H40 Z" /><path d="M54 32 H146 V116 H54 Z" /><circle cx="100" cy="66" r="13" /><path d="M100 46 v-7 M100 93 v-7 M80 66 h-7 M127 66 h-7" />
    <circle cx="70" cy="50" r="5" fill="currentColor" /><circle cx="131" cy="48" r="5" fill="currentColor" /><circle cx="68" cy="92" r="4" /><circle cx="134" cy="88" r="5" />
    <path d="M80 98 v12 M74 104 h12 M116 96 v12 M110 102 h12" /><path d="M54 130 H146 M54 142 H146 M54 154 H146 M54 166 H112" opacity=".55" />
  </>,
  saucers: <>
    <path d="M4 168 L58 104 L76 120 L100 84 L132 124 L150 108 L196 168 Z" /><path d="M86 105 l8 8 6 -7 8 8 8 -6" />
    <g fill="currentColor" stroke="none">{Array.from({ length: 9 }, (_, i) => <path key={i} d="M-7 0 Q0 -6 7 0 Q0 3 -7 0" transform={`translate(${24 + i * 19} ${66 - i * 4.4 + (i % 2) * 7}) rotate(-12) scale(${0.8 + i * 0.05})`} />)}</g>
  </>,
  moon: <>
    <path d="M0 158 Q100 126 200 158" /><path d="M78 142 L88 108 H122 L132 142 M88 108 L84 90 L94 76 H116 L126 90 L122 108 M96 142 V126 H114 V142" /><path d="M74 143 h10 M126 143 h10" />
    <path d="M160 145 V100 M160 102 H182 V116 H160" /><circle cx="42" cy="38" r="17" /><path d="M31 30 q9 5 6 14 q9 0 9 9 M46 23 q-2 7 9 8" />
  </>,
  files: <>
    <path d="M22 62 H72 L82 74 H178 V168 H22 Z" /><path d="M46 62 V24 H142 V74" /><path d="M58 38 H112 M58 50 H128" /><path d="M118 34 h16 v8 h-16 Z" fill="currentColor" />
    <circle cx="100" cy="122" r="25" /><path d="M92 118 q8 -14 14 -4 q2 7 -6 11 v5 M100 138 v1" strokeWidth="3" />
  </>,
};

export function StopDrawing({ art, className = "" }: { art: StopArt; className?: string }) {
  return <svg viewBox="0 0 200 190" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={S} strokeLinecap="round" strokeLinejoin="round">{DRAW[art]}</svg>;
}
