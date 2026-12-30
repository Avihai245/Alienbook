"use client";
import { TodayCard } from "@/features/learn/TodayCard";
import { KnowledgeCard, useFeedKnowledge } from "@/features/learn/FeedKnowledge";
import { CipherCard } from "@/features/readings/ScriptsHome";
import { ReadingCard } from "@/features/readings/parts";
import { feedReadings } from "@/features/readings/readings";
import { useKnowledge } from "@/features/learn/knowledge";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { Composer } from "@/features/posts/Composer";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner, CenterSpinner } from "@/components/ui/Spinner";
import type { FeedKind, Post } from "@/lib/types";
import { useFeed, useSentinel } from "./useFeed";
import { BurstRail } from "./BurstRail";
import { JustPosted, useJustPosted } from "./JustPosted";
import { FirstSteps } from "@/features/prompts/FirstSteps";
import { BeingsCarousel, useBeingSuggestions } from "./BeingsCarousel";
import { onNewPublicPost } from "./publicFeed";
import { GuestWelcome } from "./GuestWelcome";
import { SponsoredCard } from "@/features/business/SponsoredCard";
import { getFeedAds, type FeedAd } from "@/features/business/api";
import { getListFeed, myLists, onListsChanged, type ListSummary } from "@/features/social/api";
import { InterestPicker, useAskInterests } from "@/features/interests/InterestPicker";
import { useInterestScores } from "@/features/interests/store";
import { orderByInterest } from "@/features/interests/topics";
import { PagedPosts } from "@/features/social/PagedPosts";

// Sponsored cards sit between organic posts: before the 4th card, then every 12, at most 3 per feed session.
// They come from their own RPC (never from get_feed) and are empty unless features.ads is on.
const AD_FIRST = 3, AD_EVERY = 12, AD_MAX = 3;

function readPref<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  try { const v = localStorage.getItem(key) as T | null; return v && allowed.includes(v) ? v : fallback; } catch { return fallback; }
}

