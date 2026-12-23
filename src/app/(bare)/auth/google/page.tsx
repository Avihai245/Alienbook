"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getMyProfile } from "@/lib/api";
import { safeNext } from "@/lib/safe-next";
import { readGoogleReply, takePendingGoogle } from "@/features/auth/google";
import { Spinner } from "@/components/ui/Spinner";

/** Where Google sends people back after they choose an account (see features/auth/google.ts). */
export default function GoogleReturnPage() {
  const router = useRouter();
  const started = useRef(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (started.current) return; // the reply is single-use
    started.current = true;
    const reply = readGoogleReply(window.location.hash, takePendingGoogle(), Date.now());
    // Keep the token out of the address bar and history.
    window.history.replaceState(null, "", window.location.pathname);
    if ("error" in reply) { setErr(reply.error); return; }
    (async () => {
      const { error } = await supabase().auth.signInWithIdToken({ provider: "google", token: reply.token, nonce: reply.nonce });
      if (error) { setErr(/sign-?ups?.*(closed|disabled|not allowed)|database error saving new user/i.test(error.message) ? "New sign-ups are paused right now." : error.message); return; }
      const next = safeNext(reply.next);
      const me = await getMyProfile().catch(() => null);
      router.replace(me && !me.onboarding_complete ? `/onboarding?next=${encodeURIComponent(next)}` : next);
    })().catch(() => setErr("Couldn't reach Alienbook. Check your connection and try again."));
  }, [router]);
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      {err ? <div className="max-w-[380px] text-center"><p className="text-[23px] font-extrabold text-ab-text">Google sign-in problem</p><p role="alert" className="mt-2 text-[15px] text-ab-muted">{err}</p><Link href="/auth" className="mt-6 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 font-bold text-ab-onaccent">Back to sign in</Link></div> : <Spinner />}
    </main>
  );
}
