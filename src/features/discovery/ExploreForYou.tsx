"use client";
// Explore → For you, laid out like the classic Explore page: the top story across the top, then what's trending,
// popular posts, who to follow, communities, and courses to take together.
// Everything here is real: Wire stories, counted topics, real members and real posts.
import Link from "next/link";
import { useEffect, useState } from "react";
import { GraduationCap, ListChecks, Users } from "lucide-react";
import { getFeed, suggestBeings } from "@/lib/api";
import { supabase } from "@/lib/supabase/client";
import { SECTION } from "@/features/wire/sections";
import { NewsRow, TrendRow } from "@/features/trends/WhatsHappening";
import { useHappening } from "@/features/trends/useHappening";
import { PlateTile } from "@/components/ui/PlateTile";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import type { Post, Profile } from "@/lib/types";
import { newestCommunities, type CommunityCard } from "./api";
import { BeingRow, useFollowStates } from "./ui";

const h2 = "px-4 pb-1 pt-3 text-[20px] font-extrabold leading-6 tracking-[-0.01em] text-ab-text";
const more = "block border-b border-ab-line px-4 py-3 text-[15px] text-ab-ink transition-colors hover:bg-ab-text/[0.03]";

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
      setCourses(list.sort((a, b) => b.learners - a.learners || b.created_at.localeCompare(a.created_at)).slice(0, 3));
    }, () => setCourses([]));
    newestCommunities(3).then(setRooms).catch(() => setRooms([]));
    getFeed("top", null, { limit: 12 }).then((r) => setPosts(r.items.filter((p) => !p.deleted && (p.content?.length ?? 0) > 40).slice(0, 5))).catch(() => setPosts([]));
  }, []);

  const lead = h ? h.top.find((s) => s.topic === "disclosure") ?? h.top[0] : undefined;
  const news = (h?.top ?? []).filter((s) => s.id !== lead?.id).slice(0, 2);
  const trends = (h?.trends ?? []).slice(0, 5);

  return (
    <div>
      {/* The lead */}
      {h === null ? <div className="ab-skeleton aspect-[2/1] w-full" /> : lead ? (
        <Link href={`/wire/${lead.id}`} className="group relative block aspect-[2/1] max-h-[340px] w-full overflow-hidden border-b border-ab-line bg-[#05070a]" style={{ backgroundImage: PLATE }}>
          <span className="absolute inset-x-0 bottom-0 block p-4 sm:p-5">
            <span className="block text-[13px] font-semibold text-white/80">{SECTION[lead.topic] ?? "News"} · Top story</span>
            <span className="mt-1.5 line-clamp-3 block text-[22px] font-extrabold leading-[27px] tracking-[-0.01em] text-white group-hover:underline sm:text-[26px] sm:leading-[31px]">{lead.title}</span>
          </span>
        </Link>
      ) : null}

      {/* What's happening */}
      {h && (news.length || trends.length) ? (
        <section aria-label="What's happening" className="border-b border-ab-line">
          {trends.slice(0, 2).map((t, i) => <TrendRow key={t.name} t={t} rank={i + 1} />)}
          {news[0] ? <NewsRow s={news[0]} /> : null}
          {trends.slice(2).map((t, i) => <TrendRow key={t.name} t={t} rank={i + 3} />)}
          <Link href="/explore?tab=trending" className="block px-4 py-3 text-[15px] text-ab-ink transition-colors hover:bg-ab-text/[0.03]">Show more</Link>
        </section>
      ) : null}

      {/* The Truth Census */}
      <Link href="/census" className="flex items-center gap-3 border-b border-ab-line px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
        <PlateTile icon={ListChecks} size={44} />
        <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold leading-5 text-ab-text">The Truth Census</span><span className="block text-[13px] leading-[18px] text-ab-muted">Do governments tell us the truth about UFOs? Ten questions, beside what the polls say</span></span>
      </Link>

      {/* Posts */}
      {posts && posts.length ? (
        <section aria-labelledby="ex-posts">
          <h2 id="ex-posts" className={`${h2} border-b border-ab-line pb-3`}>Popular posts</h2>
          {posts.map((p) => <TransmissionCard key={p.id} post={p} />)}
          <Link href="/explore?tab=latest" className="block px-4 py-4 text-[15px] text-ab-ink transition-colors hover:bg-ab-text/[0.03]">See the latest posts</Link>
        </section>
      ) : null}
      {/* Who to follow */}
      {who && who.length ? (
        <section aria-labelledby="ex-who">
          <h2 id="ex-who" className={h2}>Who to follow</h2>
          {who.map((b) => <BeingRow key={b.id} being={b} state={follow[b.id]} />)}
          <Link href="/explore?tab=beings" className={more}>Show more</Link>
        </section>
      ) : null}

      {/* Communities */}
      {rooms && rooms.length ? (
        <section aria-labelledby="ex-rooms">
          <h2 id="ex-rooms" className={h2}>Communities</h2>
          {rooms.map((c) => (
            <Link key={c.id} href={`/communities/${c.slug}`} className="flex items-start gap-3 border-b border-ab-line px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl text-ab-onaccent" style={{ background: c.accent || "var(--ab-accent)" }}>
                {c.avatar_url ? <img src={c.avatar_url} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Users className="h-5 w-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold leading-5 text-ab-text">{c.name}</span>
                <span className="block truncate text-[13px] leading-5 text-ab-muted">{c.member_count.toLocaleString("en-US")} {c.member_count === 1 ? "member" : "members"}</span>
                {c.description ? <span className="mt-0.5 line-clamp-2 block text-[14px] leading-5 text-ab-text">{c.description}</span> : null}
              </span>
            </Link>
          ))}
          <Link href="/communities" className={more}>All communities</Link>
        </section>
      ) : null}

      {/* Learn together */}
      {courses && courses.length ? (
        <section aria-labelledby="ex-learn">
          <h2 id="ex-learn" className={h2}>Learn together</h2>
          <p className="px-4 pb-2 text-[13px] text-ab-muted">Free courses in short lessons, three questions each.</p>
          {courses.map((c) => (
            <Link key={c.id} href={`/channels/${c.id}`} className="flex items-start gap-3 border-b border-ab-line px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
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
