"use client";
import { useId, useState } from "react";

/**
 * One-series daily bar chart (magnitude over time): thin accent bars with 4px rounded tops anchored to the
 * baseline, a 2px gap between bars, a recessive baseline, per-bar hover/focus tooltip and a table view.
 */
export function BarSeries({ title, data, unit }: { title: string; data: { day: string; value: number }[]; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const id = useId();
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((n, d) => n + d.value, 0);
  const fmt = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const h = hover != null ? data[hover] : null;
  return (
    <figure className="rounded-2xl border border-ab-line p-4" aria-labelledby={`${id}-t`}>
      <div className="flex items-start justify-between gap-3">
        <figcaption id={`${id}-t`}><p className="text-[15px] font-extrabold text-ab-text">{title}</p><p className="text-[13px] text-ab-muted">{total.toLocaleString("en-US")} {unit} · {data.length} days (UTC)</p></figcaption>
        <button onClick={() => setTable((v) => !v)} aria-pressed={table} className="h-8 shrink-0 rounded-full border border-ab-line2 px-3 text-[12px] font-bold text-ab-text hover:bg-ab-text/[0.06]">{table ? "Chart" : "Table"}</button>
      </div>
      {table ? (
        <div className="mt-3 max-h-64 overflow-y-auto">
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-ab-muted"><th className="py-1 font-semibold">Day</th><th className="py-1 text-right font-semibold">{unit}</th></tr></thead>
            <tbody>{data.map((d) => <tr key={d.day} className="border-t border-ab-line"><td className="py-1 text-ab-text2">{fmt(d.day)}</td><td className="py-1 text-right tabular-nums text-ab-text">{d.value.toLocaleString("en-US")}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="relative mt-3">
          <div className="pointer-events-none absolute right-0 top-0 h-5 text-right text-[12px] text-ab-text2" aria-live="polite">
            {h ? <span><b className="tabular-nums text-ab-text">{h.value.toLocaleString("en-US")}</b> {unit} · {fmt(h.day)}</span> : <span className="text-ab-muted">{total ? `Peak ${max.toLocaleString("en-US")} / day` : `No ${unit} yet`}</span>}
          </div>
          <div className="flex h-32 items-end gap-[2px] border-b border-ab-line pt-6" role="list" aria-label={`${title} by day`} onMouseLeave={() => setHover(null)}>
            {data.map((d, i) => (
              <div key={d.day} role="listitem" tabIndex={0} aria-label={`${fmt(d.day)}: ${d.value} ${unit}`}
                onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                className="group flex h-full min-w-0 flex-1 items-end outline-none">
                <div className={`w-full rounded-t-[4px] transition-colors ${d.value ? (hover === i ? "bg-ab-text" : "bg-ab-accent") : "bg-ab-line"} group-focus-visible:bg-ab-text`}
                  style={{ height: d.value ? `${Math.max(4, (d.value / max) * 100)}%` : "2px" }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-ab-muted"><span>{data[0] ? fmt(data[0].day) : ""}</span><span>{data.length ? fmt(data[data.length - 1].day) : ""}</span></div>
        </div>
      )}
    </figure>
  );
}
