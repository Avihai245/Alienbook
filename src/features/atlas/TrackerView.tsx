"use client";
// The Disclosure Tracker's list: filter by status and by country; every row links its source.
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { TRACKER, TYPE_LABEL, countries, span, type TrackerRow, type TrackerStatus } from "./tracker";
import { countryHref, hasCountryPage } from "./country";

const STATUS: Record<TrackerStatus, { label: string; cls: string }> = {
  active: { label: "Active", cls: "border-ab-accent/60 bg-ab-accent/10 text-ab-ink" },
  closed: { label: "Closed", cls: "border-ab-line2 text-ab-muted" },
  unknown: { label: "Unclear", cls: "border-ab-line2 text-ab-muted" },
};
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };
const chip = (on: boolean) => `h-8 shrink-0 rounded-full px-3.5 text-[14px] font-bold transition-colors ${on ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]"}`;

export function TrackerView() {
  const [status, setStatus] = useState<"all" | TrackerStatus>("all");
  const [country, setCountry] = useState<string | null>(null);
  const list = useMemo(() => TRACKER
    .filter((r) => (status === "all" || r.status === status) && (!country || r.country === country))
    .sort((a, b) => (b.start ?? "").localeCompare(a.start ?? "")), [status, country]);
  return (
    <div>
      <div className="sticky top-[53px] z-10 space-y-2 border-b border-ab-line bg-ab-bg/90 px-4 py-2.5 backdrop-blur-xl md:top-0">
        <div className="ab-noscroll flex gap-2 overflow-x-auto" role="group" aria-label="Status">
          {(["all", "active", "closed"] as const).map((k) => <button key={k} onClick={() => setStatus(k)} aria-pressed={status === k} className={chip(status === k)}>{k === "all" ? "All" : STATUS[k].label}</button>)}
        </div>
        <div className="ab-noscroll flex gap-2 overflow-x-auto" role="group" aria-label="Country">
          <button onClick={() => setCountry(null)} aria-pressed={!country} className={chip(!country)}>Every country</button>
          {countries().map((c) => <button key={c.name} onClick={() => setCountry(country === c.name ? null : c.name)} aria-pressed={country === c.name} className={chip(country === c.name)}>{c.name} <span className="font-medium opacity-60">{c.n}</span></button>)}
        </div>
      </div>
      <p className="px-4 pt-3 text-[13px] text-ab-muted">{list.length} {list.length === 1 ? "entry" : "entries"}</p>
      <ol>{list.map((r) => <Row key={`${r.country}-${r.name}`} r={r} />)}</ol>
    </div>
  );
}

function Row({ r }: { r: TrackerRow }) {
  const s = STATUS[r.status];
  return (
    <li className="border-b border-ab-line px-4 py-3.5">
      <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] leading-5 text-ab-muted">
        {hasCountryPage(r.country) ? <Link href={countryHref(r.country)} className="font-semibold text-ab-text2 hover:underline">{r.country}</Link> : <span className="font-semibold text-ab-text2">{r.country}</span>}<span>·</span><span>{TYPE_LABEL[r.type]}</span><span>·</span><span title={r.dateNote}>{span(r)}</span>
        <span className={`ml-1 rounded-full border px-2 py-px text-[11px] font-bold ${s.cls}`}>{s.label}</span>
      </p>
      <h3 className="mt-1 text-[16px] font-bold leading-[21px] text-ab-text">{r.name}</h3>
      <p className="mt-1 text-[15px] leading-[21px] text-ab-text2">{r.summary}</p>
      <p className="mt-1.5 flex flex-wrap gap-x-3 text-[13px]">
        <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-ab-ink hover:underline">{host(r.url)}<ArrowUpRight className="h-3.5 w-3.5" /></a>
        {r.official && r.official !== r.url ? <a href={r.official} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-ab-muted hover:underline">Official page: {host(r.official)}<ArrowUpRight className="h-3.5 w-3.5" /></a> : null}
      </p>
    </li>
  );
}
