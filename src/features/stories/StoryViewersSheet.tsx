"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Eye, X } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { Spinner } from "@/components/ui/Spinner";
import type { AppError } from "@/lib/errors";
import { formatRelative, useNow } from "@/lib/format";
import { getStoryViewers, type StoryViewer, type StoryViewersPage } from "./api";

/** "Seen by N": the author-only list of beings who viewed a burst (the server refuses everyone else). */
export function StoryViewersSheet({ postId, onClose, onNavigate, onCount, tone = "dark" }: {
  postId: string; onClose: () => void; onNavigate?: () => void; onCount?: (n: number) => void; tone?: "dark" | "app";
}) {
  const now = useNow();
  const [items, setItems] = useState<StoryViewer[] | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [next, setNext] = useState<StoryViewersPage["next"]>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (cursor?: StoryViewersPage["next"]) => {
    setBusy(true); setError(null);
    try {
      const r = await getStoryViewers(postId, cursor);
      setItems((xs) => [...(cursor ? xs ?? [] : []), ...r.items]); setNext(r.next); setCount(r.count); onCount?.(r.count);
    } catch (e) { setError((e as AppError).message || "Couldn't load viewers"); }
    finally { setBusy(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId]);
  useEffect(() => { void load(); }, [load]);

  const dark = tone === "dark";
  const text = dark ? "text-white" : "text-ab-text", muted = dark ? "text-white/75" : "text-ab-muted";
  return (
    <div className={dark ? "absolute inset-0 z-30 flex items-end bg-black/50" : "fixed inset-0 z-50 flex items-end justify-center bg-ab-muted/40 md:items-center"} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Who viewed this burst" onClick={(e) => e.stopPropagation()} data-testid="story-viewers"
        className={dark ? "flex max-h-[75%] w-full flex-col rounded-t-2xl bg-[#16161f]" : "flex max-h-[80vh] w-full max-w-[480px] flex-col rounded-t-2xl bg-ab-bg md:rounded-2xl"}>
        <div className="flex h-14 shrink-0 items-center gap-2 px-4">
          <Eye className={`h-5 w-5 ${text}`} aria-hidden />
          <h2 className={`text-[17px] font-bold ${text}`} aria-live="polite">{count === null ? "Viewers" : `Seen by ${count.toLocaleString("en-US")}`}</h2>
          <button autoFocus onClick={onClose} aria-label="Close viewers" className={`ml-auto flex h-10 w-10 items-center justify-center rounded-full ${text} ${dark ? "hover:bg-white/15" : "hover:bg-ab-text/[0.1]"}`}><X className="h-5 w-5" /></button>
        </div>
        <p className={`px-4 pb-2 text-[13px] ${muted}`}>Only you can see who viewed your burst. Your own views aren&apos;t counted.</p>
        <div className="min-h-0 flex-1 overflow-y-auto pb-3">
          {items === null && !error ? <div className="flex justify-center py-8"><Spinner size={5} /></div> : null}
          {error ? <div className="px-4 py-6 text-center"><p className={`text-[15px] ${muted}`}>{error}</p><button onClick={() => load()} className={`mt-2 text-[15px] font-bold underline ${text}`}>Try again</button></div> : null}
          {items && items.length === 0 && !error ? <p className={`px-4 py-8 text-center text-[15px] ${muted}`}>No one has viewed this burst yet.</p> : null}
          <ul>
            {items?.map((v) => (
              <li key={v.id}>
                <Link href={`/profile/${v.handle}`} onClick={onNavigate} className={`flex min-h-14 items-center gap-3 px-4 py-2 ${dark ? "hover:bg-white/10" : "hover:bg-ab-text/[0.04]"}`}>
                  <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-white/10"><BeingAvatar being={v} /></span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[15px] font-bold leading-5 ${text}`}>{v.display_name}</span>
                    <span className={`block truncate text-[13px] leading-4 ${muted}`}>@{v.handle}</span>
                  </span>
                  <time dateTime={v.viewed_at} className={`shrink-0 text-[13px] ${muted}`}>{formatRelative(v.viewed_at, now)}</time>
                </Link>
              </li>
            ))}
          </ul>
          {next ? <button disabled={busy} onClick={() => load(next)} className={`w-full px-4 py-3 text-left text-[15px] font-bold ${text}`}>{busy ? "Loading…" : "Show more"}</button> : null}
        </div>
      </div>
    </div>
  );
}
