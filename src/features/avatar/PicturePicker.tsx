"use client";
// One question: which picture shows next to your name? Three clear answers, each with its own preview: the finished
// portrait of your being, your own photo turned into your being, or a photo as it is.
import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Sparkles, UserRound } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { LineagePhoto, lineagePhotoFile } from "@/features/species/LineagePhoto";
import { SPECIES, type SpeciesKey } from "@/features/species/species";
import { updateMyProfile, uploadMedia } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import { PhotoPortrait } from "./PhotoPortrait";
import { getPortraitQuota } from "./portrait";

type Choice = "being" | "me" | "photo";

export function PicturePicker({ species, aura, onDone, skip }: { species: SpeciesKey; aura: string; onDone: () => void; skip?: { label: string; onClick: () => void } }) {
  const { user, profile, refreshProfile } = useAuth();
  const name = SPECIES[species].name;
  const [choice, setChoice] = useState<Choice>("being");
  const [canTransform, setCanTransform] = useState(false);
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => { let on = true; getPortraitQuota().then((q) => on && setCanTransform(q.enabled)).catch(() => undefined); return () => { on = false; }; }, []);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const save = async () => {
    if (!user || !profile) return;
    if (choice === "photo" && !photo) return fileRef.current?.click();
    setBusy(true);
    try {
      const url = await uploadMedia(user.id, choice === "photo" ? photo!.file : await lineagePhotoFile(species), "profile-images");
      await updateMyProfile(profile.id, { avatar_url: url, species });
      await refreshProfile();
      toast("Profile picture saved");
      onDone();
    } catch (e) { toast.error("Couldn't save your picture", (e as AppError).message); }
    finally { setBusy(false); }
  };

  const options: { key: Choice; icon: typeof Sparkles; title: string; sub: string }[] = [
    { key: "being", icon: UserRound, title: `${name} portrait`, sub: "Ready now, one tap" },
    ...(canTransform ? [{ key: "me" as const, icon: Sparkles, title: `Me as ${name}`, sub: "We turn your photo into your being, in about a minute" }] : []),
    { key: "photo", icon: ImagePlus, title: "My own photo", sub: "Shown exactly as it is" },
  ];
  return (
    <div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Choose a photo" onChange={(e) => {
        const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
        if (!f.type.startsWith("image/")) return toast.error("Choose an image file");
        setPhoto({ file: f, url: URL.createObjectURL(f) }); setChoice("photo");
      }} />
      <div role="group" aria-label="Which picture" className="space-y-2">
        {options.map(({ key, icon: Icon, title, sub }) => {
          const on = choice === key;
          return (
            <button key={key} type="button" aria-pressed={on} onClick={() => { setChoice(key); if (key === "photo" && !photo) fileRef.current?.click(); }}
              className={`flex min-h-[72px] w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition-colors ${on ? "border-ab-accent bg-ab-accent/10" : "border-ab-line hover:border-ab-line2"}`}>
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${on ? "bg-ab-accent text-ab-onaccent" : "bg-ab-surf2 text-ab-text"}`}><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold leading-5 text-ab-text">{title}</span><span className="mt-0.5 block text-[13px] leading-[18px] text-ab-muted">{sub}</span></span>
              {on ? <Check aria-hidden className="h-5 w-5 shrink-0 text-ab-ink" strokeWidth={3} /> : null}
            </button>
          );
        })}
      </div>
      {choice === "me" ? <div className="mt-6"><PhotoPortrait key={species} species={species} aura={aura} onApplied={onDone} /></div> : (
        <>
          <div className="mt-6 flex flex-col items-center">
            <span className="block h-40 w-40 overflow-hidden rounded-full bg-ab-surf2 ring-4 ring-ab-accent/60">
              {choice === "being" ? <LineagePhoto key={species} species={species} alt={`${name} portrait`} /> : photo ? <img src={photo.url} alt="Your photo" className="h-full w-full object-cover" /> : <BeingAvatar being={profile} size="lg" />}
            </span>
            <p className="mt-3 text-[14px] text-ab-muted">This is how people will see you</p>
            {choice === "photo" && photo ? <button type="button" onClick={() => fileRef.current?.click()} className="h-11 px-4 text-[14px] font-bold text-ab-ink hover:underline">Choose a different photo</button> : null}
          </div>
          <button type="button" disabled={busy} onClick={save} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ab-accent text-[16px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-60">
            {busy ? <><Spinner size={5} label="Saving" />Saving…</> : choice === "photo" && !photo ? "Choose a photo" : "Use this picture"}
          </button>
        </>
      )}
      {skip ? <button type="button" onClick={skip.onClick} className="mt-1 h-11 w-full text-[14px] font-bold text-ab-muted hover:text-ab-text">{skip.label}</button> : null}
    </div>
  );
}
