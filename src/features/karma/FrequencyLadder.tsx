// The seven karma levels drawn as what they are named after: each one a wave, faster and brighter than the last.
import { LEVELS } from "./levels";

const wave = (n: number, amp: number) => {
  const W = 600, seg = W / (n * 2); let d = "M0 20";
  for (let i = 0; i < n * 4; i++) d += ` Q${(i + 0.5) * seg} ${20 + (i % 2 ? amp : -amp) * 2} ${(i + 1) * seg} 20`;
  return d;
};

export function FrequencyLadder() {
  return (
    <ol className="space-y-1">
      {[...LEVELS].reverse().map((l) => {
        const i = LEVELS.indexOf(l);
        return (
          <li key={l.key} className="grid grid-cols-[132px_1fr_52px] items-center gap-3 text-white sm:grid-cols-[190px_1fr_64px] sm:gap-5">
            <span className="text-[17px] font-bold leading-5 sm:text-[21px]" style={{ color: l.color }}>{l.name}</span>
            <svg viewBox="0 0 600 40" preserveAspectRatio="xMidYMid slice" aria-hidden className="h-[46px] w-full overflow-hidden sm:h-[54px]">
              <path d={wave(3 + i * 4, 5 + i * 0.9)} fill="none" stroke={l.color} strokeWidth={1.4 + i * 0.22} vectorEffect="non-scaling-stroke" className="ab-karma-wave" style={{ animationDuration: `${26 - i * 3}s` }} />
            </svg>
            <span className="text-right text-[15px] tabular-nums text-white/70">{l.min.toLocaleString("en-US")}</span>
          </li>
        );
      })}
    </ol>
  );
}
