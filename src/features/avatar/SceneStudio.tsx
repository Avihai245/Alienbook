"use client";
// Photo kits: themed shoots of three shots that place the being's lineage portrait into a scene. Browse by
// category, open a kit to see its shots, choose a shape and a look, and create all three in one tap. Generation
// runs in the background; results land in the creation dock and under "Your creations".
import { useEffect, useMemo, useState } from "react";
import { Check, ImageIcon, Loader2, Search, Send, Sparkles, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose } from "@/components/shell/compose-store";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { env } from "@/lib/env";
import { SPECIES, type SpeciesKey } from "@/features/species/species";
import { getPortraitQuota, portraitJobs, startPortrait } from "./portrait";
import { FORMATS, KITS, KIT_CATS, VIBES, type Kit, type KitCat } from "./kits";
import type { AppError } from "@/lib/errors";

type Made = { id: string; kind: string; scene: string | null; image_url: string; species: SpeciesKey; created_at: string };
const CAT_BG: Record<KitCat, string> = {
  "Ancient Earth": "from-amber-500/35 via-orange-900/20", "Among the stars": "from-indigo-500/40 via-violet-900/20", Nature: "from-emerald-500/35 via-teal-900/20",
  "Ritual and energy": "from-fuchsia-500/35 via-purple-900/20", "City and daily life": "from-sky-500/35 via-slate-900/20", "Home worlds": "from-cyan-400/35 via-blue-900/20", "Sky and seasons": "from-rose-400/35 via-rose-900/20",
};
const shotLabel = (scene: string | null) => { const m = scene?.match(/^([a-z]+)\.([0-2])$/); const kit = m ? KITS.find((k) => k.id === m[1]) : null; return kit && m ? `${kit.name} · ${kit.shots[Number(m[2])][0]}` : "Scene"; };

/** Cover photo for a kit (brand/kits/<id>.jpg); hidden until it exists. */
function KitCover({ id }: { id: string }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return <span className="relative block aspect-[4/3] w-full overflow-hidden bg-ab-surf"><img src={`${env.supabaseUrl}/storage/v1/object/public/brand/kits/${id}.jpg`} alt="" loading="lazy" onError={() => setOk(false)} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /></span>;
}

