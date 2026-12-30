"use client";
import Link from "next/link";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Info, Lock, Phone, ShieldAlert, ShieldCheck, Video, X } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import type { DeviceIdentity } from "./crypto";
import { markConversationRead, respondMessageRequest, setBlock } from "./api";
import { useThread } from "./useThread";
import { useSafetyNumbers, type Safety } from "./useSafetyNumber";
import { DM_MEMBERS_CHANGED, memberHandles, memberNames } from "./members";
import { MessageBubble } from "./MessageBubble";
import { Composer } from "./Composer";
import { ChatInfoDrawer } from "./ChatInfoDrawer";
import { MessageReportDialog } from "./MessageReportDialog";
import { CallOverlay } from "./CallOverlay";
import { dayLabel } from "./format";
import type { ChatMessage, InboxConversation } from "./types";
import { GuideBadge } from "@/components/ui/GuideBadge";
import { useFeatureFlag } from "@/features/extras/shared/api";

function ThreadSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Loading messages">
      {[60, 40, 72, 30, 55].map((w, i) => (
        <div key={i} className={`flex ${i % 2 ? "justify-end" : "justify-start"}`}><span className="ab-skeleton block h-9 rounded-2xl" style={{ width: `${w}%`, maxWidth: 420 }} /></div>
      ))}
    </div>
  );
}

