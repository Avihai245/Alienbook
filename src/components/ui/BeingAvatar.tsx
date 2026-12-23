"use client";
import { memo } from "react";

type Being = { handle?: string | null; species?: string | null; aura_color?: string | null; avatar_url?: string | null; display_name?: string | null; is_demo?: boolean | null } | null | undefined;

/** Two letters from the display name (or handle), for members who have not uploaded a picture. */
export function initialsOf(being: Being): string {
  const src = (being?.display_name || being?.handle || "").trim();
  if (!src) return "";
  const words = src.replace(/[@_.-]+/g, " ").split(/\s+/).filter(Boolean);
  const two = words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2);
  return two.toUpperCase();
}

/** Alienbook's own mark, used as the picture of every Guide account so automated profiles never pass for people. */
function GuideMark() {
  return (
    <div className="flex h-full w-full items-center justify-center rounded-full bg-[#0b1018] ring-1 ring-inset ring-white/10" title="Guide account run by Alienbook">
      <svg viewBox="0 0 64 64" className="h-[62%] w-[62%]" aria-hidden>
        <circle cx="30" cy="28" r="25" fill="#d3f82b" />
        <path d="M45 43 L57 59 L38 50 Z" fill="#d3f82b" />
        <circle cx="30" cy="26.5" r="17.5" fill="#0b1018" />
        <ellipse cx="23" cy="29" rx="3.7" ry="6.1" fill="#d3f82b" transform="rotate(-20 23 29)" />
        <ellipse cx="37" cy="29" rx="3.7" ry="6.1" fill="#d3f82b" transform="rotate(20 37 29)" />
      </svg>
    </div>
  );
}

/**
 * A member's picture: the photo they uploaded, otherwise their initials on a quiet disc.
 * Guide accounts always show the Alienbook mark.
 */
export const BeingAvatar = memo(function BeingAvatar({ being, className = "" }: { being: Being; size?: "sm" | "md" | "lg"; className?: string }) {
  if (being?.is_demo) return <div className={`h-full w-full ${className}`}><GuideMark /></div>;
  if (being?.avatar_url) {
    return <img src={being.avatar_url} alt="" loading="lazy" decoding="async" className={`h-full w-full rounded-full object-cover ${className}`} />;
  }
  const initials = initialsOf(being);
  return (
    <div aria-hidden className={`flex h-full w-full items-center justify-center rounded-full bg-ab-surf2 font-semibold text-ab-text2 [container-type:size] ${className}`}>
      <span className="text-[38cqh] leading-none">{initials}</span>
    </div>
  );
});
