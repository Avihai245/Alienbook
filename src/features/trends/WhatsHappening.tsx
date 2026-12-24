"use client";
// "What's happening", the classic way: news rows (section · time, headline, a tile on the right) and trend rows
// (rank · group · Trending, topic, how many stories this week). Counts are the newsroom's real stories; a topic is
// marked Trending only when it has more stories this week than last.
import Link from "next/link";
import { useEffect, useState } from "react";
import { FileSearch, Hash, Landmark, Telescope, TrendingUp } from "lucide-react";
import { getTrending } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import { SECTION } from "@/features/wire/sections";
import { storiesLabel, type Story, type Trend } from "./trends";
import { useHappening } from "./useHappening";

const ICON = { disclosure: FileSearch, space: Telescope, frontier: Landmark } as const;
// A small "plate": a lime horizon glow over a faint grid, the same language as the sign-in screen.
const TILE_BG = "radial-gradient(120% 80% at 50% 125%, rgba(211,248,43,0.32), transparent 62%), linear-gradient(rgba(211,248,43,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(211,248,43,0.07) 1px, transparent 1px)";
const row = "flex w-full gap-3 px-4 py-3 transition-colors hover:bg-ab-text/[0.03]";
const meta = "block truncate text-[13px] leading-4 text-ab-muted";

export function StoryTile({ topic, size = 68 }: { topic: string; size?: number }) {
  const I = ICON[topic as keyof typeof ICON] ?? FileSearch;
  return (
    <span aria-hidden style={{ width: size, height: size, backgroundImage: TILE_BG, backgroundSize: "100% 100%, 12px 12px, 12px 12px" }}
      className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-ab-line bg-ab-surf">
      <I className="h-6 w-6 text-ab-ink" strokeWidth={1.75} />
    </span>
  );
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
        <span className={meta}>{rank ? `${rank} · ` : ""}{t.topic.group}{t.rising ? " · Trending" : ""}</span>
        <span className="mt-0.5 block truncate text-[15px] font-bold leading-5 text-ab-text">{t.topic.title}</span>
        <span className={`${meta} mt-0.5`}>{storiesLabel(t.week)}</span>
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
          {h.trends.slice(0, 4).map((t, i) => <TrendRow key={t.topic.slug} t={t} rank={i + 1} />)}
          {tags.slice(0, h.trends.length >= 4 ? 1 : 3).map((t) => <HashtagRow key={t.tag} {...t} />)}
        </>
      )}
      <Link href="/explore?tab=trending" className="block px-4 py-3 text-[15px] text-ab-ink transition-colors hover:bg-ab-text/[0.03]">Show more</Link>
    </section>
  );
}

/** Explore → Trending: every topic with stories this week, ranked, then hashtags from posts. */
export function TrendingList() {
  const h = useHappening();
  const tags = useHashtags();
  if (!h) return <Skeleton rows={8} />;
  return (
    <div>
      <p className="border-b border-ab-line px-4 py-3 text-[13px] leading-5 text-ab-muted">Topics our newsroom wrote about most in the last 7 days. Trending means more stories than the week before. <Link href="/atlas/topics" className="font-semibold text-ab-text hover:underline">All topics</Link></p>
      {h.trends.length ? h.trends.map((t, i) => <TrendRow key={t.topic.slug} t={t} rank={i + 1} />) : <p className="px-4 py-8 text-[15px] text-ab-muted">The newsroom is still writing this week&apos;s stories.</p>}
      {tags.length ? <>
        <p className="border-t border-ab-line px-4 pb-1 pt-4 text-[20px] font-extrabold text-ab-text">In posts</p>
        {tags.map((t) => <HashtagRow key={t.tag} {...t} />)}
      </> : null}
    </div>
  );
}

/** Explore → News: the last two weeks of the Wire as rows, filterable by section. */
export function NewsList() {
  const h = useHappening();
  const [sec, setSec] = useState<"all" | "disclosure" | "space" | "frontier">("all");
  const list = (h?.stories ?? []).filter((s) => sec === "all" || s.topic === sec);
  return (
    <div>
      <div className="ab-noscroll flex gap-2 overflow-x-auto border-b border-ab-line px-4 py-2.5" role="group" aria-label="Section">
        {(["all", "disclosure", "space", "frontier"] as const).map((k) => (
          <button key={k} onClick={() => setSec(k)} aria-pressed={sec === k} className={`h-8 shrink-0 rounded-full px-4 text-[14px] font-bold transition-colors ${sec === k ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]"}`}>{k === "all" ? "All" : SECTION[k]}</button>
        ))}
      </div>
      {!h ? <Skeleton rows={8} /> : list.slice(0, 60).map((s) => <NewsRow key={s.id} s={s} summary />)}
      <Link href="/wire" className="block border-t border-ab-line px-4 py-4 text-[15px] font-semibold text-ab-ink hover:bg-ab-text/[0.03]">Every Wire story</Link>
    </div>
  );
}
