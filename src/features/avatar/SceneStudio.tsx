"use client";
// Scenes of you: the being's lineage portrait placed into ready-made moments (Giza at night, a starship deck, a
// crystal temple…) to post or share. Built from their current picture on the server; runs in the background.
import { useEffect, useState } from "react";
import { ImageIcon, Loader2, Send, Sparkles } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose } from "@/components/shell/compose-store";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { env } from "@/lib/env";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import { SPECIES, type SpeciesKey } from "@/features/species/species";
import { KITS, SCENES, portraitJobs, startPortrait } from "./portrait";
import type { AppError } from "@/lib/errors";

type Made = { id: string; kind: string; scene: string | null; image_url: string; species: SpeciesKey; created_at: string };

export function SceneStudio({ species, aura }: { species: SpeciesKey; aura: string }) {
  const { profile } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [made, setMade] = useState<Made[]>([]);
  const hasPortrait = !!profile?.avatar_url?.startsWith(`${env.supabaseUrl}/storage/v1/object/public/`);
  const load = () => supabase().from("portrait_jobs").select("id,kind,scene,image_url,species,created_at").eq("status", "done").order("created_at", { ascending: false }).limit(24)
    .then(({ data }) => setMade(((data ?? []) as Made[]).filter((m) => m.image_url)));
  useEffect(() => { if (profile) void load(); }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => portraitJobs.subscribe(() => { if (portraitJobs.list().some((j) => j.status === "done")) void load(); }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const make = async (scene: string) => {
    setBusy(scene);
    try { await startPortrait({ species, aura, kind: "scene", scene }); toast("Creating your scene ✦", "It runs in the background, so keep exploring. It'll appear in the corner."); }
    catch (e) { toast.error("Couldn't start", (e as AppError).message); }
    finally { setBusy(null); }
  };

  const makeKit = async (k: (typeof KITS)[number]) => {
    setBusy(k.id);
    try {
      for (const scene of k.scenes) await startPortrait({ species, aura, kind: "scene", scene });
      toast(`Creating your ${k.label} kit ✦`, "Three photos are on their way. Keep exploring: they appear in the corner and under Your creations.");
    } catch (e) { toast.error("Couldn't finish the kit", (e as AppError).message); }
    finally { setBusy(null); }
  };
  const latest3 = made.filter((m) => m.kind === "scene").slice(0, 3);

  return (
    <section className="mt-10">
      <h2 className="flex items-center gap-2 text-[22px] font-extrabold text-ab-text"><Sparkles className="h-5 w-5 text-ab-ink" />Scenes of you</h2>
      <p className="mt-1 text-[14px] text-ab-muted">Your {SPECIES[species].name} self in moments made for posting. Each scene uses one of today&apos;s creations.</p>
      {!hasPortrait ? <p className="mt-3 rounded-2xl border border-dashed border-ab-line2 p-4 text-[14px] text-ab-muted">Transform your photo above and set it as your picture first. Scenes are built from it.</p> : null}
      <h3 className="mt-5 text-[15px] font-bold text-ab-text">Photo kits · 3 photos in one tap</h3>
      <ul className="mt-2 grid gap-2 sm:grid-cols-3">
        {KITS.map((k) => (
          <li key={k.id}>
            <button disabled={!hasPortrait || !!busy} onClick={() => makeKit(k)} className="flex w-full items-center gap-3 rounded-2xl border border-ab-line2 bg-gradient-to-br from-violet-500/15 to-transparent p-3 text-left hover:border-ab-accent disabled:opacity-50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ab-accent text-ab-onaccent">{busy === k.id ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}</span>
              <span className="min-w-0"><span className="block text-[15px] font-extrabold text-ab-text">{k.label}</span><span className="block truncate text-[12px] text-ab-muted">{k.hint}</span></span>
            </button>
          </li>
        ))}
      </ul>
      {latest3.length === 3 ? <button onClick={() => compose.open({ text: `${SPECIES[species].name} life ✦`, media: latest3.map((m) => m.image_url) })} className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-ab-accent px-4 text-[14px] font-bold text-ab-onaccent"><Send className="h-4 w-4" />Post my latest 3 as a carousel</button> : null}
      <h3 className="mt-6 text-[15px] font-bold text-ab-text">Single scenes</h3>
      <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {SCENES.map((s, i) => (
          <li key={s.id}>
            <button disabled={!hasPortrait || !!busy} onClick={() => make(s.id)} className="group relative block aspect-[3/4] w-full overflow-hidden rounded-2xl border border-ab-line text-left disabled:opacity-50">
              <span className="absolute inset-0 opacity-80 transition-transform duration-500 group-hover:scale-105"><LineagePhoto species={(["pleiadian", "sirian", "arcturian", "lyran", "andromedan", "hathor", "anunnaki", "atlantean", "nordic", "venusian"] as SpeciesKey[])[i % 10]} /></span>
              <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 p-3"><span className="block text-[15px] font-extrabold text-white">{s.label}</span><span className="block text-[12px] text-white/75">{s.hint}</span></span>
              {busy === s.id ? <span className="absolute inset-0 flex items-center justify-center bg-black/50"><Loader2 className="h-6 w-6 animate-spin text-white" /></span> : null}
            </button>
          </li>
        ))}
      </ul>
      {made.length ? (
        <>
          <h3 className="mt-8 flex items-center gap-2 text-[16px] font-bold text-ab-text"><ImageIcon className="h-4 w-4" />Your creations</h3>
          <ul className="mt-3 grid grid-cols-3 gap-2">{made.map((m) => (
            <li key={m.id} className="group relative overflow-hidden rounded-xl">
              <img src={m.image_url} alt="" loading="lazy" className="aspect-square w-full object-cover" />
              <button onClick={() => compose.open({ text: `${m.kind === "scene" ? SCENES.find((s) => s.id === m.scene)?.label ?? "" : `My ${SPECIES[m.species]?.name ?? ""} self`} ✦`, media: [m.image_url] })} aria-label="Post this" className="absolute bottom-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent shadow"><Send className="h-4 w-4" /></button>
            </li>
          ))}</ul>
        </>
      ) : null}
    </section>
  );
}
