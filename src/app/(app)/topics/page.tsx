import type { Metadata } from "next";
import Link from "next/link";
import { SUBJECTS, startHref, subjectHref } from "@/features/subjects/subjects";
import { subjectCounts, subjectDiscussions } from "@/features/subjects/server";
import { SubjectArt } from "@/features/subjects/SubjectArt";
import { Discussions } from "@/features/subjects/Discussions";

export const metadata: Metadata = {
  title: "Talk about anything: every topic on Alienbook",
  description: "Communities for every subject: food, music, work, sport, technology, family, travel, space and more. Read the discussions, join in, or start your own.",
  alternates: { canonical: "/topics" },
};
// Read on every visit: a cached page can stay hours behind on this host (lib/supabase/server.ts).
export const dynamic = "force-dynamic";

export default async function TopicsPage() {
  const [counts, posts] = await Promise.all([subjectCounts().catch(() => ({} as Awaited<ReturnType<typeof subjectCounts>>)), subjectDiscussions(null).catch(() => [])]);
  return (
    <main className="ab-page @container min-h-screen border-ab-line md:border-x">
      <header className="px-4 pb-4 pt-6 @xl:px-6">
        <h1 className="text-[30px] font-extrabold leading-9 tracking-[-0.025em] text-ab-text">Talk about anything</h1>
        <p className="mt-1.5 max-w-[520px] text-[16px] leading-6 text-ab-text2">Pick a topic and join a community. If yours is missing, start it: it is yours to run.</p>
        <p className="mt-4 flex flex-wrap gap-2">
          <Link href={startHref()} className="flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Start a community</Link>
          <Link href="/communities" className="flex h-11 items-center rounded-full bg-ab-surf2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-line">All communities</Link>
        </p>
      </header>
      <ul className="grid grid-cols-2 gap-3 px-4 pb-6 @xl:grid-cols-4 @xl:px-6">
        {SUBJECTS.map((s) => {
          const n = counts[s.slug];
          return (
            <li key={s.slug}>
              <Link href={subjectHref(s.slug)} className="block h-full overflow-hidden rounded-[18px] border border-ab-line bg-[var(--ab-card)] transition-colors hover:border-ab-line2">
                <SubjectArt s={s} className="h-24" />
                <span className="block p-3">
                  <span className="block text-[15px] font-extrabold leading-5 text-ab-text">{s.name}</span>
                  <span className="mt-0.5 block text-[13px] leading-[18px] text-ab-muted">{n ? n.posts > 0 ? `${n.posts} ${n.posts === 1 ? "discussion" : "discussions"}` : "Say the first word" : "Start the first community"}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {posts.length ? <><h2 className="border-t border-ab-line px-4 pb-1 pt-5 text-[20px] font-extrabold text-ab-text @xl:px-6">People are talking about</h2><Discussions subject={null} initial={posts} /></> : null}
    </main>
  );
}
