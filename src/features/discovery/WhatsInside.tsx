"use client";
// "What's inside" for first-time visitors on Explore: the main areas of Alienbook as picture tiles with one line
// each, plus a bar for guests to join or simply look around the feed.
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import type { SpeciesKey } from "@/features/species/species";

const AREAS: { href: string; title: string; body: string; face: SpeciesKey }[] = [
  { href: "/reading", title: "Find your lineage", body: "13 questions. See which of 29 star lineages you resonate with.", face: "pleiadian" },
  { href: "/avatar", title: "Become it", body: "Turn your photo into your lineage and shoot photo kits to post.", face: "andromedan" },
  { href: "/atlas", title: "The Atlas", body: "Every lineage, the disclosure record and the road to 2027.", face: "anunnaki" },
  { href: "/beams", title: "Beams", body: "Swipe frequency cards, questions and short videos.", face: "blue_avian" },
  { href: "/learn", title: "Learn & level up", body: "A daily quest, quick checks, streaks and a Lineage League. Learning raises your karma.", face: "arcturian" },
  { href: "/channels", title: "Academy", body: "16 courses: Egypt, the tablets, the faiths, the sky, the mind and raising your energy.", face: "hathor" },
  { href: "/sound", title: "Breath & Sound", body: "Tones for calm, sleep and focus, with a mandala to breathe with.", face: "sirian" },
  { href: "/games", title: "Games", body: "Two-minute brain games and a leaderboard.", face: "grey" },
  { href: "/gatherings", title: "Gatherings", body: "Watch the sky together: meteor showers, the solstice, the supermoon.", face: "mantis" },
  { href: "/communities", title: "Communities", body: "A circle for every lineage and topic.", face: "lyran" },
];

export function WhatsInside({ guest }: { guest: boolean }) {
  return (
    <section aria-labelledby="inside-h" className="border-b border-ab-line px-5 py-10 sm:px-8">
      <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-ab-ink">New here?</p>
      <h2 id="inside-h" className="mt-1 text-[28px] font-black leading-8 text-ab-text sm:text-[34px] sm:leading-10">Everything inside Alienbook</h2>
      <p className="mt-2 max-w-[60ch] text-[15px] leading-6 text-ab-muted">A home for people who look up: a social feed, a knowledge base and tools to explore who you are. Tap any tile to step in. No account needed to look around.</p>
      <ul className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {AREAS.map((a) => (
          <li key={a.href}>
            <Link href={a.href} className="group relative block aspect-[4/5] overflow-hidden rounded-2xl border border-ab-line hover:border-ab-accent">
              <span className="absolute inset-0 transition-transform duration-500 group-hover:scale-105"><LineagePhoto species={a.face} /></span>
              <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 p-3"><span className="block text-[16px] font-extrabold leading-5 text-white">{a.title}</span><span className="mt-0.5 block text-[12px] leading-4 text-white/80">{a.body}</span></span>
            </Link>
          </li>
        ))}
      </ul>
      {guest ? (
        <div className="mt-6 flex flex-col items-start gap-3 rounded-2xl border border-ab-accent/50 bg-ab-accent/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[15px] leading-6 text-ab-text"><b>Ready?</b> Create your being in a minute, or keep looking around as a guest.</p>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link href="/auth?mode=signup" className="inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent">Join free<ArrowRight className="h-4 w-4" /></Link>
            <Link href="/feed" className="inline-flex h-11 items-center rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text">Browse the feed as a guest</Link>
          </div>
        </div>
      ) : null}
    </section>
  );
}