export function ChatPane({ conv, identity, uid, muted, pinned, hidden, online, draft, onToggleMute, onTogglePin, onHide, onRefresh, onRead, onLeave, onBack }: {
  conv: InboxConversation; identity: DeviceIdentity; uid: string; muted: boolean; pinned: boolean; hidden: string[]; online: boolean; draft: string | null;
  onToggleMute: () => void; onTogglePin: () => void; onHide: (messageId: string) => void;
  onRefresh: () => Promise<unknown>; onRead: () => void; onLeave: () => void; onBack: () => void;
}) {
  // members excludes me. One-to-one actions (block, call, receipts) use `peer`; everything that says who
  // can read the chat (header, safety numbers) lists every member, so nobody can hide behind members[0].
  const members = conv.members;
  const peer = members[0] ?? null;
  const multi = members.length > 1;
  const t = useThread({ conv, identity, uid, onRead, onMembersChanged: () => void onRefresh() });
  const { safety: safetyById, setVerified } = useSafetyNumbers(identity, members);
  const safetyOf = (id: string): Safety => safetyById[id] ?? { state: "loading" };
  const [showSafety, setShowSafety] = useState(false);
  const [info, setInfo] = useState(false);
  const [call, setCall] = useState<"audio" | "video" | null>(null);
  // Calls are not built yet (app_settings features.calls): no buttons that lead nowhere.
  const callsOn = useFeatureFlag("features.calls", false) === true;
  const [report, setReport] = useState<{ messageId?: string; text: string } | null>(null);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const topSentinel = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const restoreFrom = useRef<number | null>(null);

  const visible = t.messages.filter((m) => !hidden.includes(m.id));
  const pendingForMe = conv.request_state === "pending";
  const peerName = peer ? `@${peer.handle}` : "this being";

  // Keep the view pinned to the newest message unless the reader scrolled up; keep position on prepend.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (restoreFrom.current != null) { el.scrollTop = el.scrollHeight - restoreFrom.current; restoreFrom.current = null; return; }
    if (stick.current) el.scrollTop = el.scrollHeight;
  }, [visible.length, t.typing, t.status]);

  const { hasMore, loadingOlder, loadOlder, status: threadStatus } = t;
  useEffect(() => {
    const el = scroller.current, s = topSentinel.current;
    if (!el || !s || threadStatus !== "ready") return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && hasMore && !loadingOlder) {
        restoreFrom.current = el.scrollHeight - el.scrollTop;
        void loadOlder();
      }
    }, { root: el, rootMargin: "200px 0px 0px 0px" });
    io.observe(s);
    return () => io.disconnect();
  }, [hasMore, loadingOlder, loadOlder, threadStatus]);

  // Waiting for the other being to publish a key: check again now and then.
  const waitingForKey = t.missingKeys.length > 0;
  useEffect(() => {
    if (!waitingForKey) return;
    const i = setInterval(() => { void onRefresh(); }, 15000);
    return () => clearInterval(i);
  }, [waitingForKey, onRefresh]);

  const send = useCallback(async (input: Parameters<typeof t.send>[0]) => {
    stick.current = true;
    await t.send(input);
  }, [t]);

  const react = useCallback((messageId: string, emoji: string) => {
    t.toggleReaction(messageId, emoji).catch((e) => toast.error("Couldn't react", (e as AppError).message));
  }, [t]);

  const accept = async () => {
    setBusy(true);
    try {
      await respondMessageRequest(conv.id, true);
      await onRefresh();
      await markConversationRead(conv.id).catch(() => undefined);
      onRead();
      toast("Request accepted", `You can now chat with ${peerName}.`);
    } catch (e) { toast.error("Couldn't accept", (e as AppError).message); }
    finally { setBusy(false); }
  };
  const decline = async () => {
    setBusy(true);
    try { await respondMessageRequest(conv.id, false); toast("Request declined", `${peerName} can't send you more messages here.`); onLeave(); }
    catch (e) { toast.error("Couldn't decline", (e as AppError).message); }
    finally { setBusy(false); }
  };
  const block = async () => {
    if (!peer) return;
    try {
      await setBlock(peer.id, true);
      if (pendingForMe) { await respondMessageRequest(conv.id, false).catch(() => undefined); toast(`Blocked ${peerName}`); onLeave(); return; }
      await onRefresh();
      toast(`Blocked ${peerName}`, "They can't message you or see your posts.");
    } catch (e) { toast.error("Couldn't block", (e as AppError).message); }
  };
  const unblock = async () => {
    if (!peer) return;
    try { await setBlock(peer.id, false); await onRefresh(); toast(`Unblocked ${peerName}`); }
    catch (e) { toast.error("Couldn't unblock", (e as AppError).message); }
  };

  const keyChangedFor = members.filter((m) => t.keyChanged.includes(m.id));
  const safety: Safety = peer ? safetyOf(peer.id) : { state: "no-key" };
  const typingName = t.typing ? members.find((m) => m.id === t.typing)?.display_name : undefined;
  const lastMine = [...visible].reverse().find((m) => m.mine && m.status === "sent");
  const peerReadAt = peer ? t.readAt[peer.id] : undefined;
  const peerReadMs = peerReadAt ? Date.parse(peerReadAt) : 0;
  const seen = !!(lastMine && peerReadMs >= Date.parse(lastMine.createdAt));
  const peerText = (m: ChatMessage) => (m.text || "").trim();

  let notice: ReactNode = null;
  if (t.membersChanged) {
    notice = (
      <div role="alert" className="flex items-start gap-2 border-t border-ab-line px-4 py-4 text-[14px] text-ab-text">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-ab-danger" strokeWidth={2} />
        <p className="min-w-0"><span className="font-bold">{DM_MEMBERS_CHANGED}.</span> <span className="text-ab-muted">Nothing is encrypted to this chat any more. Members: {members.length ? memberHandles(members) : "none"}.</span></p>
      </div>
    );
  } else if (pendingForMe) {
    notice = (
      <div className="border-t border-ab-line px-4 py-3">
        <p className="text-[15px] font-bold text-ab-text">{peer?.display_name ?? "Someone"} wants to message you</p>
        <p className="text-[13px] text-ab-muted">You don&apos;t follow {peerName}. They won&apos;t know you&apos;ve seen this until you accept.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button type="button" disabled={busy} onClick={accept} className="h-10 rounded-full bg-ab-accent text-[14px] font-bold text-ab-onaccent disabled:opacity-50">Accept</button>
          <button type="button" disabled={busy} onClick={decline} className="h-10 rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-50">Decline</button>
          <button type="button" disabled={busy} onClick={() => setConfirmBlock(true)} className="h-10 rounded-full border border-ab-danger/50 text-[14px] font-bold text-ab-danger hover:bg-ab-danger/10 disabled:opacity-50">Block</button>
          <button type="button" disabled={busy} onClick={() => setReport({ text: visible.filter((m) => !m.mine && !m.locked).map(peerText).filter(Boolean).slice(-5).join("\n") })}
            className="h-10 rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-50">Report</button>
        </div>
      </div>
    );
  } else if (peer?.i_blocked) {
    notice = (
      <div className="flex items-center justify-between gap-3 border-t border-ab-line px-4 py-3">
        <p className="text-[14px] text-ab-muted">You blocked {peerName}. Unblock them to send messages.</p>
        <button type="button" onClick={unblock} className="h-9 shrink-0 rounded-full border border-ab-line2 px-4 text-[13px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Unblock</button>
      </div>
    );
  } else if (peer?.blocked) {
    notice = <p className="border-t border-ab-line px-4 py-4 text-center text-[14px] text-ab-muted">You can&apos;t reply to this conversation.</p>;
  } else if (peer?.request_state === "declined") {
    notice = <p className="border-t border-ab-line px-4 py-4 text-center text-[14px] text-ab-muted">{peerName} isn&apos;t accepting messages from you.</p>;
  } else if (waitingForKey) {
    notice = (
      <div className="border-t border-ab-line px-4 py-4 text-center">
        <p className="text-[14px] font-semibold text-ab-text">{peerName} hasn&apos;t set up encryption yet</p>
        <p className="mt-0.5 text-[13px] text-ab-muted">You can send encrypted messages once they open Chat on Alienbook. This checks again automatically.</p>
      </div>
    );
  }

  return (
    <>
      <div className="flex h-[64px] shrink-0 items-center gap-2.5 border-b border-ab-line px-3">
        <button type="button" onClick={onBack} aria-label="Back to chats" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08] md:hidden"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></button>
        {peer ? <Link href={`/profile/${peer.handle}`} aria-label={`Open @${peer.handle}'s profile`} className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={peer} /></Link> : null}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[17px] font-bold text-ab-text">{members.length ? memberNames(members) : "Conversation"}{members.some((m) => m.is_demo) ? <GuideBadge className="ml-1 align-[-3px]" size={14} /> : null}</h2>
          {t.membersChanged ? (
            <p className="flex items-center gap-1 truncate text-[12px] font-semibold text-ab-danger"><ShieldAlert className="h-3 w-3 shrink-0" strokeWidth={2} />Members changed · {memberHandles(members)}</p>
          ) : (
            <p className="flex items-center gap-1 truncate text-[12px] text-ab-muted"><Lock className="h-3 w-3 shrink-0" strokeWidth={2} />Encrypted · {memberHandles(members)}{!multi && peer?.request_state === "pending" ? " · Request sent" : ""}</p>
          )}
        </div>
        {peer && !multi && callsOn ? (
          <>
            <button type="button" onClick={() => setCall("audio")} aria-label="Voice call" title="Voice call" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><Phone className="h-5 w-5" strokeWidth={1.75} /></button>
            <button type="button" onClick={() => setCall("video")} aria-label="Video call" title="Video call" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><Video className="h-5 w-5" strokeWidth={1.75} /></button>
          </>
        ) : null}
        <button type="button" onClick={() => setInfo(true)} aria-label="Chat info" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><Info className="h-5 w-5" strokeWidth={1.75} /></button>
        <button type="button" onClick={() => setShowSafety((v) => !v)} aria-label="Encryption details" aria-expanded={showSafety} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><ShieldCheck className="h-5 w-5" strokeWidth={1.75} /></button>
      </div>

      {showSafety ? (
        <div className="max-h-[40vh] shrink-0 overflow-y-auto border-b border-ab-line bg-ab-surf px-4 py-3">
          <p className="text-[13px] font-bold text-ab-text">{multi ? `Safety numbers · ${members.length} members can read this chat` : "Safety number"}{!multi && safety.state === "ready" && safety.verified ? " · Verified" : ""}</p>
          {members.map((m) => {
            const s = safetyOf(m.id);
            return (
              <div key={m.id} className={multi ? "mt-2" : undefined}>
                {multi ? <p className="mt-1 truncate text-[12px] font-semibold text-ab-text">{m.display_name} <span className="font-normal text-ab-muted">@{m.handle}</span>{s.state === "ready" && s.verified ? " · Verified" : ""}</p> : null}
                {s.state === "ready" ? <p className="mt-1 break-words font-mono text-[15px] tracking-wider text-ab-ink" data-testid="safety-number">{s.number}</p>
                  : <p className="mt-1 text-[12px] text-ab-muted">{s.state === "loading" ? "Computing…" : `Not available until @${m.handle} sets up encryption.`}</p>}
              </div>
            );
          })}
          {members.some((m) => safetyOf(m.id).state === "ready") ? (
            <p className="mt-1 text-[12px] text-ab-muted">{multi ? "Compare each number with that being. Everyone listed here can read messages sent in this chat." : "Compare this number with your contact. If it matches on both devices, the conversation is secure."}</p>
          ) : null}
        </div>
      ) : null}

      {keyChangedFor.length > 0 ? (
        <div className="flex shrink-0 items-start gap-2 border-b border-ab-line bg-ab-surf px-4 py-2.5 text-[13px] text-ab-text">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-ab-ink" strokeWidth={2} />
          <p className="min-w-0 flex-1">{keyChangedFor.length === 1 ? `@${keyChangedFor[0].handle}'s safety number changed.` : `Safety numbers changed for ${memberHandles(keyChangedFor)}.`} This happens when they reset their encryption key, for example after losing their recovery code. Restoring on a new device does not change it. <button type="button" onClick={() => setShowSafety(true)} className="font-bold underline">View it</button></p>
          <button type="button" onClick={t.dismissKeyChange} aria-label="Dismiss safety number notice" className="-my-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.06]"><X className="h-4 w-4" strokeWidth={2} /></button>
        </div>
      ) : null}

      <div ref={scroller} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
        className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-4 py-4" style={{ backgroundImage: "radial-gradient(rgba(255,255,255,0.045) 1px, transparent 1px)", backgroundSize: "22px 22px", scrollBehavior: "auto" }}
        aria-label="Messages" role="log">
        <div ref={topSentinel} />
        {t.loadingOlder ? <div className="flex justify-center py-2"><Spinner size={5} label="Loading older messages" /></div> : null}
        {t.status === "loading" ? <ThreadSkeleton /> : null}
        {t.status === "error" ? <EmptyState tone="error" title="Couldn't load messages" body={t.error?.message ?? "Check your connection and try again."} action="Try again" onAction={() => void onRefresh()} /> : null}
        {t.status === "ready" && !t.hasMore && peer && !multi ? (
          <div className="flex flex-col items-center pb-3 pt-4 text-center">
            <span className="block h-24 w-24 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={peer} /></span>
            <p className="mt-3 text-[20px] font-extrabold leading-6 text-ab-text">{peer.display_name}</p>
            <Link href={`/profile/${peer.handle}`} className="mt-0.5 text-[15px] text-ab-muted hover:underline">@{peer.handle} · View profile</Link>
          </div>
        ) : null}
        {t.status === "ready" && !t.hasMore && visible.length > 0 ? (
          <p className="pb-2 pt-1 text-center text-[12px] text-ab-muted">This is the beginning of your encrypted conversation.</p>
        ) : null}
        {t.status === "ready" && visible.length === 0 ? (
          <p className="py-10 text-center text-[14px] text-ab-muted">Messages in this chat are end-to-end encrypted. No one outside, including Alienbook, can read them.</p>
        ) : null}
        {visible.map((m, i) => {
          const prev = visible[i - 1];
          const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
          return (
            <div key={m.id}>
              {newDay ? <p className="my-2 flex justify-center"><span className="rounded-full bg-ab-surf px-3 py-1 text-[12px] font-semibold text-ab-muted">{dayLabel(m.createdAt)}</span></p> : null}
              <MessageBubble m={m} conversationId={conv.id} myId={uid} peerName={peerName}
                receipt={lastMine && m.id === lastMine.id ? (seen ? "Seen" : "Sent") : null}
                seen={m.mine && peerReadMs >= Date.parse(m.createdAt)}
                canReact={!pendingForMe && !peer?.blocked && peer?.request_state !== "declined"}
                reactions={t.reactions.filter((r) => r.message_id === m.id)}
                onReact={(e) => react(m.id, e)} onDeleteForMe={() => onHide(m.id)}
                onReport={() => setReport({ messageId: m.id, text: peerText(m) })}
                onRetry={() => { t.retry(m).catch((e) => toast.error("Couldn't send", (e as AppError).message)); }} onDiscard={() => t.discard(m.id)} />
            </div>
          );
        })}
        {typingName ? <p className="pl-1 pt-1 text-[13px] text-ab-muted" aria-live="polite">{typingName} is typing…</p> : null}
      </div>

      {!multi && peer?.request_state === "pending" && !pendingForMe && !notice ? (
        <p className="shrink-0 border-t border-ab-line px-4 pt-2 text-[12px] text-ab-muted">Message request: {peerName} will see your messages in their requests and can accept or decline.</p>
      ) : null}
      {notice ?? (
        <Composer key={conv.id} initialText={draft ?? undefined} autoFocus={!!draft} onSend={send} onTyping={() => t.notifyTyping(true)}
          disabled={!online} disabledReason={!online ? "You're offline. Reconnect to send messages." : undefined} />
      )}

      {info && peer ? (
        <ChatInfoDrawer members={members} muted={muted} pinned={pinned} safety={safetyById} deviceFp={identity.fingerprint} membersChanged={t.membersChanged}
          onToggleMute={onToggleMute} onTogglePin={onTogglePin} onVerify={(id, on) => void setVerified(id, on)}
          onBlock={() => { setInfo(false); setConfirmBlock(true); }} onUnblock={() => { setInfo(false); void unblock(); }}
          onReport={() => { setInfo(false); setReport({ text: visible.filter((m) => !m.mine && !m.locked).map(peerText).filter(Boolean).slice(-5).join("\n") }); }}
          onClose={() => setInfo(false)} />
      ) : null}
      {call && peer ? <CallOverlay peer={peer} kind={call} onClose={() => setCall(null)} /> : null}
      {report ? (
        <MessageReportDialog open onClose={() => setReport(null)} messageId={report.messageId} profileId={report.messageId ? undefined : peer?.id}
          title={report.messageId ? "Report message" : `Report ${peerName}`} decryptedText={report.text} />
      ) : null}
      <ConfirmDialog open={confirmBlock} onClose={() => setConfirmBlock(false)} danger confirmLabel="Block"
        title={`Block ${peerName}?`} body="They won't be able to message you, follow you or see your posts. They won't be told." onConfirm={block} />
    </>
  );
}
