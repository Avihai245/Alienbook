import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { ANSWERS, answerBySlug, answerHref } from "@/features/answers/answers";
import { DiscussButton } from "@/features/edition/Discuss";
import { JsonLd } from "@/features/briefs/JsonLd";
import { breadcrumbs, ldJson, publisher } from "@/features/seo/jsonld";
import { ShareButton } from "@/features/share/ShareButton";
import { env } from "@/lib/env";
import { excerpt } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export function generateStaticParams() { return ANSWERS.map((a) => ({ slug: a.slug })); }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = answerBySlug((await params).slug);
  if (!a) return {};
  const description = excerpt(a.short, 160), url = answerHref(a);
  return { title: a.q, description, alternates: { canonical: url }, openGraph: { type: "article", title: a.q, description, url, modifiedTime: a.checked }, twitter: { card: "summary_large_image", title: a.q, description } };
}

const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default async function AnswerPage({ params }: Props) {
  const a = answerBySlug((await params).slug);
  if (!a) notFound();
  const url = `${env.siteUrl}${answerHref(a)}`;
  const i = ANSWERS.indexOf(a), others = [1, 2, 3, 4].map((n) => ANSWERS[(i + n) % ANSWERS.length]);
  const ld = { "@context": "https://schema.org", "@type": "Article", headline: a.q, description: a.short, dateModified: a.checked, mainEntityOfPage: url, url, image: `${env.siteUrl}/og.jpg`, author: { "@type": "Organization", name: "Alienbook newsroom", url: `${env.siteUrl}/about/editorial` }, publisher: publisher(env.siteUrl), citation: a.sources.map((s) => ({ "@type": "CreativeWork", name: s.label, url: s.url })) };
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <JsonLd json={ldJson(ld)} /><JsonLd json={ldJson(breadcrumbs(env.siteUrl, [["Common questions", "/answers"], [a.q, answerHref(a)]]))} />
      <div className="px-5 pb-10 pt-7 md:px-8">
        <p className="text-[14px] text-ab-muted"><Link href="/answers" className="hover:text-ab-text hover:underline">Common questions</Link></p>
        <h1 className="mt-2 text-balance text-[34px] leading-[38px] tracking-[-0.03em] text-ab-text md:text-[44px] md:leading-[46px]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500 }}>{a.q}</h1>
        <p className="mt-4 max-w-[640px] text-[20px] font-semibold leading-[30px] text-ab-text">{a.short}</p>
        <p className="mt-3 text-[14px] text-ab-muted">Checked {day(a.checked)}. Written with AI from the sources below. <Link href="/about/editorial" className="underline underline-offset-2">How we write</Link></p>
        <div className="mt-5 flex flex-wrap gap-3"><DiscussButton text={`${a.q}\n${url}\n\n`} next={answerHref(a)} /><ShareButton url={url} text={a.q} /></div>
        {a.sections.map((s) => (
          <section key={s.h} className="mt-9 max-w-[640px]">
            <h2 className="text-[22px] font-bold leading-7 text-ab-text">{s.h}</h2>
            {s.p.map((p) => <p key={p} className="mt-3 text-[17px] leading-7 text-ab-text2">{p}</p>)}
          </section>
        ))}
        <section className="mt-9 max-w-[640px]"><h2 className="text-[22px] font-bold leading-7 text-ab-text">Go deeper</h2>
          <ul className="mt-2">{a.more.map((m) => <li key={m.href}><Link href={m.href} className="inline-block py-2 text-[17px] font-semibold text-ab-ink hover:underline">{m.label}</Link></li>)}</ul></section>
        <section className="mt-7 max-w-[640px]"><h2 className="text-[17px] font-bold text-ab-text">Sources</h2>
          <ul className="mt-2">{a.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 py-1.5 text-[15px] text-ab-muted hover:text-ab-text hover:underline">{s.label}<ArrowUpRight className="h-3.5 w-3.5 shrink-0" /></a></li>)}</ul></section>
      </div>
      <nav aria-label="More questions" className="border-t border-ab-line px-5 py-6 md:px-8"><h2 className="text-[18px] font-bold text-ab-text">People also ask</h2>
        <ul className="mt-2 divide-y divide-ab-line">{others.map((o) => <li key={o.slug}><Link href={answerHref(o)} className="block py-3 text-[17px] font-semibold text-ab-text hover:underline">{o.q}</Link></li>)}</ul></nav>
    </main>
  );
}
