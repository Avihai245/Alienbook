"use client";
import { useCallback, useEffect, useState } from "react";
import { Eye, Timer } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { CenterSpinner } from "@/components/ui/Spinner";
import { useAuth } from "@/features/auth/AuthProvider";
import { BackHeader } from "@/features/thread/PostDetail";
import { compose } from "@/components/shell/compose-store";
import { onPostCreated } from "@/features/posts/events";
import { fullDate, useNow } from "@/lib/format";
import { timeUntil } from "@/lib/site";
import type { Post } from "@/lib/types";
import { getMyBursts, isVideo, type ArchiveCursor } from "./api";
import { StoryViewer } from "./StoryViewer";
import { StoryViewersSheet } from "./StoryViewersSheet";

/** /stories/archive — every story I shared, live and expired. Expired stories are visible to me only. */
export function StoryArchive() {
  const { user, profile, loading: authLoading } = useAuth();
  const now = useNow();
  const [items, setItems] = useState<Post[] | null>(null);
  const [next, setNext] = useState<ArchiveCursor>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [viewers, setViewers] = useState<string | null>(null);

  const load = useCallback(async (cursor?: ArchiveCursor) => {
    setBusy(true); setError(false);
    try { const r = await getMyBursts(cursor); setItems((xs) => [...(cursor ? xs ?? [] : []), ...r.items]); setNext(r.next); }
    catch { setError(true); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { if (user) void load(); }, [user, load]);
  useEffect(() => onPostCreated(({ parentId }) => { if (!parentId) void load(); }), [load]);

  const openPost = items?.find((p) => p.id === open);
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="Story archive" sub={items ? `${items.length}${next ? "+" : ""} ${items.length === 1 ? "story" : "stories"} · only you can see this page` : undefined} />
      {authLoading ? <CenterSpinner /> : !user ? (
        <EmptyState title="Your stories, kept for you" body="Sign in to see the stories you shared." action="Sign in" href="/auth?next=/stories/archive" />
      ) : error && !items ? (
        <EmptyState tone="error" title="The signal dropped" body="We couldn't load your archive. Check your connection and try again." action="Retry" onAction={() => load()} />
      ) : items === null ? <CenterSpinner /> : items.length === 0 ? (
        <EmptyState title="No stories yet" body="A story is a photo, video or thought that disappears for others after 24 hours. Yours stay here for you." action="Share a story" onAction={() => compose.open({ burst: true, pickMedia: true })} />
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3">
            {items.map((p) => {
              const live = !!p.expires_at && new Date(p.expires_at).getTime() > now;
              const media = p.media_urls?.[0];
              const views = p.story?.views ?? 0;
              return (
                <li key={p.id} className="overflow-hidden rounded-2xl border border-ab-line">
                  <button onClick={() => setOpen(p.id)} aria-label={`Open story from ${fullDate(p.created_at)}`} className="relative block aspect-[9/14] w-full overflow-hidden bg-[#141a3a] text-left">
                    {media && isVideo(media) ? <video src={media} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                      : media ? <img src={media} alt={p.media_alt?.[0] ?? ""} loading="lazy" className="h-full w-full object-cover" />
                      : <span className="flex h-full w-full items-center justify-center bg-[radial-gradient(120%_90%_at_20%_10%,#3a1d6e_0%,#141a3a_55%,#0b0b12_100%)] p-3 text-center text-[14px] font-bold leading-5 text-white"><span className="line-clamp-6 break-words">{p.content}</span></span>}
                    <span className={`absolute left-2 top-2 flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-bold ${live ? "bg-ab-accent text-ab-onaccent" : "bg-black/70 text-white"}`}>
                      <Timer className="h-3 w-3" aria-hidden />{live ? `Live · ends ${timeUntil(p.expires_at as string, now)}` : "Expired"}
                    </span>
                  </button>
                  <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <time dateTime={p.created_at} className="min-w-0 truncate text-[13px] text-ab-muted">{new Date(p.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</time>
                    <button onClick={() => setViewers(p.id)} aria-label={`Seen by ${views}. Show viewers`} className="flex min-h-6 shrink-0 items-center gap-1 text-[13px] font-bold text-ab-ink hover:underline"><Eye className="h-4 w-4" aria-hidden />{views.toLocaleString("en-US")}</button>
                  </div>
                </li>
              );
            })}
          </ul>
          {next ? <button disabled={busy} onClick={() => load(next)} className="w-full border-t border-ab-line px-4 py-3 text-center text-[15px] font-bold text-ab-ink hover:bg-ab-text/[0.03]">{busy ? "Loading…" : "Show older stories"}</button> : null}
        </>
      )}
      {openPost && profile ? <StoryViewer groups={[{ author: openPost.author ?? profile, posts: [openPost] }]} startGroup={0} startPostId={openPost.id}
        onClose={() => setOpen(null)} onRemoved={(id) => setItems((xs) => (xs ?? []).filter((p) => p.id !== id))} /> : null}
      {viewers ? <StoryViewersSheet tone="app" postId={viewers} onClose={() => setViewers(null)}
        onCount={(n) => setItems((xs) => (xs ?? []).map((p) => (p.id === viewers ? { ...p, story: { seen: true, views: n } } : p)))} /> : null}
    </main>
  );
}
