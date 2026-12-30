"use client";
// /pages: the official pages, each with its picture, what it publishes and a Follow button. PagesRail is the short row
// of the same pages for the news front page.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuth } from "@/features/auth/AuthProvider";
import { myFollowStates, type FollowState } from "@/features/discovery/api";
import { FollowButton } from "@/features/discovery/ui";
import { BackHeader } from "@/features/thread/PostDetail";
import { onFollowChanged } from "@/features/posts/events";
import { supabase } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { PAGE_LIST, type OfficialPage } from "./pages";
import { PageSeal } from "./PageParts";

type Row = { page: OfficialPage; being: Profile; state?: FollowState };

function useOfficialPages() {
  const { user } = useAuth();
  const uid = user?.id;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    const { data, error } = await supabase().from("profiles").select("id,handle,display_name,species,aura_color,avatar_url,is_demo,bio,followers_count,posts_count").eq("is_demo", true).in("handle", PAGE_LIST.map((p) => p.handle));
    if (error) { setFailed(true); return; }
    const found = (data ?? []) as Profile[];
    const states = uid ? await myFollowStates(uid, found.map((f) => f.id)).catch(() => ({}) as Record<string, FollowState>) : {} as Record<string, FollowState>;
    setRows(PAGE_LIST.flatMap((page) => { const being = found.find((f) => f.handle === page.handle); return being ? [{ page, being, state: states[being.id] }] : []; }));
  }, [uid]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => onFollowChanged(({ userId, state }) => setRows((all) => all?.map((r) => (r.being.id === userId ? { ...r, state } : r)) ?? all)), []);
  return { rows, failed, load };
}

const Logo = ({ page, className }: { page: OfficialPage; className: string }) => <img src={`/pages/${page.handle}.png`} alt="" loading="lazy" decoding="async" className={`shrink-0 rounded-full object-cover ${className}`} />;

export function PagesView() {
  const { rows, failed, load } = useOfficialPages();
  return (
    <main className="ab-page min-h-screen border-ab-line pb-16 md:border-x">
      <BackHeader title="Official pages" />
      <header className="ab-card">
        <h1 className="font-display text-[28px] font-extrabold leading-[1.12] tracking-[-0.02em] text-ab-text sm:text-[34px]">Follow what you are curious about</h1>
        <p className="mt-2 text-[16px] leading-6 text-ab-text2">These pages belong to Alienbook. They are automated and written with AI, and every story lists its sources.</p>
      </header>
      {failed ? <EmptyState tone="error" title="Couldn't load the pages" action="Try again" onAction={() => void load()} /> : null}
      {rows ? rows.map(({ page, being, state }) => (
        <article key={page.handle} className="ab-card !p-0 overflow-hidden">
          <Link href={`/profile/${page.handle}`} aria-hidden tabIndex={-1} className="block h-[120px] bg-cover bg-center sm:h-[150px]" style={{ backgroundImage: `url("/guides/photos/${page.banner}.jpg")` }} />
          <div className="flex items-start gap-2.5 px-4 pb-4 pt-3 sm:px-5">
            <Link href={`/profile/${page.handle}`} aria-hidden tabIndex={-1} className="-mt-9"><Logo page={page} className="h-16 w-16 ring-4 sm:h-[72px] sm:w-[72px] ring-[var(--ab-card)]" /></Link>
            <div className="min-w-0 flex-1">
              <h2 className="text-[18px] sm:text-[19px] font-extrabold leading-6 text-ab-text"><Link href={`/profile/${page.handle}`} className="!min-h-0 min-w-0 hover:underline">{page.name.split(" ").slice(0, -1).join(" ")} <span className="whitespace-nowrap">{page.name.split(" ").at(-1)}<PageSeal size={17} className="ml-1 align-[-3px]" /></span></Link></h2>
              <p className="text-[14px] leading-5 text-ab-muted">{page.subject}</p>
            </div>
            <FollowButton being={being} state={state} />
          </div>
          <p className="px-4 pb-5 text-[16px] leading-6 text-ab-text sm:px-5">{page.about}</p>
        </article>
      )) : failed ? null : <div aria-hidden>{[0, 1, 2].map((i) => <div key={i} className="ab-card"><div className="ab-skeleton h-32 rounded-2xl" /></div>)}</div>}
    </main>
  );
}

export function PagesRail() {
  return (
    <nav aria-label="Official pages" className="border-b border-ab-line py-4">
      <div className="flex items-baseline justify-between px-5"><h2 className="text-[18px] font-extrabold text-ab-text">Our pages</h2><Link href="/pages" className="text-[15px] font-semibold text-ab-ink">Follow them</Link></div>
      <ul className="ab-noscroll mt-3 flex gap-4 overflow-x-auto px-5">
        {PAGE_LIST.filter((p) => p.handle !== "alienbook").map((p) => (
          <li key={p.handle}><Link href={`/profile/${p.handle}`} className="flex w-[84px] flex-col items-center gap-1.5 text-center"><Logo page={p} className="h-16 w-16" /><span className="text-[13px] font-semibold leading-4 text-ab-text">{p.name}</span></Link></li>
        ))}
      </ul>
    </nav>
  );
}
