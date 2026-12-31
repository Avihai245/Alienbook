import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TOPICS, topicBySlug } from "@/features/topics/topics";
import { topicContent, type TopicItem } from "@/features/topics/server";
import { ShareButton } from "@/features/share/ShareButton";
import { siteUrl } from "@/lib/site";
import { ReadingLinks } from "@/features/readings/parts";
import { readingsAbout } from "@/features/readings/readings";
import { answerHref, answersAbout } from "@/features/answers/answers";

export const revalidate = 3600;
export function generateStaticParams() { return TOPICS.map((t) => ({ slug: t.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const t = topicBySlug((await params).slug);
  if (!t) return { title: "Topic" };
  return { title: `${t.title}: Cases, News and Timeline`, description: t.lead, alternates: { canonical: `/atlas/t/${t.slug}` }, openGraph: { title: t.title, description: t.lead, url: `/atlas/t/${t.slug}` } };
}

const mono = "font-mono text-[11px] font-medium uppercase tracking-[0.1em]";
const year = (d: string) => d.slice(0, 4);
const KIND: Record<string, string> = { timeline: "Timeline", archive: "Case file", wire: "The Wire", lesson: "Lesson" };

function Row({ i, dated }: { i: TopicItem; dated?: boolean }) {
  return (
    <li>
      <Link href={i.href} className="flex gap-4 border-b border-ab-line px-5 py-3.5 transition-colors hover:bg-ab-text/[0.02] md:px-8">
        {dated ? <span className="w-12 shrink-0 pt-0.5 font-mono text-[13px] text-ab-ink">{year(i.date)}</span> : null}
        <span className="min-w-0">
          <span className={`${mono} block text-ab-muted`}>{KIND[i.kind] ?? "Alienbook"}{!dated ? ` · ${new Date(i.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : ""}</span>
          <span className="mt-0.5 block text-[16px] font-bold leading-[21px] text-ab-text">{i.title}</span>
          {i.summary ? <span className="mt-1 line-clamp-2 block text-[14px] leading-5 text-ab-muted">{i.summary}</span> : null}
        </span>
      </Link>
    </li>
  );
}

// One topic: the lead, the Record in date order (a living timeline), the latest from the Wire, and lessons.
export default async function TopicPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = topicBySlug((await params).slug);
  if (!t) notFound();
  const c = await topicContent(t);
  const asked = answersAbout(`/atlas/t/${t.slug}`);
  const related = TOPICS.filter((x) => x.group === t.group && x.slug !== t.slug).slice(0, 8);
  const ld = { "@context": "https://schema.org", "@type": "CollectionPage", name: t.title, description: t.lead, about: t.title };
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <header className="border-b border-ab-line px-5 pb-6 pt-7 md:px-8">
        <p className={`${mono} text-ab-muted`}><Link href="/atlas/topics" className="hover:text-ab-text">Topics</Link> · {t.group}</p>
        <h1 className="mt-2 text-[34px] font-extrabold leading-[38px] tracking-[-0.03em] text-ab-text" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500 }}>{t.title}</h1>
        <p className="mt-3 max-w-[640px] text-[17px] leading-7 text-ab-text2">{t.lead}</p>
        <p className={`${mono} mt-4 text-ab-muted`}>{c.record.length} in the Record · {c.wire.length} on the Wire · {c.lessons.length} lessons</p>
        <div className="mt-4"><ShareButton url={`${siteUrl()}/atlas/t/${t.slug}`} text={`${t.title}: everything on the record, with sources`} /></div>
      </header>
      <ReadingLinks list={readingsAbout(`/atlas/t/${t.slug}`)} title="Original documents" className="border-b border-ab-line px-5 py-6 md:px-8" />
      {asked.length ? (
        <section aria-labelledby="ask-h" className="border-b border-ab-line px-5 py-6 md:px-8">
          <h2 id="ask-h" className="text-[18px] font-bold text-ab-text">People ask</h2>
          <ul className="mt-1">{asked.map((a) => <li key={a.slug}><Link href={answerHref(a)} className="inline-block py-1.5 text-[17px] font-semibold text-ab-ink hover:underline">{a.q}</Link></li>)}</ul>
        </section>
      ) : null}
      {c.record.length ? (
        <section aria-labelledby="rec-h">
          <h2 id="rec-h" className={`${mono} px-5 pb-2 pt-6 text-ab-muted md:px-8`}>The Record, in order</h2>
          <ol>{c.record.map((i) => <Row key={i.ref} i={i} dated />)}</ol>
        </section>
      ) : null}
      {c.wire.length ? (
        <section aria-labelledby="wire-h">
          <h2 id="wire-h" className={`${mono} px-5 pb-2 pt-6 text-ab-muted md:px-8`}>Latest on the Wire</h2>
          <ol>{c.wire.slice(0, 30).map((i) => <Row key={i.ref} i={i} />)}</ol>
        </section>
      ) : null}
      {c.lessons.length ? (
        <section aria-labelledby="les-h">
          <h2 id="les-h" className={`${mono} px-5 pb-2 pt-6 text-ab-muted md:px-8`}>Lessons</h2>
          <ol>{c.lessons.map((i) => <Row key={i.ref} i={i} />)}</ol>
        </section>
      ) : null}
      {!c.record.length && !c.wire.length && !c.lessons.length ? <p className="px-5 py-10 text-[15px] text-ab-muted md:px-8">The newsroom has nothing on this topic yet. New pieces join this page as they are written.</p> : null}
      {related.length ? (
        <section aria-labelledby="rel-h" className="px-5 py-7 md:px-8">
          <h2 id="rel-h" className={`${mono} text-ab-muted`}>Related topics</h2>
          <ul className="mt-3 flex flex-wrap gap-2">{related.map((r) => <li key={r.slug}><Link href={`/atlas/t/${r.slug}`} className="inline-flex h-9 items-center rounded-full border border-ab-line2 px-3.5 text-[14px] font-semibold text-ab-text hover:bg-ab-text/[0.04]">{r.title}</Link></li>)}</ul>
        </section>
      ) : null}
    </main>
  );
}
