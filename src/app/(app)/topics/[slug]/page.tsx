import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { startHref, subjectOf } from "@/features/subjects/subjects";
import { subjectCommunities, subjectDiscussions } from "@/features/subjects/server";
import { SubjectArt } from "@/features/subjects/SubjectArt";
import { Discussions } from "@/features/subjects/Discussions";
import { CommunityBadge } from "@/features/communities/art";

type Props = { params: Promise<{ slug: string }> };
// Read on every visit: a cached page can stay hours behind on this host (lib/supabase/server.ts).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = subjectOf((await params).slug);
  if (!s) return { title: "Topic", robots: { index: false } };
  const posts = await subjectDiscussions(s.slug).catch(() => []);
  const title = `${s.name}: communities and discussions`, description = `${s.say} Read what people on Alienbook say, join a community or start your own.`;
  return {
    title, description, alternates: { canonical: `/topics/${s.slug}` },
    openGraph: { type: "website", title, description, url: `/topics/${s.slug}` },
    robots: { index: posts.length > 0, follow: true },      // an empty page is no answer to anyone's search
  };
}

export default async function TopicPage({ params }: Props) {
  const s = subjectOf((await params).slug);
  if (!s) notFound();
  const [rooms, posts] = await Promise.all([subjectCommunities(s.slug).catch(() => []), subjectDiscussions(s.slug).catch(() => [])]);
  return (
    <main className="ab-page @container min-h-screen border-ab-line md:border-x">
      <div className="relative">
        <SubjectArt s={s} className="h-40 @xl:h-52" />
        <Link href="/topics" aria-label="All topics" className="absolute left-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/80"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></Link>
      </div>
      <header className="px-4 pb-5 pt-4 @xl:px-6">
        <h1 className="text-[30px] font-extrabold leading-9 tracking-[-0.025em] text-ab-text">{s.name}</h1>
        <p className="mt-1.5 max-w-[520px] text-[16px] leading-6 text-ab-text2">{s.say}</p>
        <p className="mt-4"><Link href={startHref(s.slug)} className={`inline-flex h-11 items-center rounded-full px-6 text-[15px] font-bold ${rooms.length ? "bg-ab-surf2 text-ab-text hover:bg-ab-line" : "bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover"}`}>{rooms.length ? "Start a community" : "Start the first community"}</Link></p>
      </header>
      {rooms.length ? (
        <section aria-labelledby="rooms" className="border-t border-ab-line py-4">
          <h2 id="rooms" className="px-4 text-[20px] font-extrabold text-ab-text @xl:px-6">Communities</h2>
          <ul>{rooms.map((c) => (
            <li key={c.id}><Link href={`/communities/${c.slug}`} className="flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-ab-text/[0.03] @xl:px-6">
              <CommunityBadge name={c.name} slug={c.slug} topic={c.topic} accent={c.accent} avatarUrl={c.avatar_url} size={48} />
              <span className="min-w-0 flex-1"><span dir="auto" className="block truncate text-[16px] font-bold leading-5 text-ab-text">{c.name}</span><span dir="auto" className="line-clamp-1 block text-[14px] leading-5 text-ab-muted">{c.description || `${c.post_count} ${c.post_count === 1 ? "post" : "posts"}`}</span></span>
            </Link></li>
          ))}</ul>
        </section>
      ) : null}
      {posts.length ? <section aria-labelledby="talk"><h2 id="talk" className="border-t border-ab-line px-4 pb-1 pt-5 text-[20px] font-extrabold text-ab-text @xl:px-6">Discussions</h2><Discussions subject={s.slug} initial={posts} /></section>
        : <p className="border-t border-ab-line px-4 py-10 text-[16px] leading-6 text-ab-muted @xl:px-6">{rooms.length ? "Nobody has posted here yet. Open a community and ask the first question." : `No community about ${s.name} yet. Whoever starts one runs it: the name, the rules and the people.`}</p>}
    </main>
  );
}
