"use client";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check } from "lucide-react";
import { AlienbookWordmark } from "@/components/brand/AlienbookWordmark";
import { AURA_COLORS_LIST, SPECIES, isSpeciesKey, type SpeciesKey } from "@/features/species/species";
import { SpeciesPicker } from "@/features/species/SpeciesPicker";
import { LineageQuiz } from "@/features/lineage-quiz/LineageQuiz";
import { PhotoPortrait } from "@/features/avatar/PhotoPortrait";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { useAuth } from "./AuthProvider";
import { followUser, isHandleAvailable, joinCommunity, suggestBeings, updateMyProfile } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import { safeNext } from "./AuthScreen";
import { takeInvite } from "./links";
import { listCommunities } from "@/features/communities/api";
import type { CommunityCard } from "@/features/communities/types";
import { ageOn, MIN_AGE } from "./age";
import { setupDraft } from "./remember";
import { supabase } from "@/lib/supabase/client";
import type { AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { NameMark } from "@/components/ui/VerifiedBadge";

export function Onboarding() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { user, profile, loading, refreshProfile } = useAuth();
  // Sign-up goes straight to identity and follows; the lineage, aura and portrait steps stay in code for later.
  const [step, setStep] = useState(3);
  const [mode, setMode] = useState<"reading" | "pick">("reading");
  const [species, setSpecies] = useState<SpeciesKey>("starseed");
  const [aura, setAura] = useState("#20F6D3");
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [bio, setBio] = useState("");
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
  const myId = profile?.id;
  const [ready, setReady] = useState(false); // the form holds this person's own details, so it may be saved
  const loadPeople = useCallback(async () => {
    const [people, list] = await Promise.all([suggestBeings(6).catch(() => []), listCommunities("trending", { limit: 8 }).catch(() => ({ items: [] as CommunityCard[] }))]);
    setWho(people); setRooms(list.items.filter((r) => r.visibility === "public"));
    return list.items.length > 0;
  }, []);
  // Fill the form once per person: the profile is fetched again in the background and must not undo what is being typed.
  const filled = useRef<string | null>(null);
  useEffect(() => {
    if (!profile || filled.current === profile.id) return;
    filled.current = profile.id;
    // Someone who left partway carries on from the same step, with what they had typed.
    const draft = setupDraft.get(profile.id);
    const at = draft?.step === 4 || draft?.step === 5 ? draft.step : 3;
    if (profile.onboarding_complete && at === 3) { setupDraft.clear(profile.id); router.replace(next); return; } // already set up
    setName(draft?.name ?? profile.display_name); setHandle(draft?.handle ?? profile.handle); setBio(draft?.bio ?? profile.bio ?? "");
    setChosen(Array.isArray(draft?.chosen) ? draft.chosen : []);
    if (profile.onboarding_complete) void loadPeople().then((any) => setStep(at === 4 && any ? 4 : 5));
    setReady(true);
    if (isSpeciesKey(profile.species)) setSpecies(profile.species);
    if (profile.aura_color) setAura(profile.aura_color);
  }, [profile, next, router, loadPeople]);
  useEffect(() => { if (ready && myId) setupDraft.save(myId, { step, name, handle, bio, chosen }); }, [ready, myId, step, name, handle, bio, chosen]);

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
      if (needsAge) { const { error } = await supabase().auth.updateUser({ data: { birth_year: Number(birth.slice(0, 4)), age_confirmed_at: new Date().toISOString() } }); if (error) throw error; }
      if (h !== profile.handle && !(await isHandleAvailable(h, profile.id))) { setBusy(false); return setErr(`@${h} is taken.`); }
      await updateMyProfile(profile.id, { display_name: name.trim(), handle: h, bio: bio.trim() || null, species, aura_color: aura, onboarding_complete: true });
      await refreshProfile();
      setStep((await loadPeople()) ? 4 : 5);
    } catch (e) { setErr((e as AppError).message); }
    finally { setBusy(false); }
  };

  const joinRooms = async () => {
    setBusy(true);
    const r = await Promise.allSettled(chosen.map((id) => joinCommunity(id)));
    setBusy(false);
    if (r.some((x) => x.status === "rejected")) toast.error("Some rooms couldn't be joined", "You can join them any time under Communities.");
    setStep(5);
  };

  const btn = "h-11 w-full rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-60";
  const steps = ["Identity", "Interests", "Follow"];
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-[560px]">
        <AlienbookWordmark size={40} />
        <ol className="mt-6 flex gap-2" aria-label="Progress">
          {steps.map((s, i) => <li key={s} className={`h-1 flex-1 rounded-full ${i <= step - 3 ? "bg-ab-accent" : "bg-ab-line"}`} aria-current={i === step - 3 ? "step" : undefined}><span className="sr-only">{s}</span></li>)}
        </ol>
        {step === 0 ? (
          <section>
            <h1 className="mt-8 text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">Which lineage calls to you?</h1>
            <p className="mt-2 text-[15px] text-ab-muted">29 star lineages. Your choice shapes your portrait, your tribe and who finds you. You can change it any time.</p>
            <div role="tablist" aria-label="How to choose" className="mt-5 grid grid-cols-2 gap-1 rounded-full border border-ab-line2 p-1">
              <button role="tab" aria-selected={mode === "reading"} onClick={() => setMode("reading")} className={`h-10 rounded-full text-[14px] font-bold ${mode === "reading" ? "bg-ab-text text-ab-bg" : "text-ab-muted"}`}>Help me find out</button>
              <button role="tab" aria-selected={mode === "pick"} onClick={() => setMode("pick")} className={`h-10 rounded-full text-[14px] font-bold ${mode === "pick" ? "bg-ab-text text-ab-bg" : "text-ab-muted"}`}>I know my lineage</button>
            </div>
            {mode === "reading" ? (
              <div className="mt-6"><LineageQuiz onReading={(r) => { setSpecies(r.primary); if (r.aura) setAura(r.aura); }} actions={(r) => (
                <>
                  <button onClick={() => { setSpecies(r.primary); setStep(1); }} className={btn}>Continue as {SPECIES[r.primary].name}</button>
                  {r.hybrid ? <button onClick={() => { setSpecies("hybrid"); setStep(1); }} className="h-11 w-full rounded-full border border-ab-line2 text-[15px] font-bold text-ab-text">I&apos;m a hybrid: continue as Hybrid</button> : null}
                  <button onClick={() => setMode("pick")} className="h-11 w-full text-[14px] font-semibold text-ab-muted">Choose a different lineage myself</button>
                </>
              )} /></div>
            ) : (
              <>
                <div className="mt-6"><SpeciesPicker value={species} onChange={setSpecies} aura={aura} /></div>
                <div className="sticky bottom-0 -mx-4 mt-4 border-t border-ab-line bg-ab-bg/90 px-4 py-3 backdrop-blur-xl">
                  <button onClick={() => setStep(1)} className={btn}>Continue as {SPECIES[species].name}</button>
                </div>
              </>
            )}
          </section>
        ) : null}
        {step === 1 ? (
          <section>
            <h1 className="mt-8 text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">Choose your aura</h1>
            <div className="mx-auto mt-6 h-44 w-44 overflow-hidden rounded-full transition-shadow duration-500" style={{ boxShadow: `0 0 0 4px ${aura}, 0 0 60px ${aura}88` }}><LineagePhoto species={species} /></div>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {[{ hex: "#20F6D3", name: "Teal" }, ...AURA_COLORS_LIST].map((c) => (
                <button key={c.hex} onClick={() => setAura(c.hex)} aria-label={c.name} aria-pressed={aura === c.hex} className={`flex h-12 w-12 items-center justify-center rounded-full border-2 ${aura === c.hex ? "border-ab-text" : "border-transparent"}`} style={{ background: c.hex }}>{aura === c.hex ? <Check className="h-5 w-5 text-black" /> : null}</button>
              ))}
            </div>
            <div className="mt-8 flex gap-3"><button onClick={() => setStep(0)} className="h-11 flex-1 rounded-full border border-ab-line2 font-bold text-ab-text">Back</button><button onClick={() => setStep(2)} className={`${btn} flex-1`}>Continue</button></div>
          </section>
        ) : null}
        {step === 2 ? (
          <section>
            <h1 className="mt-8 text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">Meet your {SPECIES[species].name} self</h1>
            <p className="mb-6 mt-2 text-[15px] text-ab-muted">Upload a selfie and we&apos;ll reveal how you look in your lineage. This becomes your profile picture.</p>
            <PhotoPortrait species={species} aura={aura} onApplied={() => setStep(3)} onSkip={() => setStep(3)} skipLabel="Skip for now — use my species avatar" />
            <button onClick={() => setStep(1)} className="mt-4 h-11 w-full rounded-full border border-ab-line2 font-bold text-ab-text">Back</button>
          </section>
        ) : null}
        {step === 3 ? (
          <section>
            <h1 className="mt-8 text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">Set up your profile</h1>
            <div className="mt-6 space-y-4">
              <input aria-label="Display name" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} placeholder="Display name" className="h-14 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[17px] text-ab-text focus:border-ab-accent focus:outline-none" />
              <input aria-label="Username" value={handle} maxLength={20} onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9_]/g, ""))} placeholder="username" className="h-14 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[17px] text-ab-text focus:border-ab-accent focus:outline-none" />
              <textarea dir="auto" aria-label="Bio" value={bio} maxLength={280} rows={3} onChange={(e) => setBio(e.target.value)} placeholder="A line about you and what you are curious about (optional)" className="w-full resize-none rounded-md border border-ab-line2 bg-transparent p-3 text-[17px] text-ab-text focus:border-ab-accent focus:outline-none" />
              {needsAge ? (
                <div>
                  <label htmlFor="ob-birth" className="mb-1 block text-[14px] font-semibold text-ab-text">Date of birth</label>
                  <input id="ob-birth" type="date" value={birth} onChange={(e) => setBirth(e.target.value)} autoComplete="bday" max={new Date().toISOString().slice(0, 10)} className="h-14 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[17px] text-ab-text focus:border-ab-accent focus:outline-none" />
                  <p className="mt-1 text-[13px] text-ab-muted">You must be {MIN_AGE} or older. We keep only your birth year, never show it.</p>
                </div>
              ) : null}
              {err ? <p role="alert" className="text-[14px] text-ab-danger">{err}</p> : null}
            </div>
            <div className="mt-6 flex gap-3"><button disabled={busy} onClick={finishIdentity} className={`${btn} flex-1`}>{busy ? "Saving…" : "Continue"}</button></div>
          </section>
        ) : null}
        {step === 4 ? (
          <section>
            <h1 className="mt-8 text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">What are you curious about?</h1>
            <p className="mt-2 text-[15px] text-ab-muted">Pick a room or two to join. You can leave any time.</p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              {rooms.map((r) => { const on = chosen.includes(r.id); return (
                <button key={r.id} aria-pressed={on} onClick={() => setChosen((c) => (on ? c.filter((x) => x !== r.id) : [...c, r.id]))} className={`flex min-h-[72px] items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors ${on ? "border-ab-accent bg-ab-accent/10" : "border-ab-line2 hover:bg-ab-text/[0.04]"}`}>
                  <span className="min-w-0"><span className="block text-[15px] font-bold text-ab-text">{r.name}</span>{r.description ? <span className="mt-0.5 line-clamp-2 block text-[13px] leading-[18px] text-ab-muted">{r.description}</span> : null}</span>
                  <span aria-hidden className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${on ? "bg-ab-accent text-ab-onaccent" : "border border-ab-line2"}`}>{on ? <Check className="h-4 w-4" strokeWidth={3} /> : null}</span>
                </button>
              ); })}
            </div>
            <button disabled={busy} onClick={joinRooms} className={`${btn} mt-6`}>{busy ? "Joining…" : chosen.length ? `Join ${chosen.length} and continue` : "Continue"}</button>
          </section>
        ) : null}
        {step === 5 ? (
          <section>
            <h1 className="mt-8 text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">Follow a few people</h1>
            <p className="mt-2 text-[15px] text-ab-muted">Their posts will appear in your Following feed. Profiles marked Guide are automated accounts run by Alienbook.</p>
            <ul className="mt-5">
              {who.map((p) => (
                <li key={p.id} className="flex items-center gap-3 border-b border-ab-line py-3">
                  <span className="h-10 w-10 overflow-hidden rounded-full"><BeingAvatar being={p} /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-bold text-ab-text">{p.display_name}<NameMark being={p} className="ml-1 align-[-3px]" size={14} /></span><span className="block truncate text-[13px] text-ab-muted">@{p.handle}</span></span>
                  <button disabled={followed.includes(p.id)} onClick={async () => { try { await followUser(p.id); setFollowed((f) => [...f, p.id]); } catch (e) { toast.error("Couldn't follow", (e as AppError).message); } }} className="h-11 rounded-full bg-ab-text px-4 text-[14px] font-bold text-ab-bg disabled:bg-transparent disabled:text-ab-muted">{followed.includes(p.id) ? "Following" : "Follow"}</button>
                </li>
              ))}
            </ul>
            <button onClick={() => { if (myId) { setReady(false); setupDraft.clear(myId); } toast("Welcome to Alienbook"); router.replace(next); }} className={`${btn} mt-6`}>Enter Alienbook</button>
          </section>
        ) : null}
      </div>
    </main>
  );
}
