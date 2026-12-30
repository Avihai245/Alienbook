"use client";
// /avatar: become your being (BeingStudio), then optional photos of that being to post.
// The drawn-character designer is a separate, optional tool at /avatar?mode=draw.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { useAuth } from "@/features/auth/AuthProvider";
import { authHref } from "@/features/auth/links";
import { CreditsBadge } from "@/features/credits/CreditsBadge";
import { SPECIES, isSpeciesKey, type SpeciesKey } from "@/features/species/species";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { CenterSpinner } from "@/components/ui/Spinner";
import { useRouter, useSearchParams } from "next/navigation";
import { AvatarStudio } from "./AvatarStudio";
import { BeingStudio } from "./BeingStudio";
import { SceneStudio } from "./SceneStudio";
import { getPortraitQuota } from "./portrait";

type Step = 1 | 2;

export function AvatarPage() {
  const router = useRouter();
  const { user, profile, loading } = useAuth();
  const draw = useSearchParams().get("mode") === "draw";
  const [step, setStep] = useState<Step>(1);
  const [species, setSpecies] = useState<SpeciesKey | null>(null);
  const [aura, setAura] = useState<string | null>(null);
  const [shoots, setShoots] = useState(false);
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
  if (draw) return <main className="min-h-screen border-ab-line md:border-x"><AvatarStudio /></main>;
  const steps: { n: Step; label: string }[] = [{ n: 1, label: "Character" }, { n: 2, label: "Photos" }];
  const open = (n: Step) => n === 1 || (!!user && !!profile && isSpeciesKey(profile.species));
  const sp = species ?? "starseed";
  const tint = aura ?? profile?.aura_color ?? SPECIES[sp].defaultAura;
  return (
    <main className="min-h-screen border-ab-line [--being-bar:calc(53px+env(safe-area-inset-bottom))] md:border-x md:[--being-bar:0px]">
      <BackHeader title="Avatar studio" />
      <div ref={top} className="mx-auto max-w-[620px] scroll-mt-[110px] px-4 pb-8 pt-4">
        {user && profile ? (
          <div className="flex items-center gap-3">
            <span className="h-14 w-14 shrink-0 overflow-hidden rounded-full"><BeingAvatar being={profile} size="lg" /></span>
            <p className="min-w-0 flex-1"><span className="block truncate text-[16px] font-bold text-ab-text">{profile.display_name}</span><span className="block text-[14px] text-ab-muted">{isSpeciesKey(profile.species) ? SPECIES[profile.species].name : "No being chosen yet"}</span></p>
            {step === 2 ? <CreditsBadge /> : null}
          </div>
        ) : null}
        {shoots ? (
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
        ) : null}
        <div className="h-5" />
        {loading || (user && !profile) ? <CenterSpinner /> : step === 1 ? (
          <>
            <BeingStudio species={species} aura={aura} onSpecies={(k, a) => { setSpecies(k); if (a) setAura(a); }} onGuest={(k) => router.push(authHref("signup", `/avatar?species=${k}`))}
              onDone={() => (shoots ? go(2) : router.push(`/profile/${profile!.handle}`))} />
            {user ? <Link href="/avatar?mode=draw" className="mt-6 flex min-h-11 items-center justify-center gap-2 text-[14px] font-bold text-ab-muted hover:text-ab-text"><Palette className="h-4 w-4" />Or draw a character yourself</Link> : null}
          </>
        ) : (
          <>
            <h2 className="text-[28px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">Photos of you as {SPECIES[sp].name}</h2>
            <p className="mb-5 mt-1 text-[15px] leading-5 text-ab-muted">Pick a theme and get photos ready to post.</p>
            <SceneStudio species={sp} aura={tint} />
            {profile ? <Link href={`/profile/${profile.handle}`} className="mt-8 flex h-12 items-center justify-center rounded-full border border-ab-line2 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Done, show my profile</Link> : null}
          </>
        )}
      </div>
    </main>
  );
}
