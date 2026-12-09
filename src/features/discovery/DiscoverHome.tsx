"use client";
import { WhatsInside } from "./WhatsInside";
import { ArrivalHero } from "./ArrivalHero";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, HandHeart, Inbox, TrendingUp, Check, Heart, Users, Hash, Radio, MessageCircle } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { getFeed, getTrending, suggestBeings } from "@/lib/api";
import { getFrequency, type Frequency } from "@/lib/api-extra";
import { LEVELS } from "@/features/karma/levels";
import { TRIBES } from "@/features/species/tribes";
import { compact } from "@/lib/format";
import type { Post, Profile } from "@/lib/types";
import { newestCommunities, type CommunityCard } from "./api";
import { DemoTag, FollowButton, eyebrow, h2cls, useFollowStates } from "./ui";
import { frequencyLabel } from "./constants";
import { BeingsStage } from "./BeingsStage";
import { AtlasPromo } from "@/features/atlas/AtlasPromo";
import { Wire } from "@/features/wire/Wire";
import { SkyNow } from "@/features/sky/SkyNow";
import { UpcomingGatherings } from "@/features/gatherings/UpcomingGatherings";

const section = "border-b border-ab-line px-5 py-12 sm:px-8";

/**
 * The design's Discover home (M:707-891), rebuilt on real data only: trending hashtags and frequencies,
 * suggested beings, newest communities and top transmissions. Simulated counters, local "light" totals,
 * invented circles/events and static course stats from the prototype are intentionally not carried over.
 */
