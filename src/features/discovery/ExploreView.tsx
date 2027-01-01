"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { X, Hash, Radio } from "lucide-react";
import { CommunityBadge } from "@/features/communities/art";
import { useAuth } from "@/features/auth/AuthProvider";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { useFeed, useSentinel } from "@/features/feed/useFeed";
import { FeedSkeleton } from "@/features/feed/FeedView";
import { GuestWelcome } from "@/features/feed/GuestWelcome";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { DB_SPECIES, TRIBES } from "@/features/species/tribes";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import { search, suggestBeings } from "@/lib/api";
import { toAppError, type AppError } from "@/lib/errors";
import { hashtagOf } from "@/lib/text";
import type { FeedKind, Post, Profile } from "@/lib/types";
import { discoverBeings, getTribeFeed, listCommunities, type CommunityCard } from "./api";
import { SearchBox } from "./SearchBox";
import { KnowledgePreview, KnowledgeResults } from "./KnowledgeResults";
import { BeingRow, RowsSkeleton, TabBar, useFollowStates } from "./ui";
import { PhotoGrid, VideoGrid, hasPhoto, hasVideo } from "./MediaGrid";
import { ExploreForYou } from "./ExploreForYou";
import { TrendingList } from "@/features/trends/WhatsHappening";
import { NewsTab } from "@/features/wire/NewsTab";
import { isSection, type SectionSlug } from "@/features/wire/sections";
import { usePaged } from "./usePaged";
import { FREQUENCIES, frequencyLabel } from "./constants";
import { hasOperators, parseSearch } from "@/features/social/searchQuery";
import { searchPosts } from "@/features/social/api";
import { AdvancedSearch } from "./AdvancedSearch";

type Tab = "top" | "articles" | "latest" | "beings" | "media" | "communities" | "trending" | "news";
// Searching: the result tabs.
const ALL_TABS: { key: Tab; label: string }[] = [
  { key: "top", label: "Top" }, { key: "articles", label: "Articles" }, { key: "latest", label: "Latest" }, { key: "beings", label: "People" },
  { key: "media", label: "Media" }, { key: "communities", label: "Communities" },
];
// Browsing (no search): the classic Explore tabs. Older links (?tab=latest, ?tab=communities…) still open their list.
const BROWSE_TABS: { key: Tab; label: string }[] = [
  { key: "top", label: "For you" }, { key: "news", label: "News" }, { key: "trending", label: "Trending" }, { key: "beings", label: "People" }, { key: "communities", label: "Communities" },
];
const TAB_ALIASES: Record<string, Tab> = { people: "beings", photos: "media", videos: "media", foryou: "top", wire: "news", record: "top", atlas: "top" };
// Each news section used to be a tab of its own; those links open News at that section.
const OLD_SECTION: Record<string, SectionSlug> = { tech: "tech", space: "space", sky: "space", uap: "disclosure", ufo: "disclosure", disclosure: "disclosure", archaeology: "frontier", frontier: "frontier" };
const KNOWN = new Set<string>([...ALL_TABS, ...BROWSE_TABS].map((t) => t.key));

function readTab(v: string | null): Tab { const t = (v ?? "top").toLowerCase(); return (KNOWN.has(t) ? t : OLD_SECTION[t] ? "news" : TAB_ALIASES[t] ?? "top") as Tab; }