export function FeedView({ initial }: { initial?: Post[] }) {
  const { user, loading: authLoading } = useAuth();
  const [picked, setTab] = useState<string>("foryou");           // "foryou", "following" or the id of a list shown on Home
  const [lists, setLists] = useState<ListSummary[]>([]);
  const list = lists.find((l) => l.id === picked);
  const tab = list || picked === "following" ? picked : "foryou";   // a list that was removed falls back to For you
  const [sort, setSort] = useState<FeedKind>("best");
  const [fresh, setFresh] = useState(0);
  useEffect(() => {
    setTab(readPref("ab_feed_tab", "foryou", ["foryou", "following"] as const));
    try { localStorage.removeItem("ab_feed_sort"); } catch { /* private mode */ }   // an old build pinned people to Latest for good
  }, []);
  useEffect(() => {
    if (!user) { setLists([]); return; }
    let on = true;
    const load = () => { myLists().then((l) => on && setLists(l.filter((x) => x.pinned))).catch(() => undefined); };
    load();
    const off = onListsChanged(load);
    return () => { on = false; off(); };
  }, [user?.id]);  // eslint-disable-line react-hooks/exhaustive-deps
  const persist = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

  const kind: FeedKind = tab === "following" && user ? "following" : sort;
  // The server sends the first page of For you, so Home is never empty while the app starts.
  const feed = useFeed(kind, { enabled: !authLoading, initial: kind === "best" ? initial : undefined });
  // Knowledge cards join For you every 6 posts (things you have not read yet).
  const knowledge = useFeedKnowledge(useKnowledge());
  // One knowledge card every 10 posts on For you, never above the fold.
  // A document from the Reading Room before the 2nd post, then every 10: the first differs from day to day.
  const scores = useInterestScores();
  const [today] = useState(() => Math.floor(Date.now() / 86_400_000));
  const readings = useMemo(() => orderByInterest(feedReadings(today), (r) => `${r.title} ${r.lede}`, scores), [today, scores]);
  const { ask, close: closeAsk } = useAskInterests();
  const readAt = (i: number) => (tab === "foryou" && i % 10 === 1 ? readings[Math.floor(i / 10)] : undefined);
  const kAt = (i: number) => (tab === "foryou" && i > 0 && i % 10 === 7 ? knowledge[Math.floor(i / 10) % Math.max(1, knowledge.length)] : undefined);
  // My newest post stays at the top of the page until I leave, so it is left out of the list below.
  const mine = useJustPosted();
  const items = mine.post ? feed.items.filter((p) => p.id !== mine.post?.id) : feed.items;
  const sentinel = useSentinel(feed.loadMore, !feed.done && !feed.loading && feed.items.length > 0);

  // Realtime: the database broadcasts each new top-level public post on "feed:public" ({ id, author_id }).
  // Count them (once each, never our own) and show a pill instead of shifting the list.
  const freshIds = useRef(new Set<string>());
  const resetFresh = () => { freshIds.current.clear(); setFresh(0); };
  useEffect(() => onNewPublicPost(({ id, author_id }) => {
    // The Following tab only shows followed beings, so a count of every new public post would mislead there.
    if (tab !== "foryou" || author_id === user?.id || freshIds.current.has(id)) return;
    freshIds.current.add(id);
    setFresh(freshIds.current.size);
  }), [user?.id, tab]);
  const showFresh = () => {
    resetFresh();
    if (sort !== "latest") { setSort("latest"); } else feed.reload();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // "Beings tuned to your frequency" sits before the 5th card on For you (design: sugBefore at i === 4).
  const beings = useBeingSuggestions();
  const sugAt = tab === "foryou" && beings.length > 0 ? (items.length > 4 ? 4 : feed.done && !feed.loading && items.length > 0 ? items.length : -1) : -1;

  const [ads, setAds] = useState<FeedAd[]>([]);
  useEffect(() => {
    if (!user) { setAds([]); return; }
    let on = true;
    getFeedAds(AD_MAX).then((a) => { if (on) setAds(Array.isArray(a) ? a.slice(0, AD_MAX) : []); }).catch(() => undefined);
    return () => { on = false; };
  }, [user?.id]);  // eslint-disable-line react-hooks/exhaustive-deps
  const adAt = (i: number) => (i >= AD_FIRST && (i - AD_FIRST) % AD_EVERY === 0 ? ads[(i - AD_FIRST) / AD_EVERY] ?? null : null);

  const tabCls = (on: boolean) => `relative flex h-[53px] flex-1 items-center justify-center text-[15px] transition-colors hover:bg-ab-text/[0.06] ${on ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`;

  return (
    <div className="w-full">
          <main className="relative z-[1] ab-page min-h-screen w-full border-ab-line pb-6 md:border-x">
            <h1 className="sr-only">Alienbook: your home feed</h1>
            {!user ? <GuestWelcome /> : null}
            <div className="sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/75 backdrop-blur-xl md:top-0">
              <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="hidden h-[53px] w-full items-center px-4 text-left text-[20px] font-extrabold tracking-[-0.01em] text-ab-text md:flex" aria-label="Home, back to top">Home</button>
              <div className="flex items-center">
                <div role="tablist" aria-label="Feed" className="ab-noscroll flex min-w-0 flex-1 overflow-x-auto">
                  {["foryou", "following", ...lists.map((l) => l.id)].map((t) => (
                    <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setSort("best"); if (t === "foryou" || t === "following") persist("ab_feed_tab", t); resetFresh(); }} className={`${tabCls(tab === t)} shrink-0 whitespace-nowrap px-4`}>
                      <span dir="auto" className="max-w-[160px] truncate">{t === "foryou" ? "For you" : t === "following" ? "Following" : lists.find((l) => l.id === t)?.name}</span>
                      {tab === t ? <span className="ab-in absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-ab-accent" /> : null}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <Composer variant="inline" />
            {mine.post ? <JustPosted key={mine.post.id} post={mine.post} onClose={mine.clear} /> : null}
            <BurstRail />
            {user && tab === "foryou" ? <FirstSteps /> : null}

            {fresh > 0 ? (
              <div className="sticky top-[110px] z-10 flex justify-center md:top-[113px]">
                <button onClick={showFresh}
                  className="mt-2 flex items-center gap-1.5 rounded-full bg-ab-accent px-4 py-2 text-[14px] font-bold text-ab-onaccent shadow-[0_6px_24px_rgba(0,0,0,0.35)]">
                  <ArrowUp className="h-4 w-4" />See {fresh} new {fresh === 1 ? "post" : "posts"}
                </button>
              </div>
            ) : null}

            {list ? <PagedPosts id={`list:${list.id}`} load={(c) => getListFeed(list.id, c)} empty={{ title: "No posts yet", body: "When people on this list post, it shows up here." }} /> : <>
            {items.map((p, i) => (
              <Fragment key={p.id + (p.reposted_by?.handle ?? "")}>
                {i === sugAt ? <BeingsCarousel beings={beings} /> : null}
                {adAt(i) ? <SponsoredCard key={adAt(i)!.ad_id} ad={adAt(i)!} /> : null}
                {tab === "foryou" && !authLoading && i === (user ? 2 : 3) ? <TodayCard /> : null}
                {ask && tab === "foryou" && i === 1 ? <InterestPicker onClose={closeAsk} onDone={() => { feed.reload(); window.scrollTo({ top: 0, behavior: "smooth" }); }} /> : null}
                {readAt(i) && !(ask && i === 1) ? <ReadingCard r={readAt(i)!} /> : null}
                {tab === "foryou" && i === 6 ? <div className="ab-card"><CipherCard /></div> : null}
                {kAt(i) ? <KnowledgeCard k={kAt(i)!} /> : null}
                <TransmissionCard post={p} />
              </Fragment>
            ))}
            {user && tab === "foryou" && feed.done && !feed.loading && items.length < 3 ? <TodayCard /> : null}
            {sugAt >= 0 && sugAt === items.length ? <BeingsCarousel beings={beings} /> : null}

            {feed.loading && feed.items.length === 0 ? <FeedSkeleton /> : null}
            {feed.error && feed.items.length === 0 ? (
              <EmptyState tone="error" title="The signal dropped" body={feed.error.message} action="Try again" onAction={() => feed.reload()} />
            ) : null}
            {!feed.loading && !feed.error && feed.items.length === 0 ? (
              tab === "following"
                ? <EmptyState title="Welcome to your Following feed" body="Follow people to see their posts and reposts here. Start with Who to follow." action="Find people" href="/explore?tab=beings" />
                : <EmptyState title="Nothing here yet" body="Be the first to post." />
            ) : null}
            {feed.items.length > 0 && !feed.done ? (
              <div ref={sentinel} className="flex items-center justify-center gap-3 py-8 text-sm text-ab-muted">
                {feed.loading ? <><Spinner size={5} />Loading more posts…</> : feed.error ? <button onClick={() => feed.loadMore()} className="font-bold text-ab-ink">Couldn&apos;t load more — retry</button> : null}
              </div>
            ) : null}
            {feed.done && feed.items.length > 0 ? <p className="py-10 text-center text-[13px] text-ab-muted">You&apos;re all caught up</p> : null}
            </>}
          </main>
    </div>
  );
}

export function FeedSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="ab-post flex gap-3 !pb-5">
          <div className="ab-skeleton h-12 w-12 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="ab-skeleton h-3.5 w-1/3 rounded" />
            <div className="ab-skeleton h-3.5 w-full rounded" />
            <div className="ab-skeleton h-3.5 w-4/5 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export { CenterSpinner };
