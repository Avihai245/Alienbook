"use client";
import Link from "next/link";
import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import { Bell, BellOff, KeyRound, Lock, Pin, Search, ShieldAlert, SquarePen } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { useNow } from "@/lib/useNow";
import type { AppError } from "@/lib/errors";
import type { DeviceIdentity } from "./crypto";
import { previewOf } from "./decrypt";
import type { PushState } from "./push";
import { chatTime } from "./format";
import { dmMembersChanged, memberNames } from "./members";
import type { Channel, InboxConversation } from "./types";
import { NameMark } from "@/components/ui/VerifiedBadge";
import { GroupAvatar } from "./GroupAvatar";
import { ChannelAvatar, OfficialMark } from "./ChannelBits";

export type Filter = "all" | "unread" | "requests";

function usePreview(c: InboxConversation, identity: DeviceIdentity | null, uid: string) {
  const [text, setText] = useState<string | null>(null);
  const lm = c.last_message;
  const who = c.type === "group" && lm ? c.members.find((m) => m.id === lm.sender_id)?.display_name.split(" ")[0] : undefined;
  useEffect(() => {
    let alive = true;
    if (!lm) { setText(c.type === "group" ? `${c.members.length + 1} members` : "Say hello"); return; }
    if (!identity) { setText("Encrypted message"); return; }
    previewOf(lm, c.id, identity).then((t) => { if (alive) setText((lm.sender_id === uid ? "You: " : who ? `${who}: ` : "") + t); }).catch(() => { if (alive) setText("Encrypted message"); });
    return () => { alive = false; };
  }, [lm?.id, lm?.deleted_at, who, c.members.length, identity?.fingerprint, c.id, uid]); // eslint-disable-line react-hooks/exhaustive-deps
  return text;
}

const Row = memo(function Row({ c, active, identity, uid, muted, pinned }: { c: InboxConversation; active: boolean; identity: DeviceIdentity | null; uid: string; muted: boolean; pinned: boolean }) {
  const peer = c.members[0];
  const sub = usePreview(c, identity, uid);
  useNow();
  const unread = c.unread > 0 && c.request_state === "accepted";
  // Every member is named (members excludes me), so an unexpected extra member is visible in the list.
  const title = c.type === "group" ? c.title ?? "Group" : c.members.length ? memberNames(c.members) : c.title ?? "Conversation";
  const changed = dmMembersChanged(c);
  return (
    <Link href={`/messages/${c.id}`} aria-current={active ? "page" : undefined}
      className={`mx-2 flex items-center gap-3 rounded-2xl px-2.5 py-2.5 transition-colors hover:bg-ab-text/[0.05] ${active ? "bg-ab-text/[0.08]" : ""}`}>
      {c.type === "group" ? <span className="h-14 w-14 shrink-0"><GroupAvatar members={c.members} /></span> : <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={peer} /></span>}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={`truncate text-[16px] ${unread ? "font-extrabold" : "font-bold"} text-ab-text`}>
            {changed ? <ShieldAlert className="mr-1 inline h-4 w-4 align-[-2px] text-ab-danger" strokeWidth={2} aria-label="Members changed" /> : null}
            {title}{c.type === "dm" ? <NameMark being={peer} className="ml-1 align-[-3px]" size={14} /> : null}
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {pinned ? <Pin className="h-3.5 w-3.5 text-ab-muted" strokeWidth={2} aria-label="Pinned" /> : null}
            {muted ? <BellOff className="h-3.5 w-3.5 text-ab-muted" strokeWidth={2} aria-label="Muted" /> : null}
            <span className={`shrink-0 text-[12px] ${unread ? "font-semibold text-ab-ink" : "text-ab-muted"}`}>{chatTime(c.last_message?.created_at ?? c.last_message_at)}</span>
          </span>
        </span>
        <span className={`mt-0.5 block truncate text-[15px] ${unread ? "font-semibold text-ab-text" : "text-ab-muted"}`}>
          {sub ?? <span className="ab-skeleton inline-block h-3 w-32 rounded-full align-middle" />}
        </span>
      </span>
      {unread ? <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-ab-accent px-1.5 text-[11px] font-bold text-ab-onaccent" aria-label={`${c.unread} unread`}>{c.unread > 99 ? "99+" : c.unread}</span> : null}
    </Link>
  );
});

const ChannelRow = memo(function ChannelRow({ c, active, pinned }: { c: Channel; active: boolean; pinned: boolean }) {
  useNow();
  const unread = c.unread > 0;
  const last = c.last_post;
  return (
    <Link href={`/messages/channel/${c.slug}`} aria-current={active ? "page" : undefined} data-testid="channel-row"
      className={`mx-2 flex items-center gap-3 rounded-2xl px-2.5 py-2.5 transition-colors hover:bg-ab-text/[0.05] ${active ? "bg-ab-text/[0.08]" : ""}`}>
      <span className="h-14 w-14 shrink-0"><ChannelAvatar c={c} /></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={`truncate text-[16px] ${unread ? "font-extrabold" : "font-bold"} text-ab-text`}>{c.name}{c.official ? <OfficialMark /> : null}</span>
          <span className="flex shrink-0 items-center gap-1.5">
            {pinned ? <Pin className="h-3.5 w-3.5 text-ab-muted" strokeWidth={2} aria-label="Pinned" /> : null}
            {c.muted ? <BellOff className="h-3.5 w-3.5 text-ab-muted" strokeWidth={2} aria-label="Muted" /> : null}
            <span className={`text-[12px] ${unread ? "font-semibold text-ab-ink" : "text-ab-muted"}`}>{chatTime(channelTime(c))}</span>
          </span>
        </span>
        <span dir="auto" className={`mt-0.5 block truncate text-[15px] ${unread ? "font-semibold text-ab-text" : "text-ab-muted"}`}>{last ? last.body.replace(/\s+/g, " ") || "📷 Photo" : c.welcome ? "Welcome! Tap to see what you can do here" : c.about || "Channel"}</span>
      </span>
      {unread ? <span className={`flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${c.muted ? "bg-ab-line2 text-ab-text" : "bg-ab-accent text-ab-onaccent"}`} aria-label={`${c.unread} unread`}>{c.unread > 99 ? "99+" : c.unread}</span> : null}
    </Link>
  );
});
const channelTime = (c: Channel) => (c.last_post && (!c.joined_at || c.last_post.created_at > c.joined_at) ? c.last_post.created_at : c.joined_at ?? c.created_at);

export function ListSkeleton() {
  return (
    <div aria-label="Loading chats" role="status">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <span className="ab-skeleton h-14 w-14 shrink-0 rounded-full" />
          <span className="min-w-0 flex-1 space-y-2"><span className="ab-skeleton block h-3.5 w-1/2 rounded-full" /><span className="ab-skeleton block h-3 w-3/4 rounded-full" /></span>
        </div>
      ))}
    </div>
  );
}

