import Link from "next/link";
import { GuestTop, JoinLink } from "@/features/landing/chrome";
import { StarFinder } from "./StarFinder";

const display = { fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.03em" } as const;
export function StarPage({ slug }: { slug?: string }) {
  return (
    <div className="relative min-h-screen bg-[#010202] text-white">
      <GuestTop />
      <main id="main">
        <StarFinder slug={slug} className="-mt-[76px]" />
        <div className="mx-auto grid max-w-[1240px] gap-14 border-t border-white/12 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:gap-20">
          <section aria-labelledby="about">
            <h2 id="about" className="scroll-mt-24 text-[34px] leading-[1.05] text-white md:text-[44px]" style={display}>How it works</h2>
            <div className="mt-5 space-y-4 text-[17px] leading-[27px] text-white/80">
              <p>Light crosses about 9.5 trillion kilometres in a year. A star 30 light-years away is showing you light that left it 30 years ago. So for almost any day in your life, there is a star whose light from around then is arriving now.</p>
              <p>We take the distance of every star you can see with your own eyes and find the one that fits your day. Distances are measured, with a small error that grows with distance, so we say “around”. When no star fits, we follow the light of your day outward instead, to the next star it reaches.</p>
              <p className="text-[15px] leading-6 text-white/65">Stars: <a href="https://github.com/astronexus/HYG-Database" target="_blank" rel="noopener noreferrer" className="text-white/80 underline underline-offset-2 hover:text-white">HYG Database</a> by David Nash, CC BY-SA 4.0. Constellation lines: d3-celestial by Olaf Frohn.</p>
            </div>
          </section>
          <section aria-labelledby="join">
            <h2 id="join" className="text-[34px] leading-[1.05] text-white md:text-[44px]" style={display}>Share your life with the universe</h2>
            <p className="mt-5 max-w-[520px] text-[17px] leading-[27px] text-white/80">Alienbook is the social network for everyone, from Earth to the farthest star. Post your days, meet people you would never have met, and talk about anything.</p>
            <div className="mt-6 flex flex-wrap items-center gap-3"><JoinLink>Join free</JoinLink><Link href="/arrival" className="px-3 py-3 text-[16px] font-bold text-white hover:text-white hover:underline">See the Moon on your day</Link></div>
          </section>
        </div>
      </main>
    </div>
  );
}
