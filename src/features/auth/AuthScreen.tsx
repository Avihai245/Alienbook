"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, CircleAlert, Mail, BrainCircuit, Fingerprint, MailCheck, X, Moon, Sun } from "lucide-react";
import { AlienbookLogo } from "@/components/brand/AlienbookLogo";
import { supabase } from "@/lib/supabase/client";
import { isHandleAvailable } from "@/lib/api";
import { useAuth } from "./AuthProvider";
import { useTheme } from "./theme";
import { toast } from "@/components/ui/toast";
import { safeNext } from "@/lib/safe-next";

const inputCls = "h-14 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[17px] text-ab-text placeholder:text-ab-muted transition-colors focus:border-ab-accent focus:outline-none focus:ring-1 focus:ring-ab-accent";
const PROVIDERS = (process.env.NEXT_PUBLIC_AUTH_PROVIDERS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

function friendly(msg: string) {
  if (/invalid login/i.test(msg)) return "That email and password don't match. Try again or reset your password.";
  if (/email not confirmed/i.test(msg)) return "Confirm your email first — check your inbox for the link.";
  if (/already registered|already exists/i.test(msg)) return "An account with this email already exists. Sign in instead.";
  if (/rate limit|too many/i.test(msg)) return "Too many attempts. Wait a minute and try again.";
  if (/password.*(short|weak|characters)/i.test(msg) || /pwned|leaked/i.test(msg)) return "Choose a stronger password (8+ characters, not used on other sites).";
  if (/signups not allowed|signup.*disabled/i.test(msg)) return "New sign-ups are paused right now.";
  return msg;
}

export function AuthScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { user, profile, loading } = useAuth();
  const [theme, setTheme] = useTheme();
  const [mode, setMode] = useState<"login" | "signup" | "reset">(params.get("mode") === "signup" ? "signup" : "login");
  const [fullName, setFullName] = useState("");
  const [handle, setHandle] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [focusOpen, setFocusOpen] = useState(false);

  useEffect(() => { try { const e = localStorage.getItem("alienbook_last_email"); if (e) setEmail(e); } catch { /* ignore */ } }, []);
  useEffect(() => {
    if (loading || !user) return;
    if (profile && !profile.onboarding_complete) router.replace("/onboarding?next=" + encodeURIComponent(next));
    else if (profile) router.replace(next);
  }, [user, profile, loading, next, router]);

  const redirectTo = typeof window !== "undefined" ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` : undefined;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const sb = supabase();
    if (mode === "reset") {
      if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email address.");
      setBusy(true);
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/auth/reset` });
      setBusy(false);
      if (error) return setError(friendly(error.message));
      setSent(email.trim());
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email address.");
    if (mode === "signup") {
      const h = handle.toLowerCase();
      if (fullName.trim().length < 1) return setError("Tell us your name (it can be your being's name).");
      if (!/^[a-z0-9_]{3,20}$/.test(h)) return setError("Usernames are 3–20 characters: letters, numbers and _.");
      if (password.length < 8) return setError("Use at least 8 characters for your password.");
      if (!agree) return setError("Please accept the Terms and confirm you are 16 or older.");
      setBusy(true);
      try { if (!(await isHandleAvailable(h))) { setBusy(false); return setError(`@${h} is taken. Try another.`); } } catch { /* the database also enforces uniqueness */ }
      const { data, error } = await sb.auth.signUp({ email: email.trim(), password, options: { data: { handle: h, display_name: fullName.trim() }, emailRedirectTo: redirectTo } });
      setBusy(false);
      if (error) return setError(friendly(error.message));
      try { localStorage.setItem("alienbook_last_email", email.trim()); } catch { /* ignore */ }
      if (!data.session) { setSent(email.trim()); return; }
      toast("Welcome to Alienbook ✦");
      return;
    }
    setBusy(true);
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) return setError(friendly(error.message));
    try { localStorage.setItem("alienbook_last_email", email.trim()); } catch { /* ignore */ }
    toast("Welcome back ✦");
  };

  const magicLink = async (addr = email) => {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(addr)) { setError("Enter your email above first."); return false; }
    setBusy(true);
    const { error } = await supabase().auth.signInWithOtp({ email: addr.trim(), options: { emailRedirectTo: redirectTo, shouldCreateUser: false } });
    setBusy(false);
    if (error) { setError(friendly(error.message)); return false; }
    setSent(addr.trim());
    return true;
  };

  const oauth = async (provider: "google" | "twitter") => {
    const { error } = await supabase().auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (error) setError(friendly(error.message));
  };

  const heading = mode === "signup" ? "Join Alienbook" : mode === "reset" ? "Reset your password" : "Welcome back";
  const sub = mode === "signup" ? "Create your being and tune in to the collective." : mode === "reset" ? "We'll email you a secure link to choose a new password." : "Sign in to continue your transmission.";
  const seg = (on: boolean) => `flex h-9 flex-1 items-center justify-center gap-1.5 px-3 text-[13px] font-semibold transition-colors ${on ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:text-ab-text"}`;

  return (
    <>
      <div role="group" aria-label="Feed theme" className="fixed right-4 top-4 z-30 flex items-center border border-ab-line bg-ab-bg">
        <button onClick={() => setTheme("dark")} aria-pressed={theme === "dark"} className={seg(theme === "dark")}><Moon className="h-4 w-4" />Black</button>
        <button onClick={() => setTheme("light")} aria-pressed={theme === "light"} className={seg(theme === "light")}><Sun className="h-4 w-4" />White</button>
      </div>
      {focusOpen ? <FocusLink email={email} onClose={() => setFocusOpen(false)} send={magicLink} /> : null}
      <main className="relative z-10 flex min-h-screen items-center justify-center px-4 py-12">
        <div className="w-full max-w-[400px]">
          <Link href="/feed" className="inline-flex" aria-label="Alienbook home"><AlienbookLogo size={44} className="shrink-0" /></Link>
          <h1 className="mt-8 text-[40px] font-extrabold leading-[48px] tracking-[-0.03em] text-ab-text">{sent ? "Check your email" : heading}</h1>
          <p className="mt-2 text-[15px] leading-6 text-ab-muted">{sent ? `We sent a secure link to ${sent}. Open it on this device to continue.` : sub}</p>
          {sent ? (
            <button onClick={() => { setSent(null); setMode("login"); }} className="mt-7 h-11 w-full rounded-full border border-ab-line2 text-[15px] font-bold text-ab-text">Back to sign in</button>
          ) : (
            <>
              <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
                {mode === "signup" ? (
                  <div className="space-y-4">
                    <input aria-label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value.slice(0, 50))} autoComplete="name" placeholder="Full name" className={inputCls} />
                    <div>
                      <input aria-label="Username" value={handle} onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 20))} autoComplete="username" placeholder="Username" className={inputCls} />
                      <p className="mt-1 text-[13px] text-ab-muted">alienbook.app/@{handle.toLowerCase() || "you"}</p>
                    </div>
                  </div>
                ) : null}
                <input type="email" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="Email" className={inputCls} />
                {mode !== "reset" ? (
                  <div className="relative">
                    <input type={showPw ? "text" : "password"} aria-label="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder="Password" className={`${inputCls} pr-12`} />
                    <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-ab-muted transition-colors hover:bg-ab-text/[0.08] hover:text-ab-text">{showPw ? <EyeOff className="h-5 w-5" strokeWidth={1.75} /> : <Eye className="h-5 w-5" strokeWidth={1.75} />}</button>
                  </div>
                ) : null}
                {mode === "signup" ? (
                  <>
                    <p className="-mt-2 text-[13px] text-ab-muted">At least 8 characters.</p>
                    <label className="flex items-start gap-2 text-[13px] leading-5 text-ab-muted">
                      <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--ab-accent)]" />
                      <span>I&apos;m 16 or older and agree to the <Link href="/legal/terms" className="text-ab-ink hover:underline">Terms</Link>, <Link href="/legal/privacy" className="text-ab-ink hover:underline">Privacy Policy</Link> and <Link href="/legal/community-guidelines" className="text-ab-ink hover:underline">Community Guidelines</Link>.</span>
                    </label>
                  </>
                ) : null}
                {mode === "login" ? <button type="button" onClick={() => { setMode("reset"); setError(null); }} className="-mt-2 text-[14px] text-ab-ink hover:underline">Forgot password?</button> : null}
                {error ? <p role="alert" className="flex items-start gap-2 text-[14px] leading-5 text-ab-danger"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />{error}</p> : null}
                <button type="submit" disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover active:bg-ab-accent-press disabled:opacity-60">
                  {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-ab-onaccent/25 border-t-ab-onaccent" /> : null}
                  {mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}
                </button>
              </form>
              {mode === "login" ? (
                <button type="button" onClick={() => void magicLink()} disabled={busy} className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-full border border-ab-line2 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06] disabled:opacity-50"><Mail className="h-4 w-4" strokeWidth={1.75} />Email me a sign-in link</button>
              ) : null}
              <p className="mt-10 text-[15px] text-ab-muted">
                {mode === "signup" ? "Already have an account?" : mode === "reset" ? "Remembered it?" : "New to Alienbook?"}{" "}
                <button type="button" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(null); }} className="text-ab-ink hover:underline">{mode === "login" ? "Create an account" : "Sign in"}</button>
              </p>
              <div className="my-6 flex items-center gap-3"><span className="h-px flex-1 bg-ab-line" /><span className="text-[14px] text-ab-muted">or continue with</span><span className="h-px flex-1 bg-ab-line" /></div>
              <div className="space-y-3">
                <button type="button" onClick={() => setFocusOpen(true)} className="group flex h-12 w-full items-center justify-center gap-2.5 rounded-full border border-ab-accent bg-ab-accent/10 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-accent/20">
                  <BrainCircuit className="h-5 w-5 text-ab-ink" strokeWidth={1.75} />Sign in with Neural Link<span className="border border-ab-line2 px-1.5 py-0.5 font-mono text-[10px] text-ab-muted">BETA</span>
                </button>
                {PROVIDERS.includes("google") ? <button type="button" onClick={() => oauth("google")} className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-ab-text text-[15px] font-semibold text-ab-bg transition-colors hover:bg-ab-text/85"><span className="text-[17px] font-bold">G</span>Continue with Google</button> : null}
                {PROVIDERS.includes("twitter") ? <button type="button" onClick={() => oauth("twitter")} className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-ab-text text-[15px] font-semibold text-ab-bg transition-colors hover:bg-ab-text/85"><span className="text-[17px] font-bold">𝕏</span>Continue with X</button> : null}
              </div>
              <Link href="/feed" className="mt-5 inline-block text-[15px] text-ab-muted transition-colors hover:text-ab-text hover:underline">Browse as a guest</Link>
            </>
          )}
        </div>
      </main>
    </>
  );
}

