"use client";
import { useEffect, useState } from "react";
import { Copy, KeyRound, ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { RoleBadge, btnGhost, btnPrimary, inputCls } from "./ui";
import type { AdminSession } from "./types";

type Step = "checking" | "intro" | "enroll" | "verify";

function mfaMessage(e: unknown): string {
  const err = e as { code?: string; message?: string };
  const code = err?.code ?? "", msg = err?.message ?? "";
  if (code === "mfa_totp_enroll_not_enabled" || /enroll is disabled/i.test(msg)) {
    return "Authenticator-app (TOTP) enrollment is turned off on this project's auth server. A project owner must enable TOTP MFA in Supabase Auth settings; staff tools stay locked until then.";
  }
  if (code === "mfa_totp_verify_not_enabled" || /verification is disabled/i.test(msg)) {
    return "Authenticator-app (TOTP) verification is turned off on this project's auth server. A project owner must enable TOTP MFA in Supabase Auth settings.";
  }
  if (code === "mfa_verification_failed" || /invalid totp|verification failed|invalid code/i.test(msg)) {
    return "That code didn't match. Check that your device's clock is correct and enter the current 6-digit code.";
  }
  if (code === "too_many_enrolled_mfa_factors") return "Too many authenticators are enrolled on this account. Remove an old one first.";
  return msg || "Two-factor verification failed. Please try again.";
}

/** Shown to staff whose session is aal1 while security.require_staff_mfa is on. */
export function MfaGate({ session, onVerified }: { session: AdminSession; onVerified: () => Promise<void> }) {
  const [step, setStep] = useState<Step>("checking");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [enroll, setEnroll] = useState<{ qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let on = true;
    (async () => {
      const { data, error } = await supabase().auth.mfa.listFactors();
      if (!on) return;
      if (error) { setErr(mfaMessage(error)); setStep("intro"); return; }
      const verified = data?.totp?.find((f) => f.status === "verified");
      if (verified) { setFactorId(verified.id); setStep("verify"); } else setStep("intro");
    })();
    return () => { on = false; };
  }, []);

  const startEnroll = async () => {
    setBusy(true); setErr(null);
    try {
      const sb = supabase();
      // Abandoned enrollments stay "unverified"; clear them so the new one gets a clean slot.
      const { data: list } = await sb.auth.mfa.listFactors();
      for (const f of list?.all ?? []) {
        if (f.factor_type === "totp" && f.status !== "verified") await sb.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", issuer: "Alienbook", friendlyName: `Alienbook staff ${new Date().toISOString().slice(0, 16).replace("T", " ")}` });
      if (error) throw error;
      setFactorId(data.id);
      setEnroll({ qr: data.totp.qr_code, secret: data.totp.secret });
      setStep("enroll");
    } catch (e) { setErr(mfaMessage(e)); }
    finally { setBusy(false); }
  };

  const verify = async () => {
    if (!factorId || !/^\d{6}$/.test(code)) return;
    setBusy(true); setErr(null);
    try {
      const { error } = await supabase().auth.mfa.challengeAndVerify({ factorId, code });
      if (error) throw error;
      toast("Two-factor verified", "Your staff session is now aal2.");
      await onVerified();
    } catch (e) { setErr(mfaMessage(e)); setCode(""); }
    finally { setBusy(false); }
  };

  return (
    <div className="mx-auto w-full max-w-[480px] px-4 py-10">
      <div className="rounded-2xl border border-ab-line bg-ab-surf p-6">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><ShieldCheck className="h-6 w-6" strokeWidth={1.75} /></span>
        <h2 className="mt-4 text-[24px] font-extrabold leading-7 tracking-[-0.02em] text-ab-text">Verify it&apos;s you</h2>
        <p className="mt-2 text-[15px] leading-5 text-ab-muted">
          Staff tools need two-factor authentication. Your session is <b className="text-ab-text">{session.aal}</b>; the database only answers staff requests from an <b className="text-ab-text">aal2</b> session while “Require staff MFA” is on.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">{session.roles.map((r) => <RoleBadge key={r} role={r} />)}</div>

        {step === "checking" ? <div className="mt-6 flex justify-center"><Spinner /></div> : null}

        {step === "intro" ? (
          <div className="mt-6">
            <p className="text-[14px] leading-5 text-ab-text">Set up an authenticator app (1Password, Google Authenticator, Authy…). You&apos;ll scan a QR code, then enter the 6-digit code it shows.</p>
            <button onClick={startEnroll} disabled={busy} className={`${btnPrimary} mt-4 h-11 w-full`}>{busy ? <Spinner size={5} label="Starting" /> : <><KeyRound className="h-4 w-4" />Set up authenticator</>}</button>
          </div>
        ) : null}

        {step === "enroll" && enroll ? (
          <div className="mt-6">
            <p className="text-[14px] font-bold text-ab-text">1. Scan this QR code</p>
            <div className="mt-3 flex justify-center">
              { }
              <img src={enroll.qr} alt="QR code to add Alienbook to your authenticator app" width={184} height={184} className="h-[184px] w-[184px] rounded-xl bg-white p-2" />
            </div>
            <p className="mt-3 text-[13px] text-ab-muted">Can&apos;t scan? Enter this setup key manually:</p>
            <div className="mt-1 flex items-center gap-2">
              <code className="min-w-0 flex-1 break-all rounded-md border border-ab-line2 px-3 py-2 font-mono text-[13px] tracking-wider text-ab-text">{enroll.secret.replace(/(.{4})/g, "$1 ").trim()}</code>
              <button type="button" aria-label="Copy setup key" className={btnGhost} onClick={() => navigator.clipboard?.writeText(enroll.secret).then(() => toast("Setup key copied"))}><Copy className="h-4 w-4" /></button>
            </div>
            <p className="mt-5 text-[14px] font-bold text-ab-text">2. Enter the 6-digit code</p>
          </div>
        ) : null}

        {step === "verify" ? <p className="mt-6 text-[14px] leading-5 text-ab-text">Enter the 6-digit code from your authenticator app.</p> : null}

        {step === "enroll" || step === "verify" ? (
          <form className="mt-3" onSubmit={(e) => { e.preventDefault(); void verify(); }}>
            <label htmlFor="mfa-code" className="sr-only">6-digit code</label>
            <input id="mfa-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code"
              autoFocus placeholder="123456" className={`${inputCls} h-12 text-center font-mono text-[22px] tracking-[0.4em]`} />
            <button disabled={busy || code.length !== 6} className={`${btnPrimary} mt-3 h-11 w-full`}>{busy ? <Spinner size={5} label="Verifying" /> : "Verify"}</button>
            {step === "verify" ? <p className="mt-3 text-center text-[12px] leading-4 text-ab-muted">Lost your authenticator? A project owner has to remove the old factor in Supabase Auth before you can enroll a new one.</p> : null}
          </form>
        ) : null}

        {err ? <p role="alert" className="mt-4 rounded-lg border border-ab-danger/40 bg-ab-danger/[0.06] px-3 py-2 text-[13px] leading-5 text-ab-text">{err}</p> : null}
      </div>
    </div>
  );
}
