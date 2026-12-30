import Link from "next/link";
import type { ReactNode } from "react";
import { Eclipse } from "@/features/brand/Eclipse";
import { GuestTop, JoinLink } from "@/features/landing/chrome";

export function ArrivalPage({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <div className="relative min-h-screen bg-[#010202] text-white">
      <Eclipse desktop={{ x: 0.77, y: 0.27, r: 0.14 }} mobile={{ x: 0.8, y: 0.17, r: 0.14 }} className="!fixed" />
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-gradient-to-t from-black from-25% via-black/80 via-50% to-transparent to-65%" />
      <GuestTop />
      <main id="main" className="relative mx-auto max-w-[1080px] px-5 pb-24 pt-[22vh] md:pt-[24vh] sm:px-8">
        <h1 className="max-w-[760px] text-balance text-[clamp(38px,6vw,76px)] leading-[1]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" }}>{title}</h1>
        {lead ? <p className="mt-5 max-w-[600px] text-[18px] leading-7 text-white/80">{lead}</p> : null}
        <div className="mt-9">{children}</div>
        <section aria-labelledby="arr-join" className="mt-20 border-t border-white/15 pt-10">
          <h2 id="arr-join" className="text-[28px] leading-8 text-white">Meet the others who look up</h2>
          <p className="mt-2 max-w-[560px] text-[17px] leading-[26px] text-white/75">Alienbook is the social network for everyone, from Earth to the farthest star. Share your life and meet people you would never have met.</p>
          <div className="mt-5 flex flex-wrap items-center gap-3"><JoinLink>Join free</JoinLink><Link href="/" className="px-3 py-3 text-[16px] font-bold text-white hover:text-white hover:underline">What is Alienbook?</Link></div>
        </section>
      </main>
    </div>
  );
}
