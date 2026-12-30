"use client";
// The door before the opening. One question, one field, little explained: the Eclipse looks at you, people stand on the
// ridge, and one lit place among them is empty until you join.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AlienbookLogo } from "@/components/brand/AlienbookLogo";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { MIN_AGE } from "@/features/auth/age";
import { canUseDirectGoogle, startGoogleSignIn } from "@/features/auth/google";
import { rememberInvite } from "@/features/auth/links";
import { Eclipse } from "@/features/brand/Eclipse";
import { Gathering } from "@/features/landing/Gathering";
import type { AppError } from "@/lib/errors";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/safe-next";
import { joinWaitlist, leaveWaitlist, waitlistStatus, type Place } from "./api";
import { currentVisit, keepToken, readToken, takeGoogleEmail } from "./visit";

const display = { fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" } as const;
// Small text can lie across the bright ring.
const dark = "[text-shadow:0_0_3px_#000,0_0_6px_#000,0_0_12px_#000,0_0_20px_#000]";
const lime = "inline-flex h-14 shrink-0 items-center justify-center rounded-full bg-[#d3f82b] px-7 text-[17px] font-bold text-black transition-colors hover:bg-[#c2e620] hover:text-black disabled:opacity-70";
const line = "inline-flex h-14 items-center justify-center rounded-full border border-white/40 bg-black/60 px-6 text-[17px] font-bold text-white transition-colors hover:bg-white/10 hover:text-white";

export function WaitlistPage() {
  const { user } = useAuth();
  const [me, setMe] = useState<Place | null>(null);
  const [known, setKnown] = useState(false);            // the email was already on the list
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [google, setGoogle] = useState(false);
  const [back, setBack] = useState<string | null>(null);   // where the lock stopped someone
  const started = useRef(false);

  const join = useCallback(async (address: string) => {
    setError(null);
    if (!/^\S+@\S+\.\S{2,}$/.test(address.trim())) { setError("Enter a valid email address."); return; }
    setBusy(true);
    try {
      const v = currentVisit();
      const r = await joinWaitlist(address, v.ref, v.source);
      if ("already" in r) setKnown(true);
      else { keepToken(r.token); setMe(r); window.scrollTo({ top: 0 }); }
    } catch (e) { setError((e as AppError).message); } finally { setBusy(false); }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const visit = currentVisit();
    rememberInvite(visit.ref);                        // a member's own invite link still credits them at sign-up
    const q = new URLSearchParams(location.search);
    if (q.has("next")) {
      setBack(safeNext(q.get("next")));
      q.delete("next");
      const s = q.toString();
      window.history.replaceState(null, "", "/waitlist" + (s ? `?${s}` : ""));
    }
    setGoogle(canUseDirectGoogle(env.googleClientId, location.host));
    const chosen = takeGoogleEmail(), token = readToken();
    if (chosen) { setEmail(chosen); void join(chosen); }
    else if (token) waitlistStatus(token).then((p) => { if (p) setMe(p); else keepToken(null); }).catch(() => undefined);
  }, [join]);

  // A member the lock did not recognise yet goes back to where they were heading.
  useEffect(() => {
    if (!user || !back) return;
    document.cookie = `ab_in=1; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    location.replace(back);
  }, [user, back]);

  const submit = (e: FormEvent) => { e.preventDefault(); if (!busy) void join(email); };
  const withGoogle = () => { currentVisit(); startGoogleSignIn(env.googleClientId, "/waitlist", true).catch(() => setError("Google didn't open. Use your email instead.")); };
  const leave = async () => {
    const t = readToken(); if (!t) return;
    try { await leaveWaitlist(t); keepToken(null); setMe(null); setEmail(""); toast("You left the waitlist"); }
    catch (e) { toast.error("Couldn't do that", (e as AppError).message); }
  };

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-[#010202] text-white">
      <Eclipse desktop={{ x: 0.5, y: 0.76, r: 0.33 }} mobile={{ x: 0.5, y: 0.79, r: 0.43 }} />
      <header className="relative z-10 mx-auto flex h-[76px] w-full max-w-[1240px] shrink-0 items-center px-5 sm:px-8">
        <span className="flex items-center gap-2.5"><AlienbookLogo size={34} /><span className="text-[23px] font-extrabold tracking-[-0.03em]"><span className="text-[#d3f82b]">A</span>lienbook</span></span>
        <Link href={user ? "/feed" : "/auth"} className="ml-auto flex h-11 items-center px-3 text-[16px] font-bold text-white hover:text-white hover:underline">{user ? "Open Alienbook" : "Sign in"}</Link>
      </header>

      <main id="main" className="relative z-10 mx-auto w-full max-w-[820px] px-5 pt-[3vh] text-center sm:px-8" aria-live="polite">
        {me ? <Joined me={me} onLeave={leave} /> : (
          <>
            <p className="text-[17px] leading-[26px] text-white/85 md:text-[19px]">In 1947, the world looked up. It never stopped asking.</p>
            <h1 className="mx-auto mt-3 text-balance text-[clamp(42px,7vw,84px)] leading-[.98]" style={display}>Now, something is <span className="text-[#d3f82b]">looking back.</span></h1>
            <p className="mx-auto mt-4 max-w-[330px] text-balance text-[21px] font-bold leading-7 text-white md:max-w-none md:text-[23px]">A social network for every being, humans included.</p>
            <p className={`mx-auto mt-2 max-w-[640px] text-balance text-[18px] leading-[27px] text-white ${dark}`}>Friends, communities and conversation, run on karma. Opening soon.</p>
            {known ? (
              <div className="mx-auto mt-7 max-w-[480px] rounded-2xl border border-white/20 bg-black/80 p-5">
                <p className="text-[19px] font-bold">You are already on the list.</p>
                <p className="mt-1.5 text-[16px] leading-6 text-white/80">Your place opens in the browser you joined with. Already let in? <Link href="/auth?mode=signup" className="font-bold text-[#d3f82b] hover:text-[#d3f82b] hover:underline">Create your account</Link></p>
                <button type="button" onClick={() => { setKnown(false); setEmail(""); }} className="mt-3 min-h-11 text-[15px] font-bold text-white hover:underline">Use another email</button>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="mx-auto mt-7 max-w-[500px]">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:rounded-full sm:border sm:border-white/35 sm:bg-black/80 sm:p-1.5 sm:focus-within:border-[#d3f82b]">
                  <input type="email" name="email" aria-label="Email" autoComplete="email" inputMode="email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} aria-describedby={error ? "wl-error" : undefined}
                    className="h-14 w-full min-w-0 shrink-0 rounded-full border border-white/35 bg-black/80 px-6 text-[17px] text-white placeholder:text-white/60 focus:border-[#d3f82b] focus:outline-none sm:h-12 sm:w-auto sm:flex-1 sm:shrink sm:border-0 sm:bg-transparent sm:px-5" />
                  <button type="submit" disabled={busy} className={`${lime} sm:h-12`}>{busy ? "Joining…" : "Join the waitlist"}</button>
                </div>
                {error ? <p id="wl-error" role="alert" className={`mt-3 text-[16px] font-semibold text-[#ffb4a8] ${dark}`}>{error}</p> : null}
                {google ? <button type="button" onClick={withGoogle} className={`${line} mt-2.5 w-full sm:h-12 sm:w-auto`}><GoogleMark />Join with Google</button> : null}
                <p className={`mx-auto mt-4 max-w-[430px] text-balance text-[14px] leading-5 text-white/90 ${dark}`}>We email you only about the opening. For people {MIN_AGE} and older. <Link href="/legal/privacy" className="text-white underline hover:text-white">Privacy</Link></p>
              </form>
            )}
          </>
        )}
      </main>
      <div aria-hidden className="min-h-[210px] flex-1 md:min-h-[270px]" />
      <Gathering you={!!me} className="absolute inset-x-0 bottom-0 h-[190px] md:h-[max(250px,26vw)]" />
    </div>
  );
}

