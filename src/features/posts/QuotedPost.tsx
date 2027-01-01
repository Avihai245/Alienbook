"use client";
import Link from "next/link";
import { Play } from "lucide-react";
import { Ago } from "@/components/ui/Ago";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { NameMark } from "@/components/ui/VerifiedBadge";
import { isVideoUrl } from "@/lib/api";
import type { Post } from "@/lib/types";

export function QuotedPost({ post }: { post: Post | { unavailable: true } }) {
  if ("unavailable" in post && post.unavailable) {
    return <div className="rounded-2xl border border-ab-line px-3 py-3 text-[15px] text-ab-muted">This post is unavailable.</div>;
  }
  const p = post as Post;
  return (
    <Link href={`/post/${p.id}`} onClick={(e) => e.stopPropagation()} className="block rounded-2xl border border-ab-line px-3 py-2.5 transition-colors hover:bg-ab-text/[0.03]">
      <div className="flex items-center gap-1.5 text-[15px] leading-5">
        <span className="h-5 w-5 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p.author} /></span>
        <span className="min-w-0 truncate font-bold text-ab-text">{p.author?.display_name ?? "Deleted account"}</span>
        <NameMark being={p.author} size={14} />
        <span className="min-w-0 shrink-[4] truncate text-ab-muted">@{p.author?.handle ?? "unknown"} · <Ago iso={p.created_at} /></span>
      </div>
      {p.deleted ? <p className="mt-1 text-[15px] text-ab-muted">This post was deleted.</p> : <>{p.title ? <p dir="auto" className="mt-1 line-clamp-2 break-words text-[16px] font-extrabold leading-5 text-ab-text">{p.title}</p> : null}<p dir="auto" className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-[15px] leading-5 text-ab-text">{p.content}</p></>}
      {p.media_urls?.[0] && !p.deleted ? (
        isVideoUrl(p.media_urls[0])
          ? <div className="relative mt-2 aspect-[16/9] w-full overflow-hidden rounded-xl bg-black">
              <video src={`${p.media_urls[0]}#t=0.1`} preload="metadata" muted playsInline aria-label={p.media_alt?.[0] || "Video"} className="h-full w-full object-cover" />
              <span aria-hidden className="absolute inset-0 m-auto flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white"><Play className="h-5 w-5" fill="currentColor" /></span>
            </div>
          : <img src={p.media_urls[0]} alt={p.media_alt?.[0] || ""} loading="lazy" decoding="async" className="mt-2 aspect-[16/9] w-full rounded-xl object-cover" />
      ) : null}
    </Link>
  );
}
