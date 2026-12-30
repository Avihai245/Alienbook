"use client";
// Explore → For you, laid out like the classic Explore page: the top story across the top, then what's trending,
// popular posts, who to follow, communities, and courses to take together.
// Everything here is real: Wire stories, counted topics, real members and real posts.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { GraduationCap } from "lucide-react";
import { CommunityCover } from "@/features/communities/art";
import { getFeed, suggestBeings } from "@/lib/api";
import { supabase } from "@/lib/supabase/client";
import { SECTION } from "@/features/wire/sections";
import { NewsRow, TrendRow } from "@/features/trends/WhatsHappening";
import { useHappening } from "@/features/trends/useHappening";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import type { Post, Profile } from "@/lib/types";
import { useInterestScores } from "@/features/interests/store";
import { orderByInterest } from "@/features/interests/topics";
import { newestCommunities, type CommunityCard } from "./api";
import { BeingRow, useFollowStates } from "./ui";

const h2 = "text-[20px] font-extrabold leading-6 tracking-[-0.01em] text-ab-text";
const more = "block px-4 py-3 text-[15px] text-ab-ink transition-colors hover:bg-ab-text/[0.03]";

// The lead's plate: a lime horizon under a perspective grid, the sign-in screen's language.
const PLATE = "radial-gradient(90% 70% at 70% 118%, rgba(211,248,43,0.55), rgba(211,248,43,0.08) 45%, transparent 70%), linear-gradient(180deg, transparent 40%, rgba(0,0,0,0.85)), repeating-linear-gradient(90deg, rgba(211,248,43,0.10) 0 1px, transparent 1px 48px), repeating-linear-gradient(0deg, rgba(211,248,43,0.10) 0 1px, transparent 1px 48px)";

type Course = { id: string; title: string; tag: string | null; teaser: string | null; learners: number; price: number; created_at: string };

