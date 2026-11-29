"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronRight, Minus } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { BackHeader } from "@/features/thread/PostDetail";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatRelative } from "@/lib/format";
import { useAsync } from "@/features/extras/shared/api";
import { Skeleton, chipCls } from "@/features/extras/shared/ui";
import { BarSeries } from "./BarSeries";
import { creatorAnalytics, postInsights, type CreatorAnalytics, type TopPost } from "./api";

const n = (v: number | null | undefined) => (v ?? 0).toLocaleString("en-US");

/** Change against the previous period of the same length. Direction is shown with an icon and words, not colour alone. */
function Delta({ now, before, days }: { now: number; before: number; days: number }) {
  if (now === before) return <span className="inline-flex items-center gap-0.5 text-ab-muted"><Minus className="h-3.5 w-3.5" aria-hidden />same as previous {days} days</span>;
  const up = now > before;
  const I = up ? ArrowUpRight : ArrowDownRight;
  const diff = Math.abs(now - before);
  return <span className="inline-flex items-center gap-0.5 text-ab-text2"><I className="h-3.5 w-3.5" aria-hidden />{diff.toLocaleString("en-US")} {up ? "more" : "fewer"} than previous {days} days</span>;
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl border border-ab-line p-4">
      <p className="text-[13px] text-ab-muted">{label}</p>
      <p className="mt-1 text-[26px] font-extrabold leading-8 tabular-nums text-ab-text">{value}</p>
      {sub ? <p className="mt-0.5 text-[12px] leading-4 text-ab-muted">{sub}</p> : null}
    </div>
  );
}

function Period({ days, onPick }: { days: number; onPick: (d: number) => void }) {
  return <div className="flex gap-1.5" role="group" aria-label="Period">{[7, 28, 90].map((d) => <button key={d} aria-pressed={days === d} onClick={() => onPick(d)} className={chipCls(days === d) + " !h-8 !px-3 !text-[13px]"}>{d} days</button>)}</div>;
}

