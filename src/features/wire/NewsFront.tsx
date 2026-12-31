// The news, laid out to be read quickly: a big lead with its photo, the newest story from each section, then a short
// block per section. Used by the front page (/wire), Home → News and Explore → News, so the news looks and works the
// same everywhere. No hooks here, so the server can render it too.
import Link from "next/link";
import type { ReactNode } from "react";
import { StoryPhoto, storyPhoto } from "./StoryPhoto";
import { SECTION, SECTION_SLUGS, mixed, type SectionSlug } from "./sections";

export type NewsStory = { id: string; title: string; summary: string | null; topic: string; at: string };
type When = (iso: string) => string;

const meta = "block text-[13px] leading-[18px] text-ab-muted";

export function NewsLead({ s, when }: { s: NewsStory; when: When }) {
  const photo = storyPhoto(s);
  return (
    <Link href={`/wire/${s.id}`} className="group block px-4 pt-4 md:px-5">
      <img src={photo.src} alt="" decoding="async" className="aspect-[16/9] w-full rounded-[18px] bg-ab-surf2 object-cover" />
      <span className={`${meta} mt-3`}><b className="font-bold text-ab-ink">{SECTION[s.topic] ?? "News"}</b> · {when(s.at)}</span>
      <span className="mt-1 block text-balance text-[24px] font-extrabold leading-[29px] tracking-[-0.015em] text-ab-text group-hover:underline sm:text-[28px] sm:leading-[34px]">{s.title}</span>
      {s.summary ? <span className="mt-2 line-clamp-3 text-[16px] leading-6 text-ab-text2">{s.summary}</span> : null}
    </Link>
  );
}

export function NewsItem({ s, when, showSection = true }: { s: NewsStory; when: When; showSection?: boolean }) {
  return (
    <Link href={`/wire/${s.id}`} className="group flex gap-3.5 px-4 py-3.5 transition-colors hover:bg-ab-text/[0.03] md:px-5">
      <span className="min-w-0 flex-1">
        <span className={meta}>{showSection ? <><b className="font-bold text-ab-ink">{SECTION[s.topic] ?? "News"}</b> · </> : null}{when(s.at)}</span>
        <span className="mt-0.5 line-clamp-3 text-[17px] font-bold leading-[22px] tracking-[-0.005em] text-ab-text">{s.title}</span>
        {s.summary ? <span className="mt-1 line-clamp-2 text-[15px] leading-5 text-ab-muted">{s.summary}</span> : null}
      </span>
      <StoryPhoto title={s.title} body={s.summary} topic={s.topic} id={s.id} size={84} />
    </Link>
  );
}

const chip = (on: boolean) => `inline-flex h-10 shrink-0 items-center rounded-full px-4 text-[15px] font-semibold transition-colors ${on ? "bg-ab-text text-ab-bg! hover:text-ab-bg!" : "bg-ab-surf2 text-ab-text! hover:bg-ab-line"}`;

/** The sections, as a row of buttons (onPick) or links (hrefOf). Only sections that have stories. */
export function SectionChips({ have, active, onPick, hrefOf }: { have: Set<string>; active: SectionSlug | null; onPick?: (s: SectionSlug | null) => void; hrefOf?: (s: SectionSlug | null) => string }) {
  const list: (SectionSlug | null)[] = [null, ...SECTION_SLUGS.filter((s) => have.has(s) || s === active)];
  return (
    <nav aria-label="News sections" className="ab-noscroll flex gap-2 overflow-x-auto px-4 py-3 md:flex-wrap md:px-5">
      {list.map((s) => { const label = s ? SECTION[s] : "Top stories", on = s === active;
        return hrefOf ? <Link key={label} href={hrefOf(s)} aria-current={on ? "page" : undefined} className={chip(on)}>{label}</Link>
          : <button key={label} type="button" aria-pressed={on} onClick={() => onPick?.(s)} className={chip(on)}>{label}</button>; })}
    </nav>
  );
}

const h2 = "text-[20px] font-extrabold leading-6 tracking-[-0.01em] text-ab-text";

export function NewsFront({ stories, section, when, more, limit = 60, afterTop }: {
  stories: NewsStory[]; section: SectionSlug | null; when: When; /** The "See all" control of a section block. */ more: (s: SectionSlug) => ReactNode; limit?: number; afterTop?: ReactNode;
}) {
  if (section) {
    const [lead, ...rest] = stories.filter((s) => s.topic === section);
    if (!lead) return <p className="px-5 py-10 text-[16px] text-ab-muted">The first {SECTION[section]} stories are on their way. Check back soon.</p>;
    return <><NewsLead s={lead} when={when} /><div className="mt-4 divide-y divide-ab-line border-t border-ab-line">{rest.slice(0, limit).map((s) => <NewsItem key={s.id} s={s} when={when} showSection={false} />)}</div></>;
  }
  const top = mixed(stories, 6), [lead, ...also] = top;
  if (!lead) return <p className="px-5 py-10 text-[16px] text-ab-muted">Today&apos;s stories are being written. Check back shortly.</p>;
  const used = new Set(top.map((s) => s.id));
  return (
    <>
      <NewsLead s={lead} when={when} />
      <div className="mt-4 divide-y divide-ab-line border-t border-ab-line">{also.map((s) => <NewsItem key={s.id} s={s} when={when} />)}</div>
      {afterTop}
      {SECTION_SLUGS.map((slug) => {
        const list = stories.filter((s) => s.topic === slug && !used.has(s.id)).slice(0, 3);
        return list.length ? (
          <section key={slug} aria-labelledby={`news-${slug}`} className="border-t-8 border-ab-surf2 pb-1">
            <div className="flex items-baseline justify-between px-4 pb-1 pt-4 md:px-5"><h2 id={`news-${slug}`} className={h2}>{SECTION[slug]}</h2>{more(slug)}</div>
            <div className="divide-y divide-ab-line">{list.map((s) => <NewsItem key={s.id} s={s} when={when} showSection={false} />)}</div>
          </section>
        ) : null;
      })}
    </>
  );
}
