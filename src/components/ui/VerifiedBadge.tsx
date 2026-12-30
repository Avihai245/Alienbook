"use client";
import type { ReactNode } from "react";
import { toast } from "@/components/ui/toast";
import { PageSeal } from "@/features/pages/PageParts";
import { pageOf } from "@/features/pages/pages";
import { GuideBadge } from "./GuideBadge";

type Mark = "blue" | "gold";
const COLOR: Record<Mark, string> = { blue: "#1d9bf0", gold: "#d9a520" };
const LABEL: Record<Mark, string> = { blue: "Verified member", gold: "Verified member, Authority" };
/** Said plainly, so the check is never taken for an identity check. */
const DETAIL = "This account has an Alienbook membership. We haven't checked who is behind it.";

/** The check itself, without behaviour (plan cards, previews). */
export function CheckMark({ mark = "blue", size = 18, className = "" }: { mark?: Mark; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden className={`shrink-0 ${className}`}>
      <path fill={COLOR[mark]} d="M12 1.2l2.7 2.1 3.4-.4 1.3 3.2 3.1 1.4-.5 3.4 2 2.8-2.2 2.6.3 3.4-3.2 1.2-1.6 3-3.4-.6L12 24l-2.9-1.7-3.4.6-1.6-3-3.2-1.2.3-3.4L-1 12.7l2-2.8-.5-3.4 3.1-1.4 1.3-3.2 3.4.4z" transform="translate(1.1 .55) scale(.91)" />
      <path fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" d="M7.4 12.4l3.1 3.1 6.1-6.6" />
    </svg>
  );
}

/** The check beside a member's name. A tap says what it means, like the Guide mark. */
export function VerifiedBadge({ mark, size = 16, className = "" }: { mark: Mark; size?: number; className?: string }) {
  const tell = (e: React.SyntheticEvent) => { e.preventDefault(); e.stopPropagation(); toast(LABEL[mark], DETAIL); };
  return (
    <span role="button" tabIndex={0} aria-label={LABEL[mark]} title={LABEL[mark]} onClick={tell} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") tell(e); }}
      className={`ml-0.5 inline-flex shrink-0 cursor-help items-center justify-center rounded-full outline-offset-2 ${className}`} style={{ width: size, height: size }}>
      <CheckMark mark={mark} size={size} />
    </span>
  );
}

/** A name on one line with its mark. When space runs out only the name shortens: the mark is never cut. */
export function MarkedName({ being, className = "", children }: { being: Parameters<typeof NameMark>[0]["being"]; className?: string; children: ReactNode }) {
  return <span className={`flex min-w-0 items-center gap-0.5 ${className}`}><span className="min-w-0 truncate">{children}</span><NameMark being={being} size={14} /></span>;
}

/** What stands beside a name: the seal for official pages, the Guide mark for Alienbook's other accounts, the check for members, or nothing. */
export function NameMark({ being, size, className }: { being: { handle?: string | null; is_demo?: boolean | null; verified?: Mark | null } | null | undefined; size?: number; className?: string }) {
  if (pageOf(being)) return <PageSeal size={size} className={className} />;
  if (being?.is_demo) return <GuideBadge size={size} className={className} />;
  return being?.verified ? <VerifiedBadge mark={being.verified} size={size} className={className} /> : null;
}
