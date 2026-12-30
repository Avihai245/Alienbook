"use client";
// The creation dock: a small floating card that follows portrait and scene jobs while the being keeps browsing.
// Pending → progress; done → thumbnail with Set as picture / Post it / Open; failed → retry link.
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Loader2, Send, UserCircle2, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose } from "@/components/shell/compose-store";
import { toast } from "@/components/ui/toast";
import { updateMyProfile } from "@/lib/api";
import { SPECIES } from "@/features/species/species";
import { portraitJobs, waitForJob, SCENES, type PortraitJob } from "./portrait";
import { savePictureFrom } from "./picture";
import { KITS } from "./kits";

const EMPTY: PortraitJob[] = [];
function useJobs() { return useSyncExternalStore(portraitJobs.subscribe, portraitJobs.list, () => EMPTY); }

export function CreationDock() {
  const { user, profile, refreshProfile } = useAuth();
  const jobs = useJobs();
  const watching = useRef(new Set<string>());
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    for (const j of jobs) {
      if (j.status !== "pending" || watching.current.has(j.id)) continue;
      watching.current.add(j.id);
      waitForJob(j.id).catch(() => undefined).finally(() => watching.current.delete(j.id));
    }
  }, [jobs, user]);

  const visible = jobs.filter((j) => !j.seen).slice(-3);
  if (!user || !visible.length) return null;
  const label = (j: PortraitJob) => j.kind === "scene" ? (SCENES.find((s) => s.id === j.scene)?.label ?? (() => { const m = j.scene?.match(/^([a-z]+)\.([0-2])$/); const k = m ? KITS.find((x) => x.id === m[1]) : null; return k && m ? `${k.name} photo ${Number(m[2]) + 1}` : "Scene"; })()) : `${SPECIES[j.species]?.name ?? ""} portrait`;
  const setPicture = async (j: PortraitJob) => {
    if (!user || !profile || !j.url) return;
    try { await updateMyProfile(profile.id, { avatar_url: await savePictureFrom(user.id, j.url), species: j.species }); await refreshProfile(); portraitJobs.patch(j.id, { seen: true }); toast(`You are now ${SPECIES[j.species].name}`); }
    catch { toast.error("Couldn't update your picture"); }
  };
  const post = (j: PortraitJob) => { if (!j.url) return; portraitJobs.patch(j.id, { seen: true }); compose.open({ text: j.kind === "scene" ? `${label(j)} ✦ #${SPECIES[j.species].name.replace(/\s+/g, "")}` : `My ${SPECIES[j.species].name} self ✦`, media: [j.url] }); };

  return (
    <div className="pointer-events-none fixed bottom-[88px] left-3 right-20 z-[70] flex flex-col items-start gap-2 md:bottom-5 md:left-auto md:right-5 md:w-[340px]">
      {visible.map((j) => (
        <div key={j.id} className="pointer-events-auto w-full animate-rise overflow-hidden rounded-2xl border border-ab-line2 bg-ab-bg/95 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl">
          <div className="flex items-center gap-3 p-2.5">
            <button onClick={() => j.url && setOpen(open === j.id ? null : j.id)} className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-ab-surf" aria-label="Open">
              {j.url ? <img src={j.url} alt="" className="h-full w-full object-cover object-top" /> : <span className="flex h-full w-full items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-ab-ink" /></span>}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold text-ab-text">{j.status === "pending" ? `Creating your ${label(j)}…` : j.status === "done" ? `Your ${label(j)} is ready` : `Your ${label(j)} didn't complete`}</p>
              <p className="text-[12px] text-ab-muted">{j.status === "pending" ? "Keep exploring, it runs in the background" : j.status === "done" ? "Tap the image to see it big" : <Link href="/avatar" className="font-bold text-ab-ink">Try again</Link>}</p>
            </div>
            <button onClick={() => (j.status === "pending" ? portraitJobs.patch(j.id, { seen: true }) : portraitJobs.dismiss(j.id))} aria-label="Dismiss" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08]"><X className="h-4 w-4" /></button>
          </div>
          {j.status === "done" && j.url ? (
            <>
              {open === j.id ? <img src={j.url} alt={label(j)} className="max-h-[50vh] w-full object-contain bg-black" /> : null}
              <div className="flex gap-2 border-t border-ab-line p-2.5">
                {j.kind === "portrait" ? <button onClick={() => setPicture(j)} className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-ab-accent text-[13px] font-bold text-ab-onaccent"><UserCircle2 className="h-4 w-4" />Set as picture</button> : null}
                <button onClick={() => post(j)} className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full text-[13px] font-bold ${j.kind === "portrait" ? "border border-ab-line2 text-ab-text" : "bg-ab-accent text-ab-onaccent"}`}><Send className="h-4 w-4" />Post it</button>
              </div>
            </>
          ) : null}
        </div>
      ))}
    </div>
  );
}
