import Link from "next/link";
import type { ReactNode } from "react";

/** The design's empty / error block: 31px extrabold title + muted body + optional pill CTA. */
export function EmptyState({ title, body, action, href, onAction, tone = "empty" }: {
  title: string; body?: ReactNode; action?: string; href?: string; onAction?: () => void; tone?: "empty" | "error";
}) {
  return (
    <div className="mx-auto max-w-[380px] px-6 py-16" role={tone === "error" ? "alert" : undefined}>
      <p className="text-[31px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">{title}</p>
      {body ? <p className="mt-2 text-[15px] leading-5 text-ab-muted">{body}</p> : null}
      {action && href ? (
        <Link href={href} className="mt-7 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover">{action}</Link>
      ) : null}
      {action && onAction ? (
        <button onClick={onAction} className="mt-7 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover">{action}</button>
      ) : null}
    </div>
  );
}
