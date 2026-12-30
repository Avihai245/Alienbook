"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";
import { getMyProfile, getUnreadCounts, touchActivity } from "@/lib/api";
import { disablePush } from "@/features/messaging/push";
import { closeUserTopic, subscribeUserTopic } from "@/lib/userTopic";
import type { MyProfile, UnreadCounts } from "@/lib/types";
import { lastAccount } from "./remember";

type AuthState = {
  session: Session | null;
  user: User | null;
  profile: MyProfile | null;
  /** True until we know who is here: also while a signed-in being's profile is still loading or being retried. */
  loading: boolean;
  /** The browser is offline, or the last attempt to reach the server failed (cleared on the next success). */
  offline: boolean;
  unread: UnreadCounts;
  isStaff: boolean;
  aal: "aal1" | "aal2" | null;
  refreshProfile: () => Promise<void>;
  refreshUnread: () => Promise<void>;
  signOut: () => Promise<void>;
};

const EMPTY: UnreadCounts = { notifications: 0, messages: 0, message_requests: 0, follow_requests: 0 };
const Ctx = createContext<AuthState | null>(null);
const STAFF = ["super_admin", "admin", "moderator", "support", "analyst"];

/** supabase-js deletes a session the server refused, so one still stored after a failed start only needs a connection. */
const sessionStored = () => { try { return !!localStorage.getItem("alienbook-auth"); } catch { return false; } };

