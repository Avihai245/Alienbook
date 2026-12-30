"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Ban, Flag, Lock, LogOut, MessageCircle, Pencil, ShieldMinus, ShieldPlus, UserMinus, UserPlus, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import type { AppError } from "@/lib/errors";
import { addGroupMembers, removeGroupMember, renameGroup, setGroupAdmin, setMessageTimer } from "./api";
import { TIMERS } from "./events";
import { GroupAvatar } from "./GroupAvatar";
import { skippedNote } from "./NewChatDialog";
import { PeopleList } from "./PeopleList";
import type { InboxConversation, InboxMember } from "./types";
import type { Safety } from "./useSafetyNumber";
import { DM_MEMBERS_CHANGED } from "./members";
import { GuideBadge } from "@/components/ui/GuideBadge";

const PILL = "inline-flex h-9 items-center gap-1.5 rounded-full border border-ab-line2 px-3 text-[13px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-50";
const Role = ({ owner }: { owner: boolean }) => <span className="shrink-0 rounded-full bg-ab-accent/15 px-2 py-0.5 text-[12px] font-semibold text-ab-ink">{owner ? "Owner" : "Admin"}</span>;

const sw = (on: boolean) => ({
  track: "relative h-6 w-11 shrink-0 rounded-full transition-colors " + (on ? "bg-ab-accent" : "bg-ab-line2"),
  knob: "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all " + (on ? "left-[22px]" : "left-0.5"),
});

/**
 * Design M:2771-2787. For groups it is also where people are added, removed and made admins.
 * Every member (members excludes me) is listed with its own safety number, so a conversation with an
 * unexpected extra member can never look like a one-to-one chat. Block/report act on a one-to-one peer.
 */
