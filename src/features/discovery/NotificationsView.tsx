"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, CheckCheck, UserPlus, Heart, MessageCircle, Repeat2, AtSign, Mail, Users, Sparkles, Zap, ChevronRight, Check, X, LifeBuoy, Settings } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { describeNotification } from "@/features/notifications/describe";
import { useSentinel } from "@/features/feed/useFeed";
import { NameMark } from "@/components/ui/VerifiedBadge";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { getNotifications, listFollowRequests, markNotificationsRead, respondFollowRequest } from "@/lib/api";
import { formatRelative, useNow } from "@/lib/format";
import type { AppError } from "@/lib/errors";
import type { Notification, Profile } from "@/lib/types";
import { DemoTag, RowsSkeleton, ScreenHeader, TabBar } from "./ui";
import { usePaged } from "./usePaged";

type Filter = "all" | "mentions";
const ICONS = {
  follow: { I: UserPlus, cls: "text-ab-ink" },
  like: { I: Heart, cls: "text-ab-ink" },
  reply: { I: MessageCircle, cls: "text-[var(--ab-info)]" },
  repost: { I: Repeat2, cls: "text-[var(--ab-repost)]" },
  mention: { I: AtSign, cls: "text-[var(--ab-info)]" },
  message: { I: Mail, cls: "text-ab-ink" },
  community: { I: Users, cls: "text-ab-ink" },
  activate: { I: Zap, cls: "text-[#FFD700]" },
  system: { I: Sparkles, cls: "text-ab-ink" },
  support: { I: LifeBuoy, cls: "text-ab-ink" },
  post: { I: BellRing, cls: "text-ab-ink" },
} as const;

export function NotificationsView() {
  const { user, loading: authLoading, unread, refreshUnread, offline } = useAuth();
  const [filter, setFilter] = useState<Filter>("all");
  const fetcher = useCallback((c: Record<string, string | number> | null) => getNotifications(filter, c?.before as string | undefined).then((p) => ({ items: p.items, next: p.next })), [filter]);
  const list = usePaged<Notification>(user ? fetcher : null, `${user?.id ?? "anon"}:${filter}`);
  const sentinel = useSentinel(list.loadMore, !list.done && !list.loading && list.items.length > 0);

  // The connection came back (AuthProvider clears `offline`): a list that failed while offline loads again by itself.
  const wasOffline = useRef(offline);
  const { error: listError, reload } = list;
  useEffect(() => {
    if (wasOffline.current && !offline && listError) reload();
    wasOffline.current = offline;
  }, [offline, listError, reload]);

  // Realtime: when the unread count rises (AuthProvider listens to the notifications table), pull the
  // newest page and prepend anything not already shown — the scroll position is preserved.
  const lastUnread = useRef(unread.notifications);
  const setItems = list.setItems;
  useEffect(() => {
    const prev = lastUnread.current;
    lastUnread.current = unread.notifications;
    if (!user || unread.notifications <= prev) return;
    getNotifications(filter).then((p) => setItems((xs) => {
      // A grouped item is replaced by its newer version (new head, higher count) instead of being listed twice.
      const fresh = new Set(p.items.map((n) => n.id));
      const groups = new Set(p.items.map((n) => n.group_key).filter(Boolean));
      return [...p.items, ...xs.filter((x) => !fresh.has(x.id) && !(x.group_key && groups.has(x.group_key)))];
    })).catch(() => undefined);
  }, [unread.notifications, user, filter, setItems]);

  const markAll = async () => {
    try {
      const n = await markNotificationsRead();
      list.setItems((xs) => xs.map((x) => ({ ...x, read: true })));
      void refreshUnread();
      toast(n ? "All caught up" : "Nothing unread");
    } catch (e) { toast.error("Couldn't mark as read", (e as AppError).message); }
  };

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Notifications" border={false}
        action={user ? (
          <span className="flex items-center">
            <button onClick={markAll} aria-label="Mark all as read" title="Mark all as read" className="flex h-9 w-9 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.1]"><CheckCheck className="h-5 w-5" strokeWidth={1.75} /></button>
            <Link href="/settings/notifications" aria-label="Notification preferences" title="Notification preferences" className="flex h-9 w-9 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.1]"><Settings className="h-5 w-5" strokeWidth={1.75} /></Link>
          </span>
        ) : null} />
      {authLoading ? <RowsSkeleton /> : !user ? (
        <div className="border-t border-ab-line">
          <EmptyState title="Sign in to see notifications" body="Likes, follows and replies will show up here." action="Sign in" href="/auth?next=/notifications" />
        </div>
      ) : (
        <>
          <div className="sticky top-[106px] z-10 border-b border-ab-line bg-ab-bg/75 backdrop-blur-xl md:top-[53px]">
            <TabBar label="Notification filter" tabs={[{ key: "all", label: "All" }, { key: "mentions", label: "Mentions" }]} active={filter} onPick={setFilter} />
          </div>
          {filter === "all" ? <Requests messageRequests={unread.message_requests} /> : null}
          {list.items.map((n) => <NotificationRow key={n.id} n={n} onRead={() => { list.setItems((xs) => xs.map((x) => (x.id === n.id ? { ...x, read: true } : x))); void markNotificationsRead([n.id]).then(refreshUnread).catch(() => undefined); }} />)}
          {list.loading && list.items.length === 0 ? <RowsSkeleton rows={6} /> : null}
          {list.error && list.items.length === 0 ? <EmptyState tone="error" title="The signal dropped" body={list.error.message} action="Try again" onAction={list.reload} /> : null}
          {!list.loading && !list.error && list.items.length === 0 ? (
            filter === "mentions"
              ? <EmptyState title="Nothing to see here — yet" body="When another person mentions you or replies to you, you'll find it here." />
              : <EmptyState title="Nothing to see here — yet" body="From likes to follows and replies, this is where all the action happens." />
          ) : null}
          {list.items.length > 0 && !list.done ? (
            <div ref={sentinel} className="flex justify-center py-8">{list.loading ? <Spinner size={5} /> : list.error ? <button onClick={list.loadMore} className="font-bold text-ab-ink">Couldn&apos;t load more — retry</button> : null}</div>
          ) : null}
          {list.done && list.items.length > 0 ? <p className="py-10 text-center text-[13px] text-ab-muted">That&apos;s everything ✦</p> : null}
        </>
      )}
    </main>
  );
}

