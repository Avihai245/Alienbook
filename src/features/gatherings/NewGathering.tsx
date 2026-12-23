"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Moon } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { BackHeader } from "@/features/thread/PostDetail";
import { toast } from "@/components/ui/toast";
import { SPECIES, SPECIES_KEYS } from "@/features/species/species";
import { nextMoon } from "@/features/sky/sky";
import type { AppError } from "@/lib/errors";
import { createGathering } from "./api";

/** "2026-12-24T20:00" in the viewer's local time, for datetime-local inputs. */
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const at20 = (d: Date) => { const x = new Date(d); x.setHours(20, 0, 0, 0); return x; };

export function NewGathering() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading } = useAuth();
  const [title, setTitle] = useState(params.get("title") ?? "");
  const [description, setDescription] = useState("");
  const [start, setStart] = useState(() => { const p = params.get("at"); const d = p ? new Date(p) : new Date(Date.now() + 86400000); return local(p ? d : at20(d)); });
  const [hours, setHours] = useState(1);
  const [mode, setMode] = useState<"online" | "in_person">("online");
  const [place, setPlace] = useState("");
  const [link, setLink] = useState("");
  const [species, setSpecies] = useState<string>("");
  const [capacity, setCapacity] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (!loading && !user) router.replace("/auth?next=/gatherings/new"); }, [loading, user, router]);
  const moons = useMemo(() => [["Next full moon", nextMoon("full")], ["Next new moon", nextMoon("new")]] as const, []);

  const submit = async () => {
    setErr(null);
    const s = new Date(start);
    if (title.trim().length < 3) return setErr("Give your gathering a name (3+ characters).");
    if (isNaN(s.getTime()) || s.getTime() < Date.now()) return setErr("Choose a start time in the future.");
    if (mode === "online" && link && !/^https:\/\//.test(link)) return setErr("Join links must start with https://");
    setBusy(true);
    try {
      const id = await createGathering({ title: title.trim(), description, starts_at: s.toISOString(), ends_at: new Date(s.getTime() + hours * 3600000).toISOString(), mode, place: mode === "in_person" ? place : "", link_url: mode === "online" ? link : "", species: species || null, capacity: capacity ? Number(capacity) : null });
      toast("Gathering created"); router.replace(`/gatherings/${id}`);
    } catch (e) { setErr((e as AppError).message); } finally { setBusy(false); }
  };
  const input = "h-12 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[16px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none";
  const label = "mb-1.5 block text-[13px] font-semibold text-ab-muted";
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="Host a gathering" />
      <div className="mx-auto max-w-[620px] space-y-5 px-5 pb-12 pt-3">
        <div><label htmlFor="g-title" className={label}>Name</label><input id="g-title" value={title} maxLength={90} onChange={(e) => setTitle(e.target.value)} placeholder="Full Moon Circle, Pleiadian meditation, Tel Aviv meetup…" className={input} /></div>
        <div><label htmlFor="g-desc" className={label}>What will happen</label><textarea dir="auto" id="g-desc" value={description} maxLength={2000} rows={4} onChange={(e) => setDescription(e.target.value)} placeholder="Intention, flow, what to bring…" className={`${input} h-auto py-3`} /></div>
        <div>
          <label htmlFor="g-start" className={label}>Starts</label>
          <input id="g-start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className={input} />
          <div className="mt-2 flex flex-wrap gap-2">{moons.map(([l, d]) => <button key={l} type="button" onClick={() => setStart(local(at20(d)))} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ab-line2 px-3 text-[13px] font-semibold text-ab-text hover:border-ab-accent"><Moon className="h-3.5 w-3.5" />{l} · {d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</button>)}</div>
        </div>
        <div><label htmlFor="g-hours" className={label}>Length</label>
          <select id="g-hours" value={hours} onChange={(e) => setHours(Number(e.target.value))} className={input}>{[0.5, 1, 1.5, 2, 3, 4, 6].map((h) => <option key={h} value={h}>{h < 1 ? "30 minutes" : `${h} hour${h > 1 ? "s" : ""}`}</option>)}</select></div>
        <div role="radiogroup" aria-label="Where" className="grid grid-cols-2 gap-2">
          {(["online", "in_person"] as const).map((m) => <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={`h-12 rounded-xl border text-[15px] font-bold ${mode === m ? "border-ab-accent bg-ab-accent/10 text-ab-text" : "border-ab-line2 text-ab-muted"}`}>{m === "online" ? "Online" : "In person"}</button>)}
        </div>
        {mode === "online"
          ? <div><label htmlFor="g-link" className={label}>Join link (shared only with beings who are going)</label><input id="g-link" value={link} onChange={(e) => setLink(e.target.value.trim())} placeholder="https://meet…" inputMode="url" className={input} /></div>
          : <div><label htmlFor="g-place" className={label}>Place</label><input id="g-place" value={place} maxLength={140} onChange={(e) => setPlace(e.target.value)} placeholder="Park, studio, city…" className={input} /></div>}
        <div className="grid grid-cols-2 gap-3">
          <div><label htmlFor="g-sp" className={label}>Lineage focus (optional)</label>
            <select id="g-sp" value={species} onChange={(e) => setSpecies(e.target.value)} className={input}><option value="">Every being</option>{SPECIES_KEYS.map((k) => <option key={k} value={k}>{SPECIES[k].name}</option>)}</select></div>
          <div><label htmlFor="g-cap" className={label}>Spots (optional)</label><input id="g-cap" type="number" min={1} max={10000} value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="No limit" className={input} /></div>
        </div>
        {err ? <p role="alert" className="text-[14px] text-ab-danger">{err}</p> : null}
        <button type="button" disabled={busy} onClick={submit} className="h-12 w-full rounded-full bg-ab-accent text-[16px] font-bold text-ab-onaccent disabled:opacity-60">{busy ? "Creating…" : "Create gathering"}</button>
      </div>
    </main>
  );
}
