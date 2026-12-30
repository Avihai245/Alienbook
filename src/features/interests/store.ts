"use client";
// What For you knows about the signed-in being. Scores are computed on the server from what they did; this keeps one copy
// per visit so articles, courses and communities can follow the same taste, and batches the signals sent back.
// Guests have no interests, and nothing is sent when learning is off.
import { useEffect, useMemo, useSyncExternalStore, type RefObject } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import type { Post } from "@/lib/types";
import { interestsOf, type Scores } from "./topics";

export type Choice = -1 | 0 | 1;
export type Interests = { on: boolean; chosen: boolean; topics: { key: string; label: string; choice: Choice; score: number }[] };

let state: { uid: string; data: Interests | null } = { uid: "", data: null };
let pending: string | null = null;
const subs = new Set<() => void>();
const publish = (uid: string, data: Interests | null) => { state = { uid, data }; subs.forEach((f) => f()); };

async function call(fn: string, args: Record<string, unknown> = {}): Promise<Interests | null> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as Interests | null;
}

/** The being's interests; null while loading and for guests. */
export function useInterests(): Interests | null {
  const uid = useAuth().user?.id ?? "";
  const s = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => state);
  useEffect(() => {
    if (!uid || state.uid === uid || pending === uid) return;
    pending = uid;
    call("my_interests").then((d) => { if (pending === uid) publish(uid, d); }).catch(() => undefined).finally(() => { if (pending === uid) pending = null; });
  }, [uid]);
  return uid && s.uid === uid ? s.data : null;
}

const NONE: Scores = {};
/** Subject scores for ordering things in the browser. Empty until something is known. */
export function useInterestScores(): Scores {
  const d = useInterests();
  return useMemo(() => {
    const e = d?.on ? d.topics.filter((t) => Math.abs(t.score) >= 0.05).map((t) => [t.key, t.score] as const) : [];
    return e.length ? Object.fromEntries(e) : NONE;
  }, [d]);
}

const save = async (fn: string, args?: Record<string, unknown>) => { const uid = state.uid; const d = await call(fn, args); if (d && state.uid === uid) publish(uid, d); return d; };
export const setInterests = (choices: Record<string, Choice>) => save("set_interests", { _choices: choices });
export const setInterestLearning = (on: boolean) => save("set_interest_learning", { _on: on });
export const resetInterests = () => save("reset_interests");

/** "Show more like this" on a post. */
export async function moreLike(post: Post) {
  const { error } = await supabase().rpc("record_interest", { _kind: "more", _posts: [post.id] });
  if (error) throw toAppError(error);
}

// ── signals ──────────────────────────────────────────────────────────
const send = (kind: "read" | "open", posts: string[], topics: string[]) =>
  void supabase().rpc("record_interest", { _kind: kind, _posts: posts, _topics: topics }).then(() => undefined, () => undefined);

const sent = new Set<string>();
const reads = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;
function queueRead(id: string) {
  reads.add(id);
  timer ??= setTimeout(() => { timer = null; const ids = [...reads].slice(0, 50); reads.clear(); send("read", ids, []); }, 4000);
}

/** Opening an article or a post page says more than scrolling by. Once per visit each. */
export function useOpenSignal(ref: string | null | undefined, text: string | null, postId?: string) {
  const uid = useAuth().user?.id;
  useEffect(() => {
    const k = `open:${uid}:${ref}`;
    if (!uid || !ref || sent.has(k)) return;
    // Two seconds, so a mis-tap teaches nothing.
    const t = setTimeout(() => {
      const topics = text ? interestsOf(text).slice(0, 20) : [];
      if (!topics.length && !postId) return;
      sent.add(k); send("open", postId ? [postId] : [], topics);
    }, 2000);
    return () => clearTimeout(t);
  }, [uid, ref, text, postId]);
}

/** How long a post must stay on screen to count as read: reading time, between 4 and 15 seconds. */
export const readMs = (text: string) => Math.min(15_000, Math.max(4_000, 1_500 + (text.trim().split(/\s+/).length / 5) * 1000));

/** Counts a post as read once it has been on screen, in a visible tab, for as long as it takes to read. */
export function useReadSignal(el: RefObject<HTMLElement | null>, post: Post) {
  const uid = useAuth().user?.id;
  const { id, content } = post, own = !!uid && post.author_id === uid, reply = !!post.parent_id;
  useEffect(() => {
    const node = el.current, k = `read:${uid}:${id}`;
    if (!node || !uid || own || reply || sent.has(k)) return;
    let left = readMs(content), since = 0, inView = false, t: ReturnType<typeof setTimeout> | null = null;
    const stop = () => { if (t) { clearTimeout(t); t = null; left -= Date.now() - since; } };
    const update = () => {
      if (inView && !document.hidden) { if (!t) { since = Date.now(); t = setTimeout(() => { sent.add(k); queueRead(id); end(); }, Math.max(left, 0)); } }
      else stop();
    };
    // A tall post never shows 60% of itself on a phone: filling half the screen counts too.
    const io = new IntersectionObserver(([e]) => { inView = e.intersectionRatio >= 0.6 || e.intersectionRect.height >= window.innerHeight / 2; update(); }, { threshold: [0, 0.2, 0.4, 0.6, 0.8] });
    const end = () => { if (t) clearTimeout(t); t = null; io.disconnect(); document.removeEventListener("visibilitychange", update); };
    io.observe(node); document.addEventListener("visibilitychange", update);
    return end;
  }, [el, uid, id, content, own, reply]);
}

/** The same for a full-screen Beam, which is either active or not. */
export function useWatchSignal(active: boolean, post: Post) {
  const uid = useAuth().user?.id;
  const { id, content } = post, own = !!uid && post.author_id === uid;
  useEffect(() => {
    const k = `read:${uid}:${id}`;
    if (!active || !uid || own || sent.has(k)) return;
    const t = setTimeout(() => { if (!document.hidden) { sent.add(k); queueRead(id); } }, readMs(content));
    return () => clearTimeout(t);
  }, [active, uid, id, content, own]);
}