export function ExploreForYou() {
  const h = useHappening();
  const [who, setWho] = useState<Profile[] | null>(null);
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [rooms, setRooms] = useState<CommunityCard[] | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const follow = useFollowStates((who ?? []).map((b) => b.id));

  useEffect(() => {
    suggestBeings(3).then(setWho).catch(() => setWho([]));
    supabase().rpc("get_academy").then(({ data }) => {
      const list = ((data as { channels?: Course[] } | null)?.channels ?? []).filter((c) => c.price === 0);
      setCourses(list.sort((a, b) => b.learners - a.learners || b.created_at.localeCompare(a.created_at)).slice(0, 24));
    }, () => setCourses([]));
    newestCommunities(40).then(setRooms).catch(() => setRooms([]));
    getFeed("top", null, { limit: 12 }).then((r) => setPosts(r.items.filter((p) => !p.deleted && (p.content?.length ?? 0) > 40))).catch(() => setPosts([]));
  }, []);

  // The same lists for everyone, in an order that follows what this being likes.
  const scores = useInterestScores();
  const myRooms = useMemo(() => orderByInterest(rooms ?? [], (c) => `${c.name} ${c.description ?? ""}`, scores, 20).slice(0, 8), [rooms, scores]);
  const myCourses = useMemo(() => orderByInterest(courses ?? [], (c) => `${c.title} ${c.teaser ?? ""}`, scores).slice(0, 3), [courses, scores]);
  const myPosts = useMemo(() => orderByInterest(posts ?? [], (p) => p.content, scores, 6).slice(0, 5), [posts, scores]);

  const lead = h ? h.top.find((s) => s.topic === "disclosure") ?? h.top[0] : undefined;
  const news = (h?.top ?? []).filter((s) => s.id !== lead?.id).slice(0, 2);
  const trends = (h?.trends ?? []).slice(0, 5);

  return (
    <div>
      {/* Communities */}
      {myRooms.length ? (
        <section aria-labelledby="ex-rooms" className="ab-card !px-0">
          <div className="flex items-baseline justify-between px-4"><h2 id="ex-rooms" className={h2}>Communities for you</h2><Link href="/communities" className="text-[15px] font-semibold text-ab-ink hover:underline">See all</Link></div>
          <div className="ab-noscroll mt-3 flex gap-3 overflow-x-auto px-4">
            {myRooms.map((c) => (
              <Link key={c.id} href={`/communities/${c.slug}`} className="group w-[200px] shrink-0 overflow-hidden rounded-2xl bg-ab-surf2">
                <CommunityCover slug={c.slug} name={c.name} accent={c.accent} preset={null} coverUrl={c.cover_url} className="h-[130px]" />
                <span className="block p-3">
                  <span className="block truncate text-[16px] font-bold leading-5 text-ab-text">{c.name}</span>
                  <span className="mt-0.5 block text-[14px] leading-5 text-ab-muted">{c.member_count.toLocaleString("en-US")} {c.member_count === 1 ? "member" : "members"}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      {/* Who to follow */}
      {who && who.length ? (
        <section aria-labelledby="ex-who" className="ab-card !px-0 !pb-1">
          <h2 id="ex-who" className={`${h2} px-4`}>People you may like</h2>
          {who.map((b) => <BeingRow key={b.id} being={b} state={follow[b.id]} />)}
          <Link href="/explore?tab=beings" className={more}>Show more</Link>
        </section>
      ) : null}

      {/* Posts */}
      {myPosts.length ? (
        <section aria-labelledby="ex-posts">
          <h2 id="ex-posts" className={`${h2} px-4 pt-3 md:px-6`}>Popular posts</h2>
          {myPosts.map((p) => <TransmissionCard key={p.id} post={p} />)}
          <Link href="/explore?tab=latest" className="block px-4 py-3 text-[15px] md:px-6 text-ab-ink transition-colors hover:bg-ab-text/[0.03]">See the latest posts</Link>
        </section>
      ) : null}
      {/* What's happening */}
      {h && (news.length || trends.length) ? (
        <section aria-label="What's happening" className="ab-card !px-0 !pb-0 overflow-hidden">
          <h2 className={`${h2} px-4 pb-2`}>What&apos;s happening</h2>
          {trends.slice(0, 2).map((t, i) => <TrendRow key={t.name} t={t} rank={i + 1} />)}
          {news[0] ? <NewsRow s={news[0]} /> : null}
          {trends.slice(2).map((t, i) => <TrendRow key={t.name} t={t} rank={i + 3} />)}
          <Link href="/explore?tab=trending" className="block px-4 py-3 text-[15px] text-ab-ink transition-colors hover:bg-ab-text/[0.03]">Show more</Link>
        </section>
      ) : null}

      {/* The lead */}
      {h === null ? <div className="ab-skeleton aspect-[2/1] md:mx-3 md:rounded-[18px]" /> : lead ? (
        <Link href={`/wire/${lead.id}`} className="group relative block aspect-[2/1] max-h-[340px] overflow-hidden bg-[#05070a] md:mx-3 md:rounded-[18px]" style={{ backgroundImage: PLATE }}>
          <span className="absolute inset-x-0 bottom-0 block p-4 sm:p-5">
            <span className="block text-[13px] font-semibold text-white/80">{SECTION[lead.topic] ?? "News"} · Top story</span>
            <span className="mt-1.5 line-clamp-3 block text-[22px] font-extrabold leading-[27px] tracking-[-0.01em] text-white group-hover:underline sm:text-[26px] sm:leading-[31px]">{lead.title}</span>
          </span>
        </Link>
      ) : null}

      {/* Learn together */}
      {myCourses.length ? (
        <section aria-labelledby="ex-learn" className="ab-card !px-0 !pb-1">
          <h2 id="ex-learn" className={`${h2} px-4`}>Learn together</h2>
          <p className="px-4 pb-2 text-[13px] text-ab-muted">Free courses in short lessons, three questions each.</p>
          {myCourses.map((c) => (
            <Link key={c.id} href={`/channels/${c.id}`} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ab-accent/15 text-ab-ink"><GraduationCap className="h-5 w-5" strokeWidth={1.75} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] leading-4 text-ab-muted">{c.tag ?? "Course"}{c.learners > 0 ? ` · ${c.learners.toLocaleString("en-US")} ${c.learners === 1 ? "learner" : "learners"}` : " · Free"}</span>
                <span className="mt-0.5 block truncate text-[15px] font-bold leading-5 text-ab-text">{c.title}</span>
                {c.teaser ? <span className="mt-0.5 line-clamp-2 block text-[14px] leading-5 text-ab-muted">{c.teaser}</span> : null}
              </span>
            </Link>
          ))}
          <Link href="/channels" className={more}>All courses</Link>
        </section>
      ) : null}

    </div>
  );
}
