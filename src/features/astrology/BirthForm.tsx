"use client";
// Date of birth, and if known the time and the city. Cities and their time zones come with the page; nothing is looked up.
import { useEffect, useId, useState, type FormEvent } from "react";
import { DateFields, field, readParts } from "@/features/arrival/DateFields";
import type { Birth, City } from "./chart";

type Data = { countries: string[]; zones: string[]; cities: [string, number, number, number, number, string?][] };
let loading: Promise<Data> | null = null;
const load = () => (loading ??= import("./cities.json").then((m) => (m.default ?? m) as unknown as Data).catch((e) => { loading = null; throw e; }));
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}]+/gu, " ").trim().toLowerCase();

function CityField({ city, onPick }: { city: City | null; onPick: (c: City | null) => void }) {
  const [q, setQ] = useState(city?.name ?? ""), [data, setData] = useState<Data | null>(null), [failed, setFailed] = useState(false), [open, setOpen] = useState(false), [at, setAt] = useState(0), id = useId();
  const want = () => { setFailed(false); void load().then(setData).catch(() => setFailed(true)); };
  const s = plain(q), hits = !data || s.length < 2 || city ? [] : [...data.cities.filter((c) => plain(c[0]).startsWith(s)), ...data.cities.filter((c) => { const n = plain(c[0]); return !n.startsWith(s) && n.includes(` ${s}`); })].slice(0, 6);
  useEffect(() => { setAt(0); }, [q]);
  const pick = (c: Data["cities"][number]) => { onPick({ name: c[0], country: data!.countries[c[1]], lat: c[2], lon: c[3], zone: data!.zones[c[4]], ...(c[5] ? { region: c[5] } : {}) }); setQ(c[0]); setOpen(false); };
  const shown = open && hits.length > 0;
  return (
    <div className="relative min-w-0 flex-1 basis-[190px]">
      <label className="mb-1.5 block text-[14px] font-semibold text-white/80" htmlFor={id}>City of birth</label>
      <input id={id} role="combobox" aria-expanded={shown} aria-controls={`${id}l`} aria-autocomplete="list" aria-activedescendant={shown ? `${id}o${at}` : undefined} autoComplete="off" value={q} placeholder="Start typing" className={`${field} w-full`}
        onFocus={() => { want(); setOpen(true); }} onBlur={() => setTimeout(() => setOpen(false), 150)} onChange={(e) => { setQ(e.target.value); setOpen(true); if (city) onPick(null); }}
        onKeyDown={(e) => { if (!shown) return; if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt((i) => (i + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length); } else if (e.key === "Enter") { e.preventDefault(); pick(hits[at]); } else if (e.key === "Escape") setOpen(false); }} />
      {shown ? <ul id={`${id}l`} role="listbox" aria-label="Cities" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-white/25 bg-[#0c0e14] py-1">
        {hits.map((c, i) => <li key={`${c[0]}${c[2]}${c[3]}`} id={`${id}o${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => { e.preventDefault(); pick(c); }} onMouseEnter={() => setAt(i)} className={`cursor-pointer px-4 py-2.5 text-[16px] leading-5 text-white ${i === at ? "bg-white/10" : ""}`}>{c[0]} <span className="text-white/65">{[c[5], data!.countries[c[1]]].filter(Boolean).join(", ")}</span></li>)}
      </ul> : null}
      {city ? null : failed ? <p role="alert" className="mt-1.5 text-[14px] text-[#ff8d99]">The list of cities didn&apos;t load. Tap the field to try again.</p> : data && s.length > 2 && !hits.length ? <p className="mt-1.5 text-[14px] text-white/75">Not on our list. Pick the nearest big city.</p> : null}
    </div>
  );
}

export function BirthForm({ onDone, button = "Show my sky", simple = false, first }: { onDone: (b: Birth) => void; button?: string; /** Only the date. */ simple?: boolean; first?: Birth | null }) {
  const [on, setOn] = useState(() => { const [y = "", m = "", d = ""] = first?.date.split("-") ?? []; return { d: d && String(+d), m: m && String(+m), y }; });
  const [time, setTime] = useState(first?.time ?? ""), [city, setCity] = useState<City | null>(first?.city ?? null), [more, setMore] = useState(!!first), [error, setError] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const at = readParts(on); if (!at) { setError("Enter a real date between 1900 and today."); return; }
    if (!simple && more && !!time !== !!city) { setError(time ? "Pick the city from the list too, or clear the time." : "Add the time too, or clear the city."); return; }
    (document.activeElement as HTMLElement | null)?.blur?.();
    setError(""); onDone({ date: at.toISOString().slice(0, 10), ...(!simple && time && city ? { time, city } : {}) });
  };
  return (
    <form onSubmit={submit} noValidate>
      <div className="flex flex-wrap items-end gap-2.5"><DateFields value={on} onChange={setOn} invalid={!!error} />
        {!simple && more ? <><label className="block"><span className="mb-1.5 block text-[14px] font-semibold text-white/80">Time of birth</span><input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={`${field} w-[136px] [color-scheme:dark]`} /></label><CityField city={city} onPick={setCity} /></> : null}
        <button type="submit" className="h-14 rounded-full bg-[#d3f82b] px-7 text-[17px] font-bold text-black transition-colors hover:bg-[#c2e620]">{button}</button>
      </div>
      {!simple && !more ? <button type="button" onClick={() => setMore(true)} className="mt-2 inline-flex min-h-11 items-center text-[15px] font-bold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">Add the time and city, for the Moon and rising sign</button> : null}
      {error ? <p role="alert" className="mt-2 text-[15px] font-semibold text-[#ff8d99]">{error}</p> : null}
    </form>
  );
}
