"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { CheckCircle2, EyeOff } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ScreenHeader } from "@/features/discovery/ui";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { CenterSpinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { getThread, submitAppeal } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import type { Post } from "@/lib/types";

const MIN = 10, MAX = 2000;

/** /safety/appeal?type=transmission&id=… or ?type=profile — ask a person to review a moderation decision. */
export function AppealView() {
  const params = useSearchParams();
  const { user, profile, loading } = useAuth();
  const type = params.get("type") === "profile" ? "profile" : "transmission";
  const id = type === "profile" ? user?.id ?? "" : (params.get("id") ?? "");
  const [post, setPost] = useState<Post | null | undefined>(undefined);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<null | "ok" | "duplicate">(null);
  const fieldId = useId();

  useEffect(() => {
    if (type !== "transmission" || !user || !/^[0-9a-f-]{36}$/i.test(id)) { setPost(null); return; }
    getThread(id).then((t) => setPost(t.post)).catch(() => setPost(null));
  }, [type, id, user]);

  const send = async () => {
    const msg = text.trim();
    if (msg.length < MIN) { toast.error("Tell us a little more", `At least ${MIN} characters.`); return; }
    setBusy(true);
    try {
      const r = await submitAppeal(type, id, msg);
      setSent(r.ok ? "ok" : "duplicate");
    } catch (e) { toast.error("Couldn't send appeal", (e as AppError).message); }
    finally { setBusy(false); }
  };

  let body: React.ReactNode;
  if (loading) body = <CenterSpinner />;
  else if (!user) body = <EmptyState title="Sign in to appeal" body="Appeals are tied to your account so we can tell you the outcome." action="Sign in" href={`/auth?next=${encodeURIComponent(`/safety/appeal?${params.toString()}`)}`} />;
  else if (sent) body = (
    <div className="mx-auto max-w-[440px] px-6 py-14">
      <CheckCircle2 className="h-10 w-10 text-ab-ink" />
      <p className="mt-4 text-[31px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">{sent === "ok" ? "Appeal sent" : "Already under review"}</p>
      <p className="mt-2 text-[15px] leading-5 text-ab-muted">{sent === "ok" ? "A person will review it. You'll see the outcome on the Safety page." : "You already have an open appeal for this. We'll review it and show the outcome on the Safety page."}</p>
      <Link href="/safety" className="mt-7 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent">Go to Safety</Link>
    </div>
  );
  else if (type === "transmission" && post === undefined) body = <CenterSpinner />;
  else if (type === "transmission" && (!post || post.author_id !== user.id)) body = <EmptyState title="Can't appeal this" body="You can only appeal decisions about your own transmissions or your own account. If you want us to look at someone else's content, report it instead." action="Back to Safety" href="/safety" />;
  else body = (
    <div className="px-4 py-5">
      {type === "transmission" && post ? (
        <>
          <p className="text-[15px] font-bold text-ab-text">The transmission</p>
          {post.moderation_state !== "visible" ? <p className="mt-1 flex items-center gap-1.5 text-[14px] font-semibold text-ab-danger"><EyeOff className="h-4 w-4" />{post.moderation_state === "removed" ? "Removed by moderators" : "Hidden from others pending review"}</p> : <p className="mt-1 text-[14px] text-ab-muted">This transmission is currently visible. You can still ask us to review a decision about it.</p>}
          <div className="mt-3 overflow-hidden rounded-2xl border border-ab-line"><TransmissionCard post={post} /></div>
        </>
      ) : (
        <>
          <p className="text-[15px] font-bold text-ab-text">Your account · @{profile?.handle}</p>
          <p className="mt-1 text-[14px] text-ab-muted">
            {profile && profile.account_status !== "active" ? <>Status: <b className="text-ab-text">{profile.account_status}</b>{profile.suspended_until ? ` until ${new Date(profile.suspended_until).toLocaleString()}` : ""}{profile.status_reason ? ` — ${profile.status_reason}` : ""}</> : "Your account is in good standing. Use this form if a feature was restricted or something else was decided about your account."}
          </p>
        </>
      )}
      <label htmlFor={fieldId} className="mt-6 block text-[15px] font-bold text-ab-text">What should we look at?</label>
      <p className="text-[13px] text-ab-muted">Explain why you think the decision was a mistake. Include any context a reviewer might not see.</p>
      <textarea dir="auto" id={fieldId} value={text} onChange={(e) => setText(e.target.value.slice(0, MAX))} rows={6} maxLength={MAX} placeholder="What should we look at?"
        className="mt-3 w-full resize-y rounded-xl border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent" />
      <div className="mt-1 flex items-center justify-between text-[13px] text-ab-muted"><span>{text.trim().length < MIN ? `At least ${MIN} characters` : "Ready to send"}</span><span className="tabular-nums">{text.length}/{MAX}</span></div>
      <button onClick={send} disabled={busy || text.trim().length < MIN} className="mt-3 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-50">{busy ? "Sending…" : "Send appeal"}</button>
      <p className="mt-4 text-[13px] text-ab-muted">Appeals are reviewed by a person. See the <Link href="/legal/community-guidelines#appeals" className="text-ab-ink hover:underline">Community Guidelines</Link>.</p>
    </div>
  );

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Appeal a decision" sub={type === "profile" ? "About your account" : "About your transmission"} back />
      {body}
    </main>
  );
}
