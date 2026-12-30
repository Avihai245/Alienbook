"use client";
// "Try this lens": under every photo and video made with one. Whoever watches is one tap from making their own.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Aperture } from "lucide-react";
import { lensOf } from "./lenses";

export function TryLens({ content, over = false, className = "", onClick }: { content: string | null | undefined; over?: boolean; className?: string; onClick?: () => void }) {
  const path = usePathname(), l = lensOf(content);
  if (!l) return null;
  return (
    <Link href={`/lens/${l.id}?next=${encodeURIComponent(path || "/feed")}`} onClick={onClick}
      className={`inline-flex h-9 max-w-full items-center gap-2 rounded-full pl-1 pr-3.5 text-[13px] font-bold transition-colors ${over ? "bg-black/45 text-white backdrop-blur-md hover:bg-black/65 hover:text-white" : "border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]"} ${className}`}>
      <span className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full" style={"css" in l.thumb ? { background: l.thumb.css } : undefined}>{"src" in l.thumb ? <img src={l.thumb.src} alt="" className="h-full w-full object-cover" /> : null}</span>
      <span className="truncate">{l.name}</span><span className={`flex shrink-0 items-center gap-1 ${over ? "text-[#d3f82b]" : "text-ab-ink"}`}><Aperture className="h-3.5 w-3.5" aria-hidden />Try it</span>
    </Link>
  );
}
