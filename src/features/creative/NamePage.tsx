import Link from "next/link";
import { GuestTop, JoinLink } from "@/features/landing/chrome";
import { NameRoom } from "./NameRoom";

const display = { fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.03em" } as const;
export function NamePage({ name }: { name?: string }) {
  return (
    <div className="relative min-h-screen bg-[#010202] text-white">
      <GuestTop />
      <main id="main">
        <NameRoom name={name} className="-mt-[76px]" />
        <div className="mx-auto grid max-w-[1240px] gap-14 border-t border-white/12 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:gap-20">
          <section aria-labelledby="how">
            <h2 id="how" className="text-[34px] leading-[1.05] text-white md:text-[44px]" style={display}>How a name becomes sound</h2>
            <div className="mt-5 space-y-4 text-[17px] leading-[27px] text-white/80">
              <p>Every letter has its own place on a five-note scale, in any alphabet. Read in order, the letters make a melody. The whole name picks the key, the instrument and the place you see, so the same name always sounds the same.</p>
              <p>The figure follows the way fine sand settles on a metal plate when a tone makes it tremble. Ernst Chladni showed this in the 1780s. Yours is drawn from your name.</p>
            </div>
          </section>
          <section aria-labelledby="more" className="relative isolate flex min-h-[340px] flex-col justify-end overflow-hidden rounded-3xl p-6 sm:p-8">
            <img src="/sound/hero.webp" alt="" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover object-[78%_center]" /><span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/45 to-transparent" />
            <h2 id="more" className="text-[34px] leading-[1.05] text-white md:text-[44px]" style={display}>Sound healing on Alienbook</h2>
            <p className="mt-3 max-w-[460px] text-[17px] leading-[26px] text-white/85">Sixty places to rest, sleep, breathe and focus. Each one is a sound.</p>
            <div className="mt-5 flex flex-wrap items-center gap-3"><Link href="/sound" className="inline-flex h-12 items-center rounded-full bg-white px-6 text-[16px] font-bold text-black hover:bg-white/90 hover:text-black">Listen</Link><JoinLink className="h-12 px-6 text-[16px]">Join free</JoinLink></div>
          </section>
        </div>
      </main>
    </div>
  );
}