function TopPosts({ posts, basis }: { posts: TopPost[]; basis: CreatorAnalytics["top_basis"] }) {
  if (posts.length === 0) return <p className="mt-2 rounded-2xl border border-ab-line px-4 py-6 text-center text-[14px] text-ab-muted">No transmission of yours was viewed in this period.</p>;
  return (
    <ol className="mt-2 divide-y divide-ab-line overflow-hidden rounded-2xl border border-ab-line">
      {posts.map((p) => (
        <li key={p.id}>
          <Link href={`/insights/post/${p.id}`} aria-label={`View insights for: ${p.excerpt || "transmission"}`} className="flex items-center gap-3 px-4 py-3 hover:bg-ab-text/[0.04]">
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[15px] leading-5 text-ab-text">{p.excerpt || (p.media ? "Media transmission" : "Transmission")}</span>
              <span className="mt-1 block text-[12px] text-ab-muted">{p.is_reply ? "Reply · " : ""}{formatRelative(p.created_at)} · {n(p.views)} {basis === "views_in_period" ? "views in period" : "views"} · {n(p.reactions)} reactions · {n(p.replies)} replies · {n(p.saves)} saves</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-ab-muted" aria-hidden />
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** Body of the dashboard; `compact` is the Creator Studio summary (tiles + link). */
function Dashboard({ compact }: { compact?: boolean }) {
  const [days, setDays] = useState(28);
  const q = useAsync(() => creatorAnalytics(days), [days]);
  const a = q.data;
  const w = a?.window;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-ab-ink">{compact ? "Your activity" : "Overview"}</p>
        <Period days={days} onPick={setDays} />
      </div>
      {q.loading && !a ? <div className="mt-3 grid grid-cols-2 gap-3 @lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        : q.error ? <EmptyState tone="error" title="Insights didn't load" body={q.error} action="Try again" onAction={q.reload} />
        : a && w ? (
          <>
            {a.totals.posts === 0 && w.views === 0 && w.engagements === 0 && a.totals.followers === 0 ? (
              <p role="note" className="mt-3 rounded-2xl border border-ab-line bg-ab-surf px-4 py-3 text-[14px] leading-5 text-ab-text2">Nothing to measure yet. Once you post and other beings see it, real numbers appear here — nothing on this page is estimated.</p>
            ) : null}
            <div className="mt-3 grid grid-cols-2 gap-3 @lg:grid-cols-4" data-testid="insight-tiles">
              <Tile label="Views" value={n(w.views)} sub={<Delta now={w.views} before={a.previous.views} days={a.days} />} />
              <Tile label="Reach" value={w.reach == null ? "—" : n(w.reach)} sub={w.reach == null ? "Too many views in this period to count unique beings exactly" : "unique beings who saw your transmissions"} />
              <Tile label="Engagements" value={n(w.engagements)} sub={w.engagement_rate == null ? "reactions, saves, replies and quotes" : `${w.engagement_rate.toLocaleString("en-US")}% of views`} />
              <Tile label="Followers" value={n(a.totals.followers)} sub={`+${n(w.new_followers)} new · −${n(w.lost_followers)} lost in ${a.days} days`} />
            </div>
            {compact ? (
              <Link href="/insights" className="mt-3 flex items-center justify-between rounded-2xl border border-ab-line px-4 py-3 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]">
                <span>Open Insights<span className="block text-[13px] font-normal text-ab-muted">Views by day, follower growth, engagement by type and your top transmissions</span></span><ChevronRight className="h-5 w-5 shrink-0 text-ab-muted" aria-hidden />
              </Link>
            ) : (
              <>
                <p className="mt-2 text-[12px] leading-4 text-ab-muted">Last {a.days} days (UTC). A view counts each signed-in being once per transmission per day. Your own views, reactions and replies are never counted. Updated {formatRelative(a.generated_at)}.</p>
                <div className="mt-4 grid gap-3 @2xl:grid-cols-2">
                  <BarSeries title="Views by day" unit="views" data={a.series.map((s) => ({ day: s.day, value: s.views }))} />
                  <BarSeries title="New followers by day" unit="new followers" data={a.series.map((s) => ({ day: s.day, value: s.new_followers }))} />
                </div>
                <div className="mt-4 rounded-2xl border border-ab-line p-4">
                  <p className="text-[15px] font-extrabold text-ab-text">Follower growth</p>
                  <p className="text-[13px] text-ab-muted">{n(a.series[0]?.followers)} followers at the start of the period → {n(a.totals.followers)} now ({w.net_followers >= 0 ? "+" : "−"}{n(Math.abs(w.net_followers))} net). Unfollows are recorded from the day Insights was switched on.</p>
                  <dl className="mt-3 grid grid-cols-3 gap-3">
                    {([["Gained", w.new_followers], ["Lost", w.lost_followers], ["Following", a.totals.following]] as [string, number][]).map(([l, v]) => (
                      <div key={l} className="rounded-xl bg-ab-surf p-3"><dt className="text-[12px] text-ab-muted">{l}</dt><dd className="text-[20px] font-extrabold tabular-nums text-ab-text">{n(v)}</dd></div>
                    ))}
                  </dl>
                </div>
                <div className="mt-4 rounded-2xl border border-ab-line p-4">
                  <p className="text-[15px] font-extrabold text-ab-text">Engagement by type</p>
                  <p className="text-[13px] text-ab-muted">What other beings did with your transmissions in the last {a.days} days</p>
                  <dl className="mt-3 grid grid-cols-2 gap-3 @lg:grid-cols-3" data-testid="engagement-types">
                    {([["Resonate", w.reactions.resonate], ["Activate", w.reactions.activate], ["Reposts", w.reactions.transmit], ["Saves (Codex)", w.reactions.codex], ["Replies", w.replies], ["Quotes", w.quotes]] as [string, number][]).map(([l, v]) => (
                      <div key={l} className="rounded-xl bg-ab-surf p-3"><dt className="text-[12px] text-ab-muted">{l}</dt><dd className="text-[20px] font-extrabold tabular-nums text-ab-text">{n(v)}</dd></div>
                    ))}
                  </dl>
                </div>
                <div className="mt-4 rounded-2xl border border-ab-line p-4">
                  <p className="text-[15px] font-extrabold text-ab-text">Profile visits</p>
                  <p className="mt-1 text-[26px] font-extrabold leading-8 tabular-nums text-ab-text">{n(w.profile_visits)}</p>
                  <p className="text-[13px] leading-5 text-ab-muted">Signed-in beings who opened your profile in the last {a.days} days, counted once per being per day. Alienbook never records or shows <b className="font-semibold text-ab-text2">who</b> visited — not to you, and not to anyone else.</p>
                </div>
                <div className="mt-5">
                  <p className="text-[15px] font-extrabold text-ab-text">Top transmissions</p>
                  <p className="text-[13px] text-ab-muted">{a.top_basis === "views_in_period" ? `Most viewed in the last ${a.days} days` : `Published in the last ${a.days} days, by all-time views`} · open one for its own insights</p>
                  <TopPosts posts={a.top_posts} basis={a.top_basis} />
                </div>
              </>
            )}
          </>
        ) : null}
    </>
  );
}

/** Creator Studio block. */
export function InsightsSummary() {
  return <section className="px-4 pt-7" aria-label="Your activity"><Dashboard compact /></section>;
}

/** /insights — the signed-in being's own content analytics. */
export function InsightsView() {
  const { user, loading } = useAuth();
  return (
    <main className="@container min-h-screen w-full pb-24 md:border-x md:border-ab-line">
      <BackHeader title="Insights" sub="Only you can see this" />
      {loading ? <div className="grid grid-cols-2 gap-3 px-4 pt-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        : !user ? <EmptyState title="Sign in to see your insights" body="Views, reach, engagement and follower growth for your own transmissions." action="Sign in" href="/auth?next=/insights" />
        : <section className="px-4 pt-5"><Dashboard /></section>}
    </main>
  );
}

/** /insights/post/[id] — one of the author's own transmissions. */
export function PostInsightsView({ id }: { id: string }) {
  const { user, loading } = useAuth();
  const q = useAsync(() => (user ? postInsights(id) : Promise.resolve(null)), [id, user?.id]);
  const p = q.data;
  return (
    <main className="@container min-h-screen w-full pb-24 md:border-x md:border-ab-line">
      <BackHeader title="Transmission insights" sub="Only you can see this" />
      {loading || (user && q.loading && !p) ? <div className="grid grid-cols-2 gap-3 px-4 pt-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        : !user ? <EmptyState title="Sign in to see insights" body="Insights are available for your own transmissions." action="Sign in" href={`/auth?next=/insights/post/${id}`} />
        : q.error ? <EmptyState tone="error" title="Insights aren't available" body={q.error} action="All insights" href="/insights" />
        : p ? (
          <section className="px-4 pt-5">
            <Link href={p.deleted ? "/insights" : `/post/${p.id}`} className="block rounded-2xl border border-ab-line p-4 hover:bg-ab-text/[0.04]">
              <p className="line-clamp-4 whitespace-pre-line break-words text-[15px] leading-5 text-ab-text">{p.excerpt || (p.media ? "Media transmission" : "Transmission")}</p>
              <p className="mt-1.5 text-[13px] text-ab-muted">{p.is_reply ? "Reply" : p.is_burst ? "Burst" : "Transmission"} · {p.visibility === "followers" ? "Followers only" : p.visibility === "channel" ? "Channel" : "Public"} · posted {formatRelative(p.created_at)}{p.deleted ? " · deleted" : ""}</p>
            </Link>
            <div className="mt-3 grid grid-cols-2 gap-3 @lg:grid-cols-4" data-testid="post-insight-tiles">
              <Tile label="Views" value={n(p.views)} sub="all time" />
              <Tile label="Reach" value={p.viewers == null ? "—" : n(p.viewers)} sub="unique beings" />
              <Tile label="Engagements" value={n(p.engagements)} sub={p.engagement_rate == null ? "no views yet" : `${p.engagement_rate.toLocaleString("en-US")}% of views`} />
              <Tile label="Replies" value={n(p.replies)} sub={`${n(p.quotes)} quotes`} />
            </div>
            {p.views === 0 ? <p role="note" className="mt-3 rounded-2xl border border-ab-line bg-ab-surf px-4 py-3 text-[14px] text-ab-text2">No other being has viewed this transmission yet.</p> : null}
            <div className="mt-4"><BarSeries title="Views by day" unit="views" data={p.series.map((s) => ({ day: s.day, value: s.views }))} /></div>
            <div className="mt-4 rounded-2xl border border-ab-line p-4">
              <p className="text-[15px] font-extrabold text-ab-text">Engagement by type</p>
              <dl className="mt-3 grid grid-cols-2 gap-3 @lg:grid-cols-4">
                {([["✦ Resonate", p.reactions.variants.resonate], ["🔥 Ignite", p.reactions.variants.ignite], ["🌌 Awe", p.reactions.variants.awe], ["😆 Laugh", p.reactions.variants.laugh],
                  ["Activate", p.reactions.activate], ["Reposts", p.reactions.transmit], ["Saves (Codex)", p.reactions.codex], ["Not interested", p.reactions.dissonance]] as [string, number][]).map(([l, v]) => (
                  <div key={l} className="rounded-xl bg-ab-surf p-3"><dt className="text-[12px] text-ab-muted">{l}</dt><dd className="text-[20px] font-extrabold tabular-nums text-ab-text">{n(v)}</dd></div>
                ))}
              </dl>
              <p className="mt-3 text-[12px] leading-4 text-ab-muted">Counts only. Saves and “not interested” are private: you never see who. Your own activity on this transmission is not counted.</p>
            </div>
            <Link href="/insights" className="mt-4 inline-flex h-10 items-center rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]">All insights</Link>
          </section>
        ) : null}
    </main>
  );
}
