"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Ban, Flag, Lock, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import type { InboxMember } from "./types";
import type { Safety } from "./useSafetyNumber";
import { DM_MEMBERS_CHANGED } from "./members";
import { GuideBadge } from "@/components/ui/GuideBadge";
import { NameMark } from "@/components/ui/VerifiedBadge";

const sw = (on: boolean) => ({
  track: "relative h-6 w-11 shrink-0 rounded-full transition-colors " + (on ? "bg-ab-accent" : "bg-ab-line2"),
  knob: "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all " + (on ? "left-[22px]" : "left-0.5"),
});

/**
 * Design M:2771-2787, for one-to-one chats. Mute and pin are settings on this device only.
 * Every member (members excludes me) is listed with its own safety number, so a conversation with an
 * unexpected extra member can never look like a one-to-one chat. Block/report act on a one-to-one peer.
 */
export function ChatInfoDrawer({ members, muted, pinned, safety, deviceFp, membersChanged, onToggleMute, onTogglePin, onVerify, onBlock, onUnblock, onReport, onClose }: {
  members: InboxMember[]; muted: boolean; pinned: boolean; safety: Record<string, Safety>; deviceFp: string; membersChanged: boolean;
  onToggleMute: () => void; onTogglePin: () => void; onVerify: (memberId: string, on: boolean) => void; onBlock: () => void; onUnblock: () => void; onReport: () => void; onClose: () => void;
}) {
  const peer = members.length === 1 ? members[0] : null;
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    return () => { document.removeEventListener("keydown", k); prev?.focus?.(); };
  }, [onClose]);
  const m = sw(muted), p = sw(pinned);

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/55" onClick={onClose} />
      <aside ref={ref} role="dialog" aria-modal="true" aria-label="Chat info" className="absolute inset-y-0 right-0 flex w-full max-w-[400px] flex-col overflow-y-auto border-l border-ab-line bg-ab-bg">
        <div className="flex h-[53px] shrink-0 items-center gap-3 border-b border-ab-line px-3">
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><X className="h-5 w-5" strokeWidth={2} /></button>
          <p className="text-[18px] font-extrabold text-ab-text">{peer ? "Direct chat info" : "Chat info"}</p>
        </div>
        {membersChanged ? (
          <p role="alert" className="mx-4 mt-4 flex items-start gap-2 rounded-xl border border-ab-danger/50 bg-ab-danger/10 p-3 text-[13px] text-ab-text">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-ab-danger" strokeWidth={2} /><span><span className="font-bold">{DM_MEMBERS_CHANGED}.</span> Nothing is encrypted to this chat any more.</span>
          </p>
        ) : null}
        {peer ? (
          <div className="flex flex-col items-center px-5 pb-4 pt-6 text-center">
            <span className="h-24 w-24 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={peer} size="lg" /></span>
            <p className="mt-3 text-[24px] font-extrabold text-ab-text">{peer.display_name}</p>
            <Link href={`/profile/${peer.handle}`} className="text-[15px] text-ab-muted hover:underline">@{peer.handle}</Link>
            {peer.is_demo ? <span className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-ab-muted"><GuideBadge size={16} />Automated account run by Alienbook</span> : null}
          </div>
        ) : (
          <div className="px-4 pb-3 pt-4">
            <p className="text-[13px] font-semibold uppercase tracking-wider text-ab-muted">{members.length} {members.length === 1 ? "member" : "members"} besides you</p>
            <ul className="mt-2 space-y-2">
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={m} /></span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-bold text-ab-text">{m.display_name}<NameMark being={m} className="ml-1 align-[-3px]" size={14} /></span>
                    <Link href={`/profile/${m.handle}`} className="block truncate text-[13px] text-ab-muted hover:underline">@{m.handle}</Link>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="divide-y divide-ab-line border-y border-ab-line">
          <button type="button" onClick={onToggleMute} role="switch" aria-checked={muted} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-ab-text/[0.04]">
            <span><span className="block text-[15px] font-semibold text-ab-text">Mute notifications</span><span className="block text-[13px] text-ab-muted">No in-app alerts for this chat on this device</span></span>
            <span className={m.track}><span className={m.knob} /></span>
          </button>
          <button type="button" onClick={onTogglePin} role="switch" aria-checked={pinned} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-ab-text/[0.04]">
            <span><span className="block text-[15px] font-semibold text-ab-text">Pin chat</span><span className="block text-[13px] text-ab-muted">Keep it at the top of your list</span></span>
            <span className={p.track}><span className={p.knob} /></span>
          </button>
        </div>

        <div className="px-4 pb-1 pt-4">
          <p className="text-[13px] font-semibold uppercase tracking-wider text-ab-muted">Encryption</p>
          <div className="mt-2 space-y-3 rounded-xl border border-ab-line bg-ab-surf p-3">
            {members.map((m) => {
              const s = safety[m.id] ?? { state: "loading" as const };
              return (
                <div key={m.id}>
                  <p className="flex items-center gap-1.5 text-[13px] font-bold text-ab-text"><ShieldCheck className="h-4 w-4 shrink-0 text-ab-ink" strokeWidth={2} /><span className="truncate">Safety number{peer ? "" : ` · @${m.handle}`}</span></p>
                  {s.state === "ready" ? (
                    <>
                      <p className="mt-1 font-mono text-[15px] tracking-wider text-ab-ink">{s.number}</p>
                      <p className="mt-1 text-[12px] text-ab-muted">{peer
                        ? `Compare this number with @${m.handle} in person or over another channel. If it matches on both devices, only the two of you can read this chat.`
                        : `Compare this number with @${m.handle} in person or over another channel.`}</p>
                      <button type="button" onClick={() => onVerify(m.id, !s.verified)} aria-label={`${s.verified ? "Clear verification for" : "Mark as verified:"} @${m.handle}`}
                        className="mt-2 h-9 rounded-full border border-ab-line2 px-4 text-[13px] font-bold text-ab-text hover:bg-ab-text/[0.06]">
                        {s.verified ? "Verified · Clear" : "Mark as verified"}
                      </button>
                    </>
                  ) : s.state === "loading" ? <p className="mt-1 text-[13px] text-ab-muted">Computing…</p>
                    : <p className="mt-1 text-[13px] text-ab-muted">Not available until @{m.handle} sets up encryption on their device.</p>}
                </div>
              );
            })}
            <p className="flex items-center gap-1.5 text-[12px] text-ab-muted"><Lock className="h-3 w-3" strokeWidth={2} />This device&apos;s key: <span className="font-mono">{deviceFp.slice(0, 16)}</span></p>
          </div>
        </div>
        <div className="px-4 pb-1 pt-4">
          <p className="text-[13px] font-semibold uppercase tracking-wider text-ab-muted">Disappearing messages</p>
          <p className="mt-1 text-[14px] text-ab-muted">Not available yet. Messages stay until you delete them for yourself.</p>
        </div>
        {peer ? <div className="mt-4 border-t border-ab-line">
          {peer.i_blocked ? (
            <button type="button" onClick={onUnblock} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]"><Ban className="h-5 w-5" strokeWidth={1.75} />Unblock @{peer.handle}</button>
          ) : (
            <button type="button" onClick={onBlock} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-danger hover:bg-ab-danger/10"><Ban className="h-5 w-5" strokeWidth={1.75} />Block @{peer.handle}</button>
          )}
          <button type="button" onClick={onReport} className="mb-8 flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-danger hover:bg-ab-danger/10"><Flag className="h-5 w-5" strokeWidth={1.75} />Report @{peer.handle}</button>
        </div> : <p className="mb-8 mt-4 border-t border-ab-line px-4 pt-3 text-[13px] text-ab-muted">To block or report a member, open their profile.</p>}
      </aside>
    </div>
  );
}
