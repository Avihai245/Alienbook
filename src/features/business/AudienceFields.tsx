"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { DB_SPECIES, tribeNameForSpecies } from "@/features/species/tribes";
import { communityNames, estimateReach, searchCommunities, type ReachEstimateResult, type Targeting } from "./api";
import { count, errText, inputCls, nf } from "./ui";

function Chip({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) {
  return (
    <span className="inline-flex h-8 items-center gap-1 rounded-full bg-ab-text/[0.08] pl-3 pr-1 text-[13px] font-bold text-ab-text">
      {children}<button type="button" onClick={onRemove} aria-label="Remove" className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-ab-text/[0.12]"><X className="h-3.5 w-3.5" /></button>
    </span>
  );
}

/** Free-text list (hashtags, locations): Enter or comma adds a value. */
function TokenInput({ label, hint, values, onChange, placeholder, clean, max }: { label: string; hint: string; values: string[]; onChange: (v: string[]) => void; placeholder: string; clean: (s: string) => string | null; max: number }) {
  const [v, setV] = useState("");
  const add = () => { const c = clean(v); if (c && !values.includes(c) && values.length < max) onChange([...values, c]); setV(""); };
  return (
    <div>
      <label className="block"><span className="mb-1 block text-[13px] font-semibold text-ab-muted">{label}</span>
        <input value={v} placeholder={placeholder} className={inputCls} onChange={(e) => setV(e.target.value)} onBlur={add}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }} /></label>
      <p className="mt-1 text-[12px] leading-4 text-ab-muted">{hint}</p>
      {values.length ? <div className="mt-2 flex flex-wrap gap-1.5">{values.map((x) => <Chip key={x} onRemove={() => onChange(values.filter((y) => y !== x))}>{label.startsWith("Hash") ? "#" : ""}{x}</Chip>)}</div> : null}
    </div>
  );
}

