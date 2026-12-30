"use client";
// /atlas/readings: the Reading Room. Every document, who has read it, and what they show side by side.
import Link from "next/link";
import { useState } from "react";
import { BackHeader } from "@/features/thread/PostDetail";
import { CipherCard } from "./ScriptsHome";
import { CROSSINGS } from "./crossings";
import { CrossingCard, hrefOf, ReadByBadge } from "./parts";
import { READ_BY, READINGS, readingById, type ReadBy } from "./readings";

const SORTED = [...READINGS].sort((a, b) => a.sort - b.sort);

export function ReadingsHome() {
  const [by, setBy] = useState<ReadBy | "all">("all");
  const list = SORTED.filter((r) => by === "all" || r.readBy === by);
  return (
    <main className="min-h-screen border-ab-line pb-16 md:border-x">
      <BackHeader title="The Reading Room" />
      <header className="border-b border-ab-line px-5 pb-6 pt-4 md:px-8">
        <h2 className="max-w-[520px] font-display text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] text-ab-text md:text-[38px]">Read what they wrote. Then decide what they saw.</h2>
        <p className="mt-3 max-w-[540px] text-[17px] leading-[25px] text-ab-text2">Old tablets, books and signals, shown as photographs, with the words in English beside them. Some were read by scholars long ago. Some were read again here by AI. Some are waiting for you.</p>
      </header>
      <div role="group" aria-label="Who has read it" className="flex gap-2 overflow-x-auto border-b border-ab-line px-5 py-3 [scrollbar-width:none] md:px-8">
        {(["all", "scholars", "both", "open"] as const).map((k) => (
          <button key={k} onClick={() => setBy(k)} aria-pressed={by === k} className={`h-9 shrink-0 rounded-full px-4 text-[14px] font-bold ${by === k ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-text hover:bg-ab-text/[0.04]"}`}>{k === "all" ? "Everything" : READ_BY[k].label}</button>
        ))}
      </div>
      {by !== "all" ? <p className="px-5 pt-4 text-[15px] leading-6 text-ab-muted md:px-8">{READ_BY[by].hint}</p> : null}
      <ul className="grid gap-x-4 gap-y-7 px-5 py-6 sm:grid-cols-2 md:px-8">
        {list.map((r) => (
          <li key={r.id}>
            <Link href={hrefOf(r.id)} className="group block">
              { }
              <img src={r.photo.src} alt="" width={r.photo.w} height={r.photo.h} loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-2xl border border-ab-line bg-ab-surf2 object-cover object-top" />
              <span className="mt-2.5 flex flex-wrap items-center gap-2 text-[13px] text-ab-muted"><ReadByBadge by={r.readBy} />{r.year}</span>
              <span className="mt-1.5 block text-[18px] font-extrabold leading-[22px] text-ab-text group-hover:underline">{r.title}</span>
              <span className="mt-1 line-clamp-3 text-[15px] leading-[21px] text-ab-muted">{r.lede}</span>
            </Link>
          </li>
        ))}
      </ul>
      <section aria-labelledby="learn" className="border-t border-ab-line px-5 py-7 md:px-8">
        <h2 id="learn" className="text-[26px] font-extrabold leading-8 tracking-[-0.01em] text-ab-text">Read them yourself</h2>
        <p className="mt-1.5 text-[16px] leading-6 text-ab-muted">Learn to count in cuneiform, read a page from 1561 and more. Each lesson takes a few minutes.</p>
        <Link href="/learn/scripts" className="mt-4 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent">Start a lesson</Link>
        <CipherCard className="mt-6" />
      </section>
      <section aria-labelledby="crossings" className="border-t border-ab-line">
        <h2 id="crossings" className="scroll-mt-28 px-5 pt-7 text-[26px] font-extrabold leading-8 tracking-[-0.01em] text-ab-text md:px-8">Side by side</h2>
        <p className="px-5 pt-1.5 text-[16px] leading-6 text-ab-muted md:px-8">One document is a story. Two that match are a question.</p>
        {CROSSINGS.map((c) => <CrossingCard key={c.id} c={c} titles={c.ids.flatMap((id) => readingById(id) ?? [])} />)}
      </section>
    </main>
  );
}
