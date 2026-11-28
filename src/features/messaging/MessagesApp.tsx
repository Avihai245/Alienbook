"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, KeyRound, ShieldCheck, WifiOff } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import { DeviceKeyProvider, useDeviceKey } from "./useDeviceKey";
import { onMessageInsert, useInbox } from "./useInbox";
import { useChatPrefs } from "./prefs";
import { createPortal } from "react-dom";
import { ConversationList, ListSkeleton, type Filter } from "./ConversationList";
import { ChatPane } from "./ChatPane";
import { NewChatDialog } from "./NewChatDialog";

const MAIN = "flex h-[calc(100dvh-117px)] border-ab-line md:h-screen md:border-x";

function useIsMobile() {
  return useSyncExternalStore(
    (l) => { const m = window.matchMedia("(max-width: 767px)"); m.addEventListener("change", l); return () => m.removeEventListener("change", l); },
    () => window.matchMedia("(max-width: 767px)").matches, () => false,
  );
}

function useOnline() {
  return useSyncExternalStore(
    (l) => { window.addEventListener("online", l); window.addEventListener("offline", l); return () => { window.removeEventListener("online", l); window.removeEventListener("offline", l); }; },
    () => navigator.onLine, () => true,
  );
}

export function MessagesApp() {
  const { user, loading } = useAuth();
  if (loading) return <main className={MAIN}><aside className="flex w-full flex-col md:w-[380px] md:shrink-0 md:border-r md:border-ab-line"><ListSkeleton /></aside></main>;
  if (!user) {
    return (
      <main className={MAIN}>
        <div className="mx-auto max-w-[380px] px-6 py-12">
          <p className="text-[31px] font-extrabold leading-9 text-ab-text">Sign in to chat</p>
          <p className="mt-2 text-[15px] text-ab-muted">Your messages are end-to-end encrypted on your device.</p>
          <Link href="/auth?next=%2Fmessages" className="mt-7 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent">Sign in</Link>
        </div>
      </main>
    );
  }
  return <DeviceKeyProvider userId={user.id}><Messages uid={user.id} /></DeviceKeyProvider>;
}

function KeyGate({ onBack }: { onBack: () => void }) {
  const { state, setupThisDevice, retry } = useDeviceKey();
  const [busy, setBusy] = useState(false);
  if (state.status === "loading") return <div className="flex flex-1 items-center justify-center"><ListSkeleton /></div>;
  if (state.status === "unsupported" || state.status === "error") {
    return <EmptyState tone="error" title="Encryption isn't available here" body={state.message} action="Try again" onAction={retry} />;
  }
  if (state.status !== "needs-setup") return null;
  const setup = async () => {
    setBusy(true);
    try { await setupThisDevice(); toast("Encryption is set up on this device"); }
    catch (e) { toast.error("Couldn't set up encryption", (e as AppError).message); }
    finally { setBusy(false); }
  };
  return (
    <div className="mx-auto flex max-w-[440px] flex-1 flex-col justify-center overflow-y-auto px-6 py-10">
      <button type="button" onClick={onBack} aria-label="Back to chats" className="-ml-2 mb-4 flex h-9 w-9 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08] md:hidden"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></button>
      <KeyRound className="h-12 w-12 text-ab-ink" strokeWidth={1.25} />
      <p className="mt-4 text-[26px] font-extrabold leading-8 text-ab-text">Set up encryption on this device</p>
      <p className="mt-2 text-[15px] leading-5 text-ab-muted">
        {state.reason === "other-device"
          ? "Your account's encryption key was replaced on another device since you last used this one, so this browser can no longer read new messages."
          : "Your encryption key stays on the device where you set it up and is never uploaded, so this browser doesn't have it."}
      </p>
      <ul className="mt-4 space-y-2 text-[14px] leading-5 text-ab-text2">
        <li>• Setting up here creates a new key on this device and publishes its public half.</li>
        <li>• Messages sent before now were encrypted for your old key and <b>can&apos;t be decrypted on this device</b>.</li>
        <li>• Your other device stops receiving new messages until you set it up again there.</li>
        <li>• The beings you talk to will see that your safety number changed.</li>
      </ul>
      <button type="button" disabled={busy} onClick={setup} className="mt-6 h-11 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent disabled:opacity-50">{busy ? "Setting up…" : "Set up encryption on this device"}</button>
    </div>
  );
}

