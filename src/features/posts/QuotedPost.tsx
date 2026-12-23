"use client";
import Link from "next/link";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { formatRelative } from "@/lib/format";
import type { Post } from "@/lib/types";

export function QuotedPost({ post }: { post: Post | { unavailable: true } }) {
  if ("unavailable" in post && post.unavailable) {
    return <div className="rounded-2xl border border-ab-line px-3 py-3 text-[15px] text-ab-muted">This transmission is unavailable.</div>;
  }
  const p = post as Post;
  return (
    <Link href={`/post/${p.id}`} onClick={(e) => e.stopPropagation()} className="block rounded-2xl border border-ab-line px-3 py-2.5 transition-colors hover:bg-ab-text/[0.03]">
      <div className="flex items-center gap-1.5 text-[15px] leading-5">
        <span className="h-5 w-5 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p.author} /></span>
        <span className="truncate font-bold text-ab-text">{p.author?.display_name ?? "Deleted being"}</span>
        <span className="truncate text-ab-muted">@{p.author?.handle ?? "unknown"} · {formatRelative(p.created_at)}</span>
      </div>
      {p.deleted ? <p className="mt-1 text-[15px] text-ab-muted">This transmission was deleted.</p> : <p dir="auto" className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-[15px] leading-5 text-ab-text">{p.content}</p>}
      {p.media_urls?.[0] && !p.deleted ? <div className="mt-2 aspect-[16/9] w-full rounded-xl bg-cover bg-center" style={{ backgroundImage: `url("${encodeURI(p.media_urls[0])}")` }} /> : null}
    </Link>
  );
}
