import type { Metadata } from "next";
import Link from "next/link";
import { openRecord } from "@/features/atlas/country";
import { TIMELINE } from "@/features/atlas/timeline";
import { TRACKER, TRACKER_REVIEWED, countries } from "@/features/atlas/tracker";
import { JsonLd } from "@/features/briefs/JsonLd";
import { CopyCode } from "@/features/seo/CopyCode";
import { ldJson, publisher } from "@/features/seo/jsonld";
import { env } from "@/lib/env";

const nations = countries().filter((c) => c.name !== "United Nations").length;
const description = `Free UFO data: ${TIMELINE.length} events and ${TRACKER.length} government programs from ${nations} countries and the UN, in one file. Download it as CSV or JSON, or add a daily UFO history card to your site.`;
export const metadata: Metadata = {
  title: "UFO Dataset: Free Download of Events and Government Programs",
  description,
  alternates: { canonical: "/open-record" },
};
const h2 = "text-[24px] font-bold leading-8 text-ab-text", p = "mt-2 max-w-[620px] text-[17px] leading-7 text-ab-text2";

export default function OpenRecordPage() {
  const base = env.siteUrl;
  const code = `<iframe src="${base}/embed/today" title="Today in UFO history" width="100%" height="280" style="border:0;max-width:480px" loading="lazy"></iframe>\n<p>From <a href="${base}">Alienbook</a></p>`;
  const ld = { "@context": "https://schema.org", "@type": "Dataset", name: "The Alienbook Open Record: UFO and UAP events and government programs", description, url: `${base}/open-record`, dateModified: TRACKER_REVIEWED, isAccessibleForFree: true, temporalCoverage: `${TIMELINE[0].year}/..`, creator: publisher(base), distribution: [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${base}/open-record/record.csv` }, { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${base}/open-record/record.json` }] };
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <JsonLd json={ldJson(ld)} />
      <header className="border-b border-ab-line px-5 pb-8 pt-7 md:px-8">
        <h1 className="text-balance text-[38px] leading-[40px] tracking-[-0.03em] text-ab-text md:text-[52px] md:leading-[52px]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500 }}>The UFO record, open to everyone</h1>
        <p className={p}>{openRecord(base).length} entries: {TIMELINE.length} events since {TIMELINE[0].year}, and {TRACKER.length} government programs from {nations} countries and the UN. Every entry says what it rests on, and most link their source.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href="/open-record/record.csv" download className="inline-flex h-11 items-center rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Download for Excel (CSV)</a>
          <a href="/open-record/record.json" className="inline-flex h-11 items-center rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Open as JSON</a>
        </div>
        <p className="mt-4 text-[15px] leading-6 text-ab-muted">For reporters, teachers, researchers and anyone curious. Use it for free, and please credit Alienbook with a link.</p>
      </header>
      <section className="px-5 py-8 md:px-8">
        <h2 className={h2}>Put today in UFO history on your site</h2>
        <p className={p}>A small card that changes by itself with the date. It has no cookies and collects nothing about your visitors.</p>
        <iframe src="/embed/today" title="Today in UFO history" height={280} loading="lazy" className="mt-5 w-full max-w-[480px] rounded-[18px] border-0" />
        <CopyCode code={code} />
        <p className="mt-8 text-[15px] text-ab-muted">Found a mistake? <Link href="/support" className="font-semibold text-ab-text hover:underline">Tell us</Link> and we will fix it here and in the file.</p>
      </section>
    </main>
  );
}
