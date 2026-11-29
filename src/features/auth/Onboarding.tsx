"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check } from "lucide-react";
import { AlienbookLogo } from "@/components/brand/AlienbookLogo";
import { AlienSpeciesAvatar } from "@/features/species/AlienSpeciesAvatar";
import { AURA_COLORS_LIST, SPECIES } from "@/features/species/species";
import { DB_SPECIES } from "@/features/species/tribes";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { useAuth } from "./AuthProvider";
import { followUser, isHandleAvailable, suggestBeings, updateMyProfile } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import { safeNext } from "./AuthScreen";
import type { AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";

export function Onboarding() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { user, profile, loading, refreshProfile } = useAuth();
  const [step, setStep] = useState(0);
  const [species, setSpecies] = useState<string>("pleiadian");
  const [aura, setAura] = useState("#20F6D3");
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [bio, setBio] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [who, setWho] = useState<Profile[]>([]);
  const [followed, setFollowed] = useState<string[]>([]);

  useEffect(() => { if (!loading && !user) router.replace("/auth?next=/onboarding"); }, [loading, user, router]);
  useEffect(() => {
    if (!profile) return;
    setName(profile.display_name); setHandle(profile.handle); setBio(profile.bio ?? "");
    if (profile.species) setSpecies(profile.species);
    if (profile.aura_color) setAura(profile.aura_color);
  }, [profile]);

  const finishIdentity = async () => {
    if (!profile) return;
    setErr(null);
    const h = handle.toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(h)) return setErr("Usernames are 3–20 characters: letters, numbers and _.");
    if (!name.trim()) return setErr("Add a display name.");
    setBusy(true);
    try {
      if (h !== profile.handle && !(await isHandleAvailable(h, profile.id))) { setBusy(false); return setErr(`@${h} is taken.`); }
      await updateMyProfile(profile.id, { display_name: name.trim(), handle: h, bio: bio.trim() || null, species, aura_color: aura, onboarding_complete: true });
      await refreshProfile();
      setWho(await suggestBeings(6).catch(() => []));
      setStep(3);
    } catch (e) { setErr((e as AppError).message); }
    finally { setBusy(false); }
  };

  const btn = "h-11 w-full rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-60";
  const steps = ["Lineage", "Aura", "Identity", "Tune in"];
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-[560px]">
        <AlienbookLogo size={40} />
        <ol className="mt-6 flex gap-2" aria-label="Progress">
          {steps.map((s, i) => <li key={s} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-ab-accent" : "bg-ab-line"}`} aria-current={i === step ? "step" : undefined}><span className="sr-only">{s}</span></li>)}
        </ol>
        {step === 0 ? (
          <section>
            <h1 className="mt-8 text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">Which lineage calls to you?</h1>
            <p className="mt-2 text-[15px] text-ab-muted">Your species shapes your avatar and your tribe. You can change it later.</p>
            <div className="mt-6 grid grid-cols-3 gap-3">
              {DB_SPECIES.map((s) => (
                <button key={s} onClick={() => setSpecies(s)} aria-pressed={species === s} className={`flex flex-col items-center gap-2 rounded-2xl border p-3 transition-colors ${species === s ? "border-ab-accent bg-ab-accent/10" : "border-ab-line hover:border-ab-line2"}`}>
                  <span className="h-16 w-16"><AlienSpeciesAvatar species={s} auraColor={aura} size="sm" /></span>
                  <span className="text-[14px] font-bold text-ab-text">{SPECIES[s].name}</span>
                  <span className="line-clamp-2 text-center text-[12px] text-ab-muted">{SPECIES[s].description}</span>
                </button>
              ))}
            </div>
            <button onClick={() => setStep(1)} className={`${btn} mt-6`}>Continue</button>
          </section>
        ) : null}
        {step === 1 ? (
          <section>
            <h1 className="mt-8 text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">Choose your aura</h1>
            <div className="mx-auto mt-6 h-40 w-40"><AlienSpeciesAvatar species={species as "pleiadian"} auraColor={aura} size="lg" auraIntensity="radiant" /></div>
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
            <h1 className="mt-8 text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">Your identity</h1>
            <div className="mt-6 space-y-4">
              <input aria-label="Display name" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} placeholder="Display name" className="h-14 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[17px] text-ab-text focus:border-ab-accent focus:outline-none" />
              <input aria-label="Username" value={handle} maxLength={20} onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9_]/g, ""))} placeholder="username" className="h-14 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[17px] text-ab-text focus:border-ab-accent focus:outline-none" />
              <textarea aria-label="Bio" value={bio} maxLength={280} rows={3} onChange={(e) => setBio(e.target.value)} placeholder="A line about your mission on Earth (optional)" className="w-full resize-none rounded-md border border-ab-line2 bg-transparent p-3 text-[17px] text-ab-text focus:border-ab-accent focus:outline-none" />
              {err ? <p role="alert" className="text-[14px] text-ab-danger">{err}</p> : null}
            </div>
            <div className="mt-6 flex gap-3"><button onClick={() => setStep(1)} className="h-11 flex-1 rounded-full border border-ab-line2 font-bold text-ab-text">Back</button><button disabled={busy} onClick={finishIdentity} className={`${btn} flex-1`}>{busy ? "Saving…" : "Continue"}</button></div>
          </section>
        ) : null}
        {step === 3 ? (
          <section>
            <h1 className="mt-8 text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">Tune in to a few beings</h1>
            <p className="mt-2 text-[15px] text-ab-muted">Their transmissions will appear in your Following feed. Profiles marked Demo are automated.</p>
            <ul className="mt-5">
              {who.map((p) => (
                <li key={p.id} className="flex items-center gap-3 border-b border-ab-line py-3">
                  <span className="h-10 w-10 overflow-hidden rounded-full"><BeingAvatar being={p} /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-bold text-ab-text">{p.display_name}{p.is_demo ? <span className="ml-1 rounded bg-ab-text/[0.08] px-1 text-[11px] text-ab-muted">Demo</span> : null}</span><span className="block truncate text-[13px] text-ab-muted">@{p.handle}</span></span>
                  <button disabled={followed.includes(p.id)} onClick={async () => { try { await followUser(p.id); setFollowed((f) => [...f, p.id]); } catch (e) { toast.error("Couldn't follow", (e as AppError).message); } }} className="h-8 rounded-full bg-ab-text px-4 text-[14px] font-bold text-ab-bg disabled:bg-transparent disabled:text-ab-muted">{followed.includes(p.id) ? "Following" : "Follow"}</button>
                </li>
              ))}
            </ul>
            <button onClick={() => { toast("Welcome to Alienbook ✦"); router.replace(next); }} className={`${btn} mt-6`}>Enter Alienbook</button>
          </section>
        ) : null}
      </div>
    </main>
  );
}
