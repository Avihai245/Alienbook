"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { EditProfileDialog } from "@/features/profiles/EditProfileDialog";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { Help, SectionTitle, SettingsPage, input, outlineBtn, primaryBtn, dangerBtn } from "./ui";
import { verifyCurrentPassword } from "./reauth";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function authMessage(e: { message?: string; code?: string } | null | undefined): string {
  const m = e?.message ?? "";
  if (/same.*password|different from the old/i.test(m)) return "Choose a password you haven't used for this account.";
  if (/weak|at least|characters/i.test(m)) return m;
  if (/aal2|assurance/i.test(m)) return "Verify with your authenticator first (Settings → Two-factor authentication), then try again.";
  if (/rate|too many|seconds/i.test(m)) return "Too many attempts. Wait a minute and try again.";
  if (/already.*registered|exists/i.test(m)) return "That email address is already used by another account.";
  return m || "Something went wrong. Please try again.";
}

/** /settings/account — profile shortcut, email change, password change and sessions. */
export function AccountSettings() {
  const router = useRouter();
  const { user, profile, refreshProfile, signOut } = useAuth();
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState("");
  const [emailPw, setEmailPw] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailSent, setEmailSent] = useState<string | null>(null);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "", nonce: "" });
  const [pwBusy, setPwBusy] = useState(false);
  const [needNonce, setNeedNonce] = useState(false);
  const [confirm, setConfirm] = useState<null | "others" | "global">(null);
  const pending = (user as unknown as { new_email?: string } | null)?.new_email;

  const changeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = email.trim().toLowerCase();
    if (!EMAIL.test(next)) { toast.error("Enter a valid email address"); return; }
    if (next === user?.email) { toast.error("That's already your email address"); return; }
    setEmailBusy(true);
    // Re-authentication: an unlocked session alone must not be enough to move the account to another inbox.
    const check = await verifyCurrentPassword(user?.email ?? "", emailPw);
    if (!check.ok) { setEmailBusy(false); toast.error("Couldn't change email", check.message); return; }
    const { error } = await supabase().auth.updateUser({ email: next }, { emailRedirectTo: `${location.origin}/auth/callback?next=/settings/account` });
    setEmailBusy(false);
    if (error) { toast.error("Couldn't change email", authMessage(error)); return; }
    setEmailSent(next); setEmail(""); setEmailPw("");
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.next.length < 8) { toast.error("Use at least 8 characters"); return; }
    if (pw.next !== pw.confirm) { toast.error("The passwords don't match"); return; }
    if (pw.next === pw.current) { toast.error("Choose a password that's different from your current one"); return; }
    setPwBusy(true);
    // Re-authentication (QA-08): the current password is required before a new one is accepted.
    if (!needNonce) {
      const check = await verifyCurrentPassword(user?.email ?? "", pw.current);
      if (!check.ok) { setPwBusy(false); toast.error("Couldn't change password", check.message); return; }
    }
    const { error } = await supabase().auth.updateUser(needNonce ? { password: pw.next, nonce: pw.nonce.trim() } : { password: pw.next });
    if (error && /reauthenticat/i.test(`${error.message} ${(error as { code?: string }).code ?? ""}`) && !needNonce) {
      // Secure password change is on: send a one-time code to the account email, then retry with it.
      const r = await supabase().auth.reauthenticate();
      setPwBusy(false);
      if (r.error) { toast.error("Couldn't verify it's you", authMessage(r.error)); return; }
      setNeedNonce(true);
      toast("Check your email", "Enter the code we sent to confirm the change.");
      return;
    }
    setPwBusy(false);
    if (error) { toast.error("Couldn't change password", authMessage(error)); return; }
    setPw({ current: "", next: "", confirm: "", nonce: "" }); setNeedNonce(false);
    // Anyone who was signed in with the old password elsewhere is signed out; this device stays.
    const others = await supabase().auth.signOut({ scope: "others" });
    toast("Password changed", others.error ? "Use your new password next time you sign in. We couldn't sign out your other sessions — do it below." : "Your other sessions were signed out. This device stays signed in.");
  };

  const signOutScope = async (scope: "others" | "global") => {
    const { error } = await supabase().auth.signOut({ scope });
    if (error) { toast.error("Couldn't sign out sessions", authMessage(error)); return; }
    if (scope === "global") { await signOut(); toast("Signed out everywhere"); router.push("/auth"); }
    else toast("Other sessions signed out", "This device stays signed in.");
  };

  return (
    <SettingsPage title="Account" sub={profile ? `@${profile.handle}` : undefined}>
      {profile && user ? (
        <>
          <SectionTitle first>Profile</SectionTitle>
          <div className="flex items-center gap-3 px-4 py-2">
            <span className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={profile} /></span>
            <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold text-ab-text">{profile.display_name}</span><span className="block truncate text-[14px] text-ab-muted">@{profile.handle}</span></span>
            <button onClick={() => setEditing(true)} className={outlineBtn}>Edit profile</button>
          </div>
          <Help>Your display name, handle, bio, picture, banner, species and links. <Link href={`/profile/${profile.handle}`} className="text-ab-ink hover:underline">View your profile</Link></Help>

          <SectionTitle>Email address</SectionTitle>
          <Help>Current: <b className="font-semibold text-ab-text">{user.email}</b>{pending ? <> · waiting for confirmation of <b className="font-semibold text-ab-text">{pending}</b></> : null}</Help>
          {emailSent ? (
            <p role="status" className="mx-4 mb-2 flex gap-2 rounded-xl border border-ab-accent/40 bg-ab-accent/[0.06] px-3 py-2.5 text-[14px] leading-5 text-ab-text">
              <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-ab-ink" />
              <span>We sent confirmation links to <b>{emailSent}</b>{user.email ? <> and to <b>{user.email}</b></> : null}. Your email changes only after you open the link(s). Until then, keep signing in with your current address.</span>
            </p>
          ) : null}
          <form onSubmit={changeEmail} className="space-y-2 px-4 pb-2">
            <label className="block"><span className="mb-1 block text-[13px] text-ab-muted">New email address</span>
              <input id="new-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} /></label>
            <label className="block"><span className="mb-1 block text-[13px] text-ab-muted">Current password (to confirm it&apos;s you)</span>
              <input id="email-current-password" type="password" autoComplete="current-password" value={emailPw} onChange={(e) => setEmailPw(e.target.value)} className={input} /></label>
            <button disabled={emailBusy || !email.trim() || !emailPw} className={primaryBtn}>{emailBusy ? "Checking…" : "Change email"}</button>
          </form>

          <SectionTitle>Password</SectionTitle>
          <form onSubmit={changePassword} className="space-y-2 px-4 pb-2">
            <input type="text" autoComplete="username" value={user.email ?? ""} readOnly hidden />
            <label className="block"><span className="mb-1 block text-[13px] text-ab-muted">Current password</span>
              <input id="current-password" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} disabled={needNonce} className={input} /></label>
            <label className="block"><span className="mb-1 block text-[13px] text-ab-muted">New password</span>
              <input type="password" autoComplete="new-password" minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} className={input} /></label>
            <label className="block"><span className="mb-1 block text-[13px] text-ab-muted">Confirm new password</span>
              <input type="password" autoComplete="new-password" minLength={8} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} className={input} /></label>
            {needNonce ? (
              <label className="block"><span className="mb-1 block text-[13px] text-ab-muted">Code from the email we just sent</span>
                <input inputMode="numeric" autoComplete="one-time-code" value={pw.nonce} onChange={(e) => setPw({ ...pw, nonce: e.target.value })} className={input} /></label>
            ) : null}
            <p className="text-[13px] text-ab-muted">At least 8 characters. Avoid passwords you use on other sites. Changing it signs out your other sessions. Forgot your current password? Sign out and use “Forgot password” on the sign-in screen.</p>
            <button disabled={pwBusy || !pw.current || !pw.next || !pw.confirm || (needNonce && !pw.nonce.trim())} className={primaryBtn}>{pwBusy ? "Saving…" : "Change password"}</button>
          </form>

          <SectionTitle>Sessions</SectionTitle>
          <Help>If you signed in on a device you no longer use, or think someone else has access, sign out your other sessions and change your password. Signed-out devices lose access within about an hour, when their current access token expires.</Help>
          <div className="flex flex-wrap gap-2 px-4 pb-2">
            <button onClick={() => setConfirm("others")} className={outlineBtn}>Sign out other sessions</button>
            <button onClick={() => setConfirm("global")} className={dangerBtn}>Sign out everywhere</button>
          </div>

          {editing ? <EditProfileDialog profile={profile} onClose={() => setEditing(false)} onSaved={async () => { await refreshProfile(); setEditing(false); }} /> : null}
          <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} danger={confirm === "global"}
            title={confirm === "global" ? "Sign out everywhere?" : "Sign out other sessions?"}
            body={confirm === "global" ? "You'll be signed out on every device, including this one." : "Every other browser and device signed in to your account will be signed out. This one stays signed in."}
            confirmLabel={confirm === "global" ? "Sign out everywhere" : "Sign out others"}
            onConfirm={() => (confirm ? signOutScope(confirm) : undefined)} />
        </>
      ) : null}
    </SettingsPage>
  );
}
