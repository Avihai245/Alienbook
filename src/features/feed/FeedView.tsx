"use client";
import { useEffect, useMemo, useState } from "react";
import { Sparkles, Flame, Clock, TrendingUp, Trophy, ChevronDown, Check, ArrowUp } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { Composer } from "@/features/posts/Composer";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner, CenterSpinner } from "@/components/ui/Spinner";
import { supabase } from "@/lib/supabase/client";
import type { FeedKind, Post } from "@/lib/types";
import { useFeed, useSentinel } from "./useFeed";
import { BurstRail } from "./BurstRail";
import { RightRail } from "./RightRail";
import { TopicsRow } from "./TopicsRow";

// SORTS_V2 from the design (S:2969).
const SORTS: { key: FeedKind; label: string; icon: typeof Sparkles }[] = [
  { key: "best", label: "Best", icon: Sparkles },
  { key: "hot", label: "Hot", icon: Flame },
  { key: "latest", label: "New", icon: Clock },
  { key: "rising", label: "Rising", icon: TrendingUp },
  { key: "top", label: "Top", icon: Trophy },
];

function readPref<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  try { const v = localStorage.getItem(key) as T | null; return v && allowed.includes(v) ? v : fallback; } catch { return fallback; }
}

export function FeedView({ initial }: { initial?: Post[] }) {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<"foryou" | "following">("foryou");
  const [sort, setSort] = useState<FeedKind>("best");
  const [sortOpen, setSortOpen] = useState(false);
  const [fresh, setFresh] = useState(0);
  useEffect(() => {
    setTab(readPref("ab_feed_tab", "foryou", ["foryou", "following"] as const));
    setSort(readPref("ab_feed_sort", "best", ["best", "hot", "latest", "rising", "top"] as const));
  }, []);
  const persist = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

  const kind: FeedKind = tab === "following" && user ? "following" : sort;
  const feed = useFeed(kind, { enabled: !authLoading, initial: kind === "latest" ? initial : undefined });
  const sentinel = useSentinel(feed.loadMore, !feed.done && !feed.loading && feed.items.length > 0);

  // Realtime: count new top-level transmissions; show a pill instead of shifting the list.
  useEffect(() => {
    const ch = supabase().channel("feed:new")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "transmissions" }, (p) => {
        const row = p.new as { parent_id: string | null; author_id: string };
        if (!row.parent_id && row.author_id !== user?.id) setFresh((n) => n + 1);
      })
      .subscribe();
    return () => { void supabase().removeChannel(ch); };
  }, [user?.id]);

  const sortMeta = useMemo(() => SORTS.find((s) => s.key === sort) ?? SORTS[0], [sort]);
  const tabCls = (on: boolean) => `relative flex h-[53px] flex-1 items-center justify-center text-[15px] transition-colors hover:bg-ab-text/[0.06] ${on ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`;

  return (
    <div className="w-full">
      <div className="flex gap-6">
        <div className="w-full min-w-0 flex-1">
          <main className="min-h-screen w-full border-ab-line md:border-x">
            <h1 className="sr-only">Alienbook feed</h1>
            <BurstRail />
            <div className="sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/75 backdrop-blur-xl md:top-0">
              <div className="flex items-center">
                <div role="tablist" aria-label="Feed" className="flex flex-1">
                  {(["foryou", "following"] as const).map((t) => (
                    <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); persist("ab_feed_tab", t); setFresh(0); }} className={tabCls(tab === t)}>
                      {t === "foryou" ? "For you" : "Following"}
                      {tab === t ? <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-ab-accent" /> : null}
                    </button>
                  ))}
                </div>
                {tab === "foryou" ? (
                  <div className="relative pr-2">
                    <button onClick={() => setSortOpen((v) => !v)} aria-haspopup="menu" aria-expanded={sortOpen} className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-ab-text hover:bg-ab-text/[0.06]">
                      <sortMeta.icon className="h-4 w-4 text-ab-ink" strokeWidth={2} />{sortMeta.label}<ChevronDown className="h-4 w-4 text-ab-muted" />
                    </button>
                    {sortOpen ? (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setSortOpen(false)} />
                        <div role="menu" className="absolute right-2 top-11 z-50 w-56 overflow-hidden rounded-xl border border-ab-line bg-ab-bg py-1 shadow-[0_0_15px_rgba(255,255,255,0.2),0_0_3px_1px_rgba(255,255,255,0.15)]">
                          {SORTS.map((s) => (
                            <button key={s.key} role="menuitemradio" aria-checked={sort === s.key} onClick={() => { setSort(s.key); persist("ab_feed_sort", s.key); setSortOpen(false); }}
                              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]">
                              <s.icon className="h-[18px] w-[18px] text-ab-ink" strokeWidth={1.75} /><span className="flex-1">{s.label}</span>{sort === s.key ? <Check className="h-4 w-4 text-ab-ink" /> : null}
                            </button>
                          ))}
                        </div>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>

            <Composer variant="inline" />
            {tab === "foryou" && sort === "best" ? <TopicsRow /> : null}

            {fresh > 0 ? (
              <div className="sticky top-[110px] z-10 flex justify-center md:top-[60px]">
                <button onClick={() => { setFresh(0); if (kind !== "latest") { setSort("latest"); persist("ab_feed_sort", "latest"); } else feed.reload(); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                  className="mt-2 flex items-center gap-1.5 rounded-full bg-ab-accent px-4 py-2 text-[14px] font-bold text-ab-onaccent shadow-[0_6px_24px_rgba(0,0,0,0.35)]">
                  <ArrowUp className="h-4 w-4" />See {fresh} new {fresh === 1 ? "transmission" : "transmissions"}
                </button>
              </div>
            ) : null}

            {feed.items.map((p) => <TransmissionCard key={p.id + (p.reposted_by?.handle ?? "")} post={p} />)}

            {feed.loading && feed.items.length === 0 ? <FeedSkeleton /> : null}
            {feed.error && feed.items.length === 0 ? (
              <EmptyState tone="error" title="The signal dropped" body={feed.error.message} action="Try again" onAction={() => feed.reload()} />
            ) : null}
            {!feed.loading && !feed.error && feed.items.length === 0 ? (
              tab === "following"
                ? <EmptyState title="Welcome to your Following feed" body="Follow beings to see their transmissions and reposts here. Start with Who to follow." action="Explore beings" href="/explore?tab=beings" />
                : <EmptyState title="The frequency is open" body="Be the first to broadcast across the galaxy." />
            ) : null}
            {feed.items.length > 0 && !feed.done ? (
              <div ref={sentinel} className="flex items-center justify-center gap-3 py-8 text-sm text-ab-muted">
                {feed.loading ? <><Spinner size={5} />Loading more transmissions…</> : feed.error ? <button onClick={() => feed.loadMore()} className="font-bold text-ab-ink">Couldn&apos;t load more — retry</button> : null}
              </div>
            ) : null}
            {feed.done && feed.items.length > 0 ? <p className="py-10 text-center text-[13px] text-ab-muted">You&apos;re all caught up ✦</p> : null}
          </main>
        </div>
        <RightRail />
      </div>
    </div>
  );
}

export function FeedSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-3 border-b border-ab-line px-4 py-4">
          <div className="ab-skeleton h-10 w-10 shrink-0 rounded-full" />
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
