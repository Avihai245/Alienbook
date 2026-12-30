"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, CircleAlert, Mail, BrainCircuit, Fingerprint, MailCheck, X } from "lucide-react";
import { AlienbookWordmark } from "@/components/brand/AlienbookWordmark";
import { supabase } from "@/lib/supabase/client";
import { isHandleAvailable } from "@/lib/api";
import { useAuth } from "./AuthProvider";
import { ageOn, MIN_AGE } from "./age";
import { useTheme } from "./theme";
import { toast } from "@/components/ui/toast";
import { safeNext } from "@/lib/safe-next";
import { AuthHorizon, Telemetry } from "./AuthHorizon";
import { env } from "@/lib/env";
import { canUseDirectGoogle, startGoogleSignIn } from "./google";
import { rememberInvite } from "./links";
import { readLock } from "@/lib/waitlist-lock";
import { NOT_IN_YET } from "@/features/waitlist/visit";

const inputCls = "h-14 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[17px] text-ab-text placeholder:text-ab-muted transition-colors focus:border-ab-accent focus:outline-none focus:ring-1 focus:ring-ab-accent";
type Provider = "google" | "apple" | "azure" | "facebook" | "twitter";
/** Every social sign-in Alienbook offers. Each one starts working as soon as it is enabled in Supabase Auth. */
const PROVIDERS: { id: Provider; label: string; mark: string }[] = [
  { id: "google", label: "Google", mark: "G" },
  { id: "apple", label: "Apple", mark: "" },
  { id: "azure", label: "Microsoft", mark: "⊞" },
  { id: "facebook", label: "Facebook", mark: "f" },
  { id: "twitter", label: "X", mark: "𝕏" },
];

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
  // An invite link (/auth?mode=signup&ref=<code>) credits the member who shared it; the signup trigger checks the code.
  const inviteRef = (params.get("ref") ?? "").trim().slice(0, 40);
  // Only the social sign-ins that are switched on in Supabase Auth (its public settings say which).
  const [social, setSocial] = useState<typeof PROVIDERS>([]);
  useEffect(() => {
    if (!env.supabaseUrl) return;
    fetch(`${env.supabaseUrl}/auth/v1/settings`, { headers: { apikey: env.supabaseAnonKey } }).then((r) => (r.ok ? r.json() : null))
      .then((j: { external?: Record<string, boolean> } | null) => setSocial(PROVIDERS.filter((p) => j?.external?.[p.id] === true))).catch(() => setSocial([]));
  }, []);
  // While the site is locked, new accounts are for people who were let in from the waitlist (the database enforces it).
  const [locked, setLocked] = useState(false);
  useEffect(() => { void readLock(env.supabaseUrl, env.supabaseAnonKey, 8000).then((v) => setLocked(v === true)); }, []);
  const next = safeNext(params.get("next"));
  const { user, profile, loading } = useAuth();
  useTheme(); // applies the saved theme; the switch itself lives inside the app
  const [mode, setMode] = useState<"login" | "signup" | "reset">(params.get("mode") === "signup" ? "signup" : "login");
  const [fullName, setFullName] = useState("");
  const [handle, setHandle] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [agree, setAgree] = useState(false);
  const [birth, setBirth] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [resend, setResend] = useState<{ busy: boolean; wait: number; note: string | null }>({ busy: false, wait: 0, note: null });
  useEffect(() => { rememberInvite(inviteRef); }, [inviteRef]);
  useEffect(() => { if (resend.wait <= 0) return; const t = setTimeout(() => setResend((r) => ({ ...r, wait: r.wait - 1 })), 1000); return () => clearTimeout(t); }, [resend.wait]);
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
      const age = ageOn(birth);
      if (age === null) return setError("Enter your date of birth.");
      if (age < MIN_AGE) return setError(`Alienbook is for people ${MIN_AGE} and older. We can’t create an account for you yet.`);
      if (!agree) return setError("Please accept the Terms, Privacy Policy and Community Guidelines.");
      setBusy(true);
      try { if (!(await isHandleAvailable(h))) { setBusy(false); return setError(`@${h} is taken. Try another.`); } } catch { /* the database also enforces uniqueness */ }
      const { data, error } = await sb.auth.signUp({ email: email.trim(), password, options: { data: { handle: h, display_name: fullName.trim(), birth_year: Number(birth.slice(0, 4)), age_confirmed_at: new Date().toISOString(), ...(inviteRef ? { ref: inviteRef } : {}) }, emailRedirectTo: redirectTo } });
      setBusy(false);
      if (error) return setError(locked && /database error saving new user|waitlist/i.test(error.message) ? NOT_IN_YET : friendly(error.message));
      try { localStorage.setItem("alienbook_last_email", email.trim()); } catch { /* ignore */ }
      if (!data.session) { setSent(email.trim()); return; }
      toast("Welcome to Alienbook");
      return;
    }
    setBusy(true);
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) return setError(friendly(error.message));
    try { localStorage.setItem("alienbook_last_email", email.trim()); } catch { /* ignore */ }
    toast("Welcome back");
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

  const sendAgain = async () => {
    if (!sent || resend.busy || resend.wait > 0) return;
    setResend({ busy: true, wait: 0, note: null });
    const sb = supabase();
    const { error } = mode === "signup" ? await sb.auth.resend({ type: "signup", email: sent, options: { emailRedirectTo: redirectTo } })
      : mode === "reset" ? await sb.auth.resetPasswordForEmail(sent, { redirectTo: `${window.location.origin}/auth/reset` })
      : await sb.auth.signInWithOtp({ email: sent, options: { emailRedirectTo: redirectTo, shouldCreateUser: false } });
    setResend({ busy: false, wait: 60, note: error ? friendly(error.message) : "Sent again. It can take a minute." });
  };

  const oauth = async (provider: Provider, label: string) => {
    setError(null);
    if (provider === "google" && canUseDirectGoogle(env.googleClientId, window.location.host)) {
      // Storage or crypto can be unavailable in locked-down browsers: Supabase's own redirect still works there.
      try { await startGoogleSignIn(env.googleClientId, next); return; } catch { /* fall through */ }
    }
    const { error } = await supabase().auth.signInWithOAuth({ provider, options: { redirectTo, scopes: provider === "azure" ? "email" : undefined } });
    if (error) setError(/not enabled|unsupported provider/i.test(error.message) ? `Sign-in with ${label} is being connected. Use email for now.` : friendly(error.message));
  };

  const heading = mode === "signup" ? "Create your account" : mode === "reset" ? "Reset your password" : "Welcome back";
  const sub = mode === "signup" && locked ? "For people who were let in from the waitlist. Use the same email." : mode === "signup" ? "Free. The Wire, the Record and Learn, every story with its sources." : mode === "reset" ? "We'll email you a secure link to choose a new password." : "Sign in to today's Wire and your reading.";

  return (
    <>
      {focusOpen ? <FocusLink email={email} onClose={() => setFocusOpen(false)} send={magicLink} /> : null}
      <main className="relative z-10 grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
        <AuthHorizon />
        <div className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[400px]">
          <Link href="/feed" className="flex justify-center lg:hidden" aria-label="Alienbook home"><AlienbookWordmark size={52} /></Link>
          <p className="mt-5 text-center text-[15px] font-semibold leading-6 text-ab-text lg:hidden">Tomorrow arrives as evidence. <span className="text-ab-ink">We keep the record.</span></p>
          <div className="mt-4 lg:hidden"><Telemetry compact /></div>
          <h1 className="mt-8 text-center text-[40px] font-extrabold leading-[48px] tracking-[-0.03em] text-ab-text lg:text-left">{sent ? "Check your email" : heading}</h1>
          <p className="mt-2 text-center text-[15px] leading-6 text-ab-muted lg:text-left">{sent ? `We sent a link to ${sent}. Open it to continue.` : sub}</p>
          {sent ? (
            <div className="mt-7 space-y-3">
              <p className="text-[15px] leading-6 text-ab-text2">Nothing there? Look in spam, or send it again.</p>
              <button onClick={() => void sendAgain()} disabled={resend.busy || resend.wait > 0} className="h-11 w-full rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent disabled:opacity-60">{resend.busy ? "Sending…" : resend.wait > 0 ? `Send again in ${resend.wait}s` : "Send it again"}</button>
              {resend.note ? <p role="status" className="text-[14px] text-ab-text2">{resend.note}</p> : null}
              <button onClick={() => { setSent(null); setResend({ busy: false, wait: 0, note: null }); }} className="h-11 w-full rounded-full border border-ab-line2 text-[15px] font-bold text-ab-text">Use a different email</button>
              <button onClick={() => { setSent(null); setMode("login"); }} className="h-11 w-full text-[15px] font-semibold text-ab-muted hover:text-ab-text">{mode === "signup" ? "Already have an account? Sign in" : "Back to sign in"}</button>
            </div>
          ) : (
            <>
              <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
                {mode === "signup" ? (
                  <div className="space-y-4">
                    <input aria-label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value.slice(0, 50))} autoComplete="name" placeholder="Full name" className={inputCls} />
                    <div>
                      <input aria-label="Username" value={handle} onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 20))} autoComplete="username" placeholder="Username" className={inputCls} />
                      <p className="mt-1 text-[13px] text-ab-muted">alienbook.io/profile/{handle.toLowerCase() || "you"}</p>
                    </div>
                    <div>
                      <label htmlFor="birth" className="mb-1 block text-[13px] font-semibold text-ab-text">Date of birth</label>
                      <input id="birth" type="date" value={birth} onChange={(e) => setBirth(e.target.value)} autoComplete="bday" max={new Date().toISOString().slice(0, 10)} className={inputCls} />
                      <p className="mt-1 text-[13px] text-ab-muted">You must be {MIN_AGE} or older. We keep only your birth year, never show it.</p>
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
                      <span>I agree to the <Link href="/legal/terms" className="text-ab-ink hover:underline">Terms</Link>, <Link href="/legal/privacy" className="text-ab-ink hover:underline">Privacy Policy</Link> and <Link href="/legal/community-guidelines" className="text-ab-ink hover:underline">Community Guidelines</Link>.</span>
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
              {social.length ? <div className="my-6 flex items-center gap-3"><span className="h-px flex-1 bg-ab-line" /><span className="text-[14px] text-ab-muted">or continue with</span><span className="h-px flex-1 bg-ab-line" /></div> : <div className="my-6" />}
              <div className="space-y-3">
                {social.length ? <div className="grid grid-cols-2 gap-2.5">
                  {social.map((p, i) => (
                    <button key={p.id} type="button" onClick={() => void oauth(p.id, p.label)}
                      className={`flex h-11 items-center justify-center gap-2 rounded-full border border-ab-line2 bg-ab-text/[0.03] text-[15px] font-semibold text-ab-text transition-colors hover:bg-ab-text/[0.08] ${i === social.length - 1 && social.length % 2 ? "col-span-2" : ""}`}>
                      <span aria-hidden className="w-5 text-center text-[17px] font-bold">{p.mark}</span>{p.label}
                    </button>
                  ))}
                </div> : null}
                <button type="button" onClick={() => setFocusOpen(true)} className="group flex min-h-14 w-full items-center gap-3 rounded-2xl border border-ab-accent bg-ab-accent/10 px-4 py-3 text-left transition-colors hover:bg-ab-accent/20">
                  <BrainCircuit className="h-7 w-7 shrink-0 text-ab-ink" strokeWidth={1.75} />
                  <span className="min-w-0">
                    <span className="block text-[15px] font-bold text-ab-text">Brain-interface sign-in</span>
                    <span className="block text-[13px] leading-4 text-ab-muted">For Neuralink and other BCI, eye-gaze or switch users: no typing, two big clicks.</span>
                  </span>
                </button>
              </div>
              <Link href={locked ? "/waitlist" : "/feed"} className="mt-5 inline-block text-[15px] text-ab-muted transition-colors hover:text-ab-text hover:underline">{locked ? "Not on the list yet? Join the waitlist" : "Browse as a guest"}</Link>
            </>
          )}
        </div>
        </div>
      </main>
    </>
  );
}

/** Desktop brand panel: the mark and the promise on deep space, with an orbit ring around the mark. */
/**
 * Brain-interface sign-in. Brain–computer interfaces such as Neuralink's Telepathy reach a computer as a Bluetooth
 * cursor and keyboard, so no special protocol is needed: what helps is a flow with no typing and big, well-spaced
 * targets that work with dwell-click. The remembered email is pre-filled, and one click sends a one-time sign-in
 * link (which the being opens with one more click). There is no Neuralink API here and the copy never implies one.
 */
function FocusLink({ email: initial, onClose, send }: { email: string; onClose: () => void; send: (email: string) => Promise<boolean> }) {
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
            <p className="mt-4 text-[13px] leading-5 text-ab-muted">Tip: your device&apos;s password manager or Face ID / Touch ID can also fill the regular form for you in one step.</p>
          </>
        )}
      </div>
    </div>
  );
}

// Same-origin redirect target after sign-in (see src/lib/safe-next.ts); re-exported for existing callers.
export { safeNext };
