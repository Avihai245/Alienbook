"use client";
// On a post, a reel or a story made in a game: one tap and you are playing it.
import Link from "next/link";
import { ChevronRight, Gamepad2 } from "lucide-react";
import type { Post } from "@/lib/types";
import { playOf } from "./play";

/** `over` is for use on top of a film, where the words are always white on dark. */
export function PlayChip({ post, over, className = "", onOpen }: { post: Pick<Post, "id" | "link_url" | "media_urls">; over?: boolean; className?: string; onOpen?: () => void }) {
  const play = post.media_urls?.length ? playOf(post.link_url, post.id) : null;
  if (!play) return null;
  return over ? (
    <Link href={play.href} onClick={(e) => { e.stopPropagation(); onOpen?.(); }} className={`inline-flex h-11 max-w-full items-center gap-2 rounded-full bg-[#d3f82b] px-4 text-[15px] font-extrabold text-[#0b0e0a] transition-transform hover:text-[#0b0e0a] active:scale-95 ${className}`}>
      <Gamepad2 className="h-5 w-5 shrink-0" aria-hidden /><span className="truncate">{play.label}</span>
    </Link>
  ) : (
    <Link href={play.href} onClick={(e) => e.stopPropagation()} className={`flex min-h-[52px] items-center gap-3 rounded-2xl border border-ab-line px-4 py-2 transition-colors hover:bg-ab-text/[0.03] ${className}`}>
      <Gamepad2 className="h-6 w-6 shrink-0 text-ab-text" aria-hidden /><span className="min-w-0 flex-1 truncate text-[16px] font-bold text-ab-text">{play.label}</span><ChevronRight className="h-5 w-5 shrink-0 text-ab-muted" aria-hidden />
    </Link>
  );
}