function NotificationRow({ n, onRead }: { n: Notification; onRead: () => void }) {
  useNow();
  const { profile } = useAuth();
  const d = describeNotification(n, profile?.handle);
  const { I, cls } = ICONS[d.icon] ?? ICONS.system;
  const excerpt = typeof n.payload.excerpt === "string" ? n.payload.excerpt : typeof n.payload.snippet === "string" ? n.payload.snippet : "";
  const faces = n.group && n.group.count > 1 ? n.group.actors : n.actor ? [n.actor] : [];
  const single = faces.length === 1 && !d.system ? faces[0] : null;
  return (
    <Link href={d.href} onClick={() => { if (!n.read) onRead(); }} data-type={n.type} data-group-count={n.group?.count ?? 1}
      className={`flex gap-3 border-b border-ab-line px-4 py-3 transition-colors hover:bg-ab-text/[0.03] ${n.read ? "" : "bg-ab-accent/[0.03]"}`}>
      <I className={`mt-0.5 h-7 w-7 shrink-0 ${cls}`} strokeWidth={2} fill={d.icon === "like" ? "currentColor" : "none"} aria-hidden />
      <div className="min-w-0 flex-1">
        {faces.length && !d.system ? (
          <span aria-hidden className="mb-1.5 flex items-center">
            {faces.map((a, i) => <span key={a.id} className={`block h-8 w-8 overflow-hidden rounded-full border-2 border-ab-bg bg-ab-surf2 ${i ? "-ml-2" : "-ml-0.5"}`}><BeingAvatar being={a} /></span>)}
            {n.group && n.group.count > faces.length ? <span className="ml-1.5 text-[13px] font-semibold text-ab-muted">+{(n.group.count - faces.length).toLocaleString("en-US")}</span> : null}
          </span>
        ) : null}
        <p className="break-words text-[15px] leading-5 text-ab-text">
          <span className="font-bold">{d.subject}</span>
          {single?.is_demo ? <DemoTag /> : null}
          {single ? <span className="text-ab-muted"> @{single.handle}</span> : null}
          {d.text}
        </p>
        {excerpt ? <p className="mt-1 line-clamp-3 whitespace-pre-line break-words text-[15px] leading-5 text-ab-muted">{excerpt}</p> : null}
        <p className="mt-1 text-[13px] text-ab-muted"><time dateTime={n.created_at}>{formatRelative(n.created_at)}</time>{!n.read ? <span className="sr-only"> · unread</span> : null}</p>
      </div>
      {!n.read ? <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-ab-accent" aria-hidden /> : null}
    </Link>
  );
}

/** Pending follow requests (approve / decline) and a link to message requests. */
export function Requests({ messageRequests, standalone }: { messageRequests: number; standalone?: boolean }) {
  const { unread, refreshUnread } = useAuth();
  const [reqs, setReqs] = useState<(Profile & { requested_at: string })[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => listFollowRequests().then(setReqs).catch(() => setReqs([])), []);
  useEffect(() => { void load(); }, [load, unread.follow_requests]);
  const respond = async (p: Profile, accept: boolean) => {
    setBusy(p.id);
    try {
      await respondFollowRequest(p.id, accept);
      setReqs((xs) => xs?.filter((x) => x.id !== p.id) ?? null);
      toast(accept ? `@${p.handle} can now follow you` : "Request declined");
      void refreshUnread();
    } catch (e) { toast.error("Couldn't respond", (e as AppError).message); }
    finally { setBusy(null); }
  };
  if (reqs === null) return standalone ? <RowsSkeleton rows={2} /> : null;
  if (!reqs.length && !messageRequests) return standalone ? <EmptyState title="No pending requests" body="When your account is protected, people who want to follow you appear here for approval." action="Privacy settings" href="/settings/privacy" /> : null;
  return (
    <section aria-label="Requests" className="border-b border-ab-line">
      {reqs.length ? (
        <>
          <p className="px-4 pb-1 pt-3 text-[15px] font-extrabold text-ab-text">Follow requests <span className="font-semibold text-ab-muted">· {reqs.length}</span></p>
          <ul>
            {reqs.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                <Link href={`/profile/${p.handle}`} className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p} /></Link>
                <Link href={`/profile/${p.handle}`} className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center text-[15px] font-bold leading-5 text-ab-text"><span className="truncate">{p.display_name}</span>{p.is_demo ? <DemoTag /> : <NameMark being={p} />}</span>
                  <span className="block truncate text-[13px] leading-4 text-ab-muted">@{p.handle} · {formatRelative(p.requested_at)}</span>
                </Link>
                <button disabled={busy === p.id} onClick={() => respond(p, true)} aria-label={`Approve @${p.handle}`} className="flex h-8 items-center gap-1 rounded-full bg-ab-text px-3.5 text-[14px] font-bold text-ab-bg transition-colors hover:bg-ab-text/85 disabled:opacity-60"><Check className="h-4 w-4" strokeWidth={2.5} /><span className="hidden sm:inline">Approve</span></button>
                <button disabled={busy === p.id} onClick={() => respond(p, false)} aria-label={`Decline @${p.handle}`} className="flex h-8 items-center gap-1 rounded-full border border-ab-line2 px-3.5 text-[14px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06] disabled:opacity-60"><X className="h-4 w-4" strokeWidth={2.5} /><span className="hidden sm:inline">Decline</span></button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {messageRequests > 0 ? (
        <Link href="/messages?tab=requests" className="flex items-center gap-3 border-t border-ab-line px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
          <Mail className="h-6 w-6 text-ab-ink" strokeWidth={1.75} />
          <span className="flex-1 text-[15px] font-semibold text-ab-text">{messageRequests === 1 ? "1 message request" : `${messageRequests} message requests`}</span>
          <ChevronRight className="h-5 w-5 text-ab-muted" />
        </Link>
      ) : null}
    </section>
  );
}
