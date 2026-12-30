"use client";
import { useEffect, useRef, useState } from "react";
import { compose, useCompose } from "@/components/shell/compose-store";
import { Composer } from "./Composer";

export function ComposeModal() {
  const s = useCompose();
  const dirty = useRef(false);
  const [leaving, setLeaving] = useState(false);
  // Text is kept as a draft; attached photos are not, so ask before they are lost.
  const tryClose = () => { if (dirty.current) setLeaving(true); else compose.close(); };
  useEffect(() => {
    if (!s.open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") tryClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden"; dirty.current = false; setLeaving(false);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [s.open]);
  if (!s.open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-ab-muted/40 md:pt-[5vh]">
      <div className="absolute inset-0" onClick={tryClose} />
      <div role="dialog" aria-modal="true" aria-label={s.replyTo ? "Reply" : "New post"} className="relative z-10 flex h-full w-full flex-col overflow-y-auto bg-ab-bg md:h-auto md:max-h-[88vh] md:min-h-[380px] md:max-w-[600px] md:rounded-2xl">
        <Composer variant="modal" autoFocus replyTo={s.replyTo} quote={s.quote} communityId={s.communityId} startPoll={s.poll} startMedia={s.pickMedia} startBurst={s.burst} initialText={s.text} initialMedia={s.media} prompt={s.prompt}
          onClose={tryClose} dirty={dirty} onDone={() => compose.close()} />
        {leaving ? (
          <div role="alertdialog" aria-label="Discard this post?" className="ab-fade absolute inset-0 z-30 flex items-center justify-center bg-black/60 p-6">
            <div className="w-full max-w-[320px] rounded-2xl bg-ab-surf p-5 text-center">
              <p className="text-[19px] font-extrabold text-ab-text">Discard your photos?</p>
              <p className="mt-1 text-[15px] leading-5 text-ab-muted">What you wrote stays as a draft.</p>
              <button autoFocus onClick={() => setLeaving(false)} className="mt-4 h-11 w-full rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent">Keep editing</button>
              <button onClick={() => compose.close()} className="mt-2 h-11 w-full rounded-full text-[15px] font-bold text-ab-danger">Discard</button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
