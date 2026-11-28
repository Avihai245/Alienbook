"use client";
// /spaces — the design's live audio rooms (Spaces.dc.html). Real rooms need a real-time audio server
// (SFU) plus TURN relays, which do not exist yet, so this renders the design's shell with an honest
// "coming soon" state. The prototype's invented live rooms, hosts and listener counts are not shown.
import Link from "next/link";
import { AudioLines, Mic, Disc, CalendarClock, Radio, ShieldCheck, Headphones, Clapperboard } from "lucide-react";

export function Spaces() {
  const quick = "flex h-12 items-center justify-center gap-2 rounded-xl border border-ab-line2 text-[14px] font-bold text-ab-text disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <main className="min-h-screen w-full pb-28 md:border-x md:border-ab-line">
      <header className="sticky top-[53px] z-30 flex items-center justify-between gap-3 border-b border-ab-line bg-ab-bg/90 px-4 py-3 backdrop-blur-xl md:top-0">
        <div className="min-w-0"><h1 className="text-[22px] font-extrabold tracking-[-0.02em] text-ab-text">Spaces</h1><p className="truncate text-[13px] text-ab-muted">Live audio with your followers</p></div>
        <button disabled aria-describedby="spaces-status" className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent disabled:cursor-not-allowed disabled:opacity-50"><Mic className="h-4 w-4" strokeWidth={2} />Start a Space</button>
      </header>

      <section className="border-b border-ab-line px-4 py-5">
        <div className="flex items-center gap-4 rounded-2xl border border-ab-line bg-ab-surf p-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><AudioLines className="h-7 w-7" strokeWidth={2} /></div>
          <div className="min-w-0 flex-1"><p className="text-[17px] font-extrabold text-ab-text">Host your own Space</p><p className="mt-0.5 text-[14px] leading-5 text-ab-text2">Talk live, invite speakers, record it, and choose who can join: everyone or only your followers.</p></div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button disabled aria-describedby="spaces-status" className={quick}><span className="h-2.5 w-2.5 rounded-full bg-[#f4212e]" />Go live</button>
          <button disabled aria-describedby="spaces-status" className={quick}><Disc className="h-4 w-4" strokeWidth={2} />Record</button>
          <button disabled aria-describedby="spaces-status" className={quick}><CalendarClock className="h-4 w-4" strokeWidth={2} />Schedule</button>
        </div>
      </section>

      <section className="border-b border-ab-line px-4 py-8">
        <div className="mx-auto max-w-[460px] text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><Radio className="h-8 w-8" strokeWidth={1.75} /></span>
          <h2 id="spaces-status" className="mt-4 text-[26px] font-extrabold leading-8 tracking-[-0.02em] text-ab-text">Spaces are coming soon</h2>
          <p className="mt-2 text-[15px] leading-[22px] text-ab-text2">
            Live rooms need a real-time audio server so voices reach every listener reliably. That service isn&apos;t running yet,
            so there are no live Spaces to join and you can&apos;t start one today. We won&apos;t show rooms or listener counts that aren&apos;t real.
          </p>
          <ul className="mx-auto mt-5 max-w-[380px] space-y-2 text-left text-[14px] leading-5 text-ab-text2">
            <li className="flex gap-2.5"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ab-ink" strokeWidth={2} />Your microphone is never used on this page.</li>
            <li className="flex gap-2.5"><Headphones className="mt-0.5 h-4 w-4 shrink-0 text-ab-ink" strokeWidth={2} />Want to listen now? Sound Healing runs entirely on your device.</li>
          </ul>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href="/sound" className="inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><Headphones className="h-4 w-4" strokeWidth={2} />Open Sound Healing</Link>
            <Link href="/beams/create" className="inline-flex h-11 items-center gap-2 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Clapperboard className="h-4 w-4" strokeWidth={2} />Record a beam instead</Link>
          </div>
        </div>
      </section>

      <section className="px-4 py-4">
        <h2 className="text-[17px] font-extrabold text-ab-text">Your recordings</h2>
        <p className="mt-2 text-[14px] text-ab-muted">Spaces you record will appear here so you can replay and share them.</p>
      </section>
    </main>
  );
}
