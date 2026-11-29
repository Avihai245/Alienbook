"use client";
// Small dependency-free SVG charts for the admin console. Marks follow the data-viz specs:
// columns ≤24px with a 4px rounded data-end and square baseline, 2px surface gaps between
// touching marks, 2px lines, ≥8px end dots with a 2px surface ring, hairline recessive grid,
// hover + keyboard tooltip, and a table view for every chart. Colors come from --viz-* tokens
// defined (per theme) by AdminShell; text always uses text tokens.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { fmtDate, nf } from "./ui";

const M = { top: 10, right: 10, bottom: 24, left: 40 };

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el); setW(Math.floor(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceMax(max: number): { top: number; ticks: number[] } {
  if (!Number.isFinite(max) || max <= 0) return { top: 4, ticks: [0, 2, 4] };
  if (max <= 4) return { top: Math.max(1, Math.ceil(max)), ticks: Array.from({ length: Math.ceil(max) + 1 }, (_, i) => i) };
  const raw = max / 4; const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = []; for (let v = 0; v <= top + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);
  return { top, ticks };
}
const tickLabel = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}K` : v.toLocaleString("en-US"));

function colPath(x: number, y: number, w: number, h: number, rTop = 4) {
  if (h <= 0 || w <= 0) return "";
  const r = Math.min(rTop, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

type Frame = { w: number; h: number; n: number; band: number; x0: (i: number) => number; cx: (i: number) => number; y: (v: number) => number; ticks: number[] };
function useFrame(width: number, height: number, n: number, max: number): Frame {
  return useMemo(() => {
    const innerW = Math.max(10, width - M.left - M.right), innerH = height - M.top - M.bottom;
    const { top, ticks } = niceMax(max);
    const band = innerW / Math.max(1, n);
    return { w: width, h: height, n, band, ticks,
      x0: (i: number) => M.left + i * band, cx: (i: number) => M.left + i * band + band / 2,
      y: (v: number) => M.top + innerH - (v / top) * innerH };
  }, [width, height, n, max]);
}

function Axes({ f, days }: { f: Frame; days: string[] }) {
  const idx = days.length <= 1 ? [0] : days.length < 8 ? days.map((_, i) => i) : [0, Math.floor((days.length - 1) / 2), days.length - 1];
  return (
    <g aria-hidden>
      {f.ticks.map((t) => (
        <g key={t}>
          <line x1={M.left} x2={f.w - M.right} y1={f.y(t)} y2={f.y(t)} stroke="var(--viz-grid)" strokeWidth={1} shapeRendering="crispEdges" />
          <text x={M.left - 6} y={f.y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--ab-muted)">{tickLabel(t)}</text>
        </g>
      ))}
      {idx.map((i) => (
        <text key={i} x={f.cx(i)} y={f.h - 6} fontSize={11} fill="var(--ab-muted)"
          textAnchor={days.length > 1 && i === days.length - 1 ? "end" : days.length > 1 && i === 0 ? "start" : "middle"}>{fmtDate(days[i], false)}</text>
      ))}
    </g>
  );
}

/** Pointer + keyboard index tracking shared by all charts. */
function useActive(f: Frame) {
  const [active, setActive] = useState<number | null>(null);
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const i = Math.floor((e.clientX - r.left - M.left) / f.band);
    setActive(i >= 0 && i < f.n ? i : null);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") { e.preventDefault(); setActive((a) => Math.min(f.n - 1, (a ?? -1) + 1)); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); setActive((a) => Math.max(0, (a ?? f.n) - 1)); }
    else if (e.key === "Escape") setActive(null);
  };
  return { active, setActive, onMove, onKey };
}

function Tip({ f, i, children }: { f: Frame; i: number; children: ReactNode }) {
  const left = Math.min(Math.max(f.cx(i), 70), f.w - 70);
  return (
    <div role="status" className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-ab-line bg-ab-bg px-2.5 py-1.5 text-[12px] leading-4 text-ab-text shadow-[0_4px_16px_rgba(0,0,0,0.35)]" style={{ left }}>
      {children}
    </div>
  );
}

function TableView({ caption, head, rows, missing = "not tracked" }: { caption: string; head: string[]; rows: (string | number | null)[][]; missing?: string }) {
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-[12px] font-semibold text-ab-muted hover:text-ab-text">Table view</summary>
      <div className="mt-2 max-h-[240px] overflow-auto rounded-lg border border-ab-line">
        <table className="w-full text-left text-[12px]">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-ab-surf"><tr>{head.map((h) => <th key={h} scope="col" className="px-3 py-1.5 font-semibold text-ab-muted">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-ab-line">{r.map((c, j) => <td key={j} className="px-3 py-1 tabular-nums text-ab-text">{c == null ? missing : typeof c === "number" ? nf(c) : c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}

/** Single-series columns (e.g. signups per day). */
/** `missing` names a day without a value: "not tracked" (staff metrics) or e.g. "no impressions" (a campaign's rates). */
export function ColumnChart({ data, label, unit, height = 170, missing = "not tracked" }: { data: { day: string; n: number | null }[]; label: string; unit: string; height?: number; missing?: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const max = Math.max(0, ...data.map((d) => d.n ?? 0));
  const f = useFrame(width, height, data.length, max);
  const { active, setActive, onMove, onKey } = useActive(f);
  const bw = Math.max(1, Math.min(24, f.band - 2));
  return (
    <div>
      <div ref={ref} tabIndex={0} role="img" aria-label={`${label}. Use arrow keys to inspect days.`} onKeyDown={onKey} onBlur={() => setActive(null)}
        className="relative w-full rounded-lg focus-visible:outline-2 focus-visible:outline-ab-accent">
        {width > 0 ? (
          <svg width={width} height={height} className="block">
            <Axes f={f} days={data.map((d) => d.day)} />
            {active != null ? <rect x={f.x0(active)} y={M.top} width={f.band} height={height - M.top - M.bottom} fill="var(--ab-text)" opacity={0.05} /> : null}
            {data.map((d, i) => d.n ? <path key={d.day} d={colPath(f.cx(i) - bw / 2, f.y(d.n), bw, f.y(0) - f.y(d.n))} fill="var(--viz-mark)" /> : null)}
            <rect x={M.left} y={0} width={Math.max(0, width - M.left - M.right)} height={height} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setActive(null)} />
          </svg>
        ) : <div style={{ height }} />}
        {active != null && data[active] ? <Tip f={f} i={active}><span className="font-bold">{fmtDate(data[active].day)}</span> · {data[active].n == null ? missing : `${nf(data[active].n)} ${unit}`}</Tip> : null}
      </div>
      <TableView caption={label} head={["Day (UTC)", unit]} rows={data.map((d) => [fmtDate(d.day), d.n])} missing={missing} />
    </div>
  );
}

/** Single-series line with gaps where the value was not tracked (null). */
export function LineChart({ data, label, unit, height = 170, missing = "not tracked" }: { data: { day: string; n: number | null }[]; label: string; unit: string; height?: number; missing?: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const max = Math.max(0, ...data.map((d) => d.n ?? 0));
  const f = useFrame(width, height, data.length, max);
  const { active, setActive, onMove, onKey } = useActive(f);
  const segs: string[] = []; let cur = "";
  data.forEach((d, i) => {
    if (d.n == null) { if (cur) segs.push(cur); cur = ""; return; }
    cur += `${cur ? "L" : "M"}${f.cx(i)},${f.y(d.n)}`;
  });
  if (cur) segs.push(cur);
  const lastIdx = (() => { for (let i = data.length - 1; i >= 0; i--) if (data[i].n != null) return i; return -1; })();
  const firstTracked = data.findIndex((d) => d.n != null);
  return (
    <div>
      <div ref={ref} tabIndex={0} role="img" aria-label={`${label}. Use arrow keys to inspect days.`} onKeyDown={onKey} onBlur={() => setActive(null)}
        className="relative w-full rounded-lg focus-visible:outline-2 focus-visible:outline-ab-accent">
        {width > 0 ? (
          <svg width={width} height={height} className="block">
            <Axes f={f} days={data.map((d) => d.day)} />
            {firstTracked > 0 ? <rect x={M.left} y={M.top} width={f.x0(firstTracked) - M.left} height={height - M.top - M.bottom} fill="var(--ab-text)" opacity={0.04} /> : null}
            {firstTracked > 0 ? <text x={M.left + 6} y={M.top + 14} fontSize={11} fill="var(--ab-muted)">{missing}</text> : null}
            {segs.map((p, i) => <path key={i} d={p} fill="none" stroke="var(--viz-mark)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
            {active != null && data[active]?.n != null ? <line x1={f.cx(active)} x2={f.cx(active)} y1={M.top} y2={height - M.bottom} stroke="var(--ab-muted)" strokeWidth={1} /> : null}
            {[active != null && data[active]?.n != null ? active : null, lastIdx >= 0 ? lastIdx : null].filter((i): i is number => i != null).map((i, k) => (
              <circle key={k + ":" + i} cx={f.cx(i)} cy={f.y(data[i].n as number)} r={4} fill="var(--viz-mark)" stroke="var(--ab-surf)" strokeWidth={2} />
            ))}
            <rect x={M.left} y={0} width={Math.max(0, width - M.left - M.right)} height={height} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setActive(null)} />
          </svg>
        ) : <div style={{ height }} />}
        {active != null && data[active] ? <Tip f={f} i={active}><span className="font-bold">{fmtDate(data[active].day)}</span> · {data[active].n == null ? missing : `${nf(data[active].n)} ${unit}`}</Tip> : null}
      </div>
      <TableView caption={label} head={["Day (UTC)", unit]} rows={data.map((d) => [fmtDate(d.day), d.n])} missing={missing} />
    </div>
  );
}

export type StackKey = { key: string; label: string; color: string };
/** Stacked columns (e.g. transmissions per day: real / test / demo). */
export function StackedColumns({ data, keys, label, height = 190 }: { data: ({ day: string } & Record<string, number | string>)[]; keys: StackKey[]; label: string; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const totals = data.map((d) => keys.reduce((s, k) => s + Number(d[k.key] ?? 0), 0));
  const f = useFrame(width, height, data.length, Math.max(0, ...totals));
  const { active, setActive, onMove, onKey } = useActive(f);
  const bw = Math.max(1, Math.min(24, f.band - 2));
  return (
    <div>
      <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1" aria-label="Legend">
        {keys.map((k) => (
          <li key={k.key} className="flex items-center gap-1.5 text-[12px] font-semibold text-ab-text">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: k.color }} />{k.label}
          </li>
        ))}
      </ul>
      <div ref={ref} tabIndex={0} role="img" aria-label={`${label}. Use arrow keys to inspect days.`} onKeyDown={onKey} onBlur={() => setActive(null)}
        className="relative w-full rounded-lg focus-visible:outline-2 focus-visible:outline-ab-accent">
        {width > 0 ? (
          <svg width={width} height={height} className="block">
            <Axes f={f} days={data.map((d) => d.day)} />
            {active != null ? <rect x={f.x0(active)} y={M.top} width={f.band} height={height - M.top - M.bottom} fill="var(--ab-text)" opacity={0.05} /> : null}
            {data.map((d, i) => {
              let base = 0; const parts: ReactNode[] = [];
              const present = keys.filter((k) => Number(d[k.key] ?? 0) > 0);
              present.forEach((k, j) => {
                const v = Number(d[k.key]); const y0 = f.y(base), y1 = f.y(base + v);
                const isTop = j === present.length - 1;
                const h = Math.max(0, y0 - y1 - (j > 0 ? 2 : 0));         // 2px surface gap between stacked segments
                parts.push(isTop
                  ? <path key={k.key} d={colPath(f.cx(i) - bw / 2, y1, bw, h)} fill={k.color} />
                  : <rect key={k.key} x={f.cx(i) - bw / 2} y={y1} width={bw} height={h} fill={k.color} />);
                base += v;
              });
              return <g key={d.day}>{parts}</g>;
            })}
            <rect x={M.left} y={0} width={Math.max(0, width - M.left - M.right)} height={height} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setActive(null)} />
          </svg>
        ) : <div style={{ height }} />}
        {active != null && data[active] ? (
          <Tip f={f} i={active}>
            <span className="font-bold">{fmtDate(data[active].day)}</span>
            {keys.map((k) => <span key={k.key} className="ml-2 inline-flex items-center gap-1"><span aria-hidden className="h-2 w-2 rounded-sm" style={{ background: k.color }} />{k.label} {nf(Number(data[active][k.key] ?? 0))}</span>)}
          </Tip>
        ) : null}
      </div>
      <TableView caption={label} head={["Day (UTC)", ...keys.map((k) => k.label)]} rows={data.map((d) => [fmtDate(d.day), ...keys.map((k) => Number(d[k.key] ?? 0))])} />
    </div>
  );
}
