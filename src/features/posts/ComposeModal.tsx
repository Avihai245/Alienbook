"use client";
import { X } from "lucide-react";
import { useEffect } from "react";
import { compose, useCompose } from "@/components/shell/compose-store";
import { Composer } from "./Composer";

export function ComposeModal() {
  const s = useCompose();
  useEffect(() => {
    if (!s.open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") compose.close(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [s.open]);
  if (!s.open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-ab-muted/40 md:pt-[5vh]">
      <div className="absolute inset-0" onClick={() => compose.close()} />
      <div role="dialog" aria-modal="true" aria-label={s.replyTo ? "Reply" : "New transmission"} className="relative z-10 flex h-full w-full flex-col overflow-y-auto bg-ab-bg md:h-auto md:max-h-[90vh] md:max-w-[600px] md:rounded-2xl">
        <div className="flex h-[53px] shrink-0 items-center px-2">
          <button onClick={() => compose.close()} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.1]"><X className="h-5 w-5" strokeWidth={2} /></button>
        </div>
        <Composer variant="modal" autoFocus replyTo={s.replyTo} quote={s.quote} communityId={s.communityId} startPoll={s.poll} startMedia={s.pickMedia} startBurst={s.burst} initialText={s.text} initialMedia={s.media}
          onDone={() => compose.close()} />
      </div>
    </div>
  );
}
