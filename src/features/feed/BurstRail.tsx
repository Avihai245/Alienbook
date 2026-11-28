"use client";
import { useEffect, useState } from "react";
import { Plus, X, ChevronLeft, ChevronRight } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { compose } from "@/components/shell/compose-store";
import { useAuth } from "@/features/auth/AuthProvider";
import { getBursts } from "@/lib/api-extra";
import { formatRelative } from "@/lib/format";
import type { Post, Profile } from "@/lib/types";

type Group = { author: Profile; posts: Post[]; seen: boolean };
const SEEN_KEY = "ab_story_seen";

/** Stories rail backed by real Burst transmissions (is_burst, 24h expiry). */
export function BurstRail() {
  const { user, profile } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [open, setOpen] = useState<{ g: number; i: number } | null>(null);
  useEffect(() => {
    let on = true;
    getBursts().then((rows) => {
      if (!on) return;
      let seen: string[] = [];
      try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || "[]"); } catch { /* ignore */ }
      const map = new Map<string, Group>();
      for (const p of rows) { if (!p.author) continue; const g = map.get(p.author.id) ?? { author: p.author, posts: [], seen: true }; g.posts.push(p); if (!seen.includes(p.id)) g.seen = false; map.set(p.author.id, g); }
      setGroups([...map.values()].sort((a, b) => Number(a.seen) - Number(b.seen)));
    }).catch(() => undefined);
    return () => { on = false; };
  }, [user?.id]);

  const markSeen = (id: string) => {
    try { const s: string[] = JSON.parse(localStorage.getItem(SEEN_KEY) || "[]"); if (!s.includes(id)) localStorage.setItem(SEEN_KEY, JSON.stringify([...s, id].slice(-500))); } catch { /* ignore */ }
  };
  useEffect(() => {
    if (!open) return;
    const post = groups[open.g]?.posts[open.i];
    if (post) markSeen(post.id);
    const t = setTimeout(() => step(1), 6000);
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); };
    document.addEventListener("keydown", k);
    return () => { clearTimeout(t); document.removeEventListener("keydown", k); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const step = (d: 1 | -1) => setOpen((o) => {
    if (!o) return o;
    const g = groups[o.g]; if (!g) return null;
    const i = o.i + d;
    if (i >= 0 && i < g.posts.length) return { g: o.g, i };
    const ng = o.g + d;
    if (ng < 0 || ng >= groups.length) return null;
    return { g: ng, i: d > 0 ? 0 : groups[ng].posts.length - 1 };
  });

  if (!user && groups.length === 0) return null;
  const cur = open ? groups[open.g]?.posts[open.i] : null;
  return (
    <>
      <div className="ab-noscroll ab-fade-x flex gap-4 overflow-x-auto scroll-smooth border-b border-ab-line px-4 py-3.5" aria-label="Bursts">
        {user ? (
          <button onClick={() => compose.open({ burst: true, pickMedia: true })} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
            <span className="relative flex h-16 w-16 items-center justify-center ab-story-none">
              <span className="block h-[54px] w-[54px] overflow-hidden rounded-full"><BeingAvatar being={profile} /></span>
              <span className="absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full border-2 border-ab-bg bg-ab-accent text-ab-onaccent"><Plus className="h-3 w-3" strokeWidth={3} /></span>
            </span>
            <span className="w-full truncate text-center text-[12px] text-ab-text">Your burst</span>
          </button>
        ) : null}
        {groups.map((g, gi) => (
          <button key={g.author.id} onClick={() => setOpen({ g: gi, i: 0 })} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5" aria-label={`Bursts by @${g.author.handle}`}>
            <span className={g.seen ? "ab-story-seen" : "ab-story"}><span><span className="block h-[54px] w-[54px] overflow-hidden rounded-full"><BeingAvatar being={g.author} /></span></span></span>
            <span className="w-full truncate text-center text-[12px] text-ab-text">{g.author.handle}</span>
          </button>
        ))}
      </div>
      {cur && open ? (
        <div role="dialog" aria-modal="true" aria-label="Burst viewer" className="fixed inset-0 z-[90] flex items-center justify-center bg-black">
          <div className="relative flex h-full w-full flex-col bg-black md:h-[min(92vh,860px)] md:w-auto md:aspect-[9/16] md:overflow-hidden md:rounded-2xl">
            <div className="absolute inset-x-0 top-0 z-10 flex gap-1 p-3">
              {groups[open.g].posts.map((p, i) => <span key={p.id} className="h-0.5 flex-1 overflow-hidden rounded bg-white/30"><span className="block h-full bg-white" style={{ width: i < open.i ? "100%" : i === open.i ? "100%" : "0%", transition: i === open.i ? "width 6s linear" : undefined }} /></span>)}
            </div>
            <div className="absolute inset-x-0 top-4 z-10 flex items-center gap-2 px-3 pt-3">
              <span className="h-8 w-8 overflow-hidden rounded-full"><BeingAvatar being={cur.author} /></span>
              <span className="text-[14px] font-bold text-white">{cur.author?.handle}</span>
              <span className="text-[13px] text-white/70">{formatRelative(cur.created_at)}</span>
              <button onClick={() => setOpen(null)} aria-label="Close" className="ml-auto flex h-9 w-9 items-center justify-center rounded-full text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex flex-1 items-center justify-center">
              {cur.media_urls?.[0] ? (/\.(mp4|webm|mov)(\?|$)/i.test(cur.media_urls[0]) ? <video src={cur.media_urls[0]} autoPlay playsInline muted controls className="max-h-full w-full object-contain" /> : <img src={cur.media_urls[0]} alt="" className="max-h-full w-full object-contain" />)
                : <p className="px-8 text-center text-[24px] font-bold leading-8 text-white">{cur.content}</p>}
            </div>
            {cur.media_urls?.[0] && cur.content ? <p className="absolute inset-x-0 bottom-6 px-6 text-center text-[16px] text-white [text-shadow:0_1px_8px_rgba(0,0,0,.8)]">{cur.content}</p> : null}
            <button aria-label="Previous" onClick={() => step(-1)} className="absolute inset-y-16 left-0 w-1/3"><ChevronLeft className="sr-only" /></button>
            <button aria-label="Next" onClick={() => step(1)} className="absolute inset-y-16 right-0 w-1/3"><ChevronRight className="sr-only" /></button>
          </div>
        </div>
      ) : null}
    </>
  );
}
