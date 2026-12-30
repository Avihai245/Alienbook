"use client";
// The first days: one small step at a time until the profile feels alive. Every tick comes from what the person really
// did. It leaves by itself when the four are done, after three weeks, or when they close it.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Check, MessageCircle, UserPlus, Users, X } from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { compose } from "@/components/shell/compose-store";
import { useAuth } from "@/features/auth/AuthProvider";
import { listCommunities } from "@/features/communities/api";
import { onFollowChanged, onPostCreated } from "@/features/posts/events";
import { updateMyProfile, uploadMedia } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import { DailyQuestion } from "./DailyQuestion";
import { HELLO } from "./questions";

const WEEKS = 21 * 86_400_000;
const FOLLOWS = 3;

export function FirstSteps() {
  const { user, profile, refreshProfile } = useAuth();
  const [state, setState] = useState<"wait" | "on" | "off">("wait");
  const [joined, setJoined] = useState<boolean | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const uid = user?.id, key = `ab_first_steps:${uid}`, created = profile?.created_at;
  useEffect(() => {
    if (!uid || !created) return;
    let off = false; try { off = !!localStorage.getItem(key); } catch { /* private mode */ }
    if (off || Date.now() - +new Date(created) > WEEKS) { setState("off"); return; }
    setState("on");
    let on = true;
    listCommunities("mine", { limit: 1 }).then((r) => on && setJoined(r.items.length > 0)).catch(() => on && setJoined(true));
    const a = onPostCreated(() => void refreshProfile()), b = onFollowChanged(() => void refreshProfile());
    return () => { on = false; a(); b(); };
  }, [uid, created, key, refreshProfile]);
  const close = useCallback(() => { try { localStorage.setItem(key, "1"); } catch { /* ignore */ } setState("off"); }, [key]);

  if (!user || !profile || state === "wait") return null;
  const steps = [
    { key: "photo", icon: Camera, short: "Photo", done: !!profile.avatar_url, title: "Add a photo of you", body: "People answer faces far more than initials.", cta: "Choose photo", run: () => file.current?.click() },
    { key: "hello", icon: MessageCircle, short: "Say hello", done: profile.posts_count > 0, title: "Say hello", body: "Who are you, and what do you love?", cta: "Write it", run: () => compose.open({ prompt: HELLO }) },
    { key: "follow", icon: UserPlus, short: "Follow", done: profile.following_count >= FOLLOWS, title: `Follow ${FOLLOWS} people`, body: profile.following_count ? `${profile.following_count} so far. Your Home fills up with what they post.` : "Your Home fills up with what they post.", cta: "Find people", href: "/explore?tab=beings" },
    { key: "join", icon: Users, short: "Join", done: joined === true, title: "Join a community", body: "Music, pets, travel, books, family and more.", cta: "See communities", href: "/communities" },
  ];
  const left = steps.filter((s) => !s.done);
  if (state === "off" || joined === null || !left.length) return state === "on" && joined === null ? <div aria-hidden className="ab-card"><div className="ab-skeleton h-[148px] rounded-2xl" /></div> : <DailyQuestion />;
  const cur = left.find((s) => s.key === pick) ?? left[0];
  const btn = "inline-flex h-11 items-center justify-center rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-60";
  const upload = async (f: File | undefined) => {
    if (!f || !uid) return;
    setBusy(true);
    try { const url = await uploadMedia(uid, f, "profile-images"); await updateMyProfile(uid, { avatar_url: url }); await refreshProfile(); toast("That's you!", "Your photo is on your profile."); }
    catch (e) { toast.error("Couldn't add the photo", (e as AppError).message); }
    finally { setBusy(false); }
  };
  return (
    <section aria-label="First steps" className="ab-card">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-[20px] font-extrabold tracking-[-0.01em] text-ab-text">Welcome, {profile.display_name.split(" ")[0]}</h2>
        <span className="text-[14px] font-semibold tabular-nums text-ab-muted">{steps.length - left.length} of {steps.length}</span>
        <button onClick={close} aria-label="Hide first steps" className="-mr-2 flex h-9 w-9 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.06] hover:text-ab-text"><X className="h-4 w-4" /></button>
      </div>
      <div role="group" aria-label="Steps" className="mt-3 flex">
        {steps.map((s, i) => (
          <button key={s.key} onClick={() => setPick(s.key)} disabled={s.done} aria-pressed={s.key === cur.key} aria-label={s.done ? `${s.short}, done` : s.short} className="group relative flex flex-1 flex-col items-center gap-1.5">
            {i ? <span aria-hidden className={`absolute right-1/2 top-[21px] h-[3px] w-full ${s.done && steps[i - 1].done ? "bg-ab-accent" : "bg-ab-line"}`} /> : null}
            <span className={`relative z-[1] flex h-11 w-11 items-center justify-center rounded-full transition-colors ${s.done ? "bg-ab-accent text-ab-onaccent" : s.key === cur.key ? "bg-ab-text text-ab-bg" : "bg-ab-surf2 text-ab-text2 group-hover:text-ab-text"}`}>{s.done ? <Check className="h-5 w-5" strokeWidth={3} /> : <s.icon className="h-5 w-5" strokeWidth={2} />}</span>
            <span className={`text-[12px] leading-4 ${s.key === cur.key ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`}>{s.short}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <div className="min-w-0 flex-1"><p className="text-[17px] font-bold leading-6 text-ab-text">{cur.title}</p><p className="text-[14px] leading-5 text-ab-muted">{cur.body}</p></div>
        {cur.href ? <Link href={cur.href} className={`${btn} shrink-0`}>{cur.cta}</Link> : <button onClick={cur.run} disabled={busy} className={`${btn} min-w-[104px] shrink-0`}>{busy ? <Spinner size={5} /> : cur.cta}</button>}
      </div>
      <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
    </section>
  );
}
