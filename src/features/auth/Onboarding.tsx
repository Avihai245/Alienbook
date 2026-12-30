"use client";
// Setting up a profile: name, being, picture, people. One question per screen; only the name is required, and everything is
// saved as you go, so leaving halfway loses nothing.
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check } from "lucide-react";
import { AlienbookWordmark } from "@/components/brand/AlienbookWordmark";
import { SPECIES, isSpeciesKey, type SpeciesKey } from "@/features/species/species";
import { ChooseBeing } from "@/features/species/ChooseBeing";
import { PicturePicker } from "@/features/avatar/PicturePicker";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { useAuth } from "./AuthProvider";
import { followUser, isHandleAvailable, joinCommunity, suggestBeings, updateMyProfile } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import { safeNext } from "./AuthScreen";
import { takeInvite } from "./links";
import { listCommunities } from "@/features/communities/api";
import type { CommunityCard } from "@/features/communities/types";
import { ageOn, MIN_AGE } from "./age";
import { supabase } from "@/lib/supabase/client";
import type { AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { GuideBadge } from "@/components/ui/GuideBadge";

export function Onboarding() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { user, profile, loading, refreshProfile } = useAuth();
  const [step, setStep] = useState(1);
  const go = (n: number) => { setStep(n); window.scrollTo(0, 0); };
  const [species, setSpecies] = useState<SpeciesKey | null>(null);
  const [aura, setAura] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [birth, setBirth] = useState("");
  // Email sign-ups confirm their age on the sign-up form; Google/Apple sign-ups confirm it here.
  const needsAge = !!user && !(user.user_metadata as Record<string, unknown> | undefined)?.age_confirmed_at;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [who, setWho] = useState<Profile[]>([]);
  const [rooms, setRooms] = useState<CommunityCard[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [followed, setFollowed] = useState<string[]>([]);

  useEffect(() => { if (!loading && !user) router.replace("/auth?next=/onboarding"); }, [loading, user, router]);
  // Google and other sign-ins cannot carry an invite code in the account itself, so it is credited here.
  useEffect(() => { if (!user) return; const code = takeInvite(); if (code) void supabase().rpc("claim_invite", { _code: code }).then(() => undefined, () => undefined); }, [user]);
  // Fill the form once per person: the profile is fetched again in the background and must not undo what is being typed.
  const filled = useRef<string | null>(null);
  useEffect(() => {
    if (!profile || filled.current === profile.id) return;
    filled.current = profile.id;
    setName(profile.display_name); setHandle(profile.handle);
    const wanted = next.startsWith("/avatar") ? new URLSearchParams(next.split("?")[1] ?? "").get("species") : null;
    if (isSpeciesKey(wanted)) setSpecies(wanted);
  }, [profile, next]);

  const finishIdentity = async () => {
    if (!profile) return;
    setErr(null);
    const h = handle.toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(h)) return setErr("Usernames are 3–20 characters: letters, numbers and _.");
    if (!name.trim()) return setErr("Add a display name.");
    if (needsAge) {
      const age = ageOn(birth);
      if (age === null) return setErr("Enter your date of birth.");
      if (age < MIN_AGE) return setErr(`Alienbook is for people ${MIN_AGE} and older. We can’t finish setting up this account.`);
    }
    setBusy(true);
    try {
      if (needsAge) await supabase().auth.updateUser({ data: { birth_year: Number(birth.slice(0, 4)), age_confirmed_at: new Date().toISOString() } });
      if (h !== profile.handle && !(await isHandleAvailable(h, profile.id))) { setBusy(false); return setErr(`@${h} is taken.`); }
      await updateMyProfile(profile.id, { display_name: name.trim(), handle: h, onboarding_complete: true });
      await refreshProfile();
      const [people, list] = await Promise.all([suggestBeings(4).catch(() => []), listCommunities("trending", { limit: 6 }).catch(() => ({ items: [] as CommunityCard[] }))]);
      setWho(people); setRooms(list.items.filter((r) => r.visibility === "public"));
      go(2);
    } catch (e) { setErr((e as AppError).message); }
    finally { setBusy(false); }
  };

  // A guest who picked a being before joining keeps it: the choice travels in the address they come back to.
  const saveBeing = async (k: SpeciesKey) => {
    if (!profile) return;
    setBusy(true);
    try { await updateMyProfile(profile.id, { species: k, ...(aura ? { aura_color: aura } : {}) }); await refreshProfile(); go(3); }
    catch (e) { toast.error("Couldn't save your being", (e as AppError).message); }
    finally { setBusy(false); }
  };

  const finish = async () => {
    setBusy(true);
    const r = await Promise.allSettled(chosen.map((id) => joinCommunity(id)));
    setBusy(false);
    if (r.some((x) => x.status === "rejected")) toast.error("Some rooms couldn't be joined", "You can join them any time under Communities.");
    toast("Welcome to Alienbook");
    router.replace(next.startsWith("/avatar") ? "/feed" : next); // the avatar studio's work was just done here
  };

  const btn = "h-12 w-full rounded-full bg-ab-accent text-[16px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-60";
  const field = "h-14 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[17px] text-ab-text focus:border-ab-accent focus:outline-none";
  const steps = ["Your name", "Your being", "Your picture", "Your people"];
  const title = ["What should we call you?", "Choose your being", "Choose your picture", "Find your people"][step - 1];
  const sub = ["You can change this any time.", "Who are you here? You can change it any time.", "It shows next to your name and on everything you post.", "Join a room or follow someone, and your feed starts full."][step - 1];
  return (
    <main className="mx-auto min-h-screen w-full max-w-[560px] px-4 pb-8 pt-6 sm:pt-10">
      <div className="flex items-center justify-between"><AlienbookWordmark size={32} /><p className="text-[14px] font-semibold text-ab-muted">Step {step} of {steps.length}</p></div>
      <ol className="mt-4 flex gap-2" aria-label="Progress">
        {steps.map((s, i) => <li key={s} className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-ab-accent" : "bg-ab-line2"}`} aria-current={i === step - 1 ? "step" : undefined}><span className="sr-only">{s}</span></li>)}
      </ol>
      {step === 2 || step === 3 ? <button type="button" onClick={() => go(step - 1)} className="mt-3 flex h-11 items-center gap-2 text-[14px] font-bold text-ab-text"><ArrowLeft className="h-4 w-4" />Back</button> : <div className="h-6" />}
      <h1 className="text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">{title}</h1>
      <p className="mb-6 mt-1 text-[15px] leading-5 text-ab-muted">{sub}</p>

      {step === 1 ? (
        <form onSubmit={(e) => { e.preventDefault(); void finishIdentity(); }} className="space-y-4" noValidate>
          <label className="block"><span className="mb-1 block text-[14px] font-semibold text-ab-text">Name</span>
            <input value={name} maxLength={50} autoComplete="name" onChange={(e) => setName(e.target.value)} className={field} /></label>
          <label className="block"><span className="mb-1 block text-[14px] font-semibold text-ab-text">Username</span>
            <span className="relative block"><span aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-ab-muted">@</span>
              <input value={handle} maxLength={20} autoCapitalize="none" autoComplete="username" spellCheck={false} onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9_]/g, ""))} className={`${field} pl-8`} /></span></label>
          {needsAge ? (
            <div>
              <label htmlFor="ob-birth" className="mb-1 block text-[14px] font-semibold text-ab-text">Date of birth</label>
              <input id="ob-birth" type="date" value={birth} onChange={(e) => setBirth(e.target.value)} autoComplete="bday" max={new Date().toISOString().slice(0, 10)} className={field} />
              <p className="mt-1 text-[13px] text-ab-muted">You must be {MIN_AGE} or older. We keep only your birth year, never show it.</p>
            </div>
          ) : null}
          {err ? <p role="alert" className="text-[14px] text-ab-danger">{err}</p> : null}
          <button type="submit" disabled={busy || !profile} className={btn}>{busy ? "Saving…" : "Continue"}</button>
        </form>
      ) : null}

      {step === 2 ? <ChooseBeing value={species} busy={busy} onChange={(k, a) => { setSpecies(k); if (a) setAura(a); }} onConfirm={(k) => void saveBeing(k)} skip={{ label: "Skip for now", onClick: () => go(4) }} /> : null}

      {step === 3 && species ? <PicturePicker species={species} aura={aura ?? SPECIES[species].defaultAura} onDone={() => go(4)} skip={{ label: "Skip for now", onClick: () => go(4) }} /> : null}

      {step === 4 ? (
        <section>
          {rooms.length ? (
            <>
              <h2 className="text-[18px] font-bold text-ab-text">Rooms</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {rooms.map((r) => { const on = chosen.includes(r.id); return (
                  <button key={r.id} type="button" aria-pressed={on} onClick={() => setChosen((c) => (on ? c.filter((x) => x !== r.id) : [...c, r.id]))} className={`flex min-h-[64px] items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors ${on ? "border-ab-accent bg-ab-accent/10" : "border-ab-line2 hover:bg-ab-text/[0.04]"}`}>
                    <span className="min-w-0"><span className="block text-[15px] font-bold text-ab-text">{r.name}</span>{r.description ? <span className="mt-0.5 line-clamp-2 block text-[13px] leading-[18px] text-ab-muted">{r.description}</span> : null}</span>
                    <span aria-hidden className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${on ? "bg-ab-accent text-ab-onaccent" : "border border-ab-line2"}`}>{on ? <Check className="h-4 w-4" strokeWidth={3} /> : null}</span>
                  </button>
                ); })}
              </div>
            </>
          ) : null}
          {who.length ? (
            <>
              <h2 className="mt-7 text-[18px] font-bold text-ab-text">Follow a few people</h2>
              <p className="mt-1 text-[13px] leading-[18px] text-ab-muted">Profiles marked Guide are automated accounts run by Alienbook.</p>
              <ul className="mt-1">
                {who.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 border-b border-ab-line py-3">
                    <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full"><BeingAvatar being={p} /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-bold text-ab-text">{p.display_name}{p.is_demo ? <GuideBadge className="ml-1 align-[-3px]" size={14} /> : null}</span><span className="block truncate text-[13px] text-ab-muted">@{p.handle}</span></span>
                    <button disabled={followed.includes(p.id)} onClick={async () => { try { await followUser(p.id); setFollowed((f) => [...f, p.id]); } catch (e) { toast.error("Couldn't follow", (e as AppError).message); } }} className="h-11 rounded-full bg-ab-text px-4 text-[14px] font-bold text-ab-bg disabled:bg-transparent disabled:text-ab-muted">{followed.includes(p.id) ? "Following" : "Follow"}</button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <button disabled={busy} onClick={() => void finish()} className={`${btn} mt-7`}>{busy ? "Joining…" : "Enter Alienbook"}</button>
        </section>
      ) : null}
    </main>
  );
}