/** search() results for one (q, kind), cached per key for this screen. */
function useSearchResult(q: string, kind: "all" | "beings" | "posts" | "communities", limit: number, enabled: boolean) {
  const [state, setState] = useState<{ key: string; data: Awaited<ReturnType<typeof search>> | null; error: AppError | null }>({ key: "", data: null, error: null });
  const key = `${kind}:${limit}:${q}`;
  useEffect(() => {
    if (!enabled || !q) return;
    let on = true;
    setState({ key, data: null, error: null });
    search(q, kind, limit).then((d) => on && setState({ key, data: d, error: null })).catch((e) => on && setState({ key, data: null, error: toAppError(e) }));
    return () => { on = false; };
  }, [key, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = state.key === key;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, loading: enabled && !!q && (!fresh || (!state.data && !state.error)) };
}

export function ExploreView() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const q = (params.get("q") ?? "").trim().slice(0, 100);
  const freqParam = params.get("frequency");
  const frequency = FREQUENCIES.find((f) => f.toLowerCase() === (freqParam ?? "").toLowerCase()) ?? null;
  const tribeParam = (params.get("tribe") ?? "").toLowerCase() || null;
  const tribe = tribeParam && (DB_SPECIES as readonly string[]).includes(tribeParam) ? tribeParam : null;
  const media: "photos" | "videos" = params.get("media") === "videos" || params.get("tab") === "videos" ? "videos" : "photos";
  const hashtag = hashtagOf(q); // Unicode tags too (#שלום), same rule as the links in posts

  const mode: "browse" | "search" | "hashtag" | "frequency" | "tribe" | "badtribe" =
    tribeParam && !tribe ? "badtribe" : hashtag ? "hashtag" : q ? "search" : frequency ? "frequency" : tribe ? "tribe" : "browse";
  const operators = mode === "search" && hasOperators(parseSearch(q));     // from:ari since:2026-12-01 …
  const wanted = readTab(params.get("tab"));
  const tabs = useMemo(() => {
    if (operators) return ALL_TABS.filter((t) => t.key === "top" || t.key === "latest" || t.key === "media");
    if (mode === "frequency") return ALL_TABS.filter((t) => t.key === "latest" || t.key === "media");
    if (mode === "tribe") return ALL_TABS.filter((t) => t.key === "latest" || t.key === "beings" || t.key === "media");
    if (mode === "browse") {
      const extra = BROWSE_TABS.some((t) => t.key === wanted) ? null : ALL_TABS.find((t) => t.key === wanted && t.key !== "top");
      return extra ? [...BROWSE_TABS, extra] : BROWSE_TABS;
    }
    return ALL_TABS;
  }, [mode, wanted, operators]);
  const tab: Tab = tabs.some((t) => t.key === wanted) ? wanted : tabs[0].key;

  const setParams = useCallback((patch: Record<string, string | null>, push = false) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === "") next.delete(k); else next.set(k, v); }
    const url = `/explore${next.toString() ? `?${next.toString()}` : ""}`;
    if (push) router.push(url, { scroll: false }); else router.replace(url, { scroll: false });
  }, [params, router]);

  const submit = (term: string) => {
    if (!term) { setParams({ q: null, tab: null }, true); return; }
    setParams({ q: term, tab: tab === "top" || !ALL_TABS.some((t) => t.key === tab) ? null : tab, frequency: null }, true);
  };

  const showHome = mode === "browse" && tab === "top";
  const sParam = params.get("s"), section = isSection(sParam) ? sParam : OLD_SECTION[(params.get("tab") ?? "").toLowerCase()] ?? null;
  const browseOnly = mode === "browse" && (tab === "trending" || tab === "news");

  return (
    <main className="ab-page min-h-screen border-ab-line bg-ab-bg md:border-x">
      <h1 className="sr-only">Explore Alienbook</h1>
      <div className="sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/75 backdrop-blur-xl md:top-0">
        <div className="flex items-center gap-2 px-4 py-1.5"><div className="min-w-0 flex-1"><SearchBox value={q} onSubmit={submit} /></div><AdvancedSearch q={q} onSubmit={submit} /></div>
        {frequency || tribeParam ? (
          <div className="flex flex-wrap gap-2 px-4 pb-2">
            {frequency ? <FilterChip icon={<Radio className="h-3.5 w-3.5" />} label={`Frequency · ${frequencyLabel(frequency)}`} onClear={() => setParams({ frequency: null, tab: null })} /> : null}
            {tribeParam ? <FilterChip label={`Tribe · ${TRIBES.find((t) => t.key === tribeParam)?.name ?? tribeParam}`} onClear={() => setParams({ tribe: null, tab: null })} /> : null}
          </div>
        ) : null}
        <TabBar label="Explore" tabs={tabs} active={tab} onPick={(k) => setParams({ tab: k === "top" ? null : k, s: null, media: k === "media" ? media : null })} />
      </div>

      {tab === "media" ? (
        <div className="flex gap-2 border-b border-ab-line px-4 py-2.5" role="group" aria-label="Media type">
          {(["photos", "videos"] as const).map((m) => (
            <button key={m} onClick={() => setParams({ media: m === "photos" ? null : m, tab: "media" })} aria-pressed={media === m}
              className={`h-8 rounded-full px-4 text-[14px] font-bold transition-colors ${media === m ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]"}`}>{m === "photos" ? "Photos" : "Videos"}</button>
          ))}
        </div>
      ) : null}

      {mode === "badtribe" ? <EmptyState title="Unknown tribe" body="That lineage isn't one Alienbook knows. Pick one of the tribes below." action="Browse tribes" href="/explore" /> : null}
      {showHome && !user ? <GuestWelcome /> : null}
      {showHome ? <ExploreForYou /> : null}
      {mode === "browse" && tab === "trending" ? <TrendingList /> : null}
      {mode === "browse" && tab === "news" ? <NewsTab section={section} onSection={(s) => setParams({ tab: "news", s })} /> : null}
      {mode === "browse" && !showHome && !browseOnly && !authLoading ? <BrowseTab tab={tab} media={media} /> : null}
      {mode === "search" && operators && !authLoading ? <OperatorResults q={q} tab={tab} media={media} /> : null}
      {mode === "search" && !operators ? <SearchTab q={q} tab={tab} media={media} tribe={tribe} /> : null}
      {mode === "hashtag" && hashtag ? <HashtagTab tag={hashtag} q={q} tab={tab} media={media} tribe={tribe} /> : null}
      {mode === "frequency" && frequency && !authLoading ? <FeedList kind="tag" tag={frequency} media={tab === "media" ? media : null} empty={`No ${frequencyLabel(frequency)} posts yet`} /> : null}
      {mode === "tribe" && tribe ? <TribeTab tribe={tribe} tab={tab} media={media} /> : null}
    </main>
  );
}

