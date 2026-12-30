"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck, WifiOff, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { supabase } from "@/lib/supabase/client";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { DeviceKeyProvider, useDeviceKey } from "./useDeviceKey";
import { onMessageInsert, useInbox } from "./useInbox";
import { useChatPrefs } from "./prefs";
import { createPortal } from "react-dom";
import { ConversationList, ListSkeleton, type Filter } from "./ConversationList";
import { ChatPane } from "./ChatPane";
import { NewChatDialog, type NewView } from "./NewChatDialog";
import { KeyGate } from "./KeySetup";
import { ChannelPane } from "./ChannelPane";
import { useChannels } from "./useChannels";
import { usePush } from "./push";
import { setChatMuted, startConversation } from "./api";
import { getProfile } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import { EncryptionPanel } from "./EncryptionPanel";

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

/** A notice above the list that can be put away for a while (this device only). */
function useSnooze(key: string, days: number): [boolean, () => void] {
  const [off, setOff] = useState(true);
  useEffect(() => { try { setOff(Date.now() < Number(localStorage.getItem(key) ?? 0)); } catch { setOff(false); } }, [key]);
  return [off, useCallback(() => { setOff(true); try { localStorage.setItem(key, String(Date.now() + days * 86400000)); } catch { /* comes back next visit */ } }, [key, days])];
}

function Banner({ title, body, action, onAction, onClose, actionCls = "" }: { title: string; body: string; action: string; onAction: () => void; onClose?: () => void; actionCls?: string }) {
  return (
    <div className="mx-3 mb-2 shrink-0 rounded-xl border border-ab-line bg-ab-surf p-3">
      <div className="flex items-start justify-between gap-2"><p className="text-[14px] font-bold text-ab-text">{title}</p>
        {onClose ? <button type="button" onClick={onClose} aria-label="Not now" className="-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08]"><X className="h-4 w-4" strokeWidth={2} /></button> : null}</div>
      <p className="mt-0.5 text-[13px] text-ab-muted">{body}</p>
      <button type="button" onClick={onAction} className={`mt-2 h-9 rounded-full bg-ab-accent px-4 text-[13px] font-bold text-ab-onaccent ${actionCls}`}>{action}</button>
    </div>
  );
}

export function MessagesApp() {
  const { user, loading } = useAuth();
  const path = usePathname(), query = useSearchParams().toString();
  const next = encodeURIComponent(path + (query ? `?${query}` : ""));
  if (loading) return <main className={MAIN}><aside className="flex w-full flex-col md:w-[380px] md:shrink-0 md:border-r md:border-ab-line"><ListSkeleton /></aside></main>;
  if (!user) {
    return (
      <main className={MAIN}>
        <div className="mx-auto max-w-[380px] px-6 py-12">
          <p className="text-[31px] font-extrabold leading-9 text-ab-text">Sign in to chat</p>
          <p className="mt-2 text-[15px] text-ab-muted">Message anyone on Alienbook. No phone number needed, and your chats are end-to-end encrypted.</p>
          <Link href={`/auth?next=${next}`} className="mt-7 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent">Sign in</Link>
        </div>
      </main>
    );
  }
  return <DeviceKeyProvider userId={user.id}><Messages uid={user.id} /></DeviceKeyProvider>;
}

