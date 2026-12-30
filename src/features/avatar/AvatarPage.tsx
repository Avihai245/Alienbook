"use client";
// /avatar: one task on screen at a time. 1 choose your being, 2 choose your picture, 3 (optional) photos of your being to post.
// The drawn-character designer is a separate, optional tool at /avatar?mode=draw.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { useAuth } from "@/features/auth/AuthProvider";
import { authHref } from "@/features/auth/links";
import { CreditsBadge } from "@/features/credits/CreditsBadge";
import { ChooseBeing } from "@/features/species/ChooseBeing";
import { SPECIES, isSpeciesKey, type SpeciesKey } from "@/features/species/species";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { CenterSpinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { updateMyProfile } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import { useRouter, useSearchParams } from "next/navigation";
import { AvatarStudio } from "./AvatarStudio";
import { PicturePicker } from "./PicturePicker";
import { SceneStudio } from "./SceneStudio";
import { getPortraitQuota } from "./portrait";

type Step = 1 | 2 | 3;

export function AvatarPage() {
  const router = useRouter();
  const { user, profile, loading, refreshProfile } = useAuth();
  const draw = useSearchParams().get("mode") === "draw";
  const [step, setStep] = useState<Step>(1);
  const [species, setSpecies] = useState<SpeciesKey | null>(null);
  const [aura, setAura] = useState<string | null>(null);
  const [shoots, setShoots] = useState(false);
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  // A link can name a being (/avatar?species=reptilian); otherwise start from the one on the profile.
  const filled = useRef(false);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (loading || filled.current || (user && !profile)) return;
    filled.current = true;
    const q = p.get("species");
    if (isSpeciesKey(q)) setSpecies(q); else if (profile && isSpeciesKey(profile.species)) setSpecies(profile.species);
  }, [loading, user, profile]);
  useEffect(() => { if (!user) return; let on = true; getPortraitQuota().then((q) => on && setShoots(q.enabled)).catch(() => undefined); return () => { on = false; }; }, [user]);

  const go = (s: Step) => { setStep(s); requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" })); };
  const confirm = async (k: SpeciesKey) => {
    if (!user) return router.push(authHref("signup", `/avatar?species=${k}`));
    if (!profile) return;
    setBusy(true);
    try {
      await updateMyProfile(profile.id, { species: k, ...(aura ? { aura_color: aura } : {}) });
      await refreshProfile();
      go(2);
    } catch (e) { toast.error("Couldn't save your being", (e as AppError).message); }
    finally { setBusy(false); }
  };

  if (draw) return <main className="min-h-screen border-ab-line md:border-x"><AvatarStudio /></main>;
  const steps: { n: Step; label: string }[] = [{ n: 1, label: "Being" }, { n: 2, label: "Picture" }, ...(shoots ? [{ n: 3 as const, label: "Photos" }] : [])];
  const open = (n: Step) => n === 1 || (!!user && !!profile && isSpeciesKey(profile.species));
  const sp = species ?? "starseed";
  const tint = aura ?? profile?.aura_color ?? SPECIES[sp].defaultAura;
  const title = step === 1 ? "Choose your being" : step === 2 ? "Choose your picture" : `Photos of you as ${SPECIES[sp].name}`;
  const sub = step === 1 ? "Who are you here? You can change it any time." : step === 2 ? "It shows next to your name and on everything you post." : "Pick a theme and get photos ready to post.";
  return (
    <main className="min-h-screen border-ab-line [--being-bar:calc(53px+env(safe-area-inset-bottom))] md:border-x md:[--being-bar:0px]">
      <BackHeader title="Avatar studio" />
      <div ref={top} className="mx-auto max-w-[620px] scroll-mt-[110px] px-4 pb-8 pt-4">
        {user && profile ? (
          <div className="flex items-center gap-3">
            <span className="h-14 w-14 shrink-0 overflow-hidden rounded-full"><BeingAvatar being={profile} size="lg" /></span>
            <p className="min-w-0 flex-1"><span className="block truncate text-[16px] font-bold text-ab-text">{profile.display_name}</span><span className="block text-[14px] text-ab-muted">{isSpeciesKey(profile.species) ? SPECIES[profile.species].name : "No being chosen yet"}</span></p>
            {step === 3 ? <CreditsBadge /> : null}
          </div>
        ) : null}
        <ol className="mt-4 flex gap-2" aria-label="Steps">
          {steps.map(({ n, label }) => (
            <li key={n} className="flex-1">
              <button type="button" disabled={!open(n)} aria-current={step === n ? "step" : undefined} onClick={() => go(n)}
                className={`flex h-11 w-full items-center justify-center gap-2 rounded-full text-[14px] font-bold transition-colors disabled:opacity-50 ${step === n ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-text"}`}>
                {n < step ? <Check className="h-4 w-4" strokeWidth={3} /> : <span>{n}</span>}{label}
              </button>
            </li>
          ))}
        </ol>
        <h2 className="mt-6 text-[28px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">{title}</h2>
        <p className="mb-5 mt-1 text-[15px] leading-5 text-ab-muted">{sub}</p>
        {loading || (user && !profile) ? <CenterSpinner /> : step === 1 ? (
          <ChooseBeing value={species} busy={busy} onChange={(k, a) => { setSpecies(k); if (a) setAura(a); }} onConfirm={(k) => void confirm(k)}
            confirmLabel={(n) => (user ? `Continue as ${n}` : `Join free as ${n}`)} />
        ) : step === 2 ? (
          <>
            <PicturePicker species={sp} aura={tint} onDone={() => (shoots ? go(3) : router.push(`/profile/${profile!.handle}`))} />
            <Link href="/avatar?mode=draw" className="mt-6 flex min-h-11 items-center justify-center gap-2 text-[14px] font-bold text-ab-muted hover:text-ab-text"><Palette className="h-4 w-4" />Or draw a character yourself</Link>
          </>
        ) : (
          <>
            <SceneStudio species={sp} aura={tint} />
            {profile ? <Link href={`/profile/${profile.handle}`} className="mt-8 flex h-12 items-center justify-center rounded-full border border-ab-line2 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Done, show my profile</Link> : null}
          </>
        )}
      </div>
    </main>
  );
}