/**
 * Neural Link (BETA): the design's press-and-hold ritual. There is no neural hardware — the copy
 * says so — holding confirms intent and a one-time sign-in link is emailed.
 */
function FocusLink({ email: initial, onClose, send }: { email: string; onClose: () => void; send: (email: string) => Promise<boolean> }) {
  const [email, setEmail] = useState(initial);
  const [hold, setHold] = useState(0);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const down = () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) { setErr("Enter the email linked to your identity."); return; }
    setErr(null);
    timer.current = setInterval(() => setHold((h) => {
      const n = Math.min(100, h + 2.2);
      if (n >= 100 && timer.current) { clearInterval(timer.current); timer.current = null; void send(email).then((ok) => ok ? setSent(true) : setErr("Couldn't send the link. Try again.")); }
      return n;
    }), 40);
  };
  const up = () => { if (timer.current) { clearInterval(timer.current); timer.current = null; } if (!sent) setHold(0); };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ab-bg/85 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Neural Link sign-in" className="blueprint relative w-full max-w-[420px] bg-ab-surf p-7">
        <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center text-ab-muted hover:text-ab-text"><X className="h-4 w-4" /></button>
        <p className="font-mono text-[11px] tracking-[0.18em] text-ab-muted">NEURAL LINK · SIGN-IN</p>
        {sent ? (
          <>
            <div className="mt-8 flex justify-center"><span className="flex h-20 w-20 items-center justify-center border border-ab-accent bg-ab-accent/10"><MailCheck className="h-9 w-9 text-ab-ink" strokeWidth={1.5} /></span></div>
            <h2 className="mt-6 text-center text-[28px] font-semibold leading-8 text-ab-text">Link transmitted</h2>
            <p className="mt-2 text-center text-[14px] leading-5 text-ab-muted">Open the message sent to {email} on this device. You&apos;ll be signed in automatically.</p>
            <button onClick={onClose} className="mt-6 h-11 w-full bg-ab-text text-[15px] font-bold text-ab-bg transition-colors hover:bg-ab-text/85">Done</button>
          </>
        ) : (
          <>
            <h2 className="mt-5 text-[28px] font-semibold leading-8 text-ab-text">Hold your focus to sign in</h2>
            <p className="mt-2 text-[14px] leading-5 text-ab-muted">Focus Link uses no special hardware: holding the ring confirms your intent, then a one-time sign-in link is sent to your email.</p>
            <input type="email" aria-label="Email linked to your identity" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="Email linked to your identity" className="mt-5 h-12 w-full border border-ab-line2 bg-transparent px-3 text-[16px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none" />
            <div className="mt-6 flex justify-center">
              <button type="button" onPointerDown={down} onPointerUp={up} onPointerLeave={up} onContextMenu={(e) => { e.preventDefault(); up(); }}
                onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !timer.current) down(); }} onKeyUp={up}
                aria-label="Hold to confirm focus" className="relative flex h-32 w-32 touch-none select-none items-center justify-center rounded-full p-[3px]"
                style={{ background: `conic-gradient(var(--ab-accent) ${hold * 3.6}deg, var(--ab-line2) 0)` }}>
                <span className="flex h-full w-full flex-col items-center justify-center rounded-full bg-ab-surf"><Fingerprint className="h-9 w-9 text-ab-ink" strokeWidth={1.25} /><span className="mt-1 font-mono text-[12px] tabular-nums text-ab-text">{Math.round(hold)}%</span></span>
              </button>
            </div>
            {err ? <p role="alert" className="mt-4 text-center text-[14px] text-ab-danger">{err}</p> : null}
            <p className="mt-4 text-center text-[13px] text-ab-muted">Press and hold the ring until it completes.</p>
          </>
        )}
      </div>
    </div>
  );
}

// Same-origin redirect target after sign-in (see src/lib/safe-next.ts); re-exported for existing callers.
export { safeNext };
