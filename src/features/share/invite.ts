"use client";
// Every link a member shares carries their invite code, so whoever joins from it is counted as invited by them.
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { rememberInvite, withInvite } from "@/features/auth/links";
import { rpc } from "@/features/extras/shared/api";

let made: { user: string; code: Promise<string | null> } | null = null;
/** The link with the member's code on it. Members without a code yet get one the first time they reach for a share button. */
export function useInviteUrl(url: string) {
  const { user, profile } = useAuth(), [code, setCode] = useState<string | null>(null), has = code ?? profile?.invite_code ?? null;
  const prepare = useCallback(() => {
    if (!user || has) return;
    if (made?.user !== user.id) made = { user: user.id, code: rpc<string>("ensure_invite_code").catch(() => { made = null; return null; }) };
    void made.code.then((c) => { if (c) setCode(c); });
  }, [user, has]);
  return { url: withInvite(url, user ? has : null), prepare };
}
/** Keeps the code of whoever sent the visitor here, whichever page the link opened, until they sign up. */
export function InviteCapture() {
  useEffect(() => { rememberInvite(new URLSearchParams(location.search).get("ref") ?? ""); }, []);
  return null;
}
