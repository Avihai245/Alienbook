"use client";
// The studio where you become your being. Used when a profile is set up and on /avatar.
// start: with my photo, or without. being: choose who you become. stage: the photo turns into a full character, on the set and in
// the light of that being's world, and is revealed. The photo itself is never kept: only the character is.
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Camera, Download, EyeOff, ImagePlus, RefreshCw, Sparkles, UserRound } from "lucide-react";
import { Spinner, CenterSpinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { ChooseBeing } from "@/features/species/ChooseBeing";
import { LineagePhoto, lineagePhotoFile } from "@/features/species/LineagePhoto";
import { SPECIES, type SpeciesKey } from "@/features/species/species";
import { updateMyProfile, uploadMedia } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import { getPortraitQuota, portraitJobs, preparePhoto, startPortrait, waitForJob, type PortraitQuota } from "./portrait";
import { savePictureFrom } from "./picture";
import { Stage } from "./Stage";
import { WORLDS } from "./worlds";

type Phase = "start" | "being" | "stage";
const ACTS = ["Reading the shape of your face", "Building your new body", "Lighting your world", "Bringing you to life"];
const main = "flex h-14 w-full items-center justify-center gap-2 rounded-full bg-ab-accent text-[16px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-50";
const side = "flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-ab-line2 px-3 text-[14px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06] disabled:opacity-50";
const quiet = "h-11 w-full text-[14px] font-bold text-ab-muted hover:text-ab-text disabled:opacity-50";

export function BeingStudio({ species, aura, onSpecies, onGuest, onDone, skip }: {
  species: SpeciesKey | null;
  aura: string | null;
  onSpecies: (k: SpeciesKey, aura?: string | null) => void;
  /** Someone who is not signed in chose a being. */
  onGuest?: (k: SpeciesKey) => void;
  onDone: () => void;
  skip?: { label: string; onClick: () => void };
}) {
  const { user, profile, refreshProfile } = useAuth();
  const [phase, setPhase] = useState<Phase | null>(null);
  const [quota, setQuota] = useState<PortraitQuota | null>(null);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<null | "prep" | "save" | "gen">(null);
  const [act, setAct] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const [showPhoto, setShowPhoto] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const following = useRef<AbortController | null>(null);
  const uid = user?.id;

  const go = (p: Phase) => { setPhase(p); setErr(null); requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" })); };

  // The character is made on the server, so this only watches. Leaving is fine: the creation dock takes over.
  const follow = async (id: string) => {
    following.current?.abort();
    const ac = new AbortController(); following.current = ac;
    setErr(null); setBusy("gen");
    try {
      const done = await waitForJob(id, ac.signal);
      if (ac.signal.aborted) return;
      portraitJobs.patch(id, { seen: true });
      setShowPhoto(false); setResult(done.url ?? null);
    } catch (e) {
      if (ac.signal.aborted) return;
      setErr((e as AppError).message);
      getPortraitQuota().then(setQuota).catch(() => undefined); // a failed one is given back
    } finally { if (!ac.signal.aborted) setBusy(null); }
  };

  // Where to begin: a character that is being made or is waiting to be seen, else the choice with or without a photo. Without the
  // transformation (switched off, or a guest) there is no such choice, so it begins with the being.
  useEffect(() => {
    if (!uid) { setPhase((p) => p ?? "being"); return; }
    let on = true;
    getPortraitQuota().catch(() => null).then((q) => {
      if (!on) return;
      setQuota(q);
      const j = portraitJobs.list().filter((x) => x.kind === "portrait" && !x.seen && (x.status === "done" ? !!x.url : x.status === "pending" && Date.now() - x.startedAt < 5 * 60_000)).pop();
      if (j) { onSpecies(j.species); setPhase("stage"); void follow(j.id); }
      else setPhase(q?.enabled ? "start" : "being");
    });
    return () => { on = false; following.current?.abort(); };
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
  useEffect(() => {
    if (busy !== "gen") return;
    setAct(0);
    const t = setInterval(() => setAct((a) => Math.min(ACTS.length - 1, a + 1)), 14000);
    return () => clearInterval(t);
  }, [busy]);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setErr(null); setBusy("prep");
    try { const blob = await preparePhoto(f); setPhoto({ blob, url: URL.createObjectURL(blob) }); setResult(null); setConsent(false); if (phase === "start") go("being"); }
    catch (e) { setErr((e as AppError).message); }
    finally { setBusy(null); }
  };
  const choose = async (k: SpeciesKey) => {
    if (!user) return onGuest?.(k);
    if (!profile) return;
    setBusy("save");
    try { await updateMyProfile(profile.id, { species: k, ...(aura ? { aura_color: aura } : {}) }); await refreshProfile(); setResult(null); go("stage"); }
    catch (e) { toast.error("Couldn't save your being", (e as AppError).message); }
    finally { setBusy(null); }
  };
  const transform = async () => {
    if (!photo || !consent || !species) return;
    setErr(null); setResult(null); setBusy("gen");
    try {
      const job = await startPortrait({ photo: photo.blob, species, aura: aura ?? SPECIES[species].defaultAura });
      setQuota((q) => (q ? { ...q, used: q.used + 1 } : q));
      void follow(job.id);
    } catch (e) { setErr((e as AppError).message); setBusy(null); }
  };
  const save = async (make: () => Promise<string>) => {
    if (!profile || !species) return;
    setBusy("save");
    try { await updateMyProfile(profile.id, { avatar_url: await make(), species }); await refreshProfile(); toast(`You are now ${SPECIES[species].name}`); onDone(); }
    catch (e) { toast.error("Couldn't save your picture", (e as AppError).message); }
    finally { setBusy(null); }
  };

  if (!phase) return <CenterSpinner />;
  const left = quota ? Math.max(0, quota.limit - quota.used) : 0;
  const name = species ? SPECIES[species].name : "";
  const making = busy === "gen";
  const back = phase === "being" ? (quota?.enabled ? () => { setPhoto(null); go("start"); } : null) : phase === "stage" && !making ? () => { setResult(null); go("being"); } : null;
  const title = phase === "start" ? "Become your being" : phase === "being" ? (photo ? "Who do you become?" : "Choose your being")
    : making ? `Becoming ${name}` : result ? `This is you, ${name}` : photo ? "Ready to transform" : name;
  const sub = phase === "start" ? "A real-looking character that is yours alone." : phase === "being" ? "You can change it any time."
    : making ? "Usually one to two minutes." : result ? "Built from your features, without showing your face." : WORLDS[species!].place + ".";

  return (
    <div ref={top} className="scroll-mt-[70px]">
      <input ref={fileRef} type="file" aria-label="Choose a photo of you" accept="image/jpeg,image/png,image/webp,image/heic" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={camRef} type="file" aria-label="Take a photo of you" accept="image/*" capture="user" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      {back ? <button type="button" onClick={back} className="flex h-11 items-center gap-2 text-[14px] font-bold text-ab-text"><ArrowLeft className="h-4 w-4" />Back</button> : null}
      <h1 className="text-[32px] font-extrabold leading-10 tracking-[-0.02em] text-ab-text">{title}</h1>
      <p className="mb-5 mt-1 text-[15px] leading-5 text-ab-muted">{sub}</p>

      {phase === "start" ? (
        <>
          <Stage species={species ?? "reptilian"} className="aspect-[4/5] w-full sm:aspect-[4/3]" over={
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/70 to-transparent p-5 pt-24">
              <p className="text-[24px] font-black leading-7 text-white">Your photo goes in. A being comes out.</p>
              <p className="mt-2 flex items-start gap-2 text-[14px] leading-5 text-white/80"><EyeOff className="mt-0.5 h-4 w-4 shrink-0" />Made so people won&apos;t recognise you. Your photo is used once and never saved on Alienbook.</p>
            </div>
          }><LineagePhoto species={species ?? "reptilian"} /></Stage>
          <div className="mt-4 space-y-2.5">
            <button type="button" disabled={busy !== null || !left} onClick={() => fileRef.current?.click()} className={main}>{busy === "prep" ? <Spinner size={5} label="Opening your photo" /> : <ImagePlus className="h-5 w-5" />}With my photo</button>
            <div className="flex gap-2.5">
              <button type="button" disabled={busy !== null || !left} onClick={() => camRef.current?.click()} className={side}><Camera className="h-4 w-4" />Take a selfie</button>
              <button type="button" disabled={busy !== null} onClick={() => { setPhoto(null); go("being"); }} className={side}><UserRound className="h-4 w-4" />Without a photo</button>
            </div>
            {!left ? <p className="text-center text-[13px] text-ab-muted">You&apos;ve used today&apos;s transformations. New ones open within 24 hours.</p> : null}
          </div>
        </>
      ) : null}

      {phase === "being" ? <ChooseBeing value={species} photoUrl={photo?.url} busy={busy === "save"} onChange={onSpecies} onConfirm={(k) => void choose(k)} confirmLabel={(n) => (!user ? `Join free as ${n}` : photo ? `Turn me into ${n}` : `Continue as ${n}`)} /> : null}

      {phase === "stage" && species ? (
        <>
          <Stage species={species} className={`mx-auto w-full max-w-[440px] max-h-[62svh] ${result || making ? "aspect-[2/3]" : photo ? "aspect-[4/5]" : "aspect-square"}`} tilt={!making} over={
            <>
              {making ? (
                <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/90 via-black/10 to-transparent p-6">
                  <div aria-hidden className="absolute inset-x-0 h-[3px] motion-reduce:hidden" style={{ background: WORLDS[species].rim, boxShadow: `0 0 40px 12px ${WORLDS[species].key}`, animation: "ab-scan 4s ease-in-out infinite" }} />
                  <p role="status" aria-live="polite" className="text-[20px] font-black leading-6 text-white">{ACTS[act]}…</p>
                  <div aria-hidden className="mt-3 flex gap-1.5">{ACTS.map((a, i) => <span key={a} className={`h-1 flex-1 rounded-full ${i <= act ? "" : "bg-white/20"}`} style={i <= act ? { background: WORLDS[species].key } : undefined} />)}</div>
                </div>
              ) : null}
              {result ? (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/80 to-transparent p-5 pt-20">
                  <p><span className="block text-[26px] font-black leading-8 text-white">{showPhoto ? "Before" : name}</span><span className="block text-[13px] text-white/75">{showPhoto ? "Only you see this" : WORLDS[species].place}</span></p>
                  {photo ? <button type="button" aria-pressed={showPhoto} aria-label={showPhoto ? "Show my character" : "Show my photo"} onClick={() => setShowPhoto((v) => !v)} className="pointer-events-auto h-20 w-16 shrink-0 overflow-hidden rounded-xl border-2 border-white/80"><img src={showPhoto ? result : photo.url} alt="" className="h-full w-full object-cover object-top" /></button> : null}
                </div>
              ) : null}
            </>
          }>
            {result ? <img src={showPhoto && photo ? photo.url : result} alt={showPhoto ? "Your photo" : `You as ${name}`} className="h-full w-full object-cover object-top motion-reduce:!animate-none" style={showPhoto ? undefined : { animation: "ab-reveal 1.8s cubic-bezier(.2,.7,.2,1) both" }} />
              : photo ? <img src={photo.url} alt="Your photo" className={`h-full w-full object-cover transition-all duration-[4000ms] ${making ? "scale-110 blur-[6px] brightness-50 saturate-50" : ""}`} />
                : <span className={`block h-full w-full ${making ? "scale-110 blur-[6px] brightness-50" : ""}`}><LineagePhoto key={species} species={species} alt={`${name} portrait`} /></span>}
          </Stage>
          {err ? <p role="alert" className="mt-4 text-center text-[14px] text-ab-danger">{err}</p> : null}
          <div className="mx-auto mt-5 max-w-[440px] space-y-2.5">
            {making ? (
              <button type="button" onClick={onDone} className={quiet}>Continue, and tell me when it&apos;s ready</button>
            ) : result ? (
              <>
                <button type="button" disabled={busy !== null} onClick={() => void save(() => savePictureFrom(user!.id, result))} className={main}>{busy === "save" ? <Spinner size={5} label="Saving" /> : <Sparkles className="h-5 w-5" />}This is me</button>
                <div className="flex gap-2.5">
                  <a href={result} download={`alienbook-${species}.jpg`} target="_blank" rel="noreferrer" className={side}><Download className="h-4 w-4" />Save image</a>
                  <button type="button" disabled={busy !== null || !left} onClick={() => (photo ? void transform() : fileRef.current?.click())} className={side}><RefreshCw className="h-4 w-4" />{photo ? "Try again" : "Another photo"}</button>
                </div>
              </>
            ) : photo ? (
              <>
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-ab-line2 p-3.5 text-[14px] leading-5 text-ab-text">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--ab-accent)]" />
                  This is a photo of me, and I&apos;m 18 or older.
                </label>
                <button type="button" disabled={!consent || busy !== null || !left} onClick={() => void transform()} className={main}><Sparkles className="h-5 w-5" />Transform me</button>
                <button type="button" disabled={busy !== null} onClick={() => fileRef.current?.click()} className={quiet}>Use a different photo</button>
                <p className="text-center text-[13px] leading-[18px] text-ab-muted">Your photo goes to our image service, OpenAI, for this one transformation. Alienbook never saves it.</p>
              </>
            ) : (
              <>
                <button type="button" disabled={busy !== null} onClick={() => void save(async () => uploadMedia(user!.id, await lineagePhotoFile(species), "profile-images"))} className={main}>{busy === "save" ? <Spinner size={5} label="Saving" /> : null}Use this picture</button>
                {quota?.enabled && left ? <button type="button" disabled={busy !== null} onClick={() => fileRef.current?.click()} className={`${side} w-full`}><Sparkles className="h-4 w-4" />Make it from my photo instead</button> : null}
              </>
            )}
            {quota?.enabled && !making && (photo || result) ? <p className="text-center text-[13px] text-ab-muted">{left ? `${left} of ${quota.limit} left today. 40 credits each, returned if it fails.` : "You've used today's transformations. New ones open within 24 hours."}</p> : null}
          </div>
        </>
      ) : null}
      {err && phase !== "stage" ? <p role="alert" className="mt-4 text-center text-[14px] text-ab-danger">{err}</p> : null}
      {skip && !making && !result ? <button type="button" onClick={skip.onClick} className={`${quiet} mt-2`}>{skip.label}</button> : null}
    </div>
  );
}
