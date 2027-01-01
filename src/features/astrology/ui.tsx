// Small shared pieces of the astrology pages.
import { realOf } from "./signs";
import { figure } from "./figure";

export const display = { fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" } as const;
export const H2 = "text-[28px] leading-[1.06] text-ab-text sm:text-[34px]";

/** A sign drawn as its real constellation, not as a symbol. */
export function SignFigure({ sign, color = "currentColor", className = "" }: { sign: string; color?: string; className?: string }) {
  const f = figure(realOf(sign)?.con ?? "");
  return <svg aria-hidden viewBox="0 0 100 100" className={`overflow-visible ${className}`}><path d={f.d} fill="none" stroke={color} strokeOpacity=".6" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />{f.dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 3.6 : 2.5} fill={color} />)}</svg>;
}
