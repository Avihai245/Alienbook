"use client";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { READ_BY, type Line, type Photo, type ReadBy, type Reading } from "./readings";
import type { Crossing } from "./crossings";

export const hrefOf = (id: string) => `/atlas/readings/${id}`;

export function ReadByBadge({ by, className = "" }: { by: ReadBy; className?: string }) {
  const r = READ_BY[by];
  return <span title={r.hint} className={`inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-[12px] font-bold ${r.tone} ${className}`}>{r.label}</span>;
}

/** The height is set too: without it a lazy image starts 0 px tall, far above its frame, and never loads.
 * The part of the photograph one line comes from, enlarged, so the reader can compare the words with the original. */
export function PhotoDetail({ photo, box }: { photo: Photo; box: NonNullable<Line["box"]> }) {
  const [x, y, w, h] = box;
  return (
    <span aria-hidden className="relative block w-full overflow-hidden rounded-xl bg-ab-surf2" style={{ aspectRatio: `${(w * photo.w) / (h * photo.h)}`, maxWidth: Math.round((340 * w * photo.w) / (h * photo.h)) }}>
      { }
      <img src={photo.src} alt="" loading="lazy" decoding="async" className="absolute max-w-none" style={{ width: `${10000 / w}%`, height: `${10000 / h}%`, left: `${(-x * 100) / w}%`, top: `${(-y * 100) / h}%` }} />
    </span>
  );
}

export function Credit({ photo, className = "" }: { photo: Photo; className?: string }) {
  return (
    <span className={className}>Photo: <a href={photo.page} target="_blank" rel="noopener noreferrer" className="underline! hover:text-ab-text">{photo.credit}</a>{" · "}
      {photo.licenceUrl ? <a href={photo.licenceUrl} target="_blank" rel="noopener noreferrer" className="underline! hover:text-ab-text">{photo.licence}</a> : photo.licence}</span>
  );
}

export function Table({ cols, rows, bad = [], caption }: { cols: string[]; rows: string[][]; bad?: number[]; caption: string }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-ab-line">
      <table className="w-full text-left text-[14px] leading-5 text-ab-text">
        <caption className="sr-only">{caption}</caption>
        <thead><tr className="border-b border-ab-line text-[13px] text-ab-muted">{cols.map((c, i) => <th key={i} scope="col" className="px-3 py-2 font-semibold">{c}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className={`border-b border-ab-line last:border-0 ${bad.includes(i) ? "bg-amber-500/10" : ""}`}>{r.map((c, j) => <td key={j} className="px-3 py-2 tabular-nums">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function CrossingCard({ c, titles }: { c: Crossing; titles: { id: string; title: string }[] }) {
  return (
    <div id={`crossing-${c.id}`} className="scroll-mt-28 border-b border-ab-line px-5 py-6 last:border-0 md:px-8">
      <h3 className="text-[20px] font-extrabold leading-6 text-ab-text">{c.title}</h3>
      <p className="mt-2 text-[16px] leading-6 text-ab-text2">{c.body}</p>
      {c.table ? <div className="mt-4"><Table caption={c.title} cols={c.table.cols} rows={c.table.rows} /></div> : null}
      <p className="mt-3 text-[15px] leading-6 text-ab-muted"><b className="text-ab-text">Keep in mind. </b>{c.limit}</p>
      <ul className="mt-3 flex flex-wrap gap-2">{titles.map((t) => <li key={t.id}><Link href={hrefOf(t.id)} className="inline-flex min-h-9 items-center rounded-full border border-ab-line2 px-3.5 py-1 text-[14px] font-semibold text-ab-text hover:bg-ab-text/[0.04]">{t.title}</Link></li>)}</ul>
    </div>
  );
}

/** A document in the feed: the photograph first, one line of it in English, and the way in. */
export function ReadingCard({ r }: { r: Reading }) {
  const line = r.lines?.find((l) => (l.src?.length ?? 0) > 20 && l.en.length < 190) ?? null;
  return (
    <article aria-label={`From the Reading Room: ${r.title}`} className="border-b border-ab-line px-4 py-4">
      <Link href={hrefOf(r.id)} className="group block overflow-hidden rounded-2xl border border-ab-line transition-colors hover:border-ab-line2">
        { }
        <img src={r.photo.src} alt={r.photo.alt} width={r.photo.w} height={r.photo.h} loading="lazy" decoding="async" className="aspect-[16/10] w-full bg-ab-surf2 object-cover object-top" />
        <div className="p-4">
          <p className="flex flex-wrap items-center gap-2 text-[13px] text-ab-muted"><ReadByBadge by={r.readBy} />{r.year}</p>
          <h2 className="mt-2 text-[20px] font-extrabold leading-6 text-ab-text group-hover:underline">{r.title}</h2>
          {line?.src ? <><p lang={r.lang} className="mt-2.5 line-clamp-2 font-serif text-[16px] italic leading-6 text-ab-muted">{line.src}</p><p className="mt-1 line-clamp-3 text-[16px] leading-6 text-ab-text">{line.en}</p></>
            : <p className="mt-2 text-[16px] leading-6 text-ab-text2">{r.lede}</p>}
          <p className="mt-3 flex items-center gap-1 text-[15px] font-bold text-ab-ink">Open the document<ArrowRight className="h-4 w-4" /></p>
        </div>
      </Link>
      <Credit photo={r.photo} className="mt-1.5 block px-1 text-[12px] leading-4 text-ab-muted" />
    </article>
  );
}

/** Documents that belong to another page: a topic, a day on the timeline, or a Guide's profile. */
export function ReadingLinks({ list, title, className = "" }: { list: Reading[]; title: string; className?: string }) {
  if (!list.length) return null;
  return (
    <section aria-label={title} className={className}>
      <h2 className="text-[18px] font-extrabold leading-6 text-ab-text">{title}</h2>
      <ul className="mt-3 space-y-3">
        {list.map((r) => (
          <li key={r.id}><Link href={hrefOf(r.id)} className="group flex items-center gap-3.5">
            { }
            <img src={r.photo.src} alt="" width={r.photo.w} height={r.photo.h} loading="lazy" decoding="async" className="h-16 w-20 shrink-0 rounded-xl border border-ab-line bg-ab-surf2 object-cover object-top" />
            <span className="min-w-0"><span className="block text-[16px] font-bold leading-5 text-ab-text group-hover:underline">{r.title}</span><span className="mt-0.5 block text-[14px] leading-5 text-ab-muted">{r.year} · {READ_BY[r.readBy].label}</span></span>
          </Link></li>
        ))}
      </ul>
    </section>
  );
}