/** The audience editor used by the campaign flow and by saved audiences. Reach comes from real counts. */
export function AudienceFields({ business, value, onChange }: { business: string; value: Targeting; onChange: (t: Targeting) => void }) {
  const [names, setNames] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ id: string; name: string; member_count: number }[]>([]);
  useEffect(() => {
    const missing = value.communities.filter((id) => !names[id]);
    if (!missing.length) return;
    void communityNames(missing).then((rows) => setNames((n) => ({ ...n, ...Object.fromEntries(rows.map((r) => [r.id, r.name])) }))).catch(() => undefined);
  }, [value.communities]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return; }
    let on = true;
    const t = setTimeout(() => { void searchCommunities(q.trim()).then((r) => { if (on) setFound(r); }).catch(() => undefined); }, 250);
    return () => { on = false; clearTimeout(t); };
  }, [q]);
  const toggleSpecies = (s: string) => onChange({ ...value, species: value.species.includes(s) ? value.species.filter((x) => x !== s) : [...value.species, s] });
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-1 text-[13px] font-semibold text-ab-muted">Lineage</legend>
        <div className="flex flex-wrap gap-1.5">
          {DB_SPECIES.map((s) => {
            const on = value.species.includes(s);
            return <button key={s} type="button" role="checkbox" aria-checked={on} onClick={() => toggleSpecies(s)}
              className={`h-9 rounded-full border px-3.5 text-[13px] font-bold transition-colors ${on ? "border-ab-text bg-ab-text text-ab-bg" : "border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]"}`}>{tribeNameForSpecies(s)}</button>;
          })}
        </div>
        <p className="mt-1 text-[12px] leading-4 text-ab-muted">None selected = every lineage.</p>
      </fieldset>
      <div>
        <label className="block"><span className="mb-1 block text-[13px] font-semibold text-ab-muted">Communities</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search public communities" className={inputCls} role="combobox" aria-expanded={found.length > 0} aria-controls="aud-communities" aria-autocomplete="list" /></label>
        {found.length > 0 ? (
          <ul id="aud-communities" role="listbox" className="mt-1 overflow-hidden rounded-xl border border-ab-line">
            {found.filter((c) => !value.communities.includes(c.id)).map((c) => (
              <li key={c.id} role="option" aria-selected={false}><button type="button" className="flex min-h-[40px] w-full items-center justify-between gap-3 px-3 text-left text-[14px] text-ab-text hover:bg-ab-text/[0.06]"
                onClick={() => { if (value.communities.length < 10) { setNames((n) => ({ ...n, [c.id]: c.name })); onChange({ ...value, communities: [...value.communities, c.id] }); } setQ(""); setFound([]); }}>
                <span className="truncate font-bold">{c.name}</span><span className="shrink-0 text-[12px] text-ab-muted">{count(c.member_count, "member")}</span></button></li>
            ))}
          </ul>
        ) : null}
        <p className="mt-1 text-[12px] leading-4 text-ab-muted">Reaches members of any selected community.</p>
        {value.communities.length ? <div className="mt-2 flex flex-wrap gap-1.5">{value.communities.map((id) => <Chip key={id} onRemove={() => onChange({ ...value, communities: value.communities.filter((x) => x !== id) })}>{names[id] ?? "Community"}</Chip>)}</div> : null}
      </div>
      <TokenInput label="Hashtags" placeholder="#meditation" max={10} values={value.hashtags} onChange={(hashtags) => onChange({ ...value, hashtags })}
        hint="Beings who posted with any of these hashtags in the last 90 days." clean={(s) => { const c = s.trim().replace(/^#+/, "").toLowerCase(); return /^[a-z0-9_]{1,50}$/.test(c) ? c : null; }} />
      <TokenInput label="Locations" placeholder="Lisbon" max={5} values={value.locations} onChange={(locations) => onChange({ ...value, locations })}
        hint="Matches the location beings wrote on their profile." clean={(s) => { const c = s.trim().toLowerCase(); return c.length >= 2 && c.length <= 60 && !/[%_\\]/.test(c) ? c : null; }} />
      <ReachEstimate business={business} value={value} />
    </div>
  );
}

export function ReachEstimate({ business, value }: { business: string; value: Targeting }) {
  const [r, setR] = useState<ReachEstimateResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const key = JSON.stringify(value);
  const seq = useRef(0);
  useEffect(() => {
    const id = ++seq.current;
    const t = setTimeout(() => { estimateReach(business, value).then((x) => { if (id === seq.current) { setR(x); setErr(null); } }).catch((e) => { if (id === seq.current) setErr(errText(e)); }); }, 300);
    return () => clearTimeout(t);
  }, [business, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const reach = r?.reach ?? 0;
  const share = r && r.total > 0 ? Math.max(reach > 0 ? 2 : 0, Math.round((reach / r.total) * 100)) : 0;
  return (
    <div className="rounded-2xl border border-ab-line p-4" aria-live="polite">
      <p className="text-[13px] font-semibold text-ab-muted">Estimated audience</p>
      {err ? <p className="mt-1 text-[13px] text-ab-danger">{err}</p> : r?.below_minimum || (r && r.reach == null) ? (
        // Small audiences are withheld by the database (k-anonymity) and cannot be served or submitted.
        <>
          <p className="mt-1 text-[18px] font-extrabold leading-7 text-ab-text" data-testid="reach-below-minimum">Fewer than {nf(r.minimum ?? 0)} beings</p>
          <p className="mt-1 text-[12px] leading-4 text-ab-muted">Audiences this small are not shown or counted precisely, so no single being can be singled out. Widen the audience to at least {nf(r.minimum ?? 0)} beings to submit this campaign.</p>
        </>
      ) : r ? (
        <>
          <p className="mt-1 text-[24px] font-extrabold leading-8 text-ab-text" data-testid="reach">{nf(r.reach)} <span className="text-[14px] font-semibold text-ab-muted">of {count(r.total, "being")}</span></p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-ab-text/[0.08]" role="img" aria-label={`${share}% of all beings`}><div className="h-full rounded-full bg-ab-accent" style={{ width: `${share}%` }} /></div>
          <p className="mt-2 text-[12px] leading-4 text-ab-muted">Counted from established, active profiles right now and rounded to the nearest 10. Guide profiles and your own team are never included.{r.reach === 0 ? " Nobody matches — widen the audience." : ""}</p>
        </>
      ) : <div className="ab-skeleton mt-2 h-8 w-40 rounded" />}
    </div>
  );
}

export function describeTargeting(t: { species: string[]; hashtags: string[]; locations: string[]; communities: (string | { name: string })[] } | null | undefined): string {
  if (!t) return "Everyone on Alienbook";
  const parts: string[] = [];
  if (t.species.length) parts.push(t.species.map((s) => tribeNameForSpecies(s)).join(", "));
  if (t.communities.length) parts.push(t.communities.every((c) => typeof c !== "string") ? "members of " + (t.communities as { name: string }[]).map((c) => c.name).join(", ") : `${t.communities.length} ${t.communities.length === 1 ? "community" : "communities"}`);
  if (t.hashtags.length) parts.push(t.hashtags.map((h) => "#" + h).join(" "));
  if (t.locations.length) parts.push("in " + t.locations.join(", "));
  return parts.length ? parts.join(" · ") : "Everyone on Alienbook";
}