export function SceneStudio({ species, aura }: { species: SpeciesKey; aura: string }) {
  const { profile } = useAuth();
  const [cat, setCat] = useState<KitCat | "All">("All");
  const [q, setQ] = useState("");
  const [kit, setKit] = useState<Kit | null>(null);
  const [format, setFormat] = useState("portrait");
  const [vibe, setVibe] = useState("cinematic");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(3);
  const [shots, setShots] = useState<number[]>([0, 1, 2]);
  const readLeft = () => getPortraitQuota().then((q) => setLeft(Math.max(0, q.limit - q.used))).catch(() => undefined);
  useEffect(() => { void readLeft(); }, []);
  const openKit = (k: Kit) => { setShots([0, 1, 2].slice(0, left)); setKit(k); };
  const toggleShot = (i: number) => setShots((s) => (s.includes(i) ? s.filter((x) => x !== i) : s.length < left ? [...s, i].sort() : s));
  const [made, setMade] = useState<Made[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const hasPortrait = !!profile?.avatar_url?.startsWith(`${env.supabaseUrl}/storage/v1/object/public/`);
  const load = () => supabase().from("portrait_jobs").select("id,kind,scene,image_url,species,created_at").eq("status", "done").order("created_at", { ascending: false }).limit(36)
    .then(({ data }) => setMade(((data ?? []) as Made[]).filter((m) => m.image_url)));
  useEffect(() => { if (profile) void load(); }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => portraitJobs.subscribe(() => { if (portraitJobs.list().some((j) => j.status === "done")) void load(); }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => KITS.filter((k) => (cat === "All" || k.cat === cat) && (!q.trim() || `${k.name} ${k.why} ${k.shots.map((s) => s[0]).join(" ")}`.toLowerCase().includes(q.trim().toLowerCase()))), [cat, q]);
  const create = async () => {
    if (!kit || !shots.length) return;
    setBusy(true);
    let started = 0;
    try {
      for (const i of shots) { await startPortrait({ species, aura, kind: "scene", scene: `${kit.id}.${i}`, vibe, format }); started++; }
      toast(`Shooting “${kit.name}”`, `${started === 1 ? "One photo is" : `${started} photos are`} on the way. Keep exploring: they appear in the corner and below.`);
      setKit(null);
    } catch (e) { toast.error(started ? `${started} of ${shots.length} photos started` : "Couldn't start the photos", (e as AppError).message); }
    finally { setBusy(false); void readLeft(); }
  };
  const chip = (on: boolean) => `h-8 shrink-0 rounded-full px-3.5 text-[13px] font-bold ${on ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-muted hover:text-ab-text"}`;

  return (
    <div className="mt-4">
      {!hasPortrait ? <p className="mb-4 rounded-2xl border border-dashed border-ab-accent/60 bg-ab-accent/[0.06] p-4 text-[14px] text-ab-text">Choose your picture first (step 2). These photos are made from it.</p> : null}
      <label className="flex h-10 items-center gap-2 rounded-full border border-ab-line2 px-4 focus-within:border-ab-accent"><Search className="h-4 w-4 text-ab-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${KITS.length} themes`} aria-label="Search themes" className="h-full w-full bg-transparent text-[14px] text-ab-text placeholder:text-ab-muted focus:outline-none" /></label>
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">{(["All", ...KIT_CATS] as const).map((c) => <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c} className={chip(cat === c)}>{c}</button>)}</div>
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {list.map((k) => (
          <li key={k.id}>
            <button onClick={() => openKit(k)} className={`group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-ab-line bg-gradient-to-br ${CAT_BG[k.cat]} to-transparent text-left transition-colors hover:border-ab-accent`}>
              <KitCover id={k.id} />
              <span className="flex flex-1 flex-col p-3">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-ab-muted">{k.cat}</span>
              <span className="mt-1 text-[16px] font-extrabold leading-5 text-ab-text">{k.name}</span>
              <span className="mt-0.5 text-[12px] text-ab-muted">{k.why}</span>
              <span className="mt-2 flex flex-wrap gap-1">{k.shots.map((s, i) => <span key={i} className="rounded-full bg-ab-bg/60 px-2 py-0.5 text-[11px] font-semibold text-ab-text">{i + 1}. {s[0]}</span>)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!list.length ? <p className="py-8 text-center text-[14px] text-ab-muted">No theme matches that search.</p> : null}

      {kit ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label={kit.name} onClick={() => !busy && setKit(null)}>
          <div className="max-h-[90vh] w-full max-w-[520px] overflow-y-auto rounded-t-3xl border border-ab-line bg-ab-bg p-5 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-[11px] font-bold uppercase tracking-[0.18em] text-ab-ink">{kit.cat}</p><h3 className="text-[24px] font-black leading-7 text-ab-text">{kit.name}</h3><p className="mt-0.5 text-[14px] text-ab-muted">{kit.why} · as {SPECIES[species].name}</p></div>
              <button onClick={() => setKit(null)} aria-label="Close" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-ab-text/[0.08]"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-3 overflow-hidden rounded-2xl"><KitCover id={kit.id} /></div>
            <ol className="mt-4 space-y-2">{kit.shots.map((s, i) => <li key={i}><button type="button" aria-pressed={shots.includes(i)} disabled={!shots.includes(i) && shots.length >= left} onClick={() => toggleShot(i)} className={`flex w-full gap-3 rounded-xl border p-3 text-left disabled:opacity-50 ${shots.includes(i) ? "border-ab-accent" : "border-ab-line"}`}><span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${shots.includes(i) ? "bg-ab-accent text-ab-onaccent" : "border border-ab-line2"}`}>{shots.includes(i) ? <Check className="h-4 w-4" strokeWidth={3} /> : null}</span><span><span className="block text-[14px] font-bold text-ab-text">{s[0]}</span><span className="block text-[13px] leading-5 text-ab-muted">You, {s[1]}.</span></span></button></li>)}</ol>
            <p className="mt-4 text-[12px] font-bold uppercase tracking-[0.14em] text-ab-muted">Shape</p>
            <div className="mt-1.5 flex flex-wrap gap-2">{Object.entries(FORMATS).map(([id, f]) => <button key={id} onClick={() => setFormat(id)} aria-pressed={format === id} className={chip(format === id)}>{f.label}</button>)}</div>
            <p className="mt-3 text-[12px] font-bold uppercase tracking-[0.14em] text-ab-muted">Look</p>
            <div className="mt-1.5 flex flex-wrap gap-2">{Object.keys(VIBES).map((v) => <button key={v} onClick={() => setVibe(v)} aria-pressed={vibe === v} className={`${chip(vibe === v)} capitalize`}>{v}</button>)}</div>
            <button disabled={busy || !hasPortrait || !left || !shots.length} onClick={create} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent disabled:opacity-50">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}{!hasPortrait ? "Choose your picture first (step 2)" : !left ? "Today's photos are used" : shots.length ? `Create ${shots.length} ${shots.length === 1 ? "photo" : "photos"}` : "Choose at least one photo"}</button>
            <p className="mt-2 text-center text-[12px] text-ab-muted">{left ? `${shots.length * 20} credits, returned if a photo fails. You can make ${left} more today.` : "New ones open within 24 hours."}</p>
          </div>
        </div>
      ) : null}

      {made.length ? (
        <>
          <div className="mt-8 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-[16px] font-bold text-ab-text"><ImageIcon className="h-4 w-4" />Your creations</h3>
            {picked.length ? <button onClick={() => { compose.open({ text: `${SPECIES[species].name} life ✦`, media: picked.slice(0, 4) }); setPicked([]); }} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ab-accent px-4 text-[13px] font-bold text-ab-onaccent"><Send className="h-4 w-4" />Post {picked.length} selected</button> : <span className="text-[12px] text-ab-muted">Tap photos to select up to 4, then post</span>}
          </div>
          <ul className="mt-3 grid grid-cols-3 gap-2">{made.map((m) => {
            const on = picked.includes(m.image_url);
            return (
              <li key={m.id}>
                <button onClick={() => setPicked((p) => (on ? p.filter((u) => u !== m.image_url) : p.length < 4 ? [...p, m.image_url] : p))} aria-pressed={on} title={m.kind === "scene" ? shotLabel(m.scene) : "Portrait"} className={`relative block w-full overflow-hidden rounded-xl ${on ? "ring-2 ring-ab-accent" : ""}`}>
                  <img src={m.image_url} alt={m.kind === "scene" ? shotLabel(m.scene) : "Portrait"} loading="lazy" className="aspect-square w-full object-cover" />
                  {on ? <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><Check className="h-4 w-4" strokeWidth={3} /></span> : null}
                </button>
              </li>
            );
          })}</ul>
        </>
      ) : null}
    </div>
  );
}