function FilterChip({ label, onClear, icon }: { label: string; onClear: () => void; icon?: React.ReactNode }) {
  return (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ab-accent/15 pl-3 pr-1 text-[13px] font-bold text-ab-ink">
      {icon}{label}
      <button onClick={onClear} aria-label={`Remove filter ${label}`} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-ab-accent/25"><X className="h-3.5 w-3.5" strokeWidth={2.5} /></button>
    </span>
  );
}

// ── shared renderers ─────────────────────────────────────────────────
function PostList({ posts, loading, error, onRetry, empty, media, sentinel }: {
  posts: Post[]; loading: boolean; error: AppError | null; onRetry?: () => void; empty: { title: string; body?: string; action?: string; href?: string };
  media?: "photos" | "videos" | null; sentinel?: React.ReactNode;
}) {
  const shown = media === "photos" ? posts.filter(hasPhoto) : media === "videos" ? posts.filter(hasVideo) : posts;
  return (
    <>
      {media === "photos" ? <PhotoGrid posts={shown} /> : media === "videos" ? <VideoGrid posts={shown} /> : shown.map((p) => <TransmissionCard key={p.id + (p.reposted_by?.handle ?? "")} post={p} />)}
      {loading && shown.length === 0 ? (media ? <div className="flex justify-center py-12"><Spinner /></div> : <FeedSkeleton />) : null}
      {error && shown.length === 0 ? <EmptyState tone="error" title="The signal dropped" body={error.message} action={onRetry ? "Try again" : undefined} onAction={onRetry} /> : null}
      {!loading && !error && shown.length === 0 ? <EmptyState {...empty} /> : null}
      {sentinel}
    </>
  );
}

function mediaEmpty(media: "photos" | "videos") {
  return media === "videos"
    ? { title: "No videos yet", body: "Videos shared on Alienbook appear here for everyone. Post a clip from the composer.", action: "Back to the feed", href: "/feed" }
    : { title: "No photos yet", body: "Photos shared on Alienbook appear here. Share one from the composer and it shows up for everyone." };
}

/** Paginated chronological feed (latest, media, tag, hashtag) with infinite scroll. */
function FeedList({ kind, tag, media, empty }: { kind: FeedKind; tag?: string; media: "photos" | "videos" | null; empty: string }) {
  const feedKind: FeedKind = media && kind === "latest" ? "media" : kind;
  const feedTag = media && kind === "latest" ? (media === "videos" ? "video" : "photo") : tag;
  const feed = useFeed(feedKind, { tag: feedTag });
  const sentinel = useSentinel(feed.loadMore, !feed.done && !feed.loading && feed.items.length > 0);
  return (
    <PostList posts={feed.items} loading={feed.loading} error={feed.error} onRetry={feed.reload} media={media}
      empty={media ? mediaEmpty(media) : { title: empty, body: "When people post, it shows up here." }}
      sentinel={feed.items.length > 0 && !feed.done ? <div ref={sentinel} className="flex justify-center py-8">{feed.loading ? <Spinner size={5} /> : feed.error ? <button onClick={feed.loadMore} className="font-bold text-ab-ink">Couldn&apos;t load more — retry</button> : null}</div> : null} />
  );
}

