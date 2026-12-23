"use client";
import Link from "next/link";
import { Play } from "lucide-react";
import { isVideoUrl } from "@/lib/api";
import type { Post } from "@/lib/types";
import { GuideBadge } from "@/components/ui/GuideBadge";

/** Photos: the design's dense 3-column grid (`gap-0.5`, every 11th tile 2×2). */
export function PhotoGrid({ posts }: { posts: Post[] }) {
  const tiles = posts.flatMap((p) => {
    const img = p.media_urls.find((u) => !isVideoUrl(u));
    return img ? [{ p, img }] : [];
  });
  return (
    <div className="grid grid-cols-3 gap-0.5" style={{ gridAutoFlow: "dense" }}>
      {tiles.map(({ p, img }, i) => (
        <Link key={p.id} href={`/post/${p.id}`} aria-label={`Photo by @${p.author?.handle ?? "unknown"}`}
          className={`group relative block overflow-hidden bg-ab-surf2 ${i % 11 === 0 ? "col-span-2 row-span-2" : ""} aspect-square`}>
          <img src={img} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
          <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2 pb-1.5 pt-6 text-[12px] font-semibold text-white">
            @{p.author?.handle ?? "unknown"}{p.author?.is_demo ? <GuideBadge className="ml-1 align-[-3px]" size={14} /> : null}
          </span>
        </Link>
      ))}
    </div>
  );
}

/** Videos: `sm:grid-cols-2`, `aspect-[4/5]` players with the author and caption under each. */
export function VideoGrid({ posts }: { posts: Post[] }) {
  const tiles = posts.flatMap((p) => {
    const v = p.media_urls.find((u) => isVideoUrl(u));
    return v ? [{ p, v }] : [];
  });
  return (
    <div className="grid gap-0.5 sm:grid-cols-2">
      {tiles.map(({ p, v }) => (
        <div key={p.id} className="bg-ab-surf">
          <div className="relative">
            <video src={v} preload="metadata" muted playsInline controls className="aspect-[4/5] w-full bg-black object-cover" aria-label={`Video by @${p.author?.handle ?? "unknown"}`} />
            <Play className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-white/80" aria-hidden />
          </div>
          <Link href={`/post/${p.id}`} className="block px-3 py-2.5">
            <span className="block truncate text-[14px] font-bold text-ab-text">{p.author?.display_name ?? "Unknown account"} <span className="font-normal text-ab-muted">@{p.author?.handle}</span>{p.author?.is_demo ? <GuideBadge className="ml-1 align-[-3px]" size={14} /> : null}</span>
            {p.content ? <span className="block truncate text-[13px] text-ab-muted">{p.content.slice(0, 90)}</span> : null}
          </Link>
        </div>
      ))}
    </div>
  );
}

export function hasPhoto(p: Post) { return p.media_urls?.some((u) => !isVideoUrl(u)); }
export function hasVideo(p: Post) { return p.media_urls?.some((u) => isVideoUrl(u)); }
