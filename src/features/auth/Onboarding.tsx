"use client";
// Setting up a profile with Ali beside you: a welcome, your name, your character, your people. One question per screen. Only the
// name is required, it can be chosen with a press instead of typing, and all of it can wait until after a look around.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, BrainCircuit, Check, CircleAlert, Compass, RefreshCw } from "lucide-react";
import { AlienbookWordmark } from "@/components/brand/AlienbookWordmark";
import { isSpeciesKey, type SpeciesKey } from "@/features/species/species";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import { BeingStudio } from "@/features/avatar/BeingStudio";
import { Stage } from "@/features/avatar/Stage";
import { NeuroSetup } from "@/features/neuro/NeuroSetup";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { useAuth } from "./AuthProvider";
import { followUser, isHandleAvailable, joinCommunity, suggestBeings, updateMyProfile } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import { safeNext } from "@/lib/safe-next";
import { setupLater } from "@/lib/setup-gate";
import { takeInvite } from "./links";
import { listCommunities } from "@/features/communities/api";
import type { CommunityCard } from "@/features/communities/types";
import { ageOn, MIN_AGE } from "./age";
import { AliGuide, type Help } from "./AliGuide";
import { freeUsername, isPlaceholder, MOODS, suggestNames, usernameFrom, usernameProblem, type Mood } from "./names";
import { lookAroundHref } from "./OnboardingGate";
import { setupDraft } from "./remember";
import { supabase } from "@/lib/supabase/client";
import type { AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { Spinner } from "@/components/ui/Spinner";
import { NameMark } from "@/components/ui/VerifiedBadge";

const PARADE: SpeciesKey[] = ["human", "reptilian", "lyran", "pleiadian", "grey", "anunnaki", "mantis"];
const GUIDE: { line: string; help: Help[] }[] = [
  { line: "Hi, I'm Ali. I'll help you settle in. Set up your account now, or look around first and do it later.", help: [
    { q: "What is Alienbook?", a: "A social network for open minds. Talk about the big questions, find your people, play, meditate and learn. You do not have to believe in aliens to feel at home." },
    { q: "Do I need my real name?", a: "No. Most people pick a name for the being they want to be. I can suggest some." },
    { q: "What if I do it later?", a: "You can read everything right away. When you want to post, follow or send a message, I'll ask you for a name." }] },
  { line: "What should people call you? Type any name, or tell me the mood and press one of my ideas.", help: [
    { q: "Name or username?", a: "The name is what people read. The username is your address here, it is yours alone, and people use it to mention you." },
    { q: "Can I change it?", a: "Yes. Change your name whenever you like, and your username once a week, in your profile." },
    { q: "Who sees my email?", a: "It is not shown on your profile. People see only the name, the username and what you share." }] },
  { line: "Now the fun part. Choose the being you become. With a photo you get a character of your own, without one you get a ready portrait.", help: [
    { q: "What is a being?", a: "The character that stands for you here. Stay Human, or become something else, like a Reptilian or a Lyran. Each has its own look and world." },
    { q: "What happens to my photo?", a: "It is sent once to our image service, OpenAI, to make your character. Alienbook does not save the photo." },
    { q: "What if I change my mind?", a: "Change your being or picture any time from the avatar page. You can also skip this now." }] },
  { line: "There is a place here for you. Join a room or follow someone, or go straight in.", help: [
    { q: "What is a room?", a: "A place for one subject, where members post and talk. You can leave any time." },
    { q: "Who are the Guides?", a: "Automated accounts run by Alienbook. They always carry a Guide mark, so you know they are not people." },
    { q: "What is karma?", a: "Here you rise by what you give. A post, a reply or a reaction raises your karma, and your level with it." },
    { q: "Must I choose now?", a: "No. You will find rooms under Communities and people under Explore." }] },
];

/** Who you could be: portraits that pass slowly behind the words. */
function useParade(chosen: SpeciesKey | null) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (chosen || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % PARADE.length), 4500);
    return () => clearInterval(t);
  }, [chosen]);
  return chosen ?? PARADE[i];
}
function Parade({ being }: { being: SpeciesKey }) {
  const all = PARADE.includes(being) ? PARADE : [being];
  return <>{all.map((k) => <span key={k} className={`absolute inset-0 transition-opacity duration-[1600ms] ${k === being ? "opacity-100" : "opacity-0"}`}><LineagePhoto species={k} className="object-top" /></span>)}</>;
}

