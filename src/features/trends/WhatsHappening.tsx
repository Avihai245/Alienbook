"use client";
// "What's happening", the classic way: news rows (section · time, headline, a tile on the right) and trend rows
// (rank · group · Trending, topic, how many stories this week). Counts are the newsroom's real stories; a topic is
// marked Trending only when it has more stories this week than last.
import Link from "next/link";
import { useEffect, useState } from "react";
import { FileSearch, Hash, Landmark, Telescope, TrendingUp } from "lucide-react";
import { PlateTile } from "@/components/ui/PlateTile";
import { getTrending } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import { SECTION } from "@/features/wire/sections";
import { trendCount, type Story, type Trend } from "./trends";
import { useHappening } from "./useHappening";

const ICON = { disclosure: FileSearch, space: Telescope, frontier: Landmark } as const;
const row = "flex w-full gap-3 px-4 py-3 transition-colors hover:bg-ab-text/[0.03]";
const meta = "block truncate text-[13px] leading-4 text-ab-muted";

export function StoryTile({ topic, size = 68 }: { topic: string; size?: number }) {
  return <PlateTile icon={ICON[topic as keyof typeof ICON] ?? FileSearch} size={size} />;
}


export function NewsRow({ s, summary, now }: { s: Story; summary?: boolean; now?: number }) {
  return (
    <Link href={`/wire/${s.id}`} className={row}>
      <span className="min-w-0 flex-1">
        <span className={meta}>{SECTION[s.topic] ?? "The Wire"} · {formatRelative(s.at, now)}</span>
        <span className="mt-0.5 line-clamp-2 block text-[15px] font-bold leading-5 text-ab-text">{s.title}</span>
        {summary && s.summary ? <span className="mt-0.5 line-clamp-2 block text-[14px] leading-5 text-ab-muted">{s.summary}</span> : null}
      </span>
      <StoryTile topic={s.topic} size={summary ? 76 : 68} />
    </Link>
  );
}

export function TrendRow({ t, rank }: { t: Trend; rank?: number }) {
  return (
    <Link href={t.href} className={row}>
      <span className="min-w-0 flex-1">
        <span className={meta}>{rank ? `${rank} · ` : ""}{SECTION[t.topic] ?? "News"}{t.rising ? " · Trending" : ""}</span>
        <span className="mt-0.5 block truncate text-[15px] font-bold leading-5 text-ab-text">{t.name}</span>
        <span className={`${meta} mt-0.5`}>{trendCount(t)}</span>
      </span>
      {t.rising ? <TrendingUp className="mt-1 h-4 w-4 shrink-0 text-ab-ink" aria-label="More stories than last week" /> : null}
    </Link>
  );
}

function useHashtags() {
  const [tags, setTags] = useState<{ tag: string; count: number }[]>([]);
  useEffect(() => { getTrending(72).then((t) => setTags(t.hashtags.slice(0, 5))).catch(() => undefined); }, []);
  return tags;
}

function HashtagRow({ tag, count }: { tag: string; count: number }) {
  return (
    <Link href={`/explore?q=${encodeURIComponent("#" + tag)}`} className={row}>
      <Hash className="mt-0.5 h-4 w-4 shrink-0 text-ab-ink" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold leading-5 text-ab-text">#{tag}</span>
        <span className={`${meta} mt-0.5`}>{count.toLocaleString("en-US")} {count === 1 ? "post" : "posts"} · last 3 days</span>
      </span>
    </Link>
  );
}

const Skeleton = ({ rows = 4 }: { rows?: number }) => (
  <div aria-hidden>{Array.from({ length: rows }).map((_, i) => <div key={i} className="px-4 py-3"><div className="ab-skeleton h-3 w-1/3 rounded" /><div className="ab-skeleton mt-2 h-4 w-4/5 rounded" /></div>)}</div>
);

