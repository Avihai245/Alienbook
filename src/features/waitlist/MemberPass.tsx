"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { env } from "@/lib/env";
import { MEMBER_COOKIE, openWhileLocked, readLock, waitlistHref } from "@/lib/waitlist-lock";

/** Tells the middleware that this browser belongs to a member, and covers pages the CDN serves without asking it. */
export function MemberPass() {
  const { session, loading } = useAuth(), path = usePathname() || "/";
  const [locked, setLocked] = useState(false);
  const signedIn = !!session, guest = !loading && !signedIn;
  useEffect(() => {
    if (!signedIn && !guest) return;
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${MEMBER_COOKIE}=1; Path=/; Max-Age=${signedIn ? 31536000 : 0}; SameSite=Lax${secure}`;
  }, [signedIn, guest]);
  useEffect(() => {
    if (!guest) return;
    let on = true;
    void readLock(env.supabaseUrl, env.supabaseAnonKey, 8000).then((v) => { if (on) setLocked(v === true); });
    return () => { on = false; };
  }, [guest]);
  useEffect(() => {
    if (guest && locked && !openWhileLocked(path)) location.replace(waitlistHref(location.pathname, location.search));
  }, [guest, locked, path]);
  return null;
}
