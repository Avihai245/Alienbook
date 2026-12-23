import type { Metadata } from "next";
import Link from "next/link";
import { doneBriefs } from "@/features/briefs/server";

export const revalidate = 600;
export const metadata: Metadata = {
  title: "The Wire · Daily disclosure brief",
  description: "UAP disclosure, hearings, science and sightings, rewritten in plain words by the Alienbook newsroom, with every original source linked.",
  alternates: { canonical: "/wire" },
};

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// Server-rendered index of every finished Wire brief: readable without JavaScript and crawlable.
export default async function WireIndex() {
  const items = await doneBriefs("wire", 120);
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <header className="border-b border-ab-line px-5 pb-5 pt-7">
        <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-ab-ink">The Wire</p>
        <h1 className="mt-1 font-display text-[28px] font-extrabold leading-8 tracking-[-0.02em] text-ab-text">The daily disclosure brief</h1>
        <p className="mt-2 max-w-[560px] text-[15px] leading-[22px] text-ab-muted">News on UAP, hearings, science and sightings, rewritten in our own words. Each brief separates what is documented from what is claimed and links the original source. <Link href="/about/editorial" className="font-semibold text-ab-text hover:underline">How we write</Link></p>
        <Link href="/wire/today" className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Read today&apos;s edition</Link>
      </header>
      {items.length === 0 ? <p className="px-5 py-10 text-[15px] text-ab-muted">The newsroom is writing today’s briefs. Check back shortly.</p> : (
        <ol>
          {items.map((b) => (
            <li key={b.ref} className="border-b border-ab-line">
              <Link href={`/wire/${b.ref.slice(5)}`} className="block px-5 py-4 transition-colors hover:bg-ab-text/[0.02]">
                <p className="text-[12px] text-ab-muted">Alienbook Newsroom · {day(b.created_at)}</p>
                <h2 className="mt-1 text-[17px] font-bold leading-[22px] text-ab-text">{b.title}</h2>
                {b.summary ? <p className="mt-1 line-clamp-2 text-[15px] leading-5 text-ab-muted">{b.summary}</p> : null}
              </Link>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
