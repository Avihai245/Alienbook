"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { useFeed, useSentinel } from "@/features/feed/useFeed";
import { FeedSkeleton } from "@/features/feed/FeedView";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import { clearBookmarks, countBookmarks } from "./api";
import { ScreenHeader } from "./ui";

/** /bookmarks — "the Codex": transmissions the being saved, newest save first (server-backed). */
export function BookmarksView() {
  const { user, profile, loading: authLoading } = useAuth();
  const feed = useFeed("bookmarks", { enabled: !authLoading && !!user });
  const sentinel = useSentinel(feed.loadMore, !feed.done && !feed.loading && feed.items.length > 0);
  const [count, setCount] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { if (user) countBookmarks(user.id).then(setCount).catch(() => setCount(null)); }, [user, feed.items.length]);

  const sub = !user ? "Your Codex" : count === null ? (profile ? `@${profile.handle}` : "Your Codex") : `${count.toLocaleString()} saved ${count === 1 ? "transmission" : "transmissions"}`;
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Bookmarks" sub={sub} border={false}
        action={user && feed.items.length > 0 ? <button onClick={() => setConfirm(true)} className="text-[14px] font-bold text-ab-danger transition-opacity hover:opacity-80">Clear all</button> : null} />
      {authLoading ? <FeedSkeleton /> : !user ? (
        <EmptyState title="Save posts for later" body="Sign in to bookmark posts and find them again on any device." action="Sign in" href="/auth?next=/bookmarks" />
      ) : (
        <>
          {feed.items.map((p) => <TransmissionCard key={p.id} post={p} />)}
          {feed.loading && feed.items.length === 0 ? <FeedSkeleton /> : null}
          {feed.error && feed.items.length === 0 ? <EmptyState tone="error" title="The signal dropped" body={feed.error.message} action="Try again" onAction={feed.reload} /> : null}
          {!feed.loading && !feed.error && feed.items.length === 0 ? <EmptyState title="Save posts for later" body="Bookmark posts to easily find them again in the future." /> : null}
          {feed.items.length > 0 && !feed.done ? <div ref={sentinel} className="flex justify-center py-8">{feed.loading ? <Spinner size={5} /> : null}</div> : null}
        </>
      )}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} danger confirmLabel="Clear all" title="Clear all bookmarks?"
        body="This removes every transmission from your Codex. It can't be undone."
        onConfirm={async () => {
          if (!user) return;
          try { await clearBookmarks(user.id); feed.setItems([]); setCount(0); toast("Bookmarks cleared"); }
          catch (e) { toast.error("Couldn't clear bookmarks", (e as AppError).message); }
        }} />
    </main>
  );
}
