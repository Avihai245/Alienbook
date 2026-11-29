"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, ShieldOff, Copy, Smartphone } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { CenterSpinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { formatRelative } from "@/lib/format";
import { Help, SectionTitle, SettingsPage, input, outlineBtn, primaryBtn, dangerBtn } from "./ui";
import { verifyCurrentPassword } from "./reauth";

type Factor = { id: string; friendly_name?: string; factor_type: string; status: "verified" | "unverified"; created_at: string; updated_at: string };
type Enrolment = { id: string; qr: string; secret: string; uri: string };

/** supabase-js returns `data:image/svg+xml;utf-8,<svg…>`; raw SVG must be URL-encoded to be a valid data URI. */
function qrSrc(qr: string) {
  const m = /^data:image\/svg\+xml;(?:utf-8|charset=utf-8),(.*)$/s.exec(qr);
  const body = m ? m[1] : qr.trim().startsWith("<") ? qr : null;
  return body !== null && body.trim().startsWith("<") ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(body)}` : qr;
}

function mfaMessage(e: { message?: string; code?: string } | null | undefined) {
  const m = `${e?.message ?? ""} ${(e as { code?: string } | null)?.code ?? ""}`;
  if (/enroll.*(disabled|not_enabled)|mfa_totp_enroll_not_enabled/i.test(m)) return "Two-factor authentication isn't enabled on this server yet. Please try again later.";
  if (/invalid|expired|code/i.test(m)) return "That code didn't work. Check the time on your phone and enter the newest 6-digit code.";
  if (/aal2/i.test(m)) return "Verify with your current authenticator code first.";
  return e?.message || "Something went wrong. Please try again.";
}

/** /settings/security — TOTP two-factor authentication (enrol, verify, list, remove). */
export function SecuritySettings() {
  const { user, aal, isStaff } = useAuth();
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [enrol, setEnrol] = useState<Enrolment | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Factor | null>(null);
  const [removeCode, setRemoveCode] = useState("");
  const [removePw, setRemovePw] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await supabase().auth.mfa.listFactors();
    if (error) { setFactors([]); toast.error("Couldn't load security settings", mfaMessage(error)); return; }
    setFactors(((data?.all ?? []) as Factor[]).filter((f) => f.factor_type === "totp"));
  }, []);
  useEffect(() => { if (user) void load(); }, [user, load]);

  const verified = factors?.filter((f) => f.status === "verified") ?? [];

  const start = async () => {
    setBusy(true);
    try {
      // Abandoned set-ups leave unverified factors behind; clear them so a new one can be created.
      for (const f of factors ?? []) if (f.status === "unverified") await supabase().auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await supabase().auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}`, issuer: "Alienbook" });
      if (error || !data) { toast.error("Couldn't start set-up", mfaMessage(error)); return; }
      setEnrol({ id: data.id, qr: qrSrc(data.totp.qr_code), secret: data.totp.secret, uri: data.totp.uri });
      setCode("");
    } finally { setBusy(false); }
  };

  const confirmEnrol = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrol) return;
    setBusy(true);
    const { error } = await supabase().auth.mfa.challengeAndVerify({ factorId: enrol.id, code: code.replace(/\s/g, "") });
    setBusy(false);
    if (error) { toast.error("Couldn't turn on two-factor", mfaMessage(error)); return; }
    setEnrol(null); setCode("");
    toast("Two-factor authentication is on", "You'll be asked for a code when you sign in.");
    await load();
  };

  const cancelEnrol = async () => {
    if (enrol) await supabase().auth.mfa.unenroll({ factorId: enrol.id }).catch(() => undefined);
    setEnrol(null); setCode(""); void load();
  };

  const remove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!removing) return;
    setBusy(true);
    try {
      // Re-authentication: the account password is always required to weaken sign-in security…
      const check = await verifyCurrentPassword(user?.email ?? "", removePw);
      if (!check.ok) { toast.error("Couldn't turn off two-factor", check.message); return; }
      // …and removing a verified factor requires an aal2 session: verify a current code first if needed.
      if (aal !== "aal2") {
        const v = await supabase().auth.mfa.challengeAndVerify({ factorId: removing.id, code: removeCode.replace(/\s/g, "") });
        if (v.error) { toast.error("Couldn't verify", mfaMessage(v.error)); return; }
      }
      const { error } = await supabase().auth.mfa.unenroll({ factorId: removing.id });
      if (error) { toast.error("Couldn't turn off two-factor", mfaMessage(error)); return; }
      await supabase().auth.refreshSession();
      setRemoving(null); setRemoveCode(""); setRemovePw("");
      toast("Two-factor authentication is off");
      await load();
    } finally { setBusy(false); }
  };

  return (
    <SettingsPage title="Two-factor authentication" sub="Security">
      <SectionTitle first>Authenticator app</SectionTitle>
      <Help>Two-factor authentication asks for a 6-digit code from an authenticator app (such as 1Password, Google Authenticator or Authy) when you sign in, so a stolen password alone can&apos;t open your account.{isStaff ? " Staff tools require it." : ""}</Help>
      {factors === null ? <CenterSpinner /> : enrol ? (
        <div className="mx-4 mt-2 rounded-2xl border border-ab-line p-4">
          <p className="text-[17px] font-extrabold text-ab-text">1. Scan this QR code</p>
          <p className="mt-1 text-[14px] text-ab-muted">Open your authenticator app, add an account and scan the code.</p>
          <div className="mt-3 inline-block rounded-xl bg-white p-3"><img src={enrol.qr} alt="QR code for your authenticator app" width={184} height={184} data-testid="mfa-qr" /></div>
          <details className="mt-2 text-[14px] text-ab-muted">
            <summary className="cursor-pointer font-semibold text-ab-ink">Can&apos;t scan? Enter the key instead</summary>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 break-all rounded-md bg-ab-surf px-2 py-1 font-mono text-[13px] text-ab-text">{enrol.secret}</code>
              <button type="button" onClick={async () => { await navigator.clipboard?.writeText(enrol.secret); toast("Key copied"); }} aria-label="Copy key" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-ab-text/[0.08]"><Copy className="h-4 w-4" /></button>
            </div>
          </details>
          <form onSubmit={confirmEnrol} className="mt-4">
            <label htmlFor="mfa-code" className="text-[17px] font-extrabold text-ab-text">2. Enter the 6-digit code</label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" className={`${input} font-mono tracking-[0.3em] sm:max-w-[200px]`} />
              <button disabled={busy || code.replace(/\s/g, "").length !== 6} className={primaryBtn}>{busy ? "Verifying…" : "Turn on"}</button>
              <button type="button" onClick={cancelEnrol} className={outlineBtn}>Cancel</button>
            </div>
          </form>
        </div>
      ) : verified.length ? (
        <>
          <ul className="px-4">
            {verified.map((f) => (
              <li key={f.id} className="flex items-center gap-3 border-b border-ab-line py-3 last:border-0">
                <ShieldCheck className="h-6 w-6 shrink-0 text-ab-ink" />
                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold text-ab-text">{f.friendly_name || "Authenticator app"}</span><span className="block text-[13px] text-ab-muted">Authenticator app (TOTP) · on · added {formatRelative(f.created_at)}</span></span>
                <button onClick={() => { setRemoving(f); setRemoveCode(""); setRemovePw(""); }} aria-label={`Remove ${f.friendly_name || "authenticator app"}`} className={outlineBtn}>Remove</button>
              </li>
            ))}
          </ul>
          <Help>This session is {aal === "aal2" ? "verified with your authenticator." : "signed in with your password only. You'll be asked for a code on your next sign-in."}</Help>
          {removing ? (
            <form onSubmit={remove} className="mx-4 mt-2 rounded-2xl border border-ab-danger/40 p-4">
              <p className="flex items-center gap-2 text-[17px] font-extrabold text-ab-text"><ShieldOff className="h-5 w-5 text-ab-danger" />Turn off two-factor?</p>
              <p className="mt-1 text-[14px] text-ab-muted">Removing <b className="font-semibold text-ab-text">{removing.friendly_name || "your authenticator app"}</b> leaves your account protected by your password only. Confirm with your password{aal !== "aal2" ? " and a current code from your authenticator" : ""}.</p>
              <label className="mt-3 block"><span className="mb-1 block text-[13px] text-ab-muted">Current password</span>
                <input type="password" autoComplete="current-password" value={removePw} onChange={(e) => setRemovePw(e.target.value)} className={`${input} sm:max-w-[320px]`} /></label>
              {aal !== "aal2" ? <input aria-label="Authenticator code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={removeCode} onChange={(e) => setRemoveCode(e.target.value)} placeholder="123456" className={`${input} mt-3 font-mono tracking-[0.3em] sm:max-w-[200px]`} /> : null}
              <div className="mt-3 flex gap-2">
                <button disabled={busy || !removePw || (aal !== "aal2" && removeCode.replace(/\s/g, "").length !== 6)} className={dangerBtn}>{busy ? "Working…" : "Remove and turn off"}</button>
                <button type="button" onClick={() => setRemoving(null)} className={outlineBtn}>Keep it on</button>
              </div>
            </form>
          ) : null}
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <Smartphone className="h-6 w-6 text-ab-muted" />
          <span className="min-w-0 flex-1 text-[15px] text-ab-text">Two-factor authentication is <b>off</b>.</span>
          <button onClick={start} disabled={busy} className={primaryBtn}>{busy ? "Starting…" : "Set up authenticator app"}</button>
        </div>
      )}
      <SectionTitle>Lost your authenticator?</SectionTitle>
      <Help>If you lose the device with your authenticator app, <Link href="/support" className="text-ab-ink hover:underline">contact Support</Link> from the email address on your account. For your security, we verify ownership before removing two-factor authentication.</Help>
    </SettingsPage>
  );
}
