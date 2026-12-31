import type { Metadata } from "next";
import Link from "next/link";
import { ANSWERS, answerHref } from "@/features/answers/answers";

export const metadata: Metadata = {
  title: "Are Aliens Real? UFO Questions Answered With Sources",
  description: "Are aliens real? What is Area 51? What is in the Pentagon UFO files? Short, honest answers to the questions people ask most, each with its sources.",
  alternates: { canonical: "/answers" },
};

export default function Answers() {
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <header className="border-b border-ab-line px-5 pb-6 pt-7 md:px-8">
        <h1 className="text-balance text-[34px] leading-[38px] tracking-[-0.03em] text-ab-text md:text-[44px] md:leading-[46px]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500 }}>What people ask about aliens and UFOs</h1>
        <p className="mt-3 max-w-[620px] text-[17px] leading-7 text-ab-text2">Short answers first, then the detail. Each one says what is known, what is claimed and where it comes from.</p>
      </header>
      <ul>
        {ANSWERS.map((a) => (
          <li key={a.slug}><Link href={answerHref(a)} className="block border-b border-ab-line px-5 py-5 transition-colors hover:bg-ab-text/[0.03] md:px-8">
            <h2 className="text-[20px] font-bold leading-[26px] text-ab-text">{a.q}</h2>
            <p className="mt-1.5 max-w-[640px] text-[16px] leading-6 text-ab-muted">{a.short}</p>
          </Link></li>
        ))}
      </ul>
    </main>
  );
}
