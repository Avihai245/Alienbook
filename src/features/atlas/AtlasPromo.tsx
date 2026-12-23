"use client";
// Entry card to the Atlas for Explore and the feed rail.
import Link from "next/link";
import { ArrowRight, Orbit } from "lucide-react";
import { TIMELINE } from "./timeline";
import { eventDate } from "./format";

export function AtlasPromo({ compact }: { compact?: boolean }) {
  const last = TIMELINE[TIMELINE.length - 1];
  if (compact) return (
    <Link href="/atlas" className="block rounded-2xl border border-ab-line p-4 hover:border-ab-accent">
      <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.16em] text-ab-ink"><Orbit className="h-4 w-4" />The Atlas</p>
      <p className="mt-1.5 text-[15px] font-bold leading-5 text-ab-text">Latest on the record: {last.title}</p>
      <p className="mt-1 text-[13px] text-ab-muted">{eventDate(last.date)}</p>
    </Link>
  );
  return (
    <section className="border-b border-ab-line px-5 py-10 sm:px-8">
      <Link href="/atlas" className="group relative block overflow-hidden rounded-3xl border border-ab-line p-6 hover:border-ab-accent md:p-8">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(139,92,246,0.3),transparent_60%)]" />
        <p className="relative flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.2em] text-ab-ink"><Orbit className="h-4 w-4" />The Atlas</p>
        <h2 className="relative mt-2 max-w-[20ch] text-[28px] font-black leading-tight text-ab-text md:text-[34px]">The disclosure record, with every claim labelled.</h2>
        <p className="relative mt-2 max-w-[48ch] text-[15px] leading-6 text-ab-muted">The Pentagon files, sworn testimony, the essential footage and the timeline from 1947, each marked document, testimony or claim.</p>
        <span className="relative mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent">Open the Atlas<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
      </Link>
    </section>
  );
}
