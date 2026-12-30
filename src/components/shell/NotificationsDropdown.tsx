"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { getNotifications, markNotificationsRead } from "@/lib/api";
import { describeNotification } from "@/features/notifications/describe";
import { formatRelative } from "@/lib/format";
import type { Notification } from "@/lib/types";
import { Spinner } from "@/components/ui/Spinner";

export function NotificationsDropdown({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, profile, unread, refreshUnread } = useAuth();
  const [items, setItems] = useState<Notification[] | null>(null);
  useEffect(() => {
    if (!open || !user) return;
    let on = true;
    getNotifications("all").then((r) => on && setItems(r.items)).catch(() => on && setItems([]));
    return () => { on = false; };
  }, [open, user, unread.notifications]);
  if (!open) return null;
  const markAll = async () => { await markNotificationsRead(); setItems((x) => x?.map((n) => ({ ...n, read: true })) ?? null); void refreshUnread(); };
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div role="dialog" aria-label="Notifications" className="fixed right-4 top-14 z-50 w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-ab-line bg-ab-bg shadow-[0_0_15px_rgba(255,255,255,0.2),0_0_3px_1px_rgba(255,255,255,0.15)] lg:right-6 lg:top-16">
        <div className="flex items-center justify-between px-4 py-3">
          <h3 className="text-[17px] font-bold text-ab-text">Notifications</h3>
          {user ? <button onClick={markAll} className="text-[13px] font-medium text-ab-ink transition-opacity hover:opacity-80">Mark all read</button> : null}
        </div>
        <div className="max-h-[420px] overflow-y-auto border-t border-ab-line">
          {!user ? <p className="px-4 py-10 text-center text-[15px] text-ab-muted"><Link href="/auth" className="text-ab-ink">Sign in</Link> to see your notifications.</p> : null}
          {user && items === null ? <div className="flex justify-center py-8"><Spinner size={5} /></div> : null}
          {user && items?.length === 0 ? <p className="px-4 py-10 text-center text-[15px] text-ab-muted">Quiet for now. Likes, comments and new followers show up here.</p> : null}
          {items?.slice(0, 20).map((n) => {
            const d = describeNotification(n, profile?.handle);
            return (
              <Link key={n.id} href={d.href} onClick={() => { if (!n.read) void markNotificationsRead([n.id]).then(refreshUnread); onClose(); }}
                className="flex items-start gap-3 border-b border-ab-line px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ab-accent/10 text-ab-ink"><Sparkles className="h-4 w-4" strokeWidth={1.75} /></span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[15px] leading-5 text-ab-text"><span className="font-bold">{d.subject}</span>{d.text}</p>
                  <p className="mt-0.5 text-[13px] text-ab-muted">{formatRelative(n.created_at)}</p>
                </div>
                {!n.read ? <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-ab-accent" aria-label="Unread" /> : null}
              </Link>
            );
          })}
          {user ? <Link href="/notifications" onClick={onClose} className="block px-4 py-3 text-center text-[15px] font-semibold text-ab-ink hover:bg-ab-text/[0.03]">See all</Link> : null}
        </div>
      </div>
    </>
  );
}
