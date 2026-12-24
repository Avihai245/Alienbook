import type { Metadata } from "next";
import Link from "next/link";
import { todaysEdition } from "@/features/edition/edition";
import { DiscussButton } from "@/features/edition/Discuss";
import { ShareButton } from "@/features/share/ShareButton";
import { siteUrl } from "@/lib/site";

export const revalidate = 900;

const fmt = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export async function generateMetadata(): Promise<Metadata> {
  const e = await todaysEdition();
  const title = `The Daily Brief · No. ${e.number}`;
  const description = e.lead ? `${e.lead.title}. Plus the Record, a lesson and tonight's sky, every story with its sources.` : "Today's edition of the Alienbook Daily Brief.";
  return { title, description, alternates: { canonical: "/wire/today" }, openGraph: { title, description, url: "/wire/today", type: "article" } };
}

const mono = "font-mono text-[11px] font-medium uppercase tracking-[0.1em]";

// The Daily Brief: finite, read in about five minutes, the same for everyone, rendered on the server.
export default async function Today() {
  const e = await todaysEdition();
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <header className="border-b border-ab-line px-5 pb-6 pt-7 md:px-8">
        <div className={`${mono} flex flex-wrap items-center gap-x-3 gap-y-1 text-ab-muted`}>
          <span className="flex items-center gap-1.5 text-ab-accent"><span className="h-1.5 w-1.5 rounded-full bg-ab-accent" />The Daily Brief</span>
          <span>No. {e.number}</span><span>{fmt(e.date)}</span><span>About 5 min</span>
        </div>
        <h1 className="mt-3 text-[34px] font-extrabold leading-[38px] tracking-[-0.03em] text-ab-text md:text-[40px] md:leading-[44px]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500 }}>
          {e.lead?.title ?? "Today's edition is being written"}
        </h1>
        {e.lead?.summary ? <p className="mt-3 max-w-[640px] text-[17px] leading-7 text-ab-text2">{e.lead.summary}</p> : null}
        {e.lead ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link href={e.lead.href} className="inline-flex h-11 items-center rounded-full bg-ab-text px-5 text-[15px] font-bold text-ab-bg hover:bg-ab-text/85">Read the lead story</Link>
            <ShareButton url={`${siteUrl()}/wire/today`} text={`The Daily Brief, No. ${e.number}: ${e.lead.title}`} />
            <span className={`${mono} text-ab-muted`}>{e.lead.section} · {e.lead.sources} sources</span>
          </div>
        ) : null}
      </header>

      {e.also.length ? (
        <section aria-labelledby="also-h" className="border-b border-ab-line px-5 py-6 md:px-8">
          <h2 id="also-h" className={`${mono} text-ab-muted`}>Also today</h2>
          <ol className="mt-3 divide-y divide-ab-line">
            {e.also.map((s, i) => (
              <li key={s.ref}>
                <Link href={s.href} className="flex gap-4 py-3.5 transition-colors hover:bg-ab-text/[0.02]">
                  <span className="w-5 pt-0.5 font-mono text-[13px] text-ab-muted">{i + 2}</span>
                  <span className="min-w-0">
                    <span className={`${mono} block text-ab-muted`}>{s.section} · {s.sources} sources</span>
                    <span className="mt-1 block text-[17px] font-bold leading-[22px] text-ab-text">{s.title}</span>
                    {s.summary ? <span className="mt-1 line-clamp-2 block text-[14px] leading-5 text-ab-muted">{s.summary}</span> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <div className="grid border-b border-ab-line md:grid-cols-2">
        {e.record ? (
          <Link href={e.record.href} className="block border-b border-ab-line px-5 py-6 transition-colors hover:bg-ab-text/[0.02] md:border-b-0 md:border-r md:px-8">
            <p className={`${mono} text-ab-muted`}>From the Record</p>
            <p className="mt-2 text-[18px] font-bold leading-6 text-ab-text">{e.record.title}</p>
            <p className={`${mono} mt-1 text-ab-muted`}>{e.record.meta}</p>
            <p className="mt-2 line-clamp-3 text-[14px] leading-5 text-ab-muted">{e.record.lead}</p>
          </Link>
        ) : null}
        {e.lesson ? (
          <Link href={e.lesson.href} className="block px-5 py-6 transition-colors hover:bg-ab-text/[0.02] md:px-8">
            <p className={`${mono} text-ab-muted`}>Lesson of the day</p>
            <p className="mt-2 text-[18px] font-bold leading-6 text-ab-text">{e.lesson.title}</p>
            {e.lesson.summary ? <p className="mt-2 line-clamp-3 text-[14px] leading-5 text-ab-muted">{e.lesson.summary}</p> : null}
          </Link>
        ) : null}
      </div>

      {e.onThisDay.length ? (
        <section aria-labelledby="otd-h" className="border-b border-ab-line px-5 py-6 md:px-8">
          <h2 id="otd-h" className={`${mono} text-ab-muted`}>On this day in the record</h2>
          {e.onThisDay.map((o) => (
            <Link key={o.title} href={o.href} className="mt-3 block rounded-2xl border border-ab-line2 p-4 transition-colors hover:bg-ab-text/[0.02]">
              <p className="font-mono text-[13px] text-ab-ink">{o.year} · {o.yearsAgo} years ago</p>
              <p className="mt-1 text-[17px] font-bold leading-[22px] text-ab-text">{o.title}</p>
              <p className="mt-1 line-clamp-3 text-[14px] leading-5 text-ab-muted">{o.body}</p>
            </Link>
          ))}
        </section>
      ) : null}

      <section aria-labelledby="sky-h" className="border-b border-ab-line px-5 py-6 md:px-8">
        <h2 id="sky-h" className={`${mono} text-ab-muted`}>Tonight&apos;s sky</h2>
        <p className="mt-2 text-[17px] text-ab-text">{e.moon.name} · {Math.round(e.moon.illumination * 100)}% lit</p>
        <p className="mt-1 text-[14px] text-ab-muted">Next full moon {e.moon.nextFull.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC</p>
      </section>

      {e.question ? (
        <section aria-labelledby="q-h" className="px-5 py-7 md:px-8">
          <h2 id="q-h" className={`${mono} text-ab-accent`}>Question of the day</h2>
          <p className="mt-2 text-[22px] font-bold leading-7 text-ab-text">{e.question}</p>
          <div className="mt-4"><DiscussButton text={`${e.question}\n${siteUrl()}/wire/today\n\n`} next="/wire/today" /></div>
        </section>
      ) : null}

      <p className="px-5 pb-10 text-[13px] leading-5 text-ab-muted md:px-8">Written by the Alienbook newsroom with AI from public sources, listed in each story. A new edition every morning. <Link href="/about/editorial" className="font-semibold text-ab-text hover:underline">How we write</Link></p>
    </main>
  );
}
