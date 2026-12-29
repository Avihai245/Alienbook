"use client";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { CenterSpinner, Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/features/auth/AuthProvider";
import { usePaged } from "@/features/discovery/usePaged";
import { useSentinel } from "@/features/feed/useFeed";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import type { Page, Post } from "@/lib/types";

type Cursor = Record<string, string | number> | null;

/** A paginated list of posts from any `{ items, next }` reader, with loading, empty and error states. */
export function PagedPosts({ id, load, empty }: { id: string; load: (c: Cursor) => Promise<Page<Post>>; empty: { title: string; body?: ReactNode; action?: string; onAction?: () => void } }) {
  const { user, loading: authLoading } = useAuth();
  const feed = usePaged<Post>(authLoading ? null : load, `${id}|${authLoading ? "wait" : user?.id ?? "guest"}`);
  const sentinel = useSentinel(feed.loadMore, !feed.done && !feed.loading && feed.items.length > 0);
  if (feed.items.length === 0) {
    if (feed.error) return <EmptyState tone="error" title="The signal dropped" body={feed.error.message} action="Try again" onAction={feed.reload} />;
    return feed.done && !feed.loading ? <EmptyState {...empty} /> : <CenterSpinner />;
  }
  return (
    <>
      {feed.items.map((p) => <TransmissionCard key={p.id} post={p} />)}
      {!feed.done ? <div ref={sentinel} className="flex justify-center py-8">{feed.loading ? <Spinner size={5} /> : feed.error ? <button onClick={feed.loadMore} className="font-bold text-ab-ink">Couldn&apos;t load more. Retry</button> : null}</div> : null}
    </>
  );
}
