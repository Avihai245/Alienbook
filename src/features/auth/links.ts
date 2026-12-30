// Where a guest goes when they try something that needs an account: sign-up first, and back to the same page after.
import { safeNext } from "@/lib/safe-next";

export function authHref(mode: "signup" | "login" = "signup", next?: string): string {
  const here = next ?? (typeof window === "undefined" ? "/feed" : window.location.pathname + window.location.search);
  return `/auth?${mode === "signup" ? "mode=signup&" : ""}next=${encodeURIComponent(safeNext(here))}`;
}

// An invite code has to survive a trip through Google or another provider, which only brings back a session.
const KEY = "ab_invite_ref";
export function rememberInvite(code: string) { try { if (code) localStorage.setItem(KEY, code.trim().slice(0, 40)); } catch { /* private mode */ } }
export function takeInvite(): string | null { try { const c = localStorage.getItem(KEY); if (c) localStorage.removeItem(KEY); return c; } catch { return null; } }
