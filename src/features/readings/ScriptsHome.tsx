"use client";
// /learn/scripts: learn a way of writing in a few minutes, break today's cipher, then look at what nobody has read.
import Link from "next/link";
import { Check } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { CipherSign, Numeral } from "./glyphs";
import { lessonHref } from "./LessonView";
import { hrefOf, PhotoDetail } from "./parts";
import { lessonRef, useFinished } from "./progress";
import { READINGS, readingById } from "./readings";
import { LESSONS, type Lesson } from "./scripts";

const SHOW: Record<string, number> = { babylon: 34, greek: 462, maya: 13, plaque: 26 };
function Art({ l }: { l: Lesson }) {
  return <span className="flex h-[132px] w-full items-center justify-center overflow-hidden rounded-xl bg-black px-3 text-white">{l.num ? <Numeral script={l.num.script} n={SHOW[l.id]} /> : <PhotoDetail photo={readingById(l.reading)!.photo} box={[22.2, 77.4, 4.2, 1.6]} />}</span>;
}

/** The invitation used on other pages: today's cipher, with a few of its signs. */
export function CipherCard({ className = "" }: { className?: string }) {
  return (
    <Link href="/learn/cipher" className={`block rounded-2xl bg-black p-5 text-white transition-opacity hover:opacity-90 ${className}`}>
      <span aria-hidden className="flex gap-2.5 text-ab-accent">{[7, 2, 14, 21, 9, 4, 18].map((i) => <CipherSign key={i} i={i} size={30} />)}</span>
      <span className="mt-4 block text-[22px] font-extrabold leading-7">Break today&apos;s cipher</span>
      <span className="mt-1 block text-[16px] leading-6 text-white/75">One line from an old page, hidden behind signs. A new one every day.</span>
    </Link>
  );
}

export function ScriptsHome() {
  const { done } = useFinished();
  const open = READINGS.filter((r) => r.readBy === "open");
  return (
    <main className="min-h-screen border-ab-line pb-16 md:border-x">
      <BackHeader title="Learn to read the past" />
      <header className="px-5 pb-6 pt-4 md:px-8">
        <h2 className="max-w-[520px] font-display text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] text-ab-text md:text-[38px]">Five minutes from now you can read clay.</h2>
        <p className="mt-3 max-w-[540px] text-[17px] leading-[25px] text-ab-text2">Each lesson teaches one real way of writing. It ends on something they really wrote, and you read it yourself.</p>
      </header>
      <ul className="grid gap-x-4 gap-y-7 px-5 pb-8 sm:grid-cols-2 md:px-8">
        {LESSONS.map((l) => (
          <li key={l.id}><Link href={lessonHref(l.id)} className="group block">
            <Art l={l} />
            <span className="mt-3 flex items-center gap-2 text-[18px] font-extrabold leading-[22px] text-ab-text group-hover:underline">{l.title}{done(lessonRef(l.id)) ? <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><Check className="h-3.5 w-3.5" /><span className="sr-only">Finished</span></span> : null}</span>
            <span className="mt-1 block text-[15px] leading-[21px] text-ab-muted">{l.lead}</span>
          </Link></li>
        ))}
      </ul>
      <div className="px-5 pb-8 md:px-8"><CipherCard /></div>
      <section aria-labelledby="open" className="border-t border-ab-line px-5 py-7 md:px-8">
        <h2 id="open" className="text-[26px] font-extrabold leading-8 tracking-[-0.01em] text-ab-text">Nobody has read these yet</h2>
        <p className="mt-1.5 max-w-[540px] text-[16px] leading-6 text-ab-muted">There is no answer to check against. Look closely and post what you notice.</p>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2">{open.map((r) => (
          <li key={r.id}><Link href={hrefOf(r.id)} className="group block">
            <img src={r.photo.src} alt="" width={r.photo.w} height={r.photo.h} loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-2xl border border-ab-line bg-ab-surf2 object-cover object-top" />
            <span className="mt-2.5 block text-[18px] font-extrabold leading-[22px] text-ab-text group-hover:underline">{r.title}</span>
          </Link></li>))}</ul>
      </section>
    </main>
  );
}
