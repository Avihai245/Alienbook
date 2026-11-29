"use client";
import { useEffect, useRef, useState } from "react";
import { Smartphone, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { FeedSkeleton } from "@/features/feed/FeedView";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/toast";
import { getThread } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import type { Post } from "@/lib/types";
import { clearHistory, removeHistory, useHistory } from "./history";
import { ScreenHeader } from "./ui";

const REFRESH = 30;

/** /history — transmissions opened on THIS device (localStorage), refreshed from the server when shown. */
export function HistoryView() {
  const { user, loading } = useAuth();
  const uid = user?.id ?? "guest";
  const { items } = useHistory(uid, !loading);
  const [fresh, setFresh] = useState<Record<string, Post | null>>({});
  const [confirm, setConfirm] = useState(false);
  const asked = useRef(new Set<string>());

  // Refresh counts/visibility for the newest entries (a post may since be deleted or no longer visible).
  useEffect(() => {
    if (!items?.length) return;
    const todo = items.slice(0, REFRESH).map((e) => e.id).filter((id) => !asked.current.has(id));
    if (!todo.length) return;
    todo.forEach((id) => asked.current.add(id));
    let on = true;
    (async () => {
      for (let i = 0; i < todo.length && on; i += 4) {
        const batch = await Promise.all(todo.slice(i, i + 4).map((id) => getThread(id).then((t) => [id, t.post] as const).catch(() => [id, undefined] as const)));
        if (!on) return;
        setFresh((f) => { const n = { ...f }; for (const [id, p] of batch) if (p !== undefined) n[id] = p; return n; });
      }
    })();
    return () => { on = false; };
  }, [items]);

  const visible = (items ?? []).map((e) => ({ e, post: e.id in fresh ? fresh[e.id] : e.post }));
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="History" sub="Posts you opened recently on this device"
        action={items?.length ? <button onClick={() => setConfirm(true)} className="text-[14px] font-bold text-ab-danger transition-opacity hover:opacity-80">Clear</button> : null} />
      <p className="flex items-start gap-2 border-b border-ab-line bg-ab-surf px-4 py-2.5 text-[13px] leading-[18px] text-ab-muted">
        <Smartphone className="mt-px h-4 w-4 shrink-0 text-ab-ink" aria-hidden />
        <span>Saved <b className="font-semibold text-ab-text">on this device only</b>{user ? " for this account" : ""}. It isn&apos;t sent to Alienbook or synced to your other devices.</span>
      </p>
      {items === null ? <FeedSkeleton /> : items.length === 0 ? (
        <div className="px-6 py-12"><p className="text-[26px] font-extrabold text-ab-text">Nothing here yet</p><p className="mt-2 text-[15px] text-ab-muted">Posts you open will appear here so you can find them again.</p></div>
      ) : visible.map(({ e, post }) => (
        <div key={e.id} className="relative">
          <div className="flex items-center justify-between gap-2 px-4 pt-2 text-[12px] text-ab-muted">
            <span>Opened {formatRelative(e.at)}</span>
            <button onClick={() => removeHistory(e.id, uid)} aria-label="Remove from history" className="flex h-7 items-center gap-1 rounded-full px-2 font-semibold hover:bg-ab-text/[0.06] hover:text-ab-text"><X className="h-3.5 w-3.5" />Remove</button>
          </div>
          {post ? <TransmissionCard post={post} /> : (
            <div className="border-b border-ab-line px-4 pb-4 pt-1 text-[15px] text-ab-muted">This transmission is no longer available. It may have been deleted, or its author limits who can see it.</div>
          )}
        </div>
      ))}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} danger confirmLabel="Clear history" title="Clear history?"
        body="This removes the list of posts you opened from this device. Posts themselves aren't affected."
        onConfirm={() => { clearHistory(uid); toast("History cleared"); }} />
    </main>
  );
}