/** The right rail's box: two news rows, then the topics the newsroom covered most this week. */
export function WhatsHappening() {
  const h = useHappening();
  const tags = useHashtags();
  if (h && !h.top.length && !h.trends.length && !tags.length) return null;
  return (
    <section aria-labelledby="happening-h" className="overflow-hidden rounded-2xl border border-ab-line">
      <h2 id="happening-h" className="px-4 pb-1 pt-3 text-[20px] font-extrabold leading-6 tracking-[-0.01em] text-ab-text">What&apos;s happening</h2>
      {!h ? <Skeleton /> : (
        <>
          {h.top.slice(0, 2).map((s) => <NewsRow key={s.id} s={s} />)}
          {h.trends.slice(0, 5).map((t, i) => <TrendRow key={t.name} t={t} rank={i + 1} />)}
          {tags.slice(0, h.trends.length >= 5 ? 1 : 3).map((t) => <HashtagRow key={t.tag} {...t} />)}
        </>
      )}
      <Link href="/explore?tab=trending" className="block px-4 py-3 text-[15px] text-ab-ink transition-colors hover:bg-ab-text/[0.03]">Show more</Link>
    </section>
  );
}

/** Explore → Trending: every name in two or more stories this week, ranked, then hashtags from posts. */
export function TrendingList({ topic }: { topic?: string }) {
  const h = useHappening();
  const tags = useHashtags();
  if (!h) return <Skeleton rows={8} />;
  const list = topic ? h.trends.filter((t) => t.topic === topic) : h.trends;
  return (
    <div>
      {list.length ? list.slice(0, topic ? 5 : 30).map((t, i) => <TrendRow key={t.name} t={t} rank={i + 1} />) : <p className="px-4 py-8 text-[15px] text-ab-muted">Nothing is trending here yet this week.</p>}
      {!topic && tags.length ? <>
        <p className="border-t border-ab-line px-4 pb-1 pt-4 text-[20px] font-extrabold text-ab-text">In posts</p>
        {tags.map((t) => <HashtagRow key={t.tag} {...t} />)}
      </> : null}
      {!topic ? <p className="border-t border-ab-line px-4 py-3 text-[13px] leading-5 text-ab-muted">Trends are the names in the most stories this week, counted from our newsroom and from posts. Trending means more than last week.</p> : null}
    </div>
  );
}

/** One section (UFO & UAP, Space, Archaeology): what is trending in it, then its stories of the last two weeks. */
export function SectionTab({ topic }: { topic: "disclosure" | "space" | "frontier" }) {
  const h = useHappening();
  const list = (h?.stories ?? []).filter((s) => s.topic === topic);
  const trends = (h?.trends ?? []).filter((t) => t.topic === topic).slice(0, 4);
  return (
    <div>
      {topic === "disclosure" ? (
        <Link href="/atlas/tracker" className="flex items-center gap-3 border-b border-ab-line px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
          <PlateTile icon={Landmark} size={44} />
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold leading-5 text-ab-text">Disclosure Tracker</span><span className="block text-[13px] leading-4 text-ab-muted">Every government UFO program, worldwide, with its source</span></span>
        </Link>
      ) : null}
      {trends.length ? (
        <section aria-label={`Trending in ${SECTION[topic]}`} className="border-b border-ab-line">
          <h2 className="px-4 pb-1 pt-3 text-[20px] font-extrabold text-ab-text">Trending in {SECTION[topic]}</h2>
          {trends.map((t, i) => <TrendRow key={t.name} t={t} rank={i + 1} />)}
        </section>
      ) : null}
      {!h ? <Skeleton rows={8} /> : list.slice(0, 40).map((s) => <NewsRow key={s.id} s={s} summary />)}
      <Link href={`/wire/s/${topic}`} className="block border-t border-ab-line px-4 py-4 text-[15px] font-semibold text-ab-ink hover:bg-ab-text/[0.03]">Every {SECTION[topic]} story</Link>
    </div>
  );
}
