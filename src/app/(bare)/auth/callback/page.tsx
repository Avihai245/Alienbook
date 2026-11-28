"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getMyProfile } from "@/lib/api";
import { safeNext } from "@/features/auth/AuthScreen";
import { Spinner } from "@/components/ui/Spinner";

function Callback() {
  const router = useRouter();
  const params = useSearchParams();
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const next = safeNext(params.get("next"));
    const sb = supabase();
    const code = params.get("code");
    const desc = params.get("error_description");
    if (desc) { setErr(desc); return; }
    (async () => {
      // supabase-js exchanges ?code automatically (detectSessionInUrl); fall back to an explicit exchange.
      let { data } = await sb.auth.getSession();
      if (!data.session && code) { const r = await sb.auth.exchangeCodeForSession(code); if (r.error) { setErr(r.error.message); return; } data = { session: r.data.session }; }
      if (!data.session) { setErr("This link has expired or was already used. Request a new one."); return; }
      const me = await getMyProfile().catch(() => null);
      router.replace(me && !me.onboarding_complete ? `/onboarding?next=${encodeURIComponent(next)}` : next);
    })();
  }, [params, router]);
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      {err ? <div className="max-w-[380px] text-center"><p className="text-[23px] font-extrabold text-ab-text">Sign-in link problem</p><p className="mt-2 text-[15px] text-ab-muted">{err}</p><Link href="/auth" className="mt-6 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 font-bold text-ab-onaccent">Back to sign in</Link></div> : <Spinner />}
    </main>
  );
}
export default function CallbackPage() { return <Suspense><Callback /></Suspense>; }
