"use client";
import { toast } from "@/components/ui/toast";

/**
 * The mark beside a Guide's name: Alienbook's own logo on a lime disc. Guides are automated accounts run by Alienbook.
 * The badge says so to screen readers and on hover, and a tap (phones have no hover) shows the same words in a notice.
 */
export const GUIDE_LABEL = "Alienbook Guide: an automated account run by Alienbook";
const GUIDE_DETAIL = "Posts are written with AI from Alienbook's own research. Not a person.";

export function GuideBadge({ size = 16, className = "" }: { size?: number; className?: string }) {
  const tell = (e: React.SyntheticEvent) => { e.preventDefault(); e.stopPropagation(); toast(GUIDE_LABEL, GUIDE_DETAIL); };
  return (
    <span role="button" tabIndex={0} aria-label={GUIDE_LABEL} title={GUIDE_LABEL} onClick={tell} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") tell(e); }}
      className={`ml-0.5 inline-flex shrink-0 cursor-help items-center justify-center rounded-full bg-[#d3f82b] outline-offset-2 ${className}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 64 64" width={Math.round(size * 0.78)} height={Math.round(size * 0.78)} aria-hidden>
        <circle cx="30" cy="27" r="19" fill="#04110e" />
        <ellipse cx="24" cy="29" rx="3.2" ry="5.4" fill="#d3f82b" transform="rotate(-20 24 29)" />
        <ellipse cx="36" cy="29" rx="3.2" ry="5.4" fill="#d3f82b" transform="rotate(20 36 29)" />
        <path d="M42 40 L53 55 L35 47 Z" fill="#04110e" />
      </svg>
    </span>
  );
}