export function ChatInfoDrawer({ conv, uid, members, muted, pinned, safety, deviceFp, membersChanged, onToggleMute, onTogglePin, onVerify, onBlock, onUnblock, onReport, onChanged, onMessage, onLeft, onClose }: {
  conv: InboxConversation; uid: string; members: InboxMember[]; muted: boolean; pinned: boolean; safety: Record<string, Safety>; deviceFp: string; membersChanged: boolean;
  onToggleMute: () => void; onTogglePin: () => void; onVerify: (memberId: string, on: boolean) => void; onBlock: () => void; onUnblock: () => void; onReport: () => void; onChanged: () => void; onMessage: (userId: string) => void; onLeft: () => void; onClose: () => void;
}) {
  const group = conv.type === "group";
  const peer = !group && members.length === 1 ? members[0] : null;
  const { profile } = useAuth();
  const owner = conv.created_by === uid, admin = owner || conv.my_role === "admin";
  const accepted = conv.request_state === "accepted";
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState<string | null>(null);
  const [person, setPerson] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const act = async (fn: () => Promise<unknown>, fail: string) => {
    setBusy(true);
    try { await fn(); onChanged(); return true; } catch (e) { toast.error(fail, (e as AppError).message); return false; } finally { setBusy(false); }
  };
  const ref = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("[role=alertdialog],.ab-dialog")) closeRef.current(); };
    document.addEventListener("keydown", k);
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    return () => { document.removeEventListener("keydown", k); prev?.focus?.(); };
  }, []);
  const m = sw(muted), p = sw(pinned);

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/55" onClick={onClose} />
      <aside ref={ref} role="dialog" aria-modal="true" aria-label="Chat info" className="absolute inset-y-0 right-0 flex w-full max-w-[400px] flex-col overflow-y-auto border-l border-ab-line bg-ab-bg">
        <div className="flex h-[53px] shrink-0 items-center gap-3 border-b border-ab-line px-3">
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><X className="h-5 w-5" strokeWidth={2} /></button>
          <p className="text-[18px] font-extrabold text-ab-text">{group ? "Group info" : peer ? "Direct chat info" : "Chat info"}</p>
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
          <div className="pb-3 pt-4">
            {group ? (
              <div className="flex flex-col items-center px-5 pb-4 text-center">
                <span className="h-24 w-24"><GroupAvatar members={members} /></span>
                {title === null ? (
                  <p className="mt-3 flex max-w-full items-center gap-1 text-[22px] font-extrabold text-ab-text"><span className="truncate">{conv.title}</span>
                    {admin && accepted ? <button type="button" onClick={() => setTitle(conv.title ?? "")} aria-label="Rename group" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08]"><Pencil className="h-4 w-4" strokeWidth={2} /></button> : null}</p>
                ) : (
                  <form className="mt-3 flex w-full gap-2" onSubmit={(e) => { e.preventDefault(); void act(() => renameGroup(conv.id, title), "Couldn't rename the group").then((ok) => { if (ok) setTitle(null); }); }}>
                    <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} aria-label="Group name" className="h-11 min-w-0 flex-1 rounded-xl border border-ab-line2 bg-ab-bg px-3 text-[16px] text-ab-text focus:border-ab-accent focus:outline-none" />
                    <button type="submit" disabled={busy || !title.trim()} className="h-11 rounded-full bg-ab-accent px-4 text-[14px] font-bold text-ab-onaccent disabled:opacity-50">Save</button>
                  </form>
                )}
              </div>
            ) : null}
            <p className="px-4 text-[13px] font-semibold text-ab-muted">{group ? `${members.length + 1} ${members.length ? "members" : "member"}` : `${members.length} members besides you`}</p>
            {group && admin && accepted ? (
              <button type="button" onClick={() => setAdding(true)} className="mt-1 flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-ab-text/[0.04]">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><UserPlus className="h-5 w-5" strokeWidth={1.9} /></span><span className="text-[15px] font-bold text-ab-text">Add people</span>
              </button>
            ) : null}
            <ul className="mt-1">
              {group && profile ? <li className="flex items-center gap-3 px-4 py-1.5"><span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={profile} /></span><span className="min-w-0 flex-1 truncate text-[15px] font-bold text-ab-text">You</span>{admin ? <Role owner={owner} /> : null}</li> : null}
              {members.map((m) => {
                const mOwner = conv.created_by === m.id, mAdmin = mOwner || m.role === "admin";
                const canRemove = group && accepted && admin && !mOwner && (!mAdmin || owner);
                const opened = person === m.id;
                return (
                  <li key={m.id}>
                    <button type="button" onClick={() => setPerson(opened ? null : m.id)} aria-expanded={opened} className="flex w-full items-center gap-3 px-4 py-1.5 text-left hover:bg-ab-text/[0.04]">
                      <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={m} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-bold text-ab-text">{m.display_name}</span>
                        <span className="block truncate text-[13px] text-ab-muted">@{m.handle}{group && m.request_state === "pending" ? " · invited" : ""}{!m.public_key ? " · hasn't opened Chat yet" : ""}</span>
                      </span>
                      {group && mAdmin ? <Role owner={mOwner} /> : null}
                    </button>
                    {opened ? (
                      <div className="flex flex-wrap gap-2 px-4 pb-2 pl-[68px] pt-1">
                        <button type="button" onClick={() => onMessage(m.id)} className={PILL}><MessageCircle className="h-4 w-4" />Message</button>
                        <Link href={`/profile/${m.handle}`} className={PILL}>Profile</Link>
                        {group && owner && accepted ? <button type="button" disabled={busy} onClick={() => void act(() => setGroupAdmin(conv.id, m.id, !mAdmin), "Couldn't change it")} className={PILL}>{mAdmin ? <ShieldMinus className="h-4 w-4" /> : <ShieldPlus className="h-4 w-4" />}{mAdmin ? "Remove as admin" : "Make admin"}</button> : null}
                        {canRemove ? <button type="button" disabled={busy} onClick={() => void act(() => removeGroupMember(conv.id, m.id), "Couldn't remove them")} className={`${PILL} text-ab-danger`}><UserMinus className="h-4 w-4" />Remove</button> : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <div className="divide-y divide-ab-line border-y border-ab-line">
          <button type="button" onClick={onToggleMute} role="switch" aria-checked={muted} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-ab-text/[0.04]">
            <span><span className="block text-[15px] font-semibold text-ab-text">Mute notifications</span><span className="block text-[13px] text-ab-muted">No alerts for this chat on any of your devices</span></span>
            <span className={m.track}><span className={m.knob} /></span>
          </button>
          <button type="button" onClick={onTogglePin} role="switch" aria-checked={pinned} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-ab-text/[0.04]">
            <span><span className="block text-[15px] font-semibold text-ab-text">Pin chat</span><span className="block text-[13px] text-ab-muted">Keep it at the top of your list</span></span>
            <span className={p.track}><span className={p.knob} /></span>
          </button>
        </div>

        <div className="px-4 pb-1 pt-4">
          <p className="text-[13px] font-semibold text-ab-muted">Encryption</p>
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
          <p className="text-[13px] font-semibold text-ab-muted">Disappearing messages</p>
          <div role="radiogroup" aria-label="Disappearing messages" className="mt-2 grid grid-cols-4 gap-1 rounded-full bg-ab-surf2 p-1">
            {TIMERS.map((t) => { const on = (conv.message_ttl ?? 0) === t.seconds; return (
              <button key={t.seconds} type="button" role="radio" aria-checked={on} disabled={busy || !accepted || (group && !admin)} onClick={() => void act(() => setMessageTimer(conv.id, t.seconds), "Couldn't change it")}
                className={`h-9 rounded-full text-[13px] font-bold disabled:cursor-default ${on ? "bg-ab-accent text-ab-onaccent" : "text-ab-text hover:bg-ab-text/[0.06]"}`}>{t.label}</button>); })}
          </div>
          <p className="mt-2 text-[13px] text-ab-muted">{group && !admin ? "Only admins can change this." : `New messages are deleted for everyone after the time you choose${group ? "" : ", for both of you"}.`}</p>
        </div>
        {peer ? <div className="mt-4 border-t border-ab-line">
          {peer.i_blocked ? (
            <button type="button" onClick={onUnblock} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]"><Ban className="h-5 w-5" strokeWidth={1.75} />Unblock @{peer.handle}</button>
          ) : (
            <button type="button" onClick={onBlock} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-danger hover:bg-ab-danger/10"><Ban className="h-5 w-5" strokeWidth={1.75} />Block @{peer.handle}</button>
          )}
          <button type="button" onClick={onReport} className="mb-8 flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-danger hover:bg-ab-danger/10"><Flag className="h-5 w-5" strokeWidth={1.75} />Report @{peer.handle}</button>
        </div> : <div className="mb-8 mt-4 border-t border-ab-line">
          {group ? <button type="button" onClick={() => setLeaving(true)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-danger hover:bg-ab-danger/10"><LogOut className="h-5 w-5" strokeWidth={1.75} />Leave group</button> : null}
          <p className="px-4 pt-2 text-[13px] text-ab-muted">To block or report a member, open their profile.</p></div>}
      </aside>
      <ConfirmDialog open={leaving} onClose={() => setLeaving(false)} danger confirmLabel="Leave group" title={`Leave ${conv.title ?? "the group"}?`} body={owner && members.length ? "Another admin or the longest-standing member becomes the owner." : members.length ? "You won't get new messages from it." : "You are the last member, so the group and its messages are deleted."}
        onConfirm={async () => { if (await act(() => removeGroupMember(conv.id, uid), "Couldn't leave the group")) onLeft(); }} />
      <Modal open={adding} onClose={() => setAdding(false)} title="Add people" width={480}>
        <PeopleList myId={uid} myHandle={profile?.handle ?? null} exclude={members.map((m) => m.id)} busyId={busy ? "-" : null}
          onPick={(p) => void act(async () => { const r = await addGroupMembers(conv.id, [p.id]); skippedNote(r.skipped); if (!r.skipped.length) toast(`Added ${p.display_name}`); }, "Couldn't add them")} />
      </Modal>
    </div>
  );
}
