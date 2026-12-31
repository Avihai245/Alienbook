import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { COUNTRY_PAGES, countryBySlug, countryHref, inCountry } from "@/features/atlas/country";
import { TYPE_LABEL, span } from "@/features/atlas/tracker";
import { JsonLd } from "@/features/briefs/JsonLd";
import { breadcrumbs, ldJson } from "@/features/seo/jsonld";
import { ShareButton } from "@/features/share/ShareButton";
import { hostOf } from "@/features/briefs/text";
import { env } from "@/lib/env";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export function generateStaticParams() { return COUNTRY_PAGES.map((c) => ({ slug: c.slug })); }

const intro = (name: string, rows: { status: string }[]) => {
  const active = rows.filter((r) => r.status === "active").length;
  return `${rows.length} official programs, inquiries, hearings and releases on UFOs in ${inCountry(name)}${active ? `, ${active} of them active today` : ""}. Each one links the page it rests on.`;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = countryBySlug((await params).slug);
  if (!c) return {};
  const title = `UFOs in ${inCountry(c.name)}: Official Files and Investigations`, description = intro(c.name, c.rows), url = countryHref(c.name);
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, images: ["/og.jpg"] } };
}

export default async function CountryPage({ params }: Props) {
  const c = countryBySlug((await params).slug);
  if (!c) notFound();
  const url = countryHref(c.name);
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <JsonLd json={ldJson(breadcrumbs(env.siteUrl, [["The Record", "/atlas"], ["Disclosure Tracker", "/atlas/tracker"], [c.name, url]]))} />
      <header className="border-b border-ab-line px-5 pb-6 pt-7 md:px-8">
        <p className="text-[14px] text-ab-muted"><Link href="/atlas/tracker" className="hover:text-ab-text hover:underline">Disclosure Tracker</Link></p>
        <h1 className="mt-2 text-balance text-[34px] leading-[38px] tracking-[-0.03em] text-ab-text md:text-[44px] md:leading-[46px]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500 }}>UFOs in {inCountry(c.name)}: what the government did</h1>
        <p className="mt-3 max-w-[620px] text-[17px] leading-7 text-ab-text2">{intro(c.name, c.rows)}</p>
        <div className="mt-4"><ShareButton url={`${env.siteUrl}${url}`} text={`UFOs in ${inCountry(c.name)}: every official program we could source`} /></div>
      </header>
      <ol>{c.rows.map((r) => (
        <li key={r.name} className="border-b border-ab-line px-5 py-5 md:px-8">
          <p className="text-[14px] text-ab-muted">{TYPE_LABEL[r.type]} · {span(r)}{r.status === "active" ? " · Active" : ""}</p>
          <h2 className="mt-1 text-[19px] font-bold leading-6 text-ab-text">{r.name}</h2>
          <p className="mt-1.5 max-w-[640px] text-[16px] leading-6 text-ab-text2">{r.summary}</p>
          <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-0.5 text-[14px] font-semibold text-ab-ink hover:underline">{hostOf(r.url)}<ArrowUpRight className="h-3.5 w-3.5" /></a>
        </li>
      ))}</ol>
      <nav aria-label="Other countries" className="px-5 py-7 md:px-8"><h2 className="text-[18px] font-bold text-ab-text">Other countries</h2>
        <ul className="mt-3 flex flex-wrap gap-2">{COUNTRY_PAGES.filter((o) => o.name !== c.name).map((o) => <li key={o.slug}><Link href={countryHref(o.name)} className="inline-flex h-10 items-center rounded-full border border-ab-line2 px-4 text-[15px] font-semibold text-ab-text hover:bg-ab-text/[0.04]">{o.name}</Link></li>)}</ul></nav>
    </main>
  );
}