function Joined({ me, onLeave }: { me: Place; onLeave: () => void }) {
  const [asking, setAsking] = useState(false);
  const link = `${typeof window === "undefined" ? env.siteUrl : window.location.origin}/waitlist?ref=${me.code}`;
  const text = "I'm on the waitlist for Alienbook, a social network for every being, humans included.";
  const copy = async () => { try { await navigator.clipboard.writeText(link); toast("Link copied"); } catch { toast.error("Couldn't copy", link); } };
  const share = async () => {
    if (typeof navigator.share !== "function") return copy();
    try { await navigator.share({ title: "Alienbook", text, url: link }); } catch (e) { if ((e as Error).name !== "AbortError") await copy(); }
  };
  const leave = (
    <p className={`mt-3 text-[14px] leading-5 text-white/90 ${dark}`}>
      {asking ? <>Leave the waitlist and delete {me.email}? <button type="button" onClick={onLeave} className="min-h-11 px-2 font-bold text-white underline">Leave</button><button type="button" onClick={() => setAsking(false)} className="min-h-11 px-2 font-bold text-white underline">Stay</button></>
        : <>Joined as {me.email}. <button type="button" onClick={() => setAsking(true)} className="min-h-11 text-white underline">Leave the list</button></>}
    </p>
  );
  if (me.approved) return (
    <>
      <h1 className="text-[clamp(42px,7vw,84px)] leading-[.98]" style={display}>The door is <span className="text-[#d3f82b]">open.</span></h1>
      <p className="mx-auto mt-5 max-w-[480px] text-[18px] leading-[27px] text-white/90">Your place is ready. Create your account with {me.email}, by password or with Google.</p>
      <Link href="/auth?mode=signup" onClick={() => { try { localStorage.setItem("alienbook_last_email", me.email); } catch { /* storage blocked: they type it */ } }} className={`${lime} mt-7`}>Create your account</Link>
      {leave}
    </>
  );
  return (
    <>
      <p className="text-[17px] leading-[26px] text-white/85 md:text-[19px]">You are on the list. Your place in line:</p>
      <h1 className="mt-1 text-[clamp(76px,13vw,148px)] leading-[.95] tabular-nums text-[#d3f82b]" style={display}>{(me.place ?? 1).toLocaleString("en-US")}</h1>
      <p className="mx-auto mt-4 max-w-[520px] text-balance text-[18px] leading-[27px] text-white/90">Each friend who joins with your link moves you up ten places.{me.friends > 0 ? ` ${me.friends.toLocaleString("en-US")} joined so far.` : ""}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2.5"><button type="button" onClick={() => void share()} className={lime}>Bring a friend</button><button type="button" onClick={() => void copy()} className={line}>Copy your link</button></div>
      <p className={`mx-auto mt-4 max-w-[400px] text-balance text-[15px] leading-[22px] text-white ${dark}`}>When the door opens for you, this page will say so. Come back to it in this browser.</p>
      {leave}
    </>
  );
}

const GoogleMark = () => (
  <svg viewBox="0 0 48 48" className="mr-2.5 h-5 w-5" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9A24 24 0 0 0 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.500-4.800 7.200l7.700 6A24 24 0 0 0 47 24.600z" /><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600l8-6.200z" /><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200A24 24 0 0 0 24 48z" /></svg>
);
