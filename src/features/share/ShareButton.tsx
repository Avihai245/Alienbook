"use client";
// Share a page: opens the share sheet (send to people you know, copy the link, other apps).
import { useState } from "react";
import { Share } from "lucide-react";
import { useInviteUrl } from "./invite";
import { ShareSheet } from "./ShareSheet";

/** `direct` goes straight to the phone's own share sheet where there is one. */
export function ShareButton({ url, text, className = "", compact = false, direct = false, label = "Share" }: { url: string; text: string; className?: string; compact?: boolean; direct?: boolean; label?: string }) {
  const [open, setOpen] = useState(false);
  const { url: invite, prepare } = useInviteUrl(url);
  const press = () => {
    if (direct && typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) { void navigator.share({ text, url: invite }).catch(() => undefined); return; }
    setOpen(true);
  };
  return (
    <div className={`relative inline-flex ${className}`}>
      <button type="button" onPointerDown={prepare} onFocus={prepare} onClick={press} aria-haspopup="dialog" aria-label={compact ? label : undefined} title={compact ? label : undefined}
        className={compact ? "flex h-9 w-9 items-center justify-center rounded-full border border-ab-line2 text-ab-text transition-colors hover:bg-ab-text/[0.08]" : "inline-flex h-11 items-center gap-2 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06]"}>
        <Share className="h-[18px] w-[18px]" strokeWidth={2} />{compact ? null : label}
      </button>
      {open ? <ShareSheet url={url} title={text} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
