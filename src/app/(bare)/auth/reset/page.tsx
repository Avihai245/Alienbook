"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { AlienbookLogo } from "@/components/brand/AlienbookLogo";
import { supabase } from "@/lib/supabase/client";
import { toast } from "@/components/ui/toast";

export default function ResetPassword() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setReady(!!data.session));
    const { data } = sb.auth.onAuthStateChange((e, s) => { if (e === "PASSWORD_RECOVERY" || s) setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null);
    if (pw.length < 8) return setErr("Use at least 8 characters.");
    if (pw !== pw2) return setErr("The passwords don't match.");
    setBusy(true);
    const { error } = await supabase().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setErr(error.message);
    toast("Password updated"); router.replace("/feed");
  };
  const cls = "h-14 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[17px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none focus:ring-1 focus:ring-ab-accent";
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-[400px]">
        <AlienbookLogo size={44} />
        <h1 className="mt-8 text-[40px] font-extrabold leading-[48px] tracking-[-0.03em] text-ab-text">Choose a new password</h1>
        {!ready ? <><p className="mt-4 text-[15px] text-ab-muted">Open this page from the link in your reset email. If the link expired, request a new one from the sign-in page.</p><Link href="/auth" className="mt-6 inline-flex h-11 items-center rounded-full bg-ab-accent px-5 text-[15px] font-bold text-black hover:brightness-95">Go to sign in</Link></> : (
          <form onSubmit={submit} className="mt-7 space-y-4">
            <input type="password" aria-label="New password" autoComplete="new-password" placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} className={cls} />
            <input type="password" aria-label="Repeat new password" autoComplete="new-password" placeholder="Repeat new password" value={pw2} onChange={(e) => setPw2(e.target.value)} className={cls} />
            {err ? <p role="alert" className="flex items-start gap-2 text-[14px] text-ab-danger"><CircleAlert className="mt-0.5 h-4 w-4" />{err}</p> : null}
            <button disabled={busy} className="h-11 w-full rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent disabled:opacity-60">{busy ? "Saving…" : "Update password"}</button>
          </form>
        )}
      </div>
    </main>
  );
}