export function Onboarding() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { user, profile, loading, refreshProfile } = useAuth();
  const [step, setStep] = useState(params.get("start") ? 1 : 0);
  const go = (n: number) => { setStep(n); window.scrollTo(0, 0); };
  const [voice, setVoice] = useState(false);
  const [neuro, setNeuro] = useState(false); // connecting a brain interface, eye gaze or a switch, before anything else
  const [species, setSpecies] = useState<SpeciesKey | null>(null);
  const [aura, setAura] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [own, setOwn] = useState(false); // the username was typed by hand, so it no longer follows the name
  const [status, setStatus] = useState<"idle" | "checking" | "free" | "taken">("idle");
  const [mood, setMood] = useState<Mood>("mysterious");
  const [page, setPage] = useState(0);
  const [birth, setBirth] = useState("");
  // Email sign-ups confirm their age on the sign-up form; Google/Apple sign-ups confirm it here.
  const needsAge = !!user && !(user.user_metadata as Record<string, unknown> | undefined)?.age_confirmed_at;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [who, setWho] = useState<Profile[]>([]);
  const [rooms, setRooms] = useState<CommunityCard[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [followed, setFollowed] = useState<string[]>([]);
  const being = useParade(species);
  const myId = profile?.id;

  useEffect(() => { if (!loading && !user) router.replace("/auth?next=/onboarding"); }, [loading, user, router]);
  // Google and other sign-ins cannot carry an invite code in the account itself, so it is credited here, on the welcome:
  // the code is only good for a day, and someone who looks around first may set up later than that.
  useEffect(() => { if (!user) return; const code = takeInvite(); if (code) void supabase().rpc("claim_invite", { _code: code }).then(() => undefined, () => undefined); }, [user]);
  const [ready, setReady] = useState(false); // the form holds this person's own details, so it may be saved
  const loadPeople = useCallback(async () => {
    const [people, list] = await Promise.all([suggestBeings(4).catch(() => []), listCommunities("trending", { limit: 6 }).catch(() => ({ items: [] as CommunityCard[] }))]);
    setWho(people); setRooms(list.items.filter((r) => r.visibility === "public"));
  }, []);
  // Fill the form once per person: the profile is fetched again in the background and must not undo what is being typed.
  const filled = useRef<string | null>(null);
  useEffect(() => {
    if (!profile || filled.current === profile.id) return;
    filled.current = profile.id;
    // Someone who left partway carries on from the same step, with what they had typed.
    const draft = setupDraft.get(profile.id);
    const at = typeof draft?.step === "number" ? draft.step : 0;
    if (profile.onboarding_complete && at < 2) { setupDraft.clear(profile.id); router.replace(next); return; } // already set up
    // A name nobody chose (it can come from the start of the email address) is never offered as if it were theirs.
    if (draft && (draft.name !== profile.display_name || draft.handle !== profile.handle)) { setName(draft.name ?? ""); setHandle(draft.handle ?? ""); setOwn(draft.own ?? !!draft.handle); }
    else if (!isPlaceholder(profile)) { setName(profile.display_name); setHandle(profile.handle); setOwn(true); }
    setChosen(Array.isArray(draft?.chosen) ? draft.chosen : []);
    if (profile.onboarding_complete) { setStep(at === 2 ? 2 : 3); void loadPeople(); }
    else if (at > 0) setStep(1);
    setReady(true);
    const wanted = next.startsWith("/avatar") ? new URLSearchParams(next.split("?")[1] ?? "").get("species") : profile.species;
    if (isSpeciesKey(wanted)) setSpecies(wanted);
  }, [profile, next, router, loadPeople]);
  useEffect(() => { if (ready && myId) setupDraft.save(myId, { step, name, handle, own, chosen }); }, [ready, myId, step, name, handle, own, chosen]);

  const isFree = useCallback((h: string) => isHandleAvailable(h, myId), [myId]);
  // The username follows the name until it is edited, and is always one that is free.
  useEffect(() => {
    if (!ready) return; // before the form is filled this would wipe the username that is about to be put in
    const wanted = own ? handle : usernameFrom(name);
    if (!own && !wanted) setHandle("");
    if (!wanted || (own && usernameProblem(wanted))) { setStatus("idle"); return; }
    let on = true;
    setStatus("checking");
    const t = setTimeout(() => {
      (own ? isFree(wanted).then((ok) => { if (on) setStatus(ok ? "free" : "taken"); })
        : freeUsername(wanted, isFree).then((h) => { if (!on) return; setHandle(h ?? wanted); setStatus(h ? "free" : "taken"); }))
        .catch(() => { if (!on) return; if (!own) setHandle(wanted); setStatus("idle"); }); // checked again when saving
    }, 350);
    return () => { on = false; clearTimeout(t); };
  }, [ready, name, own, own ? handle : "", isFree]); // eslint-disable-line react-hooks/exhaustive-deps

  const lookAround = () => {
    if (!user) return;
    if (!setupLater.choose(user.id)) return setErr("Your browser is blocking storage, so this choice can't be remembered. Choose a name to go in.");
    window.speechSynthesis?.cancel();
    router.replace(lookAroundHref(next));
  };

  const finishIdentity = async () => {
    if (!profile) return;
    setErr(null);
    if (!name.trim()) return setErr("Choose a name first. Type one, or press one of the ideas.");
    if (needsAge) {
      const age = ageOn(birth);
      if (age === null) return setErr("Enter your date of birth.");
      if (age < MIN_AGE) return setErr(`Alienbook is for people ${MIN_AGE} and older. We can’t finish setting up this account.`);
    }
    setBusy(true);
    try {
      // Continue can be pressed before the check above has answered.
      const h = own ? handle : await freeUsername(usernameFrom(name), isFree);
      if (!h) { setBusy(false); return setErr("Add a username with letters from A to Z, so people can mention you."); }
      const bad = usernameProblem(h);
      if (bad) { setBusy(false); return setErr(bad); }
      if (own && h !== profile.handle && !(await isFree(h))) { setBusy(false); setStatus("taken"); return setErr(`@${h} is taken. Try another.`); }
      setHandle(h);
      if (needsAge) { const { error } = await supabase().auth.updateUser({ data: { birth_year: Number(birth.slice(0, 4)), age_confirmed_at: new Date().toISOString() } }); if (error) throw error; }
      await updateMyProfile(profile.id, { display_name: name.trim(), handle: h, onboarding_complete: true });
      setupLater.clear(profile.id);
      await refreshProfile();
      await loadPeople();
      go(2);
    } catch (e) { setErr((e as AppError).message); }
    finally { setBusy(false); }
  };

  const finish = async () => {
    setBusy(true);
    const r = await Promise.allSettled(chosen.map((id) => joinCommunity(id)));
    setBusy(false);
    if (r.some((x) => x.status === "rejected")) toast.error("Some rooms couldn't be joined", "You can join them any time under Communities.");
    if (myId) { setReady(false); setupDraft.clear(myId); }
    toast(`Welcome, ${name.trim()}`);
    router.replace(next.startsWith("/avatar") ? "/feed" : next); // the avatar studio's work was just done here
  };

  const btn = "flex h-14 w-full items-center justify-center gap-2 rounded-full bg-ab-accent text-[16px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-60";
  const second = "flex h-14 w-full items-center justify-center gap-2 rounded-full border border-ab-line2 text-[16px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06] disabled:opacity-60";
  const field = "h-14 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[17px] text-ab-text focus:border-ab-accent focus:outline-none";
  const steps = ["Your name", "Your character", "Your people"];
  const guide = <AliGuide line={GUIDE[step].line} help={GUIDE[step].help} voice={voice} onVoice={setVoice} />;
  const problem = own && handle ? usernameProblem(handle) : null;
  const card = (
    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/70 to-transparent p-5 pt-24">
      {step === 0 ? <><p className="text-[30px] font-black leading-8 tracking-[-0.02em] text-white sm:text-[38px] sm:leading-10">Share your life with the universe.</p><p className="mt-1.5 text-[14px] leading-5 text-white/80">Who will you be here?</p></>
        : <><p className="text-[13px] font-semibold text-white/75">This is how people will see you</p><p className="mt-1 break-words text-[30px] font-black leading-9 tracking-[-0.02em] text-white">{name.trim() || "Your name"}</p><p className="text-[15px] text-white/80">@{handle || "username"}</p></>}
    </div>
  );

  if (!user || !profile) return <main className="flex min-h-screen items-center justify-center"><Spinner /></main>;
  if (neuro) return <NeuroSetup onDone={() => { setNeuro(false); window.scrollTo(0, 0); }} />;
  return (
    <main className={`mx-auto min-h-screen w-full px-4 pb-10 pt-5 sm:pt-8 ${step < 2 ? "max-w-[560px] lg:max-w-[1040px]" : "max-w-[560px]"}`}>
      <div className="flex items-center justify-between"><AlienbookWordmark size={32} />{step ? <p className="text-[14px] font-semibold text-ab-muted">Step {step} of {steps.length}</p> : null}</div>
      {step ? (
        <ol className="mt-4 flex gap-2" aria-label="Progress">
          {steps.map((s, i) => <li key={s} className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-ab-accent" : "bg-ab-line2"}`} aria-current={i === step - 1 ? "step" : undefined}><span className="sr-only">{s}</span></li>)}
        </ol>
      ) : null}
      <div className="h-5" />

      {step < 2 ? (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-10">
          <Stage species={being} className={`mb-5 w-full lg:sticky lg:top-8 lg:mb-0 lg:h-[min(76svh,680px)] ${step === 0 ? "h-[30svh] min-h-[200px]" : "h-[210px]"}`} over={card}><Parade being={being} /></Stage>
          {step === 0 ? (
            <div>
              <h1 className="text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">Welcome to Alienbook</h1>
              <div className="mt-4">{guide}</div>
              <div className="mt-5 space-y-2.5">
                <button type="button" onClick={() => go(1)} className={btn}>Set up my account<ArrowRight className="h-5 w-5" /></button>
                <button type="button" onClick={lookAround} className={second}><Compass className="h-5 w-5" />Look around first</button>
              </div>
              <p className="mt-3 text-center text-[13px] leading-[18px] text-ab-muted">Three short steps, and only your name is required.</p>
              <button type="button" onClick={() => setNeuro(true)} className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 text-center text-[14px] font-bold text-ab-ink"><BrainCircuit className="h-5 w-5 shrink-0" />I use a brain interface, eye gaze or a switch</button>
              {err ? <p role="alert" className="mt-3 text-[14px] text-ab-danger">{err}</p> : null}
            </div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); void finishIdentity(); }} noValidate>
              <h1 className="text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">What should we call you?</h1>
              <div className="mt-4">{guide}</div>
              <label className="mt-5 block"><span className="mb-1 block text-[14px] font-semibold text-ab-text">Name</span>
                <input value={name} maxLength={50} autoComplete="nickname" placeholder="Any name you like" onChange={(e) => setName(e.target.value)} className={field} /></label>
              <div role="group" aria-label="Mood" className="mt-4 flex flex-wrap gap-2">
                {MOODS.map((m) => <button key={m.id} type="button" aria-pressed={mood === m.id} onClick={() => { setMood(m.id); setPage(0); }} className={`h-11 rounded-full px-4 text-[14px] font-bold transition-colors ${mood === m.id ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:text-ab-text"}`}>{m.label}</button>)}
              </div>
              <div role="group" aria-label="Name ideas" className="mt-2 grid grid-cols-2 gap-2">
                {suggestNames(mood, page).map((n) => <button key={n} type="button" aria-pressed={name === n} onClick={() => { setName(n); setOwn(false); setErr(null); }} className={`min-h-[52px] rounded-2xl border px-3 text-[16px] font-bold text-ab-text transition-colors ${name === n ? "border-ab-accent bg-ab-accent/10" : "border-ab-line2 hover:bg-ab-text/[0.05]"}`}>{n}</button>)}
              </div>
              <button type="button" onClick={() => setPage((p) => p + 1)} className="mt-1 flex h-11 items-center gap-2 text-[14px] font-bold text-ab-ink"><RefreshCw className="h-4 w-4" />More ideas</button>
              <label className="mt-3 block"><span className="mb-1 block text-[14px] font-semibold text-ab-text">Username</span>
                <span className="relative block"><span aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-ab-muted">@</span>
                  <input value={handle} maxLength={20} autoCapitalize="none" autoComplete="off" spellCheck={false} aria-describedby="ob-username" onChange={(e) => { const v = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""); setHandle(v); setOwn(v !== ""); }} className={`${field} pl-8`} /></span></label>
              <p id="ob-username" aria-live="polite" className={`mt-1 flex min-h-5 items-center gap-1.5 text-[13px] leading-5 ${problem || status === "taken" ? "text-ab-danger" : "text-ab-muted"}`}>
                {problem ? <><CircleAlert className="h-4 w-4 shrink-0" />{problem}</> : status === "taken" ? <><CircleAlert className="h-4 w-4 shrink-0" />@{handle} is taken. Try another.</>
                  : status === "checking" ? "Checking…" : status === "free" ? <><Check className="h-4 w-4 shrink-0 text-ab-ink" />@{handle} is free</>
                    : name.trim() && !handle ? "Add a username with letters from A to Z." : "We make one from your name. You can change it."}
              </p>
              {needsAge ? (
                <div className="mt-3">
                  <label htmlFor="ob-birth" className="mb-1 block text-[14px] font-semibold text-ab-text">Date of birth</label>
                  <input id="ob-birth" type="date" value={birth} onChange={(e) => setBirth(e.target.value)} autoComplete="bday" max={new Date().toISOString().slice(0, 10)} className={field} />
                  <p className="mt-1 text-[13px] text-ab-muted">You must be {MIN_AGE} or older. We keep only your birth year, never show it.</p>
                </div>
              ) : null}
              {err ? <p role="alert" className="mt-3 text-[14px] text-ab-danger">{err}</p> : null}
              <button type="submit" disabled={busy} className={`${btn} mt-5`}>{busy ? "Saving…" : "Continue"}</button>
              <button type="button" onClick={lookAround} className="mt-1 h-11 w-full text-[14px] font-bold text-ab-muted hover:text-ab-text">Look around first</button>
            </form>
          )}
        </div>
      ) : null}

      {/* A guest who picked a being before joining keeps it: the choice travels in the address they come back to. */}
      {step === 2 ? <><div className="mb-6">{guide}</div><BeingStudio species={species} aura={aura} onSpecies={(k, a) => { setSpecies(k); if (a) setAura(a); }} onDone={() => go(3)} skip={{ label: "Skip for now", onClick: () => go(3) }} /></> : null}
      {step === 3 ? <><h1 className="text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">Find your people</h1><div className="mb-6 mt-4">{guide}</div></> : null}

      {step === 3 ? (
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
                    <span className="min-w-0 flex-1"><span className="block truncate font-bold text-ab-text">{p.display_name}<NameMark being={p} className="ml-1 align-[-3px]" size={14} /></span><span className="block truncate text-[13px] text-ab-muted">@{p.handle}</span></span>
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
