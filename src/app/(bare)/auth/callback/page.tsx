"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getMyProfile } from "@/lib/api";
import { safeNext } from "@/features/auth/AuthScreen";
import { lookAroundHref } from "@/features/auth/OnboardingGate";
import { setupLater } from "@/lib/setup-gate";
import { env } from "@/lib/env";
import { readLock } from "@/lib/waitlist-lock";
import { NOT_IN_YET } from "@/features/waitlist/visit";
import { Spinner } from "@/components/ui/Spinner";

const EXPIRED = "This link has expired or was already used. Sign in, or ask for a new link.";

function Callback() {
  const router = useRouter();
  const params = useSearchParams();
  const [err, setErr] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    const next = safeNext(params.get("next"));
    const sb = supabase();
    const code = params.get("code");
    const desc = params.get("error_description");
    if (desc) {
      if (!/database error saving new user|waitlist/i.test(desc)) { setErr(desc); return; }
      void readLock(env.supabaseUrl, env.supabaseAnonKey).then((on) => setErr(on ? NOT_IN_YET : "We couldn't create your account. Try again."));
      return;
    }
    (async () => {
      // supabase-js exchanges ?code automatically (detectSessionInUrl); fall back to an explicit exchange.
      let { data } = await sb.auth.getSession();
      if (!data.session && code) {
        const r = await sb.auth.exchangeCodeForSession(code).catch((e: unknown) => ({ data: { session: null }, error: e as Error }));
        // Opened in another browser than the one that asked (a mail app, a phone): Supabase has already confirmed the
        // address by then, only this browser lacks the secret half of the sign-in. Not a failure for the person.
        if (r.error && /verifier|pkce|both auth code/i.test(r.error.message)) { setConfirmed(true); return; }
        if (r.error) { setErr(/expired|invalid|not found/i.test(r.error.message) ? EXPIRED : r.error.message); return; }
        data = { session: r.data.session };
      }
      if (!data.session) { setErr(EXPIRED); return; }
      const me = await getMyProfile().catch(() => null);
      router.replace(!me || me.onboarding_complete ? next : setupLater.chosen(me.id) ? lookAroundHref(next) : `/onboarding?next=${encodeURIComponent(next)}`);
    })().catch(() => setErr("Couldn't reach Alienbook. Check your connection and open the link again."));
  }, [params, router]);
  const signIn = `/auth?next=${encodeURIComponent(safeNext(params.get("next")))}`;
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      {confirmed ? <div className="max-w-[380px] text-center"><h1 className="text-[23px] font-extrabold text-ab-text">Sign in to continue</h1><p className="mt-2 text-[15px] leading-6 text-ab-muted">This link was opened in a different browser. If you were confirming your email, that part is done. Sign in here to carry on.</p><Link href={signIn} className="mt-6 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 font-bold text-ab-onaccent">Sign in</Link></div>
      : err ? <div className="max-w-[380px] text-center"><p className="text-[23px] font-extrabold text-ab-text">Sign-in link problem</p><p className="mt-2 text-[15px] text-ab-muted">{err}</p><Link href={signIn} className="mt-6 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 font-bold text-ab-onaccent">Back to sign in</Link></div> : <Spinner />}
    </main>
  );
}
export default function CallbackPage() { return <Suspense><Callback /></Suspense>; }
