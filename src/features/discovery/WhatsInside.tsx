"use client";
// "What's inside" for first-time visitors on Explore: the main areas of Alienbook as picture tiles with one line
// each, plus a bar for guests to join or simply look around the feed.
import Link from "next/link";
import { ArrowRight, CalendarDays, Clapperboard, Flame, GraduationCap, Landmark, Newspaper, Users, Wind, type LucideIcon } from "lucide-react";

const AREAS: { href: string; title: string; body: string; icon: LucideIcon }[] = [
  { href: "/wire", title: "The Wire", body: "The daily disclosure brief, rewritten in plain words with every source linked.", icon: Newspaper },
  { href: "/atlas", title: "The Record", body: "The documented history from 1947 to today: archive, timeline and files.", icon: Landmark },
  { href: "/communities", title: "Communities", body: "Discuss sightings, documents, ancient texts and practice with people who care.", icon: Users },
  { href: "/beams", title: "Beams", body: "Short videos and quick knowledge cards, one swipe at a time.", icon: Clapperboard },
  { href: "/learn", title: "Learn", body: "A short daily lesson and a question. Learning adds to your karma.", icon: Flame },
  { href: "/channels", title: "Academy", body: "16 courses: Egypt, the tablets, the faiths, the sky and the mind.", icon: GraduationCap },
  { href: "/gatherings", title: "Gatherings", body: "Watch the sky together: meteor showers, the solstice, the full moon.", icon: CalendarDays },
  { href: "/sound", title: "Breath & Sound", body: "Tones and breathing for calm and focus. Not a medical treatment.", icon: Wind },
];

export function WhatsInside({ guest }: { guest: boolean }) {
  return (
    <section aria-labelledby="inside-h" className="border-b border-ab-line px-5 py-10 sm:px-8">
      <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-ab-ink">New here?</p>
      <h2 id="inside-h" className="mt-1 text-[28px] font-black leading-8 text-ab-text sm:text-[34px] sm:leading-10">Everything inside Alienbook</h2>
      <p className="mt-2 max-w-[60ch] text-[15px] leading-6 text-ab-muted">A social network for people who look up: a feed, communities and a knowledge base with sources. Tap any tile to step in. No account needed to look around.</p>
      <ul className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {AREAS.map((a) => (
          <li key={a.href}>
            <Link href={a.href} className="group flex h-full flex-col gap-2 rounded-2xl border border-ab-line bg-ab-surf p-4 transition-colors hover:border-ab-accent/60">
              <a.icon className="h-5 w-5 text-ab-ink" strokeWidth={1.75} aria-hidden />
              <span className="text-[16px] font-bold leading-5 text-ab-text">{a.title}</span>
              <span className="text-[13px] leading-5 text-ab-muted">{a.body}</span>
            </Link>
          </li>
        ))}
      </ul>
      {guest ? (
        <div className="mt-6 flex flex-col items-start gap-3 rounded-2xl border border-ab-accent/50 bg-ab-accent/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[15px] leading-6 text-ab-text"><b>Ready?</b> Create a free account in a minute, or keep looking around as a guest.</p>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link href="/auth?mode=signup" className="inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent">Join free<ArrowRight className="h-4 w-4" /></Link>
            <Link href="/feed" className="inline-flex h-11 items-center rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text">Browse the feed as a guest</Link>
          </div>
        </div>
      ) : null}
    </section>
  );
}
