"use client";
// One document: the photograph, its words line by line beside the place they come from, what we checked, what is unknown.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import { ExternalLink, Maximize2, X } from "lucide-react";
import { compose } from "@/components/shell/compose-store";
import { BackHeader } from "@/features/thread/PostDetail";
import { useAuth } from "@/features/auth/AuthProvider";
import { entries } from "@/features/atlas/entries";
import { LedgerBadge } from "@/features/atlas/Ledger";
import { callingOf } from "@/features/guides/guides";
import { GuideBadge } from "@/components/ui/GuideBadge";
import { ShareButton } from "@/features/share/ShareButton";
import { siteUrl } from "@/lib/site";
import { ListenCard } from "@/features/listen/ListenCard";
import { readingBlocks, readingItem } from "@/features/listen/items";
import { CROSSINGS } from "./crossings";
import { Credit, CrossingCard, hrefOf, PhotoDetail, ReadByBadge, Table } from "./parts";
import { LESSONS } from "./scripts";
import { READ_BY, READINGS, readingById, type Reading } from "./readings";

/** "timeline:1561-04-14" points at the timeline entry of that day; anything else is already a path. */
export function linkHref(href: string): string | null {
  if (!href.startsWith("timeline:")) return href;
  return entries("timeline").find((e) => e.ref.startsWith(href))?.href ?? null;
}

const H = "text-[22px] font-extrabold leading-7 text-ab-text";