function Messages({ uid }: { uid: string }) {
  const params = useParams<{ id?: string; slug?: string }>();
  const openSlug = typeof params?.slug === "string" ? params.slug : null;
  const openId = typeof params?.id === "string" ? params.id : null;
  const router = useRouter();
  const search = useSearchParams();
  const { profile, refreshUnread } = useAuth();
  const { state: keyState, identity } = useDeviceKey();
  const inbox = useInbox(uid, openId);
  const { channels, load: loadChannels, patch: patchChannel } = useChannels(uid);
  const push = usePush();
  const online = useOnline();
  const { prefs, toggle, hideMessage } = useChatPrefs(uid);
  const [newOpen, setNewOpen] = useState<NewView | null>(null);
  const [gateOpen, setGateOpen] = useState(false);
  const [encryptionOpen, setEncryptionOpen] = useState(false);
  const needsKey = keyState.status === "needs-restore" || keyState.status === "needs-setup";
  // On phones the gate covers the list; it opens by itself once and "back" returns to the list.
  useEffect(() => { if (needsKey) setGateOpen(true); }, [needsKey]);
  const isMobile = useIsMobile();
  // List tab: /messages?tab=requests (linked from notifications) opens the requests tab.
  const tabParam = search.get("tab");
  const [filter, setFilterState] = useState<Filter>(tabParam === "requests" || tabParam === "unread" ? tabParam : "all");
  useEffect(() => { if (tabParam === "requests" || tabParam === "unread") setFilterState(tabParam); }, [tabParam]);
  const setFilter = useCallback((f: Filter) => {
    setFilterState(f);
    if (!openId && !openSlug) router.replace(f === "all" ? "/messages" : `/messages?tab=${f}`, { scroll: false });
  }, [openId, openSlug, router]);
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

  const goTo = useCallback(async (userId: string) => {
    try {
      const id = await startConversation(userId);
      void inbox.refreshOne(id).catch(() => undefined);
      router.push(`/messages/${id}`);
    } catch (e) { toast.error("Couldn't start the chat", (e as AppError).message); router.replace("/messages"); }
  }, [inbox, router]);
  // A personal chat link: /messages?to=<handle> opens the chat with that being.
  const to = search.get("to");
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!to || opened.current === to) return;
    opened.current = to;
    getProfile(to.replace(/^@/, "")).then((p) => {
      if (!p) { toast.error("We couldn't find that person"); router.replace("/messages"); }
      else if (p.id === uid) { toast("This is your own chat link", "Send it to a friend and they'll land in a chat with you."); router.replace("/messages"); }
      else void goTo(p.id);
    }).catch((e) => { toast.error("Couldn't open the chat", (e as AppError).message); router.replace("/messages"); });
  }, [to, uid, goTo, router]);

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
    if (c && (c.request_state !== "accepted" || c.muted)) return;
    const from = c?.members.find((m) => m.id === row.sender_id);
    if (from?.i_blocked) return;
    toast("New encrypted message", from ? `From @${from.handle}${c?.type === "group" ? ` in ${c.title}` : ""}` : "Open Chat to read it.");
  }), [uid, openId, inbox.convs]);

  // Another device of mine read a chat (or accepted a request): my own membership row changed. Refresh the
  // list and the unread badges here too. Filtered by user_id, so Realtime only checks my own rows.
  const loadInbox = inbox.load;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ch = supabase()
      .channel(`chat-own-reads:${uid}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_members", filter: `user_id=eq.${uid}` }, () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => { timer = null; void loadInbox(); void refreshUnread(); }, 400);
      })
      .subscribe();
    return () => { if (timer) clearTimeout(timer); void supabase().removeChannel(ch); };
  }, [uid, loadInbox, refreshUnread]);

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

  const unsaved = keyState.status === "ready" && !keyState.backup.code && !keyState.backup.passphrase && !!inbox.convs?.length;
  const [backupOff, snoozeBackup] = useSnooze(`ab_chat_backup_later:${uid}`, 3);
  const [pushOff, snoozePush] = useSnooze("ab_chat_push_later", 30);
  const togglePush = async () => {
    if (push.state === "home-screen") { toast("Add Alienbook to your home screen first", "In Safari tap Share, then Add to Home Screen. Open Alienbook from there and turn notifications on."); return; }
    if (push.state === "denied") { toast("Notifications are blocked", "Allow them for this site in your browser's settings, then come back."); return; }
    try {
      if (push.state === "on") { await push.disable(); toast("Notifications are off on this device"); return; }
      toast((await push.enable()) === "on" ? "Notifications are on" : "Notifications stay off");
    } catch (e) { toast.error("Couldn't turn on notifications", (e as Error).message); }
  };

  const showPane = !!openId || !!openSlug || (gateOpen && !identity);
  const muted = !!conv && (!!conv.muted || prefs.muted.includes(conv.id));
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
  if (openSlug) {
    pane = <ChannelPane key={openSlug} slug={openSlug} uid={uid} onBack={back} onChanged={() => void loadChannels()} onNew={setNewOpen}
      onSeen={(id) => { patchChannel(id, { unread: 0 }); void refreshUnread(); }} />;
  } else if (!identity && keyState.status !== "loading" && (openId || needsKey || keyState.status === "unsupported" || keyState.status === "error")) {
    pane = <KeyGate onBack={back} />;
  } else if (!openId) {
    pane = (
      <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
        <ShieldCheck className="h-12 w-12 text-ab-ink" strokeWidth={1.25} />
        <p className="mt-4 text-[26px] font-extrabold text-ab-text">Select a message</p>
        <p className="mt-1 max-w-[360px] text-[15px] text-ab-muted">Choose a chat or start a new one. Chats and groups are encrypted on your device before anything is sent.</p>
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
        muted={muted} pinned={prefs.pinned.includes(conv.id)} hidden={prefs.hidden[conv.id] ?? []}
        draft={draft?.id === conv.id ? draft.text : null}
        onMessage={(id) => void goTo(id)}
        onToggleMute={() => {
          if (prefs.muted.includes(conv.id)) toggle("muted", conv.id); // an older mute, kept on this device only
          inbox.patch(conv.id, { muted: !muted });
          setChatMuted(conv.id, uid, !muted).then(() => toast(muted ? "Notifications on" : "Muted")).catch((e) => { inbox.patch(conv.id, { muted }); toast.error("Couldn't change it", (e as AppError).message); });
        }}
        onTogglePin={() => { toggle("pinned", conv.id); toast(prefs.pinned.includes(conv.id) ? "Unpinned" : "Pinned to top"); }}
        onHide={(mid) => { hideMessage(conv.id, mid); toast("Deleted for you", "It's still visible to everyone else here."); }}
        onRefresh={onRefresh} onRead={onRead} onLeave={onLeave} onBack={() => router.push("/messages")} />
    );
  }

  return (
    <main className={MAIN}>
      <aside className={listCls} aria-label="Chats">
        {!online ? <p className="flex shrink-0 items-center gap-2 bg-ab-surf2 px-4 py-2 text-[13px] font-semibold text-ab-text" role="status"><WifiOff className="h-4 w-4" strokeWidth={2} />You&apos;re offline. New messages will appear when you reconnect.</p> : null}
        <ConversationList convs={inbox.convs} error={inbox.error} onRetry={() => void inbox.load()} openId={openId} identity={identity} uid={uid}
          muted={prefs.muted} pinned={prefs.pinned} onNew={() => setNewOpen("chat")} filter={filter} onFilter={setFilter}
          onEncryption={() => setEncryptionOpen(true)}
          channels={channels ?? []} openSlug={openSlug} push={push.state} onPush={() => void togglePush()}
          banner={needsKey || keyState.status === "unsupported" || keyState.status === "error" ? (
            <Banner title="This device can't read your messages yet" action={keyState.status === "needs-restore" ? "Restore" : "Details"} actionCls="md:hidden" onAction={() => setGateOpen(true)}
              body={keyState.status === "needs-restore" ? "Restore your encrypted messages with your recovery code." : keyState.status === "needs-setup" ? "Your encryption key isn't on this device." : "End-to-end encryption isn't available in this browser."} />
          ) : unsaved && !backupOff ? (
            <Banner title="Save your recovery code" body="Your chats can only be read on this device. If you lose it or clear the browser, they're gone. The code brings them back anywhere." action="Save it" onAction={() => setEncryptionOpen(true)} onClose={snoozeBackup} />
          ) : push.state === "off" && !!inbox.convs?.length && !pushOff ? (
            <Banner title="Know when someone writes" body="Get a notification on this device. It never shows who wrote or what." action="Turn on" onAction={() => void togglePush()} onClose={snoozePush} />
          ) : null} />
      </aside>
      {portal ? createPortal(<section className={paneCls} aria-label="Conversation">{pane}</section>, document.body)
        : <section className={paneCls} aria-label="Conversation">{pane}</section>}
      <EncryptionPanel open={encryptionOpen} onClose={() => setEncryptionOpen(false)} />
      {newOpen ? (
        <NewChatDialog myId={uid} myHandle={profile?.handle ?? null} start={newOpen} onClose={() => setNewOpen(null)}
          onChannel={(slug) => { setNewOpen(null); void loadChannels(); router.push(`/messages/channel/${slug}`); }}
          onStarted={(id) => { setNewOpen(null); void inbox.refreshOne(id).catch(() => undefined); router.push(`/messages/${id}`); }} />
      ) : null}
    </main>
  );
}