function BeingList({ beings, loading, error, empty, onRetry }: { beings: Profile[]; loading: boolean; error: AppError | null; empty: { title: string; body?: string }; onRetry?: () => void }) {
  const states = useFollowStates(beings.map((b) => b.id));
  if (loading && beings.length === 0) return <RowsSkeleton />;
  if (error && beings.length === 0) return <EmptyState tone="error" title="The signal dropped" body={error.message} action={onRetry ? "Try again" : undefined} onAction={onRetry} />;
  if (beings.length === 0) return <EmptyState {...empty} />;
  return <div>{beings.map((b) => <BeingRow key={b.id} being={b} state={states[b.id]} />)}</div>;
}

export function CommunityRow({ c }: { c: Pick<CommunityCard, "slug" | "name" | "description" | "topic" | "member_count" | "accent" | "avatar_url" | "visibility"> }) {
  return (
    <Link href={`/communities/${c.slug}`} className="flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
      <CommunityBadge name={c.name} slug={c.slug} topic={c.topic} accent={c.accent} avatarUrl={c.avatar_url} size={64} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] font-bold leading-6 text-ab-text">{c.name}</span>
        <span className="block truncate text-[13px] leading-5 text-ab-muted">{c.member_count.toLocaleString()} {c.member_count === 1 ? "member" : "members"}{c.topic ? ` · ${c.topic}` : ""}{c.visibility === "restricted" ? " · Approval to join" : ""}</span>
        {c.description ? <span className="mt-0.5 line-clamp-2 block text-[15px] leading-5 text-ab-text">{c.description}</span> : null}
      </span>
    </Link>
  );
}

// ── modes ────────────────────────────────────────────────────────────
function BrowseTab({ tab, media }: { tab: Tab; media: "photos" | "videos" }) {
  const { user } = useAuth();
  const [beings, setBeings] = useState<{ list: Profile[]; error: AppError | null; loading: boolean }>({ list: [], error: null, loading: true });
  const [comms, setComms] = useState<{ list: CommunityCard[]; error: AppError | null; loading: boolean }>({ list: [], error: null, loading: true });
  useEffect(() => {
    if (tab !== "beings") return;
    let on = true;
    setBeings((b) => ({ ...b, loading: true }));
    suggestBeings(30).then((l) => on && setBeings({ list: l, error: null, loading: false })).catch((e) => on && setBeings({ list: [], error: toAppError(e), loading: false }));
    return () => { on = false; };
  }, [tab, user?.id]);
  useEffect(() => {
    if (tab !== "communities") return;
    let on = true;
    listCommunities(40).then((l) => on && setComms({ list: l, error: null, loading: false })).catch((e) => on && setComms({ list: [], error: toAppError(e), loading: false }));
    return () => { on = false; };
  }, [tab]);
  if (tab === "articles") return <KnowledgeResults q="" />;
  if (tab === "latest") return <FeedList kind="latest" media={null} empty="No posts yet" />;
  if (tab === "media") return <FeedList key={media} kind="latest" media={media} empty="" />;
  if (tab === "beings") return (
    <>
      <p className="px-4 pb-1 pt-4 text-[20px] font-extrabold text-ab-text">Who to follow</p>
      <BeingList beings={beings.list} loading={beings.loading} error={beings.error} empty={{ title: "You're following everyone we'd suggest", body: "Search for a being by name or @handle to find more." }} />
      <TribePicker />
    </>
  );
  if (tab === "communities") {
    if (comms.loading) return <RowsSkeleton />;
    if (comms.error) return <EmptyState tone="error" title="The signal dropped" body={comms.error.message} />;
    if (!comms.list.length) return <EmptyState title="No communities yet" body="Communities are groups around a lineage, a practice or a topic." action="Open Communities" href="/communities" />;
    return <div>{comms.list.map((c) => <CommunityRow key={c.id} c={c} />)}</div>;
  }
  return null;
}

