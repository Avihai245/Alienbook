"use client";
// The being's own creations (portraits and kit photos), as a gallery on their profile: tap to select, post in one go,
// or set one as the profile picture. Owner-only: portrait_jobs rows are readable only by their owner.
import Link from "next/link";
import { isLaunched } from "@/components/shell/nav";
import { useEffect, useState } from "react";
import { Check, ImagePlus, Send, Sparkles, UserCircle2 } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose } from "@/components/shell/compose-store";
import { toast } from "@/components/ui/toast";
import { updateMyProfile } from "@/lib/api";
import { supabase } from "@/lib/supabase/client";
import { SPECIES, type SpeciesKey } from "@/features/species/species";
import { KITS } from "./kits";
import { portraitJobs } from "./portrait";
import { savePictureFrom } from "./picture";

type Made = { id: string; kind: string; scene: string | null; image_url: string; species: SpeciesKey; created_at: string };
const label = (m: Made) => { const x = m.scene?.match(/^([a-z]+)\.([0-2])$/); const k = x ? KITS.find((y) => y.id === x[1]) : null; return k && x ? `${k.name} · ${k.shots[Number(x[2])][0]}` : m.kind === "portrait" ? `${SPECIES[m.species]?.name ?? ""} portrait` : "Scene"; };

/** The avatar studio answers 404 until it is launched, so nothing here links to it before then. */
const canCreate = isLaunched("/avatar");

export function CreationsGallery() {
  const { profile, refreshProfile } = useAuth();
  const [items, setItems] = useState<Made[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const load = () => supabase().from("portrait_jobs").select("id,kind,scene,image_url,species,created_at").eq("status", "done").order("created_at", { ascending: false }).limit(120)
    .then(({ data }) => setItems(((data ?? []) as Made[]).filter((m) => m.image_url)));
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => portraitJobs.subscribe(() => void load()), []); // eslint-disable-line react-hooks/exhaustive-deps
  const one = picked.length === 1 ? items?.find((m) => m.image_url === picked[0]) : null;
  const setPic = async () => {
    if (!profile || !one) return;
    try { await updateMyProfile(profile.id, { avatar_url: await savePictureFrom(profile.id, one.image_url) }); await refreshProfile(); toast("Profile picture updated"); setPicked([]); }
    catch { toast.error("Couldn't update your picture"); }
  };
  if (items === null) return <div className="grid grid-cols-3 gap-0.5 p-0.5">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="ab-skeleton aspect-square" />)}</div>;
  if (!items.length) return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><Sparkles className="h-7 w-7" /></span>
      <p className="mt-3 text-[20px] font-extrabold text-ab-text">Your creations live here</p>
      <p className="mt-1 max-w-[36ch] text-[15px] text-ab-muted">{canCreate ? "Turn your photo into your lineage and shoot photo kits. Everything you make collects here, ready to post." : "The avatar studio isn’t open yet. When it opens, everything you make collects here, ready to post."}</p>
      {canCreate ? <Link href="/avatar" className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent"><ImagePlus className="h-5 w-5" />Open the avatar studio</Link> : null}
    </div>
  );
  return (
    <div>
      <div className="sticky top-[53px] z-10 flex items-center justify-between gap-2 border-b border-ab-line bg-ab-bg/90 px-4 py-2.5 backdrop-blur md:top-0">
        <p className="text-[13px] text-ab-muted">{picked.length ? `${picked.length} selected` : `${items.length} creation${items.length > 1 ? "s" : ""} · tap to select`}</p>
        <div className="flex gap-2">
          {one ? <button onClick={setPic} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ab-line2 px-3 text-[13px] font-bold text-ab-text"><UserCircle2 className="h-4 w-4" />Set as picture</button> : null}
          {picked.length ? <button onClick={() => { compose.open({ text: "✦ ", media: picked.slice(0, 4) }); setPicked([]); }} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ab-accent px-4 text-[13px] font-bold text-ab-onaccent"><Send className="h-4 w-4" />Post{picked.length > 1 ? ` ${picked.length}` : ""}</button>
            : canCreate ? <Link href="/avatar" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ab-line2 px-3 text-[13px] font-bold text-ab-text"><ImagePlus className="h-4 w-4" />Create more</Link> : null}
        </div>
      </div>
      <ul className="grid grid-cols-3 gap-0.5 p-0.5">{items.map((m) => {
        const on = picked.includes(m.image_url);
        return (
          <li key={m.id}>
            <button onClick={() => setPicked((p) => (on ? p.filter((u) => u !== m.image_url) : p.length < 4 ? [...p, m.image_url] : p))} aria-pressed={on} title={label(m)} className="relative block w-full">
              <img src={m.image_url} alt={label(m)} loading="lazy" className={`aspect-square w-full object-cover object-top transition-opacity ${picked.length && !on ? "opacity-60" : ""}`} />
              {on ? <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><Check className="h-4 w-4" strokeWidth={3} /></span> : null}
              {m.kind === "portrait" ? <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">Portrait</span> : null}
            </button>
          </li>
        );
      })}</ul>
    </div>
  );
}
