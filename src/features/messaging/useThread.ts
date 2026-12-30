"use client";
import { uuid } from "@/lib/uuid";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import type { AppError } from "@/lib/errors";
import { encryptMessage, fingerprintOfText, isUsableKey, ownFingerprints, type DeviceIdentity } from "./crypto";
import { decryptRows, describe, forgetMessage, rememberSent } from "./decrypt";
import { ackPeerKeyChange, notePeerKey } from "./keystore";
import { onMessageInsert, onResync } from "./useInbox";
import { imageSize, kindOf } from "./media";
import { DM_MEMBERS_CHANGED, dmMembersChanged } from "./members";
import {
  PAGE_SIZE, addReaction, deleteForEveryone, fetchLog, fetchMessage, fetchMessages, fetchReactions, insertMessage, markConversationRead, mediaPathFor, removeReaction, removeUpload, uploadEncrypted,
} from "./api";
import type { ChatEvent, ChatMessage, InboxConversation, ReplyRef, MediaMeta, MessageReaction, MessageRow } from "./types";

type Args = { conv: InboxConversation; identity: DeviceIdentity; uid: string; onRead: () => void; onMembersChanged: () => void };

const byTime = (a: ChatMessage, b: ChatMessage) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1);

export function useThread({ conv, identity, uid, onRead, onMembersChanged }: Args) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<AppError | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [reactions, setReactions] = useState<MessageReaction[]>([]);
  const [readAt, setReadAt] = useState<Record<string, string>>({});
  const [events, setEvents] = useState<ChatEvent[]>([]);
  const [typing, setTyping] = useState<string | null>(null);
  const [keyChanged, setKeyChanged] = useState<string[]>([]);
  const oldest = useRef<{ created_at: string; id: string } | null>(null);
  const trusted = useRef<Set<string>>(new Set(ownFingerprints(identity)));
  ownFingerprints(identity).forEach((f) => trusted.current.add(f));
  const trustReady = useRef<Promise<void>>(Promise.resolve());
  const typingCh = useRef<ReturnType<ReturnType<typeof supabase>["channel"]> | null>(null);
  const lastTypingSent = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;
  const onMembersRef = useRef(onMembersChanged);
  onMembersRef.current = onMembersChanged;
  const memberStates = useRef<Record<string, string>>({});
  memberStates.current = Object.fromEntries(conv.members.map((m) => [m.id, m.request_state]));

  const accepted = conv.request_state === "accepted";
  const acceptedRef = useRef(accepted);
  acceptedRef.current = accepted;
  const memberKeys = conv.members.map((m) => `${m.id}:${m.public_key ?? ""}`).join(",");
  // C-1: never encrypt to a "dm" that has anything but exactly one other member.
  const membersChanged = dmMembersChanged(conv);
  const membersChangedRef = useRef(membersChanged);
  membersChangedRef.current = membersChanged;

  // Trust store: every key this device has seen published for each member.
  useEffect(() => {
    let alive = true;
    trustReady.current = (async () => {
      const changed: string[] = [];
      for (const m of conv.members) {
        if (!isUsableKey(m.public_key)) continue;
        const fp = await fingerprintOfText(m.public_key!);
        if (!fp) continue;
        try {
          const r = await notePeerKey(uid, m.id, fp);
          r.record.seen.forEach((f) => trusted.current.add(f));
          if (r.changed) changed.push(m.id);
        } catch { trusted.current.add(fp); }
      }
      if (alive && changed.length) setKeyChanged(changed);
    })().catch(() => undefined);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, memberKeys]);

  const markRead = useCallback(() => {
    if (!acceptedRef.current || document.visibilityState !== "visible") return;
    markConversationRead(conv.id).then(() => onReadRef.current()).catch(() => undefined);
  }, [conv.id]);

  // Initial page + reactions.
  useEffect(() => {
    let alive = true;
    setStatus("loading"); setMessages([]); setReactions([]); setError(null); setTyping(null); setKeyChanged([]);
    oldest.current = null;
    setReadAt(Object.fromEntries(conv.members.map((m) => [m.id, m.last_read_at])));
    (async () => {
      const [rows] = await Promise.all([fetchMessages(conv.id), trustReady.current]);
      const decoded = await decryptRows(rows.slice().reverse(), identity, trusted.current);
      if (!alive) return;
      setMessages(decoded);
      setHasMore(rows.length === PAGE_SIZE);
      oldest.current = rows.length ? { created_at: rows[rows.length - 1].created_at, id: rows[rows.length - 1].id } : null;
      setStatus("ready");
      fetchReactions(rows.map((r) => r.id)).then((r) => { if (alive) setReactions(r); }).catch(() => undefined);
      markRead();
    })().catch((e) => { if (alive) { setError(e as AppError); setStatus("error"); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conv.id, identity.fingerprint]);

  const loadOlder = useCallback(async () => {
    if (loadingOlder || !hasMore || !oldest.current) return;
    setLoadingOlder(true);
    try {
      const rows = await fetchMessages(conv.id, oldest.current);
      const decoded = await decryptRows(rows.slice().reverse(), identity, trusted.current);
      setMessages((cur) => {
        const ids = new Set(cur.map((m) => m.id));
        return [...decoded.filter((m) => !ids.has(m.id)), ...cur];
      });
      setHasMore(rows.length === PAGE_SIZE);
      if (rows.length) oldest.current = { created_at: rows[rows.length - 1].created_at, id: rows[rows.length - 1].id };
      const more = await fetchReactions(rows.map((r) => r.id)).catch(() => []);
      setReactions((cur) => [...cur, ...more.filter((r) => !cur.some((c) => c.id === r.id))]);
    } catch (e) { setError(e as AppError); }
    finally { setLoadingOlder(false); }
  }, [conv.id, identity, hasMore, loadingOlder]);

  // Lines about the chat itself (who joined, timer changes…).
  const loadLog = useCallback(() => { fetchLog(conv.id).then(setEvents).catch(() => undefined); }, [conv.id]);
  useEffect(() => { setEvents([]); loadLog(); }, [loadLog]);

  // A phone that slept, or a dropped connection, misses live messages: fetch the newest page again and merge it in.
  const ready = status === "ready";
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const off = onResync(() => {
      fetchMessages(conv.id).then(async (rows) => {
        const fresh = await decryptRows(rows.slice().reverse(), identity, trusted.current);
        if (!alive || !fresh.length) return;
        const from = fresh[0].createdAt;
        const ids = new Set(fresh.map((m) => m.id));
        setMessages((cur) => {
          // A gap wider than one page: start again from the newest page, so nothing in between looks missing.
          const joined = rows.length < PAGE_SIZE || cur.some((m) => ids.has(m.id));
          if (!joined) { setHasMore(true); oldest.current = { created_at: rows[rows.length - 1].created_at, id: rows[rows.length - 1].id }; }
          const keep = cur.filter((m) => !ids.has(m.id) && (m.status !== "sent" || (joined && m.createdAt < from)));
          return [...keep, ...fresh.map((m) => { const had = cur.find((x) => x.id === m.id); return had?.localFile && !m.deleted ? { ...m, localFile: had.localFile } : m; })].sort(byTime);
        });
        const r = await fetchReactions(rows.map((x) => x.id));
        if (alive) setReactions((cur) => [...cur.filter((x) => !ids.has(x.message_id)), ...r]);
        markRead();
      }).catch(() => undefined);
      loadLog();
    });
    return () => { alive = false; off(); };
  }, [ready, conv.id, identity, markRead, loadLog]);

  // Disappearing messages leave the screen when their time is up (the database stops serving them at the same moment).
  const nextExpiry = messages.reduce<number>((min, m) => (m.expiresAt ? Math.min(min, Date.parse(m.expiresAt)) : min), Infinity);
  useEffect(() => {
    if (nextExpiry === Infinity) return;
    const t = setTimeout(() => {
      setMessages((cur) => cur.filter((m) => { const gone = !!m.expiresAt && Date.parse(m.expiresAt) <= Date.now(); if (gone) forgetMessage(m.id); return !gone; }));
    }, Math.min(Math.max(0, nextExpiry - Date.now()) + 50, 2 ** 31 - 1));
    return () => clearTimeout(t);
  }, [nextExpiry]);

  const markDeleted = useCallback((id: string) => {
    forgetMessage(id);
    setMessages((cur) => cur.map((m) => (m.id === id ? { ...m, deleted: true, text: "", media: null, mediaPath: null, mediaNonce: null, reply: null, localFile: null, locked: null, keyWarning: false } : m)));
    setReactions((cur) => cur.filter((r) => r.message_id !== id));
  }, []);
  const removeForAll = useCallback(async (m: ChatMessage) => {
    await deleteForEveryone(m.id);
    if (m.mine && m.mediaPath) void removeUpload(m.mediaPath);
    markDeleted(m.id);
  }, [markDeleted]);

  // New messages for this conversation (from the shared inbox stream).
  useEffect(() => onMessageInsert(async (row: MessageRow) => {
    if (row.conversation_id !== conv.id) return;
    const [m] = await decryptRows([row], identity, trusted.current);
    setMessages((cur) => {
      const i = cur.findIndex((x) => x.id === row.id);
      if (i >= 0) {
        // Our own optimistic message echoed back: keep the local preview, adopt the server time.
        const next = cur.slice();
        next[i] = { ...cur[i], createdAt: row.created_at, status: cur[i].status === "sending" ? "sending" : "sent" };
        return next.sort(byTime);
      }
      return [...cur, m].sort(byTime);
    });
    if (row.sender_id !== uid) { setTyping(null); markRead(); }
  }), [conv.id, identity, uid, markRead]);

  // Read receipts and reactions for this conversation.
  useEffect(() => {
    const ch = supabase()
      .channel(`chat-thread:${conv.id}:${uid}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_members", filter: `conversation_id=eq.${conv.id}` }, (p) => {
        const r = p.new as { user_id: string; last_read_at: string; request_state?: string };
        if (r.user_id === uid) return;
        setReadAt((x) => ({ ...x, [r.user_id]: r.last_read_at }));
        // The other being accepted or declined the request: reload membership state.
        if (r.request_state && memberStates.current[r.user_id] && r.request_state !== memberStates.current[r.user_id]) onMembersRef.current();
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "message_reactions", filter: `conversation_id=eq.${conv.id}` }, (p) => {
        const r = p.new as MessageReaction;
        setReactions((cur) => (cur.some((c) => c.id === r.id) ? cur : [...cur, r]));
      })
      .subscribe();
    const onVis = () => { if (document.visibilityState === "visible") markRead(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { void supabase().removeChannel(ch); document.removeEventListener("visibilitychange", onVis); };
  }, [conv.id, uid, markRead]);

  // Typing indicator: private Realtime broadcast channel, members only, nothing stored.
  useEffect(() => {
    const ch = supabase().channel(`dm:${conv.id}`, { config: { private: true, broadcast: { self: false } } });
    // Reaction removals arrive here (members-only channel) rather than through an unfiltered DELETE stream.
    ch.on("broadcast", { event: "reaction-removed" }, ({ payload }) => {
      const id = (payload as { id?: string })?.id;
      if (id) setReactions((cur) => cur.filter((c) => c.id !== id));
    });
    ch.on("broadcast", { event: "deleted" }, ({ payload }) => { const id = (payload as { id?: string })?.id; if (id) markDeleted(id); });
    ch.on("broadcast", { event: "members" }, () => { loadLog(); onMembersRef.current(); });
    ch.on("broadcast", { event: "typing" }, ({ payload }) => {
      const who = (payload as { uid?: string; on?: boolean })?.uid;
      if (!who || who === uid) return;
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if ((payload as { on?: boolean }).on === false) { setTyping(null); return; }
      setTyping(who);
      typingTimer.current = setTimeout(() => setTyping(null), 4000);
    }).subscribe();
    typingCh.current = ch;
    return () => { typingCh.current = null; if (typingTimer.current) clearTimeout(typingTimer.current); void supabase().removeChannel(ch); };
  }, [conv.id, uid, markDeleted, loadLog]);

  const notifyTyping = useCallback((on = true) => {
    if (!acceptedRef.current || membersChangedRef.current) return; // a pending request doesn't reveal that it was opened
    const now = Date.now();
    if (on && now - lastTypingSent.current < 2500) return;
    lastTypingSent.current = on ? now : 0;
    void typingCh.current?.send({ type: "broadcast", event: "typing", payload: { uid, on } });
  }, [uid]);

  const recipients = conv.members.filter((m) => isUsableKey(m.public_key)).map((m) => ({ userId: m.id, publicKey: m.public_key! }));
  const missingKeys = conv.members.filter((m) => !isUsableKey(m.public_key));

  /** The short excerpt that travels with an answer. */
  const refOf = useCallback((m: ChatMessage): ReplyRef => ({ id: m.id, u: m.senderId, x: describe(m.text, m.media?.kind ?? null).slice(0, 140) }), []);

  const send = useCallback(async (input: { text: string; file?: Blob | null; fileName?: string; durationSec?: number; reply?: ReplyRef | null; id?: string }) => {
    const text = input.text.slice(0, 4000);
    const file = input.file ?? null;
    if (!text.trim() && !file) return;
    if (membersChangedRef.current) throw new Error(DM_MEMBERS_CHANGED);
    // In a group, members who have no key yet are left out of the message; the chat says who they are.
    if (conv.type === "dm" && missingKeys.length) throw new Error("recipient-has-no-key");
    // A retry keeps its id: if the first try did arrive and only the answer was lost, nothing is sent twice.
    const id = input.id ?? uuid();
    const reply = input.reply ?? null;
    let meta: MediaMeta | null = null;
    if (file) {
      const mime = file.type || "application/octet-stream";
      const kind = input.durationSec ? "audio" : kindOf(mime);
      meta = { kind, name: input.fileName || (file instanceof File ? file.name : "attachment"), mime, size: file.size, dur: input.durationSec };
      if (kind === "image") { const s = await imageSize(file); if (s) { meta.w = s.w; meta.h = s.h; } }
    }
    const optimistic: ChatMessage = {
      id, senderId: uid, mine: true, createdAt: new Date().toISOString(), status: "sending", locked: null,
      text, reply, media: meta, mediaPath: null, mediaNonce: null, keyWarning: false, localFile: file,
    };
    setMessages((cur) => [...cur, optimistic]);
    notifyTyping(false);
    let uploaded: string | null = null;
    try {
      if (input.id) {
        const there = await fetchMessage(id);
        if (there) {
          const [m] = await decryptRows([there], identity, trusted.current);
          setMessages((cur) => cur.map((x) => (x.id === id ? { ...m, localFile: file } : x)).sort(byTime));
          return;
        }
        if (file) await removeUpload(mediaPathFor(conv.id, uid, id));
      }
      const enc = await encryptMessage({
        conversationId: conv.id, messageId: id, sender: identity, recipients,
        payload: { ...(text ? { t: text } : {}), ...(meta ? { m: meta } : {}), ...(reply ? { r: reply } : {}) }, media: file ? await file.arrayBuffer() : null,
      });
      if (enc.media) { uploaded = mediaPathFor(conv.id, uid, id); await uploadEncrypted(uploaded, enc.media.data); }
      const row = await insertMessage({
        id, conversation_id: conv.id, sender_id: uid, ciphertext: enc.ciphertext, nonce: enc.nonce,
        media_path: uploaded, media_nonce: enc.media?.nonce ?? null, media_type: meta?.kind ?? null,
      });
      const done: ChatMessage = { ...optimistic, createdAt: row.created_at, expiresAt: row.expires_at ?? null, status: "sent", mediaPath: uploaded, mediaNonce: enc.media?.nonce ?? null };
      rememberSent(done, identity.fingerprint, enc.messageKey);
      setMessages((cur) => cur.map((m) => (m.id === id ? done : m)).sort(byTime));
    } catch (e) {
      if (uploaded) void removeUpload(uploaded);
      setMessages((cur) => cur.map((m) => (m.id === id ? { ...m, status: "failed" } : m)));
      throw e;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conv.id, identity, uid, memberKeys, notifyTyping]);

  const retry = useCallback(async (m: ChatMessage) => {
    if (membersChangedRef.current) throw new Error(DM_MEMBERS_CHANGED);
    setMessages((cur) => cur.filter((x) => x.id !== m.id));
    await send({ text: m.text, file: m.localFile ?? null, fileName: m.media?.name, durationSec: m.media?.kind === "audio" ? m.media.dur : undefined, reply: m.reply, id: m.id });
  }, [send]);

  // Written while offline: goes out by itself when the connection returns.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  useEffect(() => {
    const go = async () => { for (const m of messagesRef.current.filter((x) => x.status === "failed")) await retry(m).catch(() => undefined); };
    window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
  }, [retry]);

  const discard = useCallback((id: string) => setMessages((cur) => cur.filter((x) => x.id !== id)), []);

  const toggleReaction = useCallback(async (messageId: string, emoji: string) => {
    const mine = reactions.find((r) => r.message_id === messageId && r.user_id === uid && r.emoji === emoji);
    if (mine) {
      setReactions((cur) => cur.filter((r) => r.id !== mine.id));
      try { await removeReaction(mine.id); } catch (e) { setReactions((cur) => [...cur, mine]); throw e; }
      void typingCh.current?.send({ type: "broadcast", event: "reaction-removed", payload: { id: mine.id } });
    } else {
      const r = await addReaction(conv.id, messageId, uid, emoji);
      setReactions((cur) => (cur.some((c) => c.id === r.id) ? cur : [...cur, r]));
    }
  }, [reactions, conv.id, uid]);

  /** The viewer dismissed the "safety number changed" notice: it is not shown again for these keys. */
  const dismissKeyChange = useCallback(() => {
    const ids = keyChanged;
    setKeyChanged([]);
    for (const id of ids) void ackPeerKeyChange(uid, id).catch(() => undefined);
  }, [keyChanged, uid]);

  return {
    messages, status, error, hasMore, loadingOlder, loadOlder, reactions, readAt, typing, keyChanged, dismissKeyChange,
    events, refOf, removeForAll, send, retry, discard, toggleReaction, notifyTyping, missingKeys, markRead, membersChanged,
  };
}