function Messages({ uid }: { uid: string }) {
  const params = useParams<{ id?: string }>();
  const openId = typeof params?.id === "string" ? params.id : null;
  const router = useRouter();
  const search = useSearchParams();
  const { profile, refreshUnread } = useAuth();
  const { state: keyState, identity } = useDeviceKey();
  const inbox = useInbox(uid, openId);
  const online = useOnline();
  const { prefs, toggle, hideMessage } = useChatPrefs(uid);
  const [newOpen, setNewOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const isMobile = useIsMobile();
  // List tab: /messages?tab=requests (linked from notifications) opens the requests tab.
  const tabParam = search.get("tab");
  const [filter, setFilterState] = useState<Filter>(tabParam === "requests" || tabParam === "unread" ? tabParam : "all");
  useEffect(() => { if (tabParam === "requests" || tabParam === "unread") setFilterState(tabParam); }, [tabParam]);
  const setFilter = useCallback((f: Filter) => {
    setFilterState(f);
    if (!openId) router.replace(f === "all" ? "/messages" : `/messages?tab=${f}`, { scroll: false });
  }, [openId, router]);
  const [draft, setDraft] = useState<{ id: string; text: string } | null>(null);
  const conv = inbox.find(openId);
  // Opening a message request shows the requests tab next to it.
  const openPending = !!conv && conv.request_state === "pending";
  const wasPending = useRef(false);
  useEffect(() => {
    if (openPending) setFilterState("requests");
    else if (wasPending.current && conv?.request_state === "accepted") setFilterState("all"); // just accepted
    wasPending.current = openPending;
  }, [openPending, conv?.request_state]);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  useEffect(() => { if (keyState.status === "ready" && keyState.firstSetup) toast("Encryption is set up on this device", "Only you and the beings you talk to can read your messages."); }, [keyState]);

  // Deep link to a conversation that isn't in the list yet (new or empty chat).
  useEffect(() => {
    if (openId && conv === undefined && inbox.convs) inbox.refreshOne(openId).catch(() => undefined);
  }, [openId, conv, inbox.convs, inbox]);

  // Share-to-friend: /messages/<id>?draft=<text> pre-fills the composer once.
  useEffect(() => {
    const d = search.get("draft");
    if (openId && d) { setDraft({ id: openId, text: d.slice(0, 4000) }); router.replace(`/messages/${openId}`, { scroll: false }); }
  }, [openId, search, router]);

  // In-app alert for messages in other chats (muted chats stay quiet).
  useEffect(() => onMessageInsert((row) => {
    if (row.sender_id === uid || row.conversation_id === openId || prefsRef.current.muted.includes(row.conversation_id) || !openId) return;
    const c = inbox.convs?.find((x) => x.id === row.conversation_id);
    if (c && c.request_state !== "accepted") return;
    toast("New encrypted message", c?.members[0] ? `From @${c.members[0].handle}` : "Open Chat to read it.");
  }), [uid, openId, inbox.convs]);

  const onRead = useCallback(() => {
    if (openId) inbox.patch(openId, { unread: 0, last_read_at: new Date().toISOString() });
    void refreshUnread();
  }, [openId, inbox, refreshUnread]);
  const onRefresh = useCallback(async () => {
    if (!openId) return;
    await inbox.refreshOne(openId);
    void inbox.load();
    void refreshUnread();
  }, [openId, inbox, refreshUnread]);
  const onLeave = useCallback(() => {
    if (openId) inbox.remove(openId);
    void refreshUnread();
    router.push("/messages");
  }, [openId, inbox, refreshUnread, router]);

  const showPane = !!openId || (gateOpen && !identity);
  const listCls = `${showPane ? "hidden md:flex" : "flex"} w-full min-w-0 flex-col border-r border-ab-line md:w-[380px] md:shrink-0`;
  // On phones the open chat is portalled to <body> so it covers the shell's top bar and tab bar
  // (the shell's animated content wrapper would otherwise be the containing block of a fixed pane).
  const portal = isMobile && showPane;
  const paneCls = portal ? "fixed inset-0 z-[45] flex min-w-0 flex-col bg-ab-bg pb-[env(safe-area-inset-bottom)]" : `${showPane ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`;
  useEffect(() => {
    if (!portal) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [portal]);

  let pane: ReactNode;
  const back = () => { setGateOpen(false); router.push("/messages"); };
  if (!identity && keyState.status !== "loading" && (openId || keyState.status === "needs-setup" || keyState.status === "unsupported" || keyState.status === "error")) {
    pane = <KeyGate onBack={back} />;
  } else if (!openId) {
    pane = (
      <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
        <ShieldCheck className="h-12 w-12 text-ab-ink" strokeWidth={1.25} />
        <p className="mt-4 text-[26px] font-extrabold text-ab-text">Select a message</p>
        <p className="mt-1 max-w-[360px] text-[15px] text-ab-muted">Choose a conversation or start a new one. Messages are encrypted on your device before they are sent.</p>
      </div>
    );
  } else if (!identity) {
    pane = <div className="flex flex-1 items-center justify-center"><ListSkeleton /></div>;
  } else if (conv === undefined) {
    pane = <div className="flex flex-1 flex-col"><div className="h-[53px] border-b border-ab-line" /><div className="flex-1 p-4"><ListSkeleton /></div></div>;
  } else if (conv === null) {
    pane = <EmptyState title="Conversation not found" body="It may have been declined, or you don't have access to it." action="Back to chats" href="/messages" />;
  } else {
    pane = (
      <ChatPane key={conv.id} conv={conv} identity={identity} uid={uid} online={online}
        muted={prefs.muted.includes(conv.id)} pinned={prefs.pinned.includes(conv.id)} hidden={prefs.hidden[conv.id] ?? []}
        draft={draft?.id === conv.id ? draft.text : null}
        onToggleMute={() => { toggle("muted", conv.id); toast(prefs.muted.includes(conv.id) ? "Notifications on" : "Muted on this device"); }}
        onTogglePin={() => { toggle("pinned", conv.id); toast(prefs.pinned.includes(conv.id) ? "Unpinned" : "Pinned to top"); }}
        onHide={(mid) => { hideMessage(conv.id, mid); toast("Deleted for you", "It's still visible to the other being."); }}
        onRefresh={onRefresh} onRead={onRead} onLeave={onLeave} onBack={() => router.push("/messages")} />
    );
  }

  return (
    <main className={MAIN}>
      <aside className={listCls} aria-label="Chats">
        {!online ? <p className="flex shrink-0 items-center gap-2 bg-ab-surf2 px-4 py-2 text-[13px] font-semibold text-ab-text" role="status"><WifiOff className="h-4 w-4" strokeWidth={2} />You&apos;re offline. New messages will appear when you reconnect.</p> : null}
        <ConversationList convs={inbox.convs} error={inbox.error} onRetry={() => void inbox.load()} openId={openId} identity={identity} uid={uid}
          muted={prefs.muted} pinned={prefs.pinned} onNew={() => setNewOpen(true)} filter={filter} onFilter={setFilter}
          banner={keyState.status === "needs-setup" || keyState.status === "unsupported" || keyState.status === "error" ? (
          <div className="mx-3 mb-2 shrink-0 rounded-xl border border-ab-line bg-ab-surf p-3">
            <p className="text-[14px] font-bold text-ab-text">This device can&apos;t read your messages yet</p>
            <p className="mt-0.5 text-[13px] text-ab-muted">{keyState.status === "needs-setup" ? "Your encryption key isn't on this device." : "End-to-end encryption isn't available in this browser."}</p>
            <button type="button" onClick={() => setGateOpen(true)} className="mt-2 h-9 rounded-full bg-ab-accent px-4 text-[13px] font-bold text-ab-onaccent md:hidden">Details</button>
          </div>
          ) : null} />
      </aside>
      {portal ? createPortal(<section className={paneCls} aria-label="Conversation">{pane}</section>, document.body)
        : <section className={paneCls} aria-label="Conversation">{pane}</section>}
      {newOpen ? (
        <NewChatDialog myId={uid} myHandle={profile?.handle ?? null} onClose={() => setNewOpen(false)}
          onStarted={(id) => { setNewOpen(false); void inbox.refreshOne(id).catch(() => undefined); router.push(`/messages/${id}`); }} />
      ) : null}
    </main>
  );
}