export function ConversationList({ convs, channels, openSlug, push, onPush, error, onRetry, openId, identity, uid, muted, pinned, onNew, filter, onFilter, banner, onEncryption }: {
  convs: InboxConversation[] | null; channels: Channel[]; openSlug: string | null; push: PushState; onPush: () => void; error: AppError | null; onRetry: () => void; openId: string | null; identity: DeviceIdentity | null; uid: string;
  muted: string[]; pinned: string[]; onNew: () => void; filter: Filter; onFilter: (f: Filter) => void; banner?: ReactNode; onEncryption?: () => void;
}) {
  const [q, setQ] = useState("");
  const setFilter = onFilter;
  const requests = convs?.filter((c) => c.request_state === "pending") ?? [];

  const list = useMemo(() => {
    if (!convs) return null;
    const term = q.trim().toLowerCase().replace(/^@/, "");
    const chats = convs
      .filter((c) => (filter === "requests" ? c.request_state === "pending" : c.request_state === "accepted"))
      .filter((c) => filter !== "unread" || c.unread > 0)
      .filter((c) => !term || (c.title ?? "").toLowerCase().includes(term) || c.members.some((m) => m.handle.toLowerCase().includes(term) || m.display_name.toLowerCase().includes(term)))
      .map((c) => ({ id: c.id, at: c.last_message?.created_at ?? c.last_message_at, conv: c, channel: null as Channel | null }));
    const chans = filter === "requests" ? [] : channels
      .filter((c) => filter !== "unread" || c.unread > 0)
      .filter((c) => !term || `${c.name} ${c.slug}`.toLowerCase().includes(term))
      .map((c) => ({ id: c.id, at: channelTime(c), conv: null as InboxConversation | null, channel: c }));
    const pin = (id: string) => (pinned.includes(id) ? 1 : 0);
    return [...chats, ...chans].sort((a, b) => pin(b.id) - pin(a.id) || Date.parse(b.at) - Date.parse(a.at));
  }, [convs, channels, q, filter, pinned]);

  const chips: [Filter, string][] = [["all", "All"], ["unread", "Unread"],
    ...(requests.length || filter === "requests" ? [["requests", requests.length ? `Requests (${requests.length})` : "Requests"] as [Filter, string]] : [])];

  return (
    <>
      <div className="flex h-[53px] shrink-0 items-center justify-between px-4">
        <h1 className="text-[24px] font-extrabold tracking-[-0.02em] text-ab-text">Chats</h1>
        <span className="flex items-center gap-1">
          {push !== "hidden" ? <button type="button" onClick={onPush} aria-label={push === "on" ? "Turn off notifications" : "Turn on notifications"} title={push === "on" ? "Notifications are on" : "Turn on notifications"} className={`flex h-9 w-9 items-center justify-center rounded-full hover:bg-ab-text/[0.08] ${push === "on" ? "text-ab-ink" : "text-ab-text"}`}>{push === "on" ? <Bell className="h-5 w-5" fill="currentColor" strokeWidth={1.75} /> : <BellOff className="h-5 w-5" strokeWidth={1.75} />}</button> : null}
          {onEncryption ? <button type="button" onClick={onEncryption} aria-label="Encryption and devices" title="Encryption and devices" className="flex h-9 w-9 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><KeyRound className="h-5 w-5" strokeWidth={1.75} /></button> : null}
          <button type="button" onClick={onNew} aria-label="New chat" className="flex h-9 w-9 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><SquarePen className="h-5 w-5" strokeWidth={1.75} /></button>
        </span>
      </div>
      <div className="shrink-0 px-3 pb-2">
        <div className="flex h-10 items-center gap-2 rounded-full bg-ab-line px-4 focus-within:bg-ab-bg focus-within:ring-1 focus-within:ring-ab-accent">
          <Search className="h-4 w-4 shrink-0 text-ab-muted" strokeWidth={2} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" aria-label="Search chats" className="w-full bg-transparent text-[15px] text-ab-text placeholder:text-ab-muted focus:outline-none" />
        </div>
        <div className="mt-2 flex gap-1.5" role="tablist" aria-label="Filter chats">
          {chips.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
              className={`h-8 rounded-full px-3.5 text-[13px] font-semibold ${filter === k ? "bg-ab-accent/20 text-ab-ink" : "text-ab-muted hover:bg-ab-text/[0.06]"}`}>{label}</button>
          ))}
        </div>
      </div>
      <p className="flex shrink-0 items-center gap-1.5 px-4 pb-2 text-[12px] text-ab-muted"><Lock className="h-3.5 w-3.5" strokeWidth={2} />Chats and groups are end-to-end encrypted</p>
      {banner}
      {filter === "requests" ? <p className="shrink-0 px-4 pb-2 text-[13px] text-ab-muted">Message requests are from people you don&apos;t follow. They won&apos;t know you&apos;ve seen a request until you accept it.</p> : null}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {error && !convs ? <EmptyState tone="error" title="Couldn't load your chats" body={error.message} action="Try again" onAction={onRetry} /> : null}
        {!convs && !error ? <ListSkeleton /> : null}
        {convs && (convs.length > 0 || channels.length > 0 || filter === "requests") && list?.length === 0 ? (
          <p className="px-4 py-6 text-[15px] text-ab-muted">{q ? "No chats match your search." : filter === "unread" ? "You're all caught up." : filter === "requests" ? "No message requests." : "No chats here yet."}</p>
        ) : null}
{list?.map(({ id, conv: c, channel }) => channel ? <ChannelRow key={id} c={channel} active={channel.slug === openSlug} pinned={pinned.includes(id)} />
          : <Row key={id} c={c!} active={id === openId} identity={identity} uid={uid} muted={muted.includes(id) || !!c!.muted} pinned={pinned.includes(id)} />)}
        {convs && convs.length === 0 && filter === "all" && !q ? (
          <div className="px-5 py-6">
            <p className="text-[17px] font-extrabold text-ab-text">Write to anyone</p>
            <p className="mt-1 text-[14px] text-ab-muted">No phone number needed. Find people by name, or send them your chat link.</p>
            <button type="button" onClick={onNew} className="mt-3 h-10 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent">New chat</button>
          </div>
        ) : null}
      </div>
    </>
  );
}
