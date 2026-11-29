"use client";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Confirms the signed-in being knows the account's current password before a sensitive change
 * (new password, new email, turning off two-factor). The check runs on a separate, non-persisted client
 * so the session in this tab — including its two-factor level — is left exactly as it is; the short-lived
 * session the check creates is revoked straight away.
 *
 * This guards an unlocked, unattended session in the app. The server-side guarantee for password changes is
 * GoTrue's "secure password change" (see docs/dev/OWNER-ACTIONS-personal-area.md), which the form also supports.
 */
export async function verifyCurrentPassword(email: string, password: string): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!password) return { ok: false, message: "Enter your current password." };
  const probe = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "alienbook-reauth" },
  });
  try {
    const { error } = await probe.auth.signInWithPassword({ email, password });
    if (error) {
      const m = `${error.message} ${(error as { code?: string }).code ?? ""}`;
      if (/rate|too many|429/i.test(m)) return { ok: false, message: "Too many attempts. Wait a minute and try again." };
      if (/invalid|credentials/i.test(m)) return { ok: false, message: "That isn't your current password." };
      if (/fetch|network/i.test(m)) return { ok: false, message: "You're offline or the network dropped. Try again." };
      return { ok: false, message: "We couldn't confirm your password. Try again." };
    }
    await probe.auth.signOut({ scope: "local" }).catch(() => undefined);
    return { ok: true };
  } catch {
    return { ok: false, message: "You're offline or the network dropped. Try again." };
  }
}