export function TribePicker() {
  return (
    <section className="border-t border-ab-line px-4 py-5">
      <p className="text-[20px] font-extrabold text-ab-text">Browse by tribe</p>
      <p className="mt-0.5 text-[14px] text-ab-muted">See people and posts from one lineage.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {TRIBES.filter((t) => t.key !== "all").map((t) => (
          <Link key={t.key} href={`/explore?tribe=${t.key}`} className="inline-flex h-9 items-center gap-2 rounded-full border border-ab-line px-3.5 text-[14px] font-semibold text-ab-text transition-colors hover:border-ab-accent">
            <span className="h-2 w-2 rounded-full" style={{ background: t.color }} />{t.name}
          </Link>
        ))}
      </div>
    </section>
  );
}

function bySpecies<T extends { species?: string | null }>(list: T[], tribe: string | null) {
  return tribe ? list.filter((x) => speciesKeyFromName(x.species) === tribe && !!x.species) : list;
}

function SearchTab({ q, tab, media, tribe }: { q: string; tab: Tab; media: "photos" | "videos"; tribe: string | null }) {
  const kind = tab === "top" ? "all" : tab === "beings" ? "beings" : tab === "communities" ? "communities" : "posts";
  const r = useSearchResult(q, kind, tab === "top" ? 30 : 50, true);
  const posts = useMemo(() => {
    const list = bySpecies((r.data?.posts ?? []).map((p) => ({ ...p, species: p.author?.species })), tribe) as Post[];
    return tab === "latest" || tab === "media" ? [...list].sort((a, b) => b.created_at.localeCompare(a.created_at)) : list;
  }, [r.data, tab, tribe]);
  const beings = useMemo(() => bySpecies(r.data?.beings ?? [], tribe), [r.data, tribe]);
  const noResults = { title: `No results for “${q}”`, body: "Try searching for something else, or check your spelling." };

  if (tab === "articles") return <KnowledgeResults q={q} />;
  if (tab === "beings") return <BeingList beings={beings} loading={r.loading} error={r.error} empty={noResults} />;
  if (tab === "communities") {
    if (r.loading) return <RowsSkeleton />;
    if (r.error) return <EmptyState tone="error" title="The signal dropped" body={r.error.message} />;
    const list = r.data?.communities ?? [];
    return list.length ? <div>{list.map((c) => <CommunityRow key={c.id} c={c} />)}</div> : <EmptyState {...noResults} />;
  }
  if (tab === "top") {
    const tags = r.data?.tags ?? [];
    const top = beings.slice(0, 3);
    const nothing = !r.loading && !r.error && !tags.length && !top.length && !posts.length;
    return (
      <>
        <KnowledgePreview q={q} />
        {tags.length ? (
          <div className="border-b border-ab-line">
            {tags.slice(0, 3).map((t) => (
              <Link key={t.tag} href={`/explore?q=${encodeURIComponent("#" + t.tag)}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
                <Hash className="h-5 w-5 text-ab-ink" />
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold leading-5 text-ab-text">#{t.tag}</span><span className="block text-[13px] leading-4 text-ab-muted">{t.count.toLocaleString()} {t.count === 1 ? "post" : "posts"}</span></span>
              </Link>
            ))}
          </div>
        ) : null}
        {top.length ? (
          <div>
            <p className="px-4 pb-1 pt-3 text-[20px] font-extrabold text-ab-text">People</p>
            <BeingList beings={top} loading={false} error={null} empty={noResults} />
            {beings.length > 3 ? <Link href={`/explore?q=${encodeURIComponent(q)}&tab=people${tribe ? `&tribe=${tribe}` : ""}`} className="block border-b border-ab-line px-4 py-3 text-[15px] text-ab-ink hover:bg-ab-text/[0.03]">View all</Link> : null}
          </div>
        ) : null}
        {nothing ? <EmptyState title={`No posts about “${q}” yet`} body="Be the first to post about it." /> : <PostList posts={posts} loading={r.loading} error={r.error} empty={{ title: "No posts match", body: "People and tags above matched your search." }} />}
      </>
    );
  }
  return <PostList posts={posts} loading={r.loading} error={r.error} media={tab === "media" ? media : null} empty={tab === "media" ? { title: `No ${media} for “${q}”`, body: "Try the Top or Latest tab." } : noResults} />;
}

/** Results for a search with operators: posts only, by engagement or by date. */
function OperatorResults({ q, tab, media }: { q: string; tab: Tab; media: "photos" | "videos" }) {
  const base = parseSearch(q);
  const s = tab === "media" ? { ...base, has: media === "videos" ? ("video" as const) : ("media" as const) } : base;
  const feed = usePaged<Post>((c) => searchPosts(s, tab === "top" ? "top" : "new", c), `ops:${tab}:${media}:${q}`);
  const sentinel = useSentinel(feed.loadMore, !feed.done && !feed.loading && feed.items.length > 0);
  return (
    <PostList posts={feed.items} loading={feed.loading || (!feed.done && !feed.error)} error={feed.error} onRetry={feed.reload} media={tab === "media" ? media : null}
      empty={{ title: "No posts match", body: "Try fewer filters or a wider date range." }}
      sentinel={feed.items.length > 0 && !feed.done ? <div ref={sentinel} className="flex justify-center py-8">{feed.loading ? <Spinner size={5} /> : null}</div> : null} />
  );
}

function HashtagTab({ tag, q, tab, media, tribe }: { tag: string; q: string; tab: Tab; media: "photos" | "videos"; tribe: string | null }) {
  if (tab === "top" || tab === "articles" || tab === "beings" || tab === "communities") return <SearchTab q={tab === "top" || tab === "articles" ? q : tag} tab={tab} media={media} tribe={tribe} />;
  return <FeedList key={tab + media} kind="hashtag" tag={tag} media={tab === "media" ? media : null} empty={`No posts with #${tag} yet`} />;
}

function TribeTab({ tribe, tab, media }: { tribe: string; tab: Tab; media: "photos" | "videos" }) {
  const sp = SPECIES[speciesKeyFromName(tribe)];
  const name = TRIBES.find((t) => t.key === tribe)?.name ?? sp.name;
  const posts = usePaged<Post>(tab === "beings" ? null : (c) => getTribeFeed(tribe, c as { before?: string; before_id?: string } | null), `tribe:${tribe}:${tab}`);
  const sentinel = useSentinel(posts.loadMore, !posts.done && !posts.loading && posts.items.length > 0);
  const [beings, setBeings] = useState<{ list: Profile[]; loading: boolean; error: AppError | null; more: boolean }>({ list: [], loading: true, error: null, more: false });
  const loadBeings = useCallback(async (offset: number) => {
    setBeings((b) => ({ ...b, loading: true }));
    try { const l = await discoverBeings(tribe, 30, offset); setBeings((b) => ({ list: offset ? [...b.list, ...l] : l, loading: false, error: null, more: l.length === 30 })); }
    catch (e) { setBeings((b) => ({ ...b, loading: false, error: toAppError(e) })); }
  }, [tribe]);
  useEffect(() => { if (tab === "beings") void loadBeings(0); }, [tab, loadBeings]);

  return (
    <>
      <div className="flex items-center gap-3 border-b border-ab-line px-4 py-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full text-[20px]" style={{ background: `${sp.badgeColor}22` }} aria-hidden>{sp.emoji}</span>
        <div className="min-w-0"><p className="truncate text-[17px] font-extrabold text-ab-text">{name}</p><p className="truncate text-[13px] text-ab-muted">{sp.description}</p></div>
      </div>
      {tab === "beings" ? (
        <>
          <BeingList beings={beings.list} loading={beings.loading} error={beings.error} onRetry={() => loadBeings(0)} empty={{ title: `No ${sp.name} people to show`, body: "People can choose not to appear in search." }} />
          {beings.more ? <button onClick={() => loadBeings(beings.list.length)} disabled={beings.loading} className="w-full py-4 text-[15px] font-semibold text-ab-ink">{beings.loading ? "Loading…" : "Show more"}</button> : null}
        </>
      ) : (
        <PostList posts={posts.items} loading={posts.loading} error={posts.error} onRetry={posts.reload} media={tab === "media" ? media : null}
          empty={tab === "media" ? mediaEmpty(media) : { title: `No posts from the ${name} yet`, body: "When people of this lineage post, it shows up here." }}
          sentinel={posts.items.length > 0 && !posts.done ? <div ref={sentinel} className="flex justify-center py-8">{posts.loading ? <Spinner size={5} /> : null}</div> : null} />
      )}
    </>
  );
}
