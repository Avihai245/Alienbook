"use client";
import { LineagePhoto } from "@/features/species/LineagePhoto";
// "My photo, transformed": a being uploads or takes a photo of themselves and gets a portrait of their lineage.
// Used on /avatar and as an onboarding step. Honest states: switched off, daily limit, refused photo, errors.
import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, RefreshCw, ScanFace, Sparkles, UserCircle2, Wand2 } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { SPECIES, type SpeciesKey } from "@/features/species/species";
import { updateMyProfile } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/Spinner";
import type { AppError } from "@/lib/errors";
import { getPortraitQuota, portraitJobs, preparePhoto, startPortrait, waitForJob, type PortraitQuota } from "./portrait";

const STAGES = ["Reading your features", "Tuning to your lineage", "Weaving your aura", "Rendering your cosmic self"];

export function PhotoPortrait({ species, aura, onApplied, onSkip, skipLabel = "Design an illustrated character instead" }: {
  species: SpeciesKey;
  aura: string;
  /** Called after the portrait was set as the profile picture. */
  onApplied?: (url: string) => void;
  onSkip?: () => void;
  skipLabel?: string;
}) {
  const { profile, refreshProfile } = useAuth();
  const [quota, setQuota] = useState<PortraitQuota | null>(null);
  const [quotaErr, setQuotaErr] = useState(false);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<null | "prep" | "gen" | "apply">(null);
  const [stage, setStage] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [compare, setCompare] = useState(50);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const info = SPECIES[species];

  useEffect(() => {
    let on = true;
    getPortraitQuota().then((q) => on && setQuota(q)).catch(() => on && setQuotaErr(true));
    return () => { on = false; };
  }, []);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
  useEffect(() => {
    if (busy !== "gen") return;
    setStage(0);
    const t = setInterval(() => setStage((s) => Math.min(STAGES.length - 1, s + 1)), 9000);
    return () => clearInterval(t);
  }, [busy]);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setErr(null); setResult(null); setBusy("prep");
    try { const blob = await preparePhoto(f); setPhoto({ blob, url: URL.createObjectURL(blob) }); }
    catch (e) { setErr((e as AppError).message); }
    finally { setBusy(null); }
  };

  // Generation runs on the server in the background; this screen follows the job while it's open, and the
  // creation dock (AppShell) takes over if the being moves on.
  const follow = async (id: string) => {
    abortRef.current?.abort();
    const ac = new AbortController(); abortRef.current = ac;
    setErr(null); setBusy("gen");
    try {
      const done = await waitForJob(id, ac.signal);
      if (ac.signal.aborted) return;
      portraitJobs.patch(id, { seen: true });
      setResult(done.url ?? null); setCompare(50);
    } catch (e) {
      if (ac.signal.aborted) return;
      setErr((e as AppError).message);
      getPortraitQuota().then(setQuota).catch(() => undefined); // a failed one is given back
    }
    finally { if (!ac.signal.aborted) setBusy(null); }
  };
  const transform = async () => {
    if (!photo || !consent) return;
    setErr(null); setBusy("gen");
    try {
      const job = await startPortrait({ photo: photo.blob, species, aura });
      setQuota((q) => (q ? { ...q, used: q.used + 1 } : q));
      void follow(job.id);
    } catch (e) { setErr((e as AppError).message); setBusy(null); }
  };
  useEffect(() => {
    const open = portraitJobs.list().filter((j) => j.kind === "portrait" && j.species === species).pop();
    if (open?.status === "pending" && Date.now() - open.startedAt < 5 * 60_000) void follow(open.id);
    else if (open?.status === "done" && !open.seen && open.url) { setResult(open.url); portraitJobs.patch(open.id, { seen: true }); }
    return () => abortRef.current?.abort();
  }, [species]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = async () => {
    if (!result || !profile) return;
    setBusy("apply");
    try {
      await updateMyProfile(profile.id, { avatar_url: result, species, aura_color: aura });
      await refreshProfile();
      toast(`You are now ${info.name}`);
      onApplied?.(result);
    } catch (e) { toast.error("Couldn't update your picture", (e as AppError).message); }
    finally { setBusy(null); }
  };

  if (!quota && !quotaErr) return <div className="flex justify-center py-16"><Spinner /></div>;

  if (quotaErr || !quota?.enabled) {
    return (
      <div className="rounded-3xl border border-ab-line bg-ab-surf p-6 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><ScanFace className="h-7 w-7" /></span>
        <h2 className="mt-4 text-[20px] font-extrabold text-ab-text">Photo transformation is warming up</h2>
        <p className="mx-auto mt-1.5 max-w-[420px] text-[14px] leading-5 text-ab-text2">It isn&apos;t switched on yet. You can design your {info.name} character now and transform your photo as soon as it opens.</p>
        {onSkip ? <button type="button" onClick={onSkip} className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><Wand2 className="h-4 w-4" />{skipLabel}</button> : null}
      </div>
    );
  }

  const left = Math.max(0, quota.limit - quota.used);
  const ring = { boxShadow: `0 0 0 2px ${aura}, 0 0 48px ${aura}66` };

  return (
    <div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={camRef} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />

      <div className="relative mx-auto aspect-square w-full max-w-[360px] overflow-hidden rounded-[28px] bg-ab-surf2" style={ring}>
        {result && !photo ? (
          // Finished while the page was closed: the original photo is gone (we never keep it), so there is nothing to compare.
          <img src={result} alt={`Your ${info.name} portrait`} className="absolute inset-0 h-full w-full object-cover" />
        ) : result && photo ? (
          // Before / after: drag the handle to reveal the original.
          <div className="absolute inset-0 select-none">
            <img src={result} alt={`Your ${info.name} portrait`} className="absolute inset-0 h-full w-full object-cover" />
            <img src={photo.url} alt="Your original photo" className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - compare}% 0 0)` }} />
            <div aria-hidden className="absolute inset-y-0 w-0.5 bg-white/90 shadow-[0_0_12px_white]" style={{ left: `${compare}%` }} />
            <input type="range" min={0} max={100} value={compare} onChange={(e) => setCompare(Number(e.target.value))} aria-label="Compare original and portrait"
              className="absolute inset-x-0 bottom-3 mx-auto w-3/4 accent-[var(--ab-accent)]" />
            <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">Before</span>
            <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">{info.name}</span>
          </div>
        ) : photo || busy === "gen" ? (
          <>
            {photo ? <img src={photo.url} alt="Your photo" className={`absolute inset-0 h-full w-full object-cover transition-all duration-700 ${busy === "gen" ? "scale-105 blur-[2px] saturate-150" : ""}`} /> : <span className="absolute inset-0 scale-105 blur-[3px]"><LineagePhoto species={species} /></span>}
            {busy === "gen" ? (
              <div className="absolute inset-0 flex flex-col items-center justify-end bg-gradient-to-t from-black/80 via-black/20 to-transparent pb-6">
                <div aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: aura, boxShadow: `0 0 24px 6px ${aura}`, animation: "ab-scan 2.4s ease-in-out infinite" }} />
                <p role="status" aria-live="polite" className="text-[15px] font-bold text-white">{STAGES[stage]}…</p>
                <p className="mt-1 text-[12px] text-white/70">Usually about a minute. Feel free to keep exploring: we&apos;ll let you know when it&apos;s ready.</p>
              </div>
            ) : null}
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="block h-32 w-32 overflow-hidden rounded-full" style={{ boxShadow: `0 0 0 3px ${aura}, 0 0 40px ${aura}66` }}><LineagePhoto species={species} /></span>
            <p className="text-[15px] font-bold text-ab-text">See yourself as {info.name}</p>
            <p className="text-[13px] leading-4 text-ab-muted">Upload a clear, front-facing photo of yourself. We keep only the portrait — never your photo.</p>
          </div>
        )}
        {busy === "prep" ? <div className="absolute inset-0 flex items-center justify-center bg-black/40"><Spinner /></div> : null}
      </div>

      {err ? <p role="alert" className="mx-auto mt-4 max-w-[360px] text-center text-[14px] text-ab-danger">{err}</p> : null}

      <div className="mx-auto mt-5 flex max-w-[360px] flex-col gap-2.5">
        {result ? (
          <>
            <button type="button" disabled={busy !== null} onClick={apply} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-60">
              {busy === "apply" ? <Spinner /> : <UserCircle2 className="h-5 w-5" />}Make this my profile picture
            </button>
            <div className="flex gap-2">
              <a href={result} download={`alienbook-${species}.png`} target="_blank" rel="noreferrer" className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text">Save image</a>
              <button type="button" disabled={busy !== null || (!!photo && left === 0)} onClick={() => { setResult(null); if (photo) void transform(); }} className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text disabled:opacity-50"><RefreshCw className="h-4 w-4" />{photo ? "Try again" : "Use another photo"}</button>
            </div>
          </>
        ) : (
          <>
            <div className="flex gap-2">
              <button type="button" disabled={busy !== null} onClick={() => camRef.current?.click()} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-60"><Camera className="h-4 w-4" />Take a selfie</button>
              <button type="button" disabled={busy !== null} onClick={() => fileRef.current?.click()} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-60"><ImagePlus className="h-4 w-4" />{photo ? "Change photo" : "Upload photo"}</button>
            </div>
            {photo ? (
              <>
                <label className="flex items-start gap-2.5 rounded-xl border border-ab-line p-3 text-[13px] leading-5 text-ab-text2">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--ab-accent)]" />
                  This is a photo of me, and I&apos;m 16 or older. I won&apos;t transform anyone else.
                </label>
                <button type="button" disabled={!consent || busy !== null || left === 0} onClick={transform} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-50">
                  {busy === "gen" ? <Spinner /> : <Sparkles className="h-5 w-5" />}Turn me into {info.name}
                </button>
              </>
            ) : null}
          </>
        )}
        <p className="text-center text-[12px] text-ab-muted">{left ? `${left} of ${quota.limit} left today · 40 credits each, returned if it fails` : "You've used today's creations. New ones open within 24 hours."}</p>
        {onSkip ? <button type="button" onClick={onSkip} className="text-[14px] font-semibold text-ab-muted hover:text-ab-text">{skipLabel}</button> : null}
      </div>
    </div>
  );
}