function aalOf(session: Session | null): "aal1" | "aal2" | null {
  if (!session) return null;
  try {
    const payload = JSON.parse(atob(session.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.aal === "aal2" ? "aal2" : "aal1";
  } catch {
    return "aal1";
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [unread, setUnread] = useState<UnreadCounts>(EMPTY);
  const [offline, setOffline] = useState(false);
  // A signed-in session whose profile row is really gone (deleted account) — the only case where a session has no profile.
  const [profileMissing, setProfileMissing] = useState(false);
  const touched = useRef<string | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const retry = useRef<{ timer: ReturnType<typeof setTimeout> | null; n: number }>({ timer: null, n: 0 });

  // Keeps the pre-paint hint (THEME_BOOT) in step with the real session: guest-only blocks hide while signed in
  // and come back after signing out, without a reload.
  useEffect(() => {
    if (loading && !sessionStored()) return;
    if (session || loading) document.documentElement.setAttribute("data-auth", "1");
    else document.documentElement.removeAttribute("data-auth");
  }, [session, loading]);

  // A failed fetch never means "signed out": keep what we have, say we're offline and try again (QA-10).
  const refreshProfile = useCallback(async () => {
    if (retry.current.timer) { clearTimeout(retry.current.timer); retry.current.timer = null; }
    try {
      const p = await getMyProfile();
      retry.current.n = 0;
      setOffline(false);
      setProfile(p);
      setProfileMissing(p === null);
    } catch {
      if (!sessionRef.current) return;
      setOffline(true);
      const wait = Math.min(30000, 1500 * 2 ** Math.min(retry.current.n++, 5));
      retry.current.timer = setTimeout(() => { retry.current.timer = null; if (sessionRef.current) void refreshProfile(); }, wait);
    }
  }, []);
  const refreshUnread = useCallback(async () => {
    try { setUnread(await getUnreadCounts()); } catch { /* signed out or offline */ }
  }, []);

  useEffect(() => {
    const sb = supabase();
    let alive = true;
    const apply = (s: Session | null) => { sessionRef.current = s; setSession(s); };
    let again: ReturnType<typeof setTimeout> | null = null, tries = 0;
    // A stored session that could not be renewed (weak connection) is not "signed out": stay in loading and try again.
    const start = async () => {
      if (again) { clearTimeout(again); again = null; }
      const { data, error } = await sb.auth.getSession().catch((e: unknown) => ({ data: { session: null }, error: e }));
      if (!alive || sessionRef.current) return;
      if (!data.session && error && sessionStored()) {
        setOffline(true);
        if (again) clearTimeout(again);
        again = setTimeout(() => void start(), Math.min(30000, 1500 * 2 ** Math.min(tries++, 5)));
        return;
      }
      apply(data.session);
      if (data.session) await refreshProfile(); else setOffline(false);
      if (alive) setLoading(false);
    };
    void start();
    const { data: sub } = sb.auth.onAuthStateChange((event, s) => {
      if (!s && event === "INITIAL_SESSION") return; // start() decides, it knows why there is none
      apply(s);
      if (again) { clearTimeout(again); again = null; }
      if (s) { void refreshProfile(); setLoading(false); }
      else {
        setLoading(false);
        if (retry.current.timer) { clearTimeout(retry.current.timer); retry.current.timer = null; }
        setProfile(null); setProfileMissing(false); setUnread(EMPTY); closeUserTopic();
      }
    });
    // Connection is back, or the tab is looked at again: pick up where the failed start left off. If the
    // stored session could not be refreshed while offline, getSession() restores it now.
    const recover = () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) { setOffline(true); return; }
      if (!sessionRef.current) {
        tries = 0;
        void start();
      } else if (retry.current.timer || retry.current.n > 0) {
        retry.current.n = 0;
        void refreshProfile();
      } else setOffline(false);
    };
    const onOffline = () => setOffline(true);
    const onVisible = () => { if (document.visibilityState === "visible") recover(); };
    if (typeof navigator !== "undefined" && navigator.onLine === false) setOffline(true);
    window.addEventListener("online", recover);
    window.addEventListener("offline", onOffline);
    window.addEventListener("focus", recover);
    document.addEventListener("visibilitychange", onVisible);
    const timers = retry.current;
    return () => {
      alive = false; sub.subscription.unsubscribe();
      if (again) clearTimeout(again);
      if (timers.timer) { clearTimeout(timers.timer); timers.timer = null; }
      window.removeEventListener("online", recover);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("focus", recover);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refreshProfile]);

  // The sign-in page greets the last person here by name. Forgotten when the account itself is gone.
  useEffect(() => {
    if (session && profile?.id === session.user.id) lastAccount.save(session.user, session.access_token, profile);
    else if (session && profileMissing) lastAccount.forget();
  }, [session, profile, profileMissing]);

  const uid = session?.user.id ?? null;
  useEffect(() => {
    if (!uid) return;
    if (touched.current !== uid) { touched.current = uid; void touchActivity(); }
    void refreshUnread();
    // One message usually fires both streams below (the message and its notification): coalesce.
    let timer: ReturnType<typeof setTimeout> | null = null;
    const soon = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; void refreshUnread(); }, 250);
    };
    // Realtime: my own notification rows (filtered by user_id, so only my rows are RLS-checked)…
    const ch = supabase()
      .channel(`unread:${uid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${uid}` }, soon)
      .subscribe();
    // …and new messages in my conversations, broadcast by the database to my private `user:<uid>` topic.
    const off = subscribeUserTopic(uid, { onMessage: soon, onSubscribed: soon, onRefresh: soon });
    const onFocus = () => void refreshUnread();
    window.addEventListener("focus", onFocus);
    return () => {
      off();
      if (timer) clearTimeout(timer);
      void supabase().removeChannel(ch);
      window.removeEventListener("focus", onFocus);
    };
  }, [uid, refreshUnread]);

  const signOut = useCallback(async () => {
    await disablePush().catch(() => undefined);
    // Only this browser: the default would also sign the person out on their phone and every other device.
    await supabase().auth.signOut({ scope: "local" });
    setProfile(null); setProfileMissing(false);
    setUnread(EMPTY);
    // Drop any per-user cached views so the next being never sees them.
    try { sessionStorage.clear(); } catch { /* ignore */ }
  }, []);

  const value = useMemo<AuthState>(() => ({
    session, user: session?.user ?? null, profile, unread, offline,
    loading: loading || (!!session && !profile && !profileMissing),
    isStaff: !!profile?.roles?.some((r) => STAFF.includes(r)),
    aal: aalOf(session),
    refreshProfile, refreshUnread, signOut,
  }), [session, profile, loading, unread, offline, profileMissing, refreshProfile, refreshUnread, signOut]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside <AuthProvider>");
  return v;
}
