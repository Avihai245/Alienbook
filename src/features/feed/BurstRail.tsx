"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { useAuth } from "@/features/auth/AuthProvider";
import { onPostCreated, onPostRemoved } from "@/features/posts/events";
import { getBursts, onStorySeen } from "@/features/stories/api";
import { StoryViewer, type StoryGroup } from "@/features/stories/StoryViewer";
import { lensById, type LensId } from "@/features/lens/lenses";
import { isVideoUrl } from "@/lib/api";
import type { Post } from "@/lib/types";

// Real lenses, shown on a portrait: a way to make the first story, also on a quiet day.
const TRY: LensId[] = ["which", "reptilian", "grey", "universe", "abduction"];

type Group = StoryGroup & { seen: boolean };

/** Groups live stories per author (oldest first inside a group): own first, then unseen, then seen. */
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

/** Stories rail backed by real Story posts (is_burst, 24h expiry). Seen state comes from the server. */
export function BurstRail() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const me = user?.id ?? null;

  const load = useCallback(() => getBursts().then((rows) => setGroups(group(rows, me))).catch(() => undefined), [me]);
  useEffect(() => { void load(); }, [load]);
  // A story I just shared (or deleted) shows up (or leaves) without a reload.
  useEffect(() => onPostCreated(({ parentId }) => { if (!parentId) void load(); }), [load]);
  useEffect(() => onPostRemoved((id) => setGroups((gs) => gs.map((g) => ({ ...g, posts: g.posts.filter((p) => p.id !== id) })).filter((g) => g.posts.length > 0))), []);
  // Rings turn "seen" as stories are viewed; the order only changes on the next load so tiles don't jump.
  useEffect(() => onStorySeen((id) => setGroups((gs) => gs.map((g) => {
    if (!g.posts.some((p) => p.id === id)) return g;
    const posts = g.posts.map((p) => (p.id === id ? { ...p, story: { seen: true, views: p.story?.views ?? null } } : p));
    return { ...g, posts, seen: posts.every((p) => p.story?.seen) };
  }))), []);

  const own = groups.find((g) => g.author.id === me);
  const tile = "group relative block h-[196px] w-[116px] overflow-hidden rounded-2xl bg-ab-surf2 text-left text-white transition-transform active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ab-accent";
  const shade = <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/35" />;
  return (
    <>
      <div className="ab-noscroll flex gap-2 overflow-x-auto scroll-smooth px-3 pt-3" role="region" aria-label="Stories">
        {user ? (
          <div className="relative shrink-0">
            <button onClick={() => (own ? setOpen(groups.indexOf(own)) : router.push("/lens"))} className={tile}
              aria-label={own ? `Your stories, ${own.posts.length} live` : "Share a story"}>
              {own ? <><Picture g={own} />{shade}</> : <><span className="absolute inset-x-0 top-0 block h-[134px] overflow-hidden [&_*]:!rounded-none"><BeingAvatar being={profile} /></span><span className="absolute inset-x-0 bottom-0 h-[62px] " style={{ background: "var(--ab-card)" }} /></>}
              <span className={`absolute inset-x-2 bottom-2.5 text-center text-[13px] font-bold leading-4 ${own ? "" : "text-ab-text"}`}>{own ? "Your story" : "Add a story"}</span>
            </button>
            <button onClick={() => router.push("/lens")} aria-label="Add a story" title="Add a story"
              className={`absolute flex h-10 w-10 items-center justify-center rounded-full border-4 bg-ab-accent text-ab-onaccent transition-transform hover:scale-110 ${own ? "right-2 top-2 border-transparent" : "left-1/2 top-[114px] -translate-x-1/2"}`} style={own ? undefined : { borderColor: "var(--ab-card)" }}>
              <Plus className="h-5 w-5" strokeWidth={3} />
            </button>
          </div>
        ) : null}
        {groups.map((g, gi) => g.author.id === me ? null : (
          <button key={g.author.id} onClick={() => setOpen(gi)} className={`${tile} shrink-0`} aria-label={`Stories by @${g.author.handle}${g.seen ? ", seen" : ", new"}`}>
            <Picture g={g} />{shade}
            <span className={`absolute left-2 top-2 block h-10 w-10 overflow-hidden rounded-full ring-[3px] ${g.seen ? "ring-white/40" : "ring-[#d3f82b]"}`}><BeingAvatar being={g.author} /></span>
            <span className="absolute inset-x-2.5 bottom-2.5 line-clamp-2 text-[13px] font-bold leading-4">{g.author.display_name}</span>
          </button>
        ))}
        {TRY.map((id) => lensById(id)!).map((l) => (
          <Link key={l.id} href={`/lens/${l.id}`} className={`${tile} shrink-0 hover:text-white`} aria-label={`Try the lens: ${l.name}`}>
            <img src={`/lenses/${l.id}.webp`} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />{shade}
            <span className="absolute inset-x-2.5 bottom-2.5 text-[13px] font-bold leading-4"><span className="block text-[#d3f82b]">Try it</span>{l.name}</span>
          </Link>
        ))}
      </div>
      {open !== null && groups[open] ? <StoryViewer groups={groups} startGroup={open} onClose={() => { setOpen(null); void load(); }} /> : null}
    </>
  );
}

/** What a story tile shows: its newest photo or video frame, or its words on the author's own colour. */
function Picture({ g }: { g: Group }) {
  const p = g.posts[g.posts.length - 1], src = p?.media_urls?.[0];
  if (src && isVideoUrl(src)) return <video src={`${src}#t=0.1`} muted playsInline preload="metadata" aria-hidden className="absolute inset-0 h-full w-full object-cover" />;
  if (src) return <img src={src} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />;
  return <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#5A2BD8] to-[#FF4A97] px-3 text-center text-[13px] font-bold leading-[17px]"><span className="line-clamp-5" dir="auto">{p?.content}</span></span>;
}
