"use client";
import Link from "next/link";
import { useState } from "react";
import { BrainCircuit, Fingerprint, Mail, MailCheck, X } from "lucide-react";

/**
 * Brain-interface sign-in. An implant such as Neuralink's moves the cursor on the person's own computer through its own
 * app, so no special protocol is needed (or available to a website): what helps is a flow with no typing and big, well-spaced
 * targets that work with dwell-click. The remembered email is pre-filled, and one click sends a one-time sign-in
 * link (which the being opens with one more click). There is no Neuralink API here and the copy never implies one.
 */
export function NeuroSignIn({ email: initial, onClose, send }: { email: string; onClose: () => void; send: (email: string) => Promise<boolean> }) {
  const [email, setEmail] = useState(initial);
  const [editing, setEditing] = useState(!/^\S+@\S+\.\S+$/.test(initial));
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const big = "flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl text-[19px] font-bold transition-colors disabled:opacity-60";
  const go = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) { setErr("Enter the email of your account."); setEditing(true); return; }
    setErr(null); setBusy(true);
    const ok = await send(email);
    setBusy(false);
    if (ok) setSent(true); else setErr("Couldn't send the link. Try again.");
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ab-bg/85 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Brain-interface sign-in" className="relative w-full max-w-[480px] rounded-3xl border border-ab-line bg-ab-surf p-7">
        <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 flex h-12 w-12 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08] hover:text-ab-text"><X className="h-6 w-6" /></button>
        <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.18em] text-ab-ink"><BrainCircuit className="h-4 w-4" />Brain-interface sign-in</p>
        {sent ? (
          <>
            <div className="mt-8 flex justify-center"><span className="flex h-24 w-24 items-center justify-center rounded-3xl border border-ab-accent bg-ab-accent/10"><MailCheck className="h-11 w-11 text-ab-ink" strokeWidth={1.5} /></span></div>
            <h2 className="mt-6 text-center text-[28px] font-extrabold leading-8 text-ab-text">Link sent</h2>
            <p className="mt-2 text-center text-[16px] leading-6 text-ab-text2">Open the email to {email} and click the link once. You&apos;ll be signed in on this device.</p>
            <button onClick={onClose} className={`${big} mt-7 bg-ab-text text-ab-bg hover:bg-ab-text/85`}>Done</button>
          </>
        ) : (
          <>
            <h2 className="mt-4 text-[28px] font-extrabold leading-8 text-ab-text">Sign in without typing</h2>
            <p className="mt-2 text-[15px] leading-6 text-ab-text2">Works with any interface that moves a cursor — a Neuralink implant, eye-gaze, head-mouse or switch access. Every button here is large and dwell-click friendly.</p>
            {editing ? (
              <input type="email" aria-label="Email of your account" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="Email of your account"
                className="mt-6 h-16 w-full rounded-2xl border border-ab-line2 bg-transparent px-4 text-[19px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none" />
            ) : (
              <div className="mt-6 flex items-center gap-3 rounded-2xl border border-ab-line2 px-4 py-3">
                <Mail className="h-6 w-6 shrink-0 text-ab-ink" />
                <span className="min-w-0 flex-1 truncate text-[18px] font-semibold text-ab-text">{email}</span>
                <button type="button" onClick={() => setEditing(true)} className="h-12 shrink-0 rounded-full px-4 text-[15px] font-bold text-ab-ink hover:bg-ab-text/[0.06]">Change</button>
              </div>
            )}
            {err ? <p role="alert" className="mt-3 text-[15px] text-ab-danger">{err}</p> : null}
            <button type="button" onClick={go} disabled={busy} className={`${big} mt-5 bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover`}>
              {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-ab-onaccent/25 border-t-ab-onaccent" /> : <Fingerprint className="h-7 w-7" />}Send my sign-in link
            </button>
            <Link href="/connect?next=/auth" className={`${big} mt-3 border border-ab-line2 px-4 text-center text-ab-text hover:bg-ab-text/[0.06]`}>Set up hands-free control</Link>
            <p className="mt-4 text-[13px] leading-5 text-ab-muted">Tip: your device&apos;s password manager or Face ID / Touch ID can also fill the regular form for you in one step.</p>
          </>
        )}
      </div>
    </div>
  );
}
