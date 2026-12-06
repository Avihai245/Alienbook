"use client";
// Horizon 2027: what is actually on the calendar, what people predict, and a practical path to prepare.
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CalendarCheck, HelpCircle, Sprout } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import { HORIZON_CLAIMED, HORIZON_PREPARE, HORIZON_SCHEDULED } from "./horizon";
import { LedgerBadge } from "./Ledger";

export function HorizonView() {
  const [days, setDays] = useState<number | null>(null);
  useEffect(() => { setDays(Math.max(0, Math.ceil((Date.UTC(2027, 0, 1) - Date.now()) / 86_400_000))); }, []);
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="Horizon 2027" sub="The Atlas" />
      <section className="relative overflow-hidden border-b border-ab-line px-5 py-10 text-center md:px-8">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(139,92,246,0.35),transparent_60%)]" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-6 flex justify-center gap-3 opacity-40 blur-[1px]">
          {(["andromedan", "pleiadian", "yahyel", "sirian", "arcturian"] as const).map((k) => <span key={k} className="h-14 w-14 overflow-hidden rounded-full"><LineagePhoto species={k} /></span>)}
        </div>
        <p className="relative mt-14 text-[13px] font-bold uppercase tracking-[0.24em] text-ab-ink">{days === null ? " " : days > 0 ? `${days} days to go` : "Now"}</p>
        <h1 className="relative mt-2 text-[52px] font-black leading-none text-ab-text md:text-[72px]">2027</h1>
        <p className="relative mx-auto mt-4 max-w-[52ch] text-[16px] leading-7 text-ab-muted">Many people in our community feel 2027 is the year everything comes into the open. Here's what's actually on the calendar, what's being predicted and by whom, and how to be ready, whatever happens.</p>
      </section>

      <section className="border-b border-ab-line px-5 py-6 md:px-8">
        <h2 className="flex items-center gap-2 text-[20px] font-extrabold text-ab-text"><CalendarCheck className="h-5 w-5 text-emerald-500" />On the calendar<LedgerBadge kind="documented" /></h2>
        <ul className="mt-4 space-y-3">{HORIZON_SCHEDULED.map((h) => <li key={h.title} className="rounded-2xl border border-ab-line p-4"><p className="text-[16px] font-bold text-ab-text">{h.title}</p><p className="mt-1 text-[14px] leading-6 text-ab-muted">{h.body}</p></li>)}</ul>
      </section>

      <section className="border-b border-ab-line px-5 py-6 md:px-8">
        <h2 className="flex items-center gap-2 text-[20px] font-extrabold text-ab-text"><HelpCircle className="h-5 w-5 text-amber-500" />What's being predicted</h2>
        <p className="mt-1 text-[14px] text-ab-muted">Claims we track but cannot verify. We'll mark each one when 2027 confirms or answers it.</p>
        <ul className="mt-4 grid gap-3 md:grid-cols-2">{HORIZON_CLAIMED.map((h) => <li key={h.who} className="rounded-2xl border border-dashed border-ab-line2 p-4"><p className="text-[12px] font-bold uppercase tracking-wide text-ab-muted">{h.who}</p><p className="mt-1 text-[14px] leading-6 text-ab-text">{h.body}</p></li>)}</ul>
      </section>

      <section className="px-5 py-6 md:px-8">
        <h2 className="flex items-center gap-2 text-[20px] font-extrabold text-ab-text"><Sprout className="h-5 w-5 text-ab-ink" />Six ways to prepare</h2>
        <ol className="mt-4 grid gap-3 md:grid-cols-2">{HORIZON_PREPARE.map((p, i) => (
          <li key={p.title}><Link href={p.href} className="group flex h-full gap-3 rounded-2xl border border-ab-line p-4 hover:border-ab-accent">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ab-accent text-[14px] font-black text-ab-onaccent">{i + 1}</span>
            <span className="min-w-0"><span className="block text-[16px] font-bold text-ab-text">{p.title}</span><span className="mt-1 block text-[14px] leading-6 text-ab-muted">{p.body}</span><ArrowRight className="mt-1 h-4 w-4 text-ab-muted transition-transform group-hover:translate-x-1" /></span>
          </Link></li>
        ))}</ol>
        <p className="mt-6 text-[13px] leading-5 text-ab-muted">If thinking about any of this leaves you anxious or unable to sleep, step away for a while and talk to someone you trust. Curiosity is the goal, not fear.</p>
      </section>
    </main>
  );
}
