// One sign: what the tradition says, when the Sun is really in its stars, today's reading and who it gets on with.
import Link from "next/link";
import { ScreenHeader } from "@/features/discovery/ui";
import { SignGrid } from "./AstrologyHome";
import { bestWith } from "./readings";
import { SkyToday } from "./SkyToday";
import { realOf, type Sign } from "./signs";
import { display, H2, SignFigure } from "./ui";

export function SignPage({ sign: s }: { sign: Sign }) {
  const real = realOf(s.key)!;
  return (
    <main className="min-h-screen w-full pb-16 md:border-x md:border-ab-line">
      <ScreenHeader title={s.name} back />
      <header className="relative overflow-hidden bg-[#05060d] px-4 pb-8 pt-8 text-white sm:px-7">
        <SignFigure sign={s.key} color={s.color} className="mx-auto h-[220px] w-[220px] sm:absolute sm:right-9 sm:top-10 sm:h-[260px] sm:w-[260px]" />
        <div className="relative mt-8 sm:mt-0 sm:max-w-[270px] sm:py-6">
          <p className="text-[clamp(52px,14vw,72px)] leading-[.95]" style={{ ...display, color: s.color }}>{s.name}</p>
          <p className="mt-3 text-[20px] leading-7">{s.words}</p>
          <p className="mt-4 text-[16px] leading-6 text-white/80">{s.dates}<br />{s.element} sign, ruled by {s.ruler === "Sun" || s.ruler === "Moon" ? `the ${s.ruler}` : s.ruler}</p>
          <Link href="/astrology" className="mt-6 inline-flex h-12 items-center rounded-full bg-[#d3f82b] px-6 text-[16px] font-bold text-black transition-colors hover:bg-[#c2e620] hover:text-black">See my real sky</Link>
        </div>
      </header>
      <section aria-labelledby="real" className="px-4 pt-10">
        <h2 id="real" className={H2} style={display}>When the Sun is really in {s.name}</h2>
        <p className="mt-3 max-w-[560px] text-[17px] leading-[26px] text-ab-text2">The calendar says {s.dates}. In the sky as it is now, the Sun crosses the stars of {s.name} from {real.days}, give or take a day. The signs were fixed about 2,000 years ago, and the sky has shifted since.</p>
      </section>
      <SkyToday sign={s.key} fixed title={`${s.name} today`} />
      <section aria-labelledby="in" className="px-4 pt-12">
        <h2 id="in" className={H2} style={display}>{s.name} in a chart</h2>
        <dl className="mt-4">{[["Sun", s.sun], ["Moon", s.moon], ["Rising", s.rising]].map(([k, v]) => <div key={k} className="border-t border-ab-line py-4"><dt className="text-[19px] font-bold text-ab-text">{k === "Rising" ? `${s.name} rising` : `${k} in ${s.name}`}</dt><dd className="mt-1 max-w-[560px] text-[17px] leading-[26px] text-ab-text2">{v}</dd></div>)}</dl>
      </section>
      <section aria-labelledby="with" className="px-4 pt-10">
        <h2 id="with" className={H2} style={display}>Gets on best with</h2>
        <ul className="mt-4 flex flex-wrap gap-2.5">{bestWith(s).map((b) => <li key={b.key}><Link href={`/astrology/${b.key}`} className="inline-flex h-14 items-center gap-3 rounded-full bg-[#080a14] pl-4 pr-6 text-[17px] font-bold hover:bg-[#12162a]" style={{ color: b.color }}><SignFigure sign={b.key} color={b.color} className="h-8 w-8" />{b.name}</Link></li>)}</ul>
        <p className="mt-4 max-w-[560px] text-[15px] leading-[22px] text-ab-muted">The places in the sky are real. What they mean is a tradition, not a science. <Link href="/astrology#how" className="font-semibold text-ab-text underline underline-offset-2">What is real, and what is tradition</Link></p>
      </section>
      <SignGrid except={s.key} title="The other eleven" />
    </main>
  );
}
