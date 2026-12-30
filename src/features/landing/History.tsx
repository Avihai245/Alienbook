// Eight moments of people looking up, from the first temple to this year's file releases, each with its source.
import Link from "next/link";
import { StopDrawing } from "./StopDrawing";
import { STOPS } from "./journey";

export function History() {
  return (
    <ol tabIndex={0} aria-label="People looking up, from 9500 BCE to today" className="flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 [scrollbar-color:rgba(255,255,255,.3)_transparent] sm:px-8 xl:px-[max(32px,calc((100vw-1176px)/2))]">
      {STOPS.map((s) => (
        <li key={s.when} className="flex w-[270px] shrink-0 snap-center flex-col rounded-xl border border-white/15 bg-[#070a07] p-6 md:w-[320px]">
          <StopDrawing art={s.art} className="h-[130px] w-auto self-start text-[#d3f82b] md:h-[160px]" />
          <p className="mt-5 text-[38px] leading-none tabular-nums text-white md:text-[46px]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 300, letterSpacing: "-.035em" }}>{s.when}</p>
          <p className="mt-3 flex-1 text-[17px] leading-6 text-white/80">{s.line}</p>
          <Link href={s.href} {...(s.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})} className="mt-2 inline-flex min-h-11 items-center self-start text-[15px] font-bold text-[#d3f82b] hover:text-[#d3f82b] hover:underline">See the source</Link>
        </li>
      ))}
    </ol>
  );
}