export function ReadingView({ id }: { id: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const zoom = useRef<HTMLDialogElement>(null);
  const r = readingById(id) as Reading;
  const here = hrefOf(r.id);
  const listen = useMemo(() => readingItem(r, here), [r, here]), n = readingBlocks(r);
  useEffect(() => { zoom.current?.close(); }, [id]);
  const i = READINGS.indexOf(r), next = READINGS[(i + 1) % READINGS.length];
  const lessons = LESSONS.filter((l) => l.reading === r.id);
  const crossings = CROSSINGS.filter((c) => c.ids.includes(r.id));
  const answer = () => (user ? compose.open({ text: `${r.question}\n${siteUrl()}${here}\n\n` }) : router.push(`/auth?next=${encodeURIComponent(here)}`));
  return (
    <main data-listen={listen.key} className="min-h-screen border-ab-line pb-16 md:border-x">
      <BackHeader title="The Reading Room" />
      <figure className="border-b border-ab-line">
        <button onClick={() => zoom.current?.showModal()} aria-label="Open the photograph full size" className="group relative block w-full bg-black">
          { }
          <img src={r.photo.src} alt={r.photo.alt} width={r.photo.w} height={r.photo.h} className="mx-auto max-h-[70vh] w-auto max-w-full object-contain" />
          <span aria-hidden className="absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 text-white group-hover:bg-black"><Maximize2 className="h-5 w-5" /></span>
        </button>
        <figcaption className="px-5 py-2.5 text-[13px] leading-5 text-ab-muted md:px-8"><Credit photo={r.photo} /></figcaption>
      </figure>
      <dialog ref={zoom} aria-label={`Photograph: ${r.title}`} className="m-0 h-dvh max-h-none w-screen max-w-none overflow-auto bg-black p-0" onClick={(e) => { if (e.target === zoom.current) zoom.current?.close(); }}>
        <button onClick={() => zoom.current?.close()} aria-label="Close the photograph" className="fixed right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/80 text-white ring-1 ring-white/30"><X className="h-5 w-5" /></button>
        { }
        <img src={r.photo.src} alt={r.photo.alt} loading="lazy" className="mx-auto max-w-none" style={{ width: `max(100vw, ${Math.min(r.photo.w, 1400)}px)` }} />
      </dialog>

      <header className="border-b border-ab-line px-5 py-6 md:px-8">
        <p className="flex flex-wrap items-center gap-2"><ReadByBadge by={r.readBy} /><LedgerBadge kind={r.ledger} /></p>
        <h2 data-part="title" className="mt-3 font-display text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] text-ab-text md:text-[38px]">{r.title}</h2>
        <p data-part="lede" className="mt-3 text-[18px] leading-[27px] text-ab-text2">{r.lede}</p>
        <dl className="mt-5 grid gap-x-6 gap-y-3 text-[15px] leading-5 sm:grid-cols-2">
          {[["When", r.year], ["Where", r.place], ["Kept at", r.held], ["Language", r.language]].map(([k, v]) => <div key={k}><dt className="text-[13px] text-ab-muted">{k}</dt><dd className="font-semibold text-ab-text">{v}</dd></div>)}
        </dl>
        <div className="mt-5"><ShareButton url={`${siteUrl()}${here}`} text={`${r.title}: ${r.lede}`} /></div>
      </header>
      <ListenCard item={listen} className="mx-5 my-5 md:mx-8" />

      {r.lines?.length ? (
        <section aria-labelledby="words" className="border-b border-ab-line px-5 py-7 md:px-8">
          <h2 id="words" data-part={n.said} className={H}>{r.readBy === "open" ? "What you are looking at" : "What it says"}</h2>
          <p className="mt-1.5 text-[15px] leading-6 text-ab-muted">{READ_BY[r.readBy].hint}</p>
          <ol className="mt-5 space-y-7">
            {r.lines.map((l, k) => (
              <li key={k}>
                {l.box ? <PhotoDetail photo={r.photo} box={l.box} /> : null}
                {l.src ? <p lang={r.lang} className="mt-3 font-serif text-[16px] italic leading-6 text-ab-muted">{l.src}</p> : null}
                <p data-part={n.said + 1 + k} className={`${l.src ? "mt-1.5" : "mt-3"} text-[18px] leading-[27px] text-ab-text`}>{l.en}</p>
                {l.note ? <p className="mt-1.5 text-[14px] leading-5 text-ab-muted">{l.note}</p> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {r.check ? (
        <section aria-labelledby="check" className="border-b border-ab-line px-5 py-7 md:px-8">
          <h2 id="check" className={H}>{r.check.title}</h2>
          <p className="mb-4 mt-2 text-[16px] leading-6 text-ab-text2">{r.check.intro}</p>
          <Table caption={r.check.title} cols={r.check.cols} rows={r.check.rows} bad={r.check.bad} />
          <p className="mt-3 text-[15px] leading-6 text-ab-muted">{r.check.note}</p>
        </section>
      ) : null}

      {lessons.length ? (
        <section aria-labelledby="learn" className="border-b border-ab-line px-5 py-7 md:px-8">
          <h2 id="learn" className={H}>Read it yourself</h2>
          <ul className="mt-3 space-y-3">{lessons.map((l) => <li key={l.id}><Link href={`/learn/scripts/${l.id}`} className="block rounded-2xl border border-ab-line p-4 transition-colors hover:bg-ab-text/[0.03]"><span className="block text-[18px] font-extrabold leading-6 text-ab-text">{l.title}</span><span className="mt-1 block text-[15px] leading-[22px] text-ab-muted">{l.lead}</span></Link></li>)}</ul>
        </section>
      ) : null}

      <section aria-labelledby="story" className="border-b border-ab-line px-5 py-7 md:px-8">
        <h2 id="story" data-part={n.story} className={H}>The story behind it</h2>
        {r.story.map((p, k) => <p key={p} data-part={n.story + 1 + k} className="mt-3 text-[17px] leading-7 text-ab-text">{p}</p>)}
        {r.explain ? <><h3 data-part={n.explain} className="mt-6 text-[18px] font-extrabold text-ab-text">How it is explained</h3><p data-part={n.explain + 1} className="mt-1.5 text-[17px] leading-7 text-ab-text">{r.explain}</p></> : null}
        <h3 data-part={n.unknown} className="mt-6 text-[18px] font-extrabold text-ab-text">What nobody knows yet</h3>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[17px] leading-7 text-ab-text">{r.unknown.map((u, k) => <li key={u} data-part={n.unknown + 1 + k}>{u}</li>)}</ul>
      </section>

      <section aria-label="Your reading" className="border-b border-ab-line px-5 py-7 md:px-8">
        <p data-part="q" className="text-[22px] font-extrabold leading-7 text-ab-text">{r.question}</p>
        <button onClick={answer} className="mt-4 h-11 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent">{r.readBy === "open" ? "Post your reading" : "Answer in a post"}</button>
      </section>

      {crossings.length ? (
        <section aria-labelledby="crossings" className="border-b border-ab-line">
          <h2 id="crossings" className={`${H} px-5 pt-7 md:px-8`}>Side by side</h2>
          {crossings.map((c) => <CrossingCard key={c.id} c={c} titles={c.ids.filter((x) => x !== r.id).flatMap((x) => readingById(x) ?? [])} />)}
        </section>
      ) : null}

      <section aria-labelledby="more" className="px-5 py-7 md:px-8">
        <h2 id="more" className={H}>Go deeper</h2>
        <ul className="mt-3 space-y-2.5 text-[16px] leading-6">
          {(r.links ?? []).map((l) => { const h = linkHref(l.href); return h ? <li key={l.label}><Link href={h} className="font-bold text-ab-ink underline!">{l.label}</Link></li> : null; })}
          {r.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="text-ab-text underline!">{s.label}<ExternalLink aria-hidden className="ml-1 inline h-3.5 w-3.5 text-ab-muted" /></a></li>)}
        </ul>
        <Link href={`/profile/${r.keeper}`} className="mt-6 flex items-start gap-2.5 rounded-2xl border border-ab-line p-4 transition-colors hover:bg-ab-text/[0.03]">
          <GuideBadge size={18} className="mt-0.5" />
          <span className="text-[15px] leading-6 text-ab-text"><b>A Guide keeps this one: @{r.keeper}</b><span className="block text-ab-muted">{callingOf({ handle: r.keeper, species: null, is_demo: true })}</span></span>
        </Link>
        <Link href={hrefOf(next.id)} className="mt-3 block rounded-2xl border border-ab-line p-4 transition-colors hover:bg-ab-text/[0.03]"><span className="text-[14px] text-ab-muted">Read next</span><span className="block text-[18px] font-extrabold leading-6 text-ab-text">{next.title}</span></Link>
      </section>
    </main>
  );
}
