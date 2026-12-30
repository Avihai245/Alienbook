"use client";
// The small pieces that carry a Guide through the app: the line under its name, the frame around its teachings, the
// question it leaves behind, and its introduction on its profile.
import Link from "next/link";
import type { ReactNode } from "react";
import { MessageCircle } from "lucide-react";
import type { Post, Profile } from "@/lib/types";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import { callingOf, isTeaching, orderOf } from "./guides";
import { OrderArt, OrderMark } from "./OrderArt";

export function GuideLine({ being }: { being: Profile }) {
  const o = orderOf(being);
  return (
    <Link href="/guides" className="!min-h-0 flex w-full items-center gap-1.5 text-[13px] leading-[18px] text-ab-muted hover:underline">
      <OrderMark order={o.key} size={14} />{o.title}
    </Link>
  );
}

/** Around a Guide's own words. Any other post passes through untouched. */
export function TeachingFrame({ post, children }: { post: Post; children: ReactNode }) {
  if (!isTeaching(post) || !post.author) return <>{children}</>;
  const o = orderOf(post.author);
  return (
    <div data-teaching className="relative mt-2 overflow-hidden rounded-2xl border border-white/10 bg-[#05070a] px-4 pb-4 pt-3.5 [--ab-ink:#d3f82b] [--ab-muted:#a9b0b8] [--ab-text:#fff]">
      <OrderArt order={o.key} seed={post.id} className="absolute inset-0 h-full w-full opacity-60" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#05070a] via-[#05070a]/85 to-[#05070a]/40" />
      <div className="relative">
        <p className="mb-2 flex items-center gap-2 text-[12px] font-bold uppercase leading-4 tracking-[0.14em]" style={{ color: o.color }}><OrderMark order={o.key} />Teaching<span className="font-medium normal-case tracking-normal text-white/75">In character, no sources listed</span></p>
        <div className="[&>p]:text-[17px] [&>p]:leading-[25px]">{children}</div>
      </div>
    </div>
  );
}

export function GuideQuestion({ postId, question }: { postId: string; question: string }) {
  return (
    <Link href={`/post/${postId}`} className="mt-2 flex items-start gap-2.5 rounded-2xl border border-ab-line px-3.5 py-3 transition-colors hover:bg-ab-text/[0.03]">
      <MessageCircle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-ab-ink" strokeWidth={2} aria-hidden />
      <span className="min-w-0"><span dir="auto" className="block text-[15px] font-semibold leading-5 text-ab-text">{question}</span><span className="mt-0.5 block text-[13px] leading-[18px] text-ab-muted">What do you think?</span></span>
    </Link>
  );
}

export function GuideIntro({ being }: { being: Profile }) {
  const o = orderOf(being);
  return (
    <div className="relative mt-3 overflow-hidden rounded-2xl bg-[#05070a] p-4 text-white">
      <OrderArt order={o.key} seed={being.id} className="absolute inset-0 h-full w-full opacity-70" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#05070a] via-[#05070a]/80 to-transparent" />
      <div className="relative">
        <p className="flex items-center gap-2 text-[14px] font-bold leading-5" style={{ color: o.color }}><OrderMark order={o.key} size={20} />{o.title}{being.species && being.species !== "human" ? <span className="font-medium text-white/75">{SPECIES[speciesKeyFromName(being.species)].name}</span> : null}</p>
        <p dir="auto" className="mt-2 max-w-[440px] text-[18px] font-bold leading-6">{callingOf(being)}</p>
        <p className="mt-3 text-[13px] leading-[18px] text-white/80">A character and an automated account run by Alienbook. Posts are written with AI. <Link href="/guides" className="font-bold text-[#d3f82b] underline!">Meet the Guides</Link></p>
      </div>
    </div>
  );
}
