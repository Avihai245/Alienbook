import type { Metadata } from "next";
import Link from "next/link";
import { TOPICS, TOPIC_GROUPS } from "@/features/topics/topics";
import { topicCounts } from "@/features/topics/server";

export const revalidate = 3600;
export const metadata: Metadata = {
  title: "UFO, Space and Ancient History Topics",
  description: "Every subject Alienbook covers, from AARO and the Nimitz encounters to Sumer and the night sky, each with its cases, timeline, news and lessons in one place.",
  alternates: { canonical: "/atlas/topics" },
};
const mono = "font-mono text-[11px] font-medium uppercase tracking-[0.1em]";

// The library's front door: every topic by group, with how much Alienbook has on each.
export default async function Topics() {
  const counts = await topicCounts();
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <header className="border-b border-ab-line px-5 pb-6 pt-7 md:px-8">
        <p className={`${mono} text-ab-muted`}><Link href="/atlas" className="hover:text-ab-text">The Record</Link> · Topics</p>
        <h1 className="mt-2 text-[34px] font-extrabold leading-[38px] tracking-[-0.03em] text-ab-text" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500 }}>Everything we know, by topic</h1>
        <p className="mt-3 max-w-[620px] text-[16px] leading-7 text-ab-muted">Each topic gathers the Record&apos;s cases and timeline, every story on the Wire and the lessons about it. New pieces join as they are written.</p>
      </header>
      {TOPIC_GROUPS.map((g) => {
        const list = TOPICS.filter((t) => t.group === g);
        if (!list.length) return null;
        return (
          <section key={g} aria-label={g} className="border-b border-ab-line px-5 py-6 md:px-8">
            <h2 className={`${mono} text-ab-muted`}>{g}</h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {list.map((t) => (
                <li key={t.slug}>
                  <Link href={`/atlas/t/${t.slug}`} className="flex h-full flex-col rounded-2xl border border-ab-line p-4 transition-colors hover:border-ab-line2 hover:bg-ab-text/[0.02]">
                    <span className="flex items-baseline justify-between gap-3"><span className="text-[16px] font-bold text-ab-text">{t.title}</span><span className="font-mono text-[12px] text-ab-muted">{counts[t.slug] ?? 0}</span></span>
                    <span className="mt-1 line-clamp-2 text-[14px] leading-5 text-ab-muted">{t.lead}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