export function DiscoverHome() {
  const { user, profile } = useAuth();
  const [trend, setTrend] = useState<{ hashtags: { tag: string; count: number }[]; frequencies: { tag: string; count: number }[] } | null>(null);
  const [beings, setBeings] = useState<Profile[] | null>(null);
  const [comms, setComms] = useState<CommunityCard[] | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [freq, setFreq] = useState<Frequency | null>(null);
  const follow = useFollowStates((beings ?? []).map((b) => b.id));

  useEffect(() => {
    getTrending(72).then(setTrend).catch(() => setTrend({ hashtags: [], frequencies: [] }));
    newestCommunities(6).then(setComms).catch(() => setComms([]));
    getFeed("top", null, { limit: 12 }).then((r) => setPosts(r.items.filter((p) => !p.deleted && (p.content?.length ?? 0) > 40).slice(0, 6))).catch(() => setPosts([]));
  }, []);
  useEffect(() => {
    suggestBeings(10).then(setBeings).catch(() => setBeings([]));
    if (user) getFrequency().then(setFreq).catch(() => setFreq(null)); else setFreq(null);
  }, [user]);

  const cta = user ? { href: "/feed", label: "Go to my feed" } : { href: "/auth?mode=signup", label: "Join free" };
  const steps = profile ? [
    { title: "Make your profile yours", body: "Add a bio and a picture, or keep your species avatar.", cta: "Edit profile", href: `/profile/${profile.handle}`, done: !!profile.bio && (!!profile.avatar_url || !!profile.species) },
    { title: "Follow a few beings", body: "Follow three beings and your Following feed comes alive.", cta: "Who to follow", href: "/follow", done: profile.following_count >= 3 },
    { title: "Share your first transmission", body: "Say hello to the network. Giving is how karma begins.", cta: "Write a post", href: "/feed", done: profile.posts_count >= 1 },
    { title: "Reach 4D Awakening", body: `Earn ${LEVELS[1].min} karma by posting, replying and resonating.`, cta: "See your frequency", href: "/karma", done: (freq?.karma ?? 0) >= LEVELS[1].min },
  ] : null;

  return (
    <div className="w-full">
      <ArrivalHero signedIn={!!user} />

      <WhatsInside guest={!user} />

      <BeingsStage />

      <Wire />

      <AtlasPromo />

      <section className="grid gap-4 border-b border-ab-line px-5 py-10 sm:px-8 lg:grid-cols-2">
        <SkyNow />
        <UpcomingGatherings />
      </section>

      {/* Trending */}
      <section className={section}>
        <p className={eyebrow}>Right now</p>
        <h2 className={h2cls}>What&apos;s happening</h2>
        <p className="mt-2 max-w-[560px] text-[15px] leading-6 text-ab-muted">Hashtags and frequencies in transmissions from the last three days.</p>
        {trend === null ? <div className="mt-6 flex gap-2">{[0, 1, 2, 3].map((i) => <div key={i} className="ab-skeleton h-[58px] w-[150px] rounded-2xl" />)}</div> : (
          <>
            {trend.hashtags.length ? (
              <div className="ab-noscroll mt-6 flex gap-2 overflow-x-auto pb-1">
                {trend.hashtags.map((t) => (
                  <Link key={t.tag} href={`/explore?q=${encodeURIComponent("#" + t.tag)}`} className="shrink-0 rounded-2xl border border-ab-line bg-ab-surf px-4 py-2.5 text-left transition-colors hover:border-ab-accent">
                    <span className="flex items-center gap-1 text-[15px] font-bold text-ab-text"><Hash className="h-4 w-4 text-ab-ink" />{t.tag}</span>
                    <span className="block text-[12px] text-ab-muted">{t.count.toLocaleString()} {t.count === 1 ? "transmission" : "transmissions"}</span>
                  </Link>
                ))}
              </div>
            ) : null}
            {trend.frequencies.length ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {trend.frequencies.map((t) => (
                  <Link key={t.tag} href={`/explore?frequency=${t.tag}`} className="rounded-2xl border border-ab-line px-4 py-2.5 transition-colors hover:border-ab-accent">
                    <span className="flex items-center gap-1.5 text-[15px] font-bold text-ab-text"><Radio className="h-4 w-4 text-ab-ink" />{frequencyLabel(t.tag)}</span>
                    <span className="block text-[12px] text-ab-muted">{t.count.toLocaleString()} {t.count === 1 ? "transmission" : "transmissions"}</span>
                  </Link>
                ))}
              </div>
            ) : null}
            {!trend.hashtags.length && !trend.frequencies.length ? <p className="mt-6 text-[15px] text-ab-muted">Nothing trending yet. Start a conversation with a #hashtag.</p> : null}
          </>
        )}
      </section>

      {/* Beings to follow */}
      {beings === null || beings.length > 0 ? (
        <section className="border-b border-ab-line py-12">
          <div className="flex flex-wrap items-end justify-between gap-3 px-5 sm:px-8">
            <div><p className={eyebrow}>Connect</p><h2 className={h2cls}>Beings to follow</h2></div>
            <Link href="/follow" className="text-[15px] font-bold text-ab-ink hover:underline">See all</Link>
          </div>
          <div className="ab-noscroll mt-6 flex gap-3 overflow-x-auto px-5 pb-1 sm:px-8">
            {beings === null ? [0, 1, 2, 3, 4].map((i) => <div key={i} className="ab-skeleton h-[208px] w-[150px] shrink-0 rounded-2xl" />) : beings.map((u) => (
              <div key={u.id} className="flex w-[150px] shrink-0 flex-col items-center rounded-2xl border border-ab-line bg-ab-surf p-4 text-center">
                <Link href={`/profile/${u.handle}`} className="flex w-full flex-col items-center">
                  <span className="block h-[72px] w-[72px] overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={u} size="lg" /></span>
                  <span className="mt-2.5 flex w-full min-w-0 items-center justify-center text-[14px] font-bold text-ab-text"><span className="truncate">{u.display_name}</span></span>
                  <span className="w-full truncate text-[13px] text-ab-muted">@{u.handle}</span>
                  {u.is_demo ? <span className="mt-1"><DemoTag long /></span> : <span className="mt-1 h-[18px]" />}
                </Link>
                <div className="mt-3"><FollowButton being={u} state={follow[u.id]} size="sm" /></div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Community posts */}
      <section className={section}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className={eyebrow}>The community</p><h2 className={h2cls}>What beings are sharing</h2></div>
          <Link href="/explore?tab=latest" className="text-[15px] font-bold text-ab-ink hover:underline">See the latest</Link>
        </div>
        {posts === null ? <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="ab-skeleton h-[180px] rounded-2xl" />)}</div>
          : posts.length === 0 ? <p className="mt-6 text-[15px] text-ab-muted">No transmissions this week yet. Be the first to share yours.</p> : (
          <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {posts.map((p) => (
              <Link key={p.id} href={`/post/${p.id}`} className="flex min-w-0 flex-col rounded-2xl border border-ab-line bg-ab-surf p-4 transition-colors hover:border-ab-line2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p.author} /></span>
                  <span className="min-w-0">
                    <span className="flex min-w-0 items-center text-[14px] font-bold text-ab-text"><span className="truncate">{p.author?.display_name ?? "Unknown being"}</span>{p.author?.is_demo ? <DemoTag /> : null}</span>
                    <span className="block truncate text-[12px] text-ab-muted">@{p.author?.handle}</span>
                  </span>
                </div>
                <p className="mt-3 line-clamp-4 flex-1 whitespace-pre-line break-words text-[15px] leading-[22px] text-ab-text">{p.content}</p>
                <p className="mt-3 flex items-center gap-4 text-[13px] text-ab-muted">
                  <span className="flex items-center gap-1.5"><Heart className="h-4 w-4" strokeWidth={1.75} />{compact(p.counts.resonate) || "0"}<span className="sr-only"> resonance</span></span>
                  <span className="flex items-center gap-1.5"><MessageCircle className="h-4 w-4" strokeWidth={1.75} />{compact(p.counts.replies) || "0"}<span className="sr-only"> replies</span></span>
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Newest communities */}
      {comms === null || comms.length > 0 ? (
        <section className={section}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><p className={eyebrow}>Together</p><h2 className={h2cls}>New communities</h2></div>
            <Link href="/communities" className="text-[15px] font-bold text-ab-ink hover:underline">All communities</Link>
          </div>
          <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {comms === null ? [0, 1, 2].map((i) => <div key={i} className="ab-skeleton h-[150px] rounded-2xl" />) : comms.map((c) => (
              <Link key={c.id} href={`/communities/${c.slug}`} className="flex min-w-0 flex-col rounded-2xl border border-ab-line bg-ab-surf p-5 transition-colors hover:border-ab-accent">
                <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl text-ab-onaccent" style={{ background: c.accent || "var(--ab-accent)" }}>
                  {c.avatar_url ? <img src={c.avatar_url} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Users className="h-5 w-5" />}
                </span>
                <p className="mt-3 truncate text-[18px] font-extrabold leading-6 text-ab-text">{c.name}</p>
                {c.description ? <p className="mt-1 line-clamp-2 flex-1 text-[14px] leading-5 text-ab-muted">{c.description}</p> : <span className="flex-1" />}
                <span className="mt-4 text-[13px] font-semibold text-ab-text2">{c.member_count.toLocaleString()} {c.member_count === 1 ? "member" : "members"}{c.visibility === "restricted" ? " · approval to join" : ""}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Karma */}
      <section className={section}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className={eyebrow}>How it works</p><h2 className={h2cls}>Karma is the engine</h2></div>
          <Link href="/karma" className="inline-flex h-10 items-center rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]">See your frequency</Link>
        </div>
        <div className="mt-7 grid gap-3 md:grid-cols-3">
          {[
            { icon: HandHeart, title: "Give", body: "Post, reply and resonate. What you give to others is what builds your karma.", meta: "Posts +4 · Replies +2 · Resonance +1" },
            { icon: Inbox, title: "Receive", body: "When beings resonate with you, reply to you or follow you, the field answers back.", meta: "Resonance +0.5 · Replies +1 · Followers +2" },
            { icon: TrendingUp, title: "Rise", body: `Karma lifts your frequency from ${LEVELS[0].dim} ${LEVELS[0].name} to ${LEVELS[LEVELS.length - 1].dim} ${LEVELS[LEVELS.length - 1].name}.`, meta: `${LEVELS.length} levels · ${LEVELS[0].hz} Hz to ${LEVELS[LEVELS.length - 1].hz} Hz` },
          ].map((p) => (
            <div key={p.title} className="rounded-2xl border border-ab-line bg-ab-surf p-5">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><p.icon className="h-5 w-5" strokeWidth={2} /></span>
              <p className="mt-4 text-[20px] font-extrabold text-ab-text">{p.title}</p>
              <p className="mt-1.5 text-[15px] leading-[22px] text-ab-muted">{p.body}</p>
              <p className="mt-4 text-[13px] font-semibold text-ab-text2">{p.meta}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Start here */}
      {steps ? (
        <section className={section}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><p className={eyebrow}>Start here</p><h2 className={h2cls}>Your first steps</h2></div>
            <p className="text-[14px] font-semibold text-ab-muted">{steps.filter((s) => s.done).length} of {steps.length} complete</p>
          </div>
          <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {steps.map((s, i) => (
              <Link key={s.title} href={s.href} className={`flex flex-col rounded-2xl border p-5 transition-colors ${s.done ? "border-ab-accent/50 bg-ab-accent/[0.06]" : "border-ab-line bg-ab-surf hover:border-ab-line2"}`}>
                <div className="flex items-center justify-between"><span className="text-[13px] font-bold tabular-nums text-ab-muted">0{i + 1}</span>{s.done ? <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent" aria-label="Done"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span> : null}</div>
                <p className="mt-6 text-[18px] font-extrabold leading-6 text-ab-text">{s.title}</p>
                <p className="mt-1 text-[14px] leading-5 text-ab-muted">{s.body}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-[14px] font-bold text-ab-ink">{s.cta}<ArrowRight className="h-4 w-4" strokeWidth={2} /></span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Every lineage */}
      <section className={section}>
        <p className={eyebrow}>One network</p>
        <h2 className={h2cls}>Every lineage belongs here</h2>
        <p className="mt-3 max-w-[620px] text-[15px] leading-6 text-ab-muted">Human or starseed, known or still remembering — you choose how you show up. What matters here is what you give.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          {TRIBES.filter((t) => t.key !== "all").map((t) => (
            <Link key={t.key} href={`/explore?tribe=${t.key}`} className="inline-flex h-9 items-center gap-2 rounded-full border border-ab-line px-3.5 text-[14px] font-semibold text-ab-text transition-colors hover:border-ab-accent">
              <span className="h-2 w-2 rounded-full" style={{ background: t.color }} />{t.name}
            </Link>
          ))}
        </div>
      </section>

      {/* Close */}
      <section className="px-5 py-16 text-center sm:px-8">
        <h2 className="mx-auto max-w-[680px] text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] text-ab-text sm:text-[46px]">Raise your energy. Raise the world&apos;s.</h2>
        <div className="mt-7 flex flex-wrap justify-center gap-2.5">
          <Link href={cta.href} className="inline-flex h-12 items-center rounded-full bg-ab-accent px-6 text-[16px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">{cta.label}</Link>
          <Link href="/explore?tab=beings" className="inline-flex h-12 items-center rounded-full border border-ab-line2 px-6 text-[16px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Find beings</Link>
        </div>
      </section>
    </div>
  );
}
