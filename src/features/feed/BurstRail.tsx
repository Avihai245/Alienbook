"use client";
import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { compose } from "@/components/shell/compose-store";
import { useAuth } from "@/features/auth/AuthProvider";
import { onPostCreated, onPostRemoved } from "@/features/posts/events";
import { getBursts, onStorySeen } from "@/features/stories/api";
import { StoryViewer, type StoryGroup } from "@/features/stories/StoryViewer";
import type { Post } from "@/lib/types";

type Group = StoryGroup & { seen: boolean };

/** Groups live bursts per author (oldest first inside a group): own first, then unseen, then seen. */
function group(rows: Post[], me: string | null): Group[] {
  const map = new Map<string, Group>();
  for (const p of rows) {
    if (!p.author) continue;
    const g = map.get(p.author.id) ?? { author: p.author, posts: [], seen: true };
    g.posts.push(p);
    map.set(p.author.id, g);
  }
  const list = [...map.values()];
  for (const g of list) {
    g.posts.sort((a, b) => a.created_at.localeCompare(b.created_at));
    g.seen = g.posts.every((p) => p.story?.seen);
  }
  // The server already orders by circle (own, followed, discover); keep that order inside each bucket.
  return [...list.filter((g) => g.author.id === me), ...list.filter((g) => g.author.id !== me && !g.seen), ...list.filter((g) => g.author.id !== me && g.seen)];
}

/** Stories rail backed by real Burst transmissions (is_burst, 24h expiry). Seen state comes from the server. */
export function BurstRail() {
  const { user, profile } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const me = user?.id ?? null;

  const load = useCallback(() => getBursts().then((rows) => setGroups(group(rows, me))).catch(() => undefined), [me]);
  useEffect(() => { void load(); }, [load]);
  // A burst I just shared (or deleted) shows up (or leaves) without a reload.
  useEffect(() => onPostCreated(({ parentId }) => { if (!parentId) void load(); }), [load]);
  useEffect(() => onPostRemoved((id) => setGroups((gs) => gs.map((g) => ({ ...g, posts: g.posts.filter((p) => p.id !== id) })).filter((g) => g.posts.length > 0))), []);
  // Rings turn "seen" as bursts are viewed; the order only changes on the next load so tiles don't jump.
  useEffect(() => onStorySeen((id) => setGroups((gs) => gs.map((g) => {
    if (!g.posts.some((p) => p.id === id)) return g;
    const posts = g.posts.map((p) => (p.id === id ? { ...p, story: { seen: true, views: p.story?.views ?? null } } : p));
    return { ...g, posts, seen: posts.every((p) => p.story?.seen) };
  }))), []);

  // A lone "Your burst" tile reads as an empty room: show the rail only when someone else has a live burst.
  if (!groups.some((g) => g.author.id !== me)) return null;
  const own = groups.find((g) => g.author.id === me);
  const tile = "flex w-[68px] shrink-0 flex-col items-center gap-1.5 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ab-accent";
  return (
    <>
      <div className="ab-noscroll ab-fade-x flex gap-4 overflow-x-auto scroll-smooth border-b border-ab-line px-4 py-3.5" role="region" aria-label="Bursts">
        {user ? (
          <div className="relative w-[68px] shrink-0">
            <button onClick={() => (own ? setOpen(groups.indexOf(own)) : compose.open({ burst: true, pickMedia: true }))} className={tile}
              aria-label={own ? `Your bursts, ${own.posts.length} live` : "Share a burst"}>
              <span className={own ? "ab-story-seen" : "relative flex h-16 w-16 items-center justify-center ab-story-none"}>
                {own ? <span><span className="block h-[54px] w-[54px] overflow-hidden rounded-full"><BeingAvatar being={profile} /></span></span>
                  : <span className="block h-[54px] w-[54px] overflow-hidden rounded-full"><BeingAvatar being={profile} /></span>}
              </span>
              <span className="w-full truncate text-center text-[12px] text-ab-text">Your burst</span>
            </button>
            <button onClick={() => compose.open({ burst: true, pickMedia: true })} aria-label="Add a burst" title="Add a burst"
              className="absolute right-0 top-10 flex h-6 w-6 items-center justify-center rounded-full border-2 border-ab-bg bg-ab-accent text-ab-onaccent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ab-accent">
              <Plus className="h-3.5 w-3.5" strokeWidth={3} />
            </button>
          </div>
        ) : null}
        {groups.map((g, gi) => g.author.id === me ? null : (
          <button key={g.author.id} onClick={() => setOpen(gi)} className={tile} aria-label={`Bursts by @${g.author.handle}${g.seen ? ", seen" : ", new"}`}>
            <span className={g.seen ? "ab-story-seen" : "ab-story"}><span><span className="block h-[54px] w-[54px] overflow-hidden rounded-full"><BeingAvatar being={g.author} /></span></span></span>
            <span className="w-full truncate text-center text-[12px] text-ab-text">{g.author.handle}</span>
          </button>
        ))}
      </div>
      {open !== null && groups[open] ? <StoryViewer groups={groups} startGroup={open} onClose={() => { setOpen(null); void load(); }} /> : null}
    </>
  );
}
