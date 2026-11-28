"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";
import { getMyProfile, getUnreadCounts, touchActivity } from "@/lib/api";
import { closeUserTopic, subscribeUserTopic } from "@/lib/userTopic";
import type { MyProfile, UnreadCounts } from "@/lib/types";

type AuthState = {
  session: Session | null;
  user: User | null;
  profile: MyProfile | null;
  loading: boolean;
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
  const touched = useRef<string | null>(null);

  const refreshProfile = useCallback(async () => {
    try { setProfile(await getMyProfile()); } catch { setProfile(null); }
  }, []);
  const refreshUnread = useCallback(async () => {
    try { setUnread(await getUnreadCounts()); } catch { /* signed out or offline */ }
  }, []);

  useEffect(() => {
    const sb = supabase();
    let alive = true;
    sb.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      if (data.session) await refreshProfile();
      setLoading(false);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (s) { void refreshProfile(); } else { setProfile(null); setUnread(EMPTY); closeUserTopic(); }
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [refreshProfile]);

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
    const off = subscribeUserTopic(uid, { onMessage: soon, onSubscribed: soon });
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
    await supabase().auth.signOut();
    setProfile(null);
    setUnread(EMPTY);
    // Drop any per-user cached views so the next being never sees them.
    try { sessionStorage.clear(); } catch { /* ignore */ }
  }, []);

  const value = useMemo<AuthState>(() => ({
    session, user: session?.user ?? null, profile, loading, unread,
    isStaff: !!profile?.roles?.some((r) => STAFF.includes(r)),
    aal: aalOf(session),
    refreshProfile, refreshUnread, signOut,
  }), [session, profile, loading, unread, refreshProfile, refreshUnread, signOut]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside <AuthProvider>");
  return v;
}
