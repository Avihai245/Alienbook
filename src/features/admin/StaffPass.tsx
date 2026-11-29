"use client";
import { useEffect } from "react";
import { useAuth } from "@/features/auth/AuthProvider";

// Keeps the `ab_staff` cookie that src/middleware.ts checks before serving /admin/*.
// Written only for beings whose own profile says they hold a staff role, with their own access
// token; the middleware asks Postgres (admin_session) whether that is true. Cleared on sign-out and
// when the role is gone. Scoped to /admin so it is never sent with any other request.
const NAME = "ab_staff";
const MAX_AGE_CAP = 3600;

function readCookie(): string {
  const m = document.cookie.match(/(?:^|;\s*)ab_staff=([^;]*)/);
  return m ? m[1] : "";
}
function writeCookie(value: string, maxAge: number) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${NAME}=${value}; Path=/admin; Max-Age=${Math.max(0, Math.floor(maxAge))}; SameSite=Strict${secure}`;
}

export function StaffPass() {
  const { session, profile, isStaff, loading } = useAuth();
  const token = session?.access_token ?? null;
  const expiresAt = session?.expires_at ?? null;

  useEffect(() => {
    if (loading) return;                                   // not known yet: leave the cookie as it is
    if (!token || !profile || !isStaff) {
      if (!token || profile) writeCookie("", 0);           // signed out, or signed in without a staff role
      return;
    }
    const left = expiresAt ? expiresAt - Date.now() / 1000 : MAX_AGE_CAP;
    const changed = readCookie() !== token;
    writeCookie(token, Math.min(MAX_AGE_CAP, left));
    // A staff member who opens /admin directly with an expired pass gets the 404 page first (the
    // server cannot refresh a session). Now that the pass is fresh, load the console once.
    if (changed && window.location.pathname.startsWith("/admin") && !document.querySelector("[data-admin-shell]")) {
      const mark = `${token.length}.${token.slice(-12)}`;
      try {
        if (sessionStorage.getItem("ab_staff_reload") === mark) return;
        sessionStorage.setItem("ab_staff_reload", mark);
      } catch { return; }
      window.location.reload();
    }
  }, [loading, token, expiresAt, profile, isStaff]);

  return null;
}
