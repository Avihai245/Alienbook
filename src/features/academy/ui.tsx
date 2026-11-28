import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Lock } from "lucide-react";
import { COVER_PRESETS, CosmicArt, coverBackground, hash } from "@/features/communities/art";
import type { CoverPreset } from "@/features/communities/types";
import { priceLabel, type Course } from "./useAcademy";

const presetOf = (id: string): CoverPreset => (["nebula", "aurora", "void", "waves"] as CoverPreset[])[hash(id) % 4] ?? COVER_PRESETS[0].key;

/** Course artwork: the channel's own image when it has one, otherwise generated art in its tag colour (no stock photos). */
export function CourseArt({ c, className = "", seed, children }: { c: Pick<Course, "id" | "image_url" | "color">; className?: string; seed?: string; children?: ReactNode }) {
  const preset = presetOf(c.id);
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: coverBackground(preset, c.color) }}>
      {c.image_url ? <img src={c.image_url} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        : <CosmicArt seed={seed ?? c.id} color={c.color} preset={preset} className="absolute inset-0 h-full w-full opacity-90 mix-blend-screen transition-transform duration-700 group-hover:scale-[1.06]" />}
      {children}
    </div>
  );
}

const lessonsLabel = (n: number) => `${n} ${n === 1 ? "lesson" : "lessons"}`;
const priceStyle = (c: Course) => ({ color: c.unlocked || c.price === 0 ? (c.price === 0 ? "var(--ab-ink)" : "var(--ab-text)") : "#FFD700" });

/** 3:4 poster used by the rails (design: Continue learning / Start free / tag rails). */
export function PosterCard({ c, sub }: { c: Course; sub?: string }) {
  const locked = !c.unlocked && c.price > 0;
  return (
    <Link href={`/channels/${c.id}`} className="group w-[230px] shrink-0 snap-start">
      <CourseArt c={c} className="aspect-[3/4] rounded-2xl bg-ab-surf2">
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
        {locked ? <span className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur" aria-label="Locked"><Lock className="h-3.5 w-3.5" strokeWidth={2} /></span> : null}
        <div className="absolute inset-x-0 bottom-0 p-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-white/75"><span className="h-1.5 w-1.5 rounded-full" style={{ background: c.color }} />{c.tag}</p>
          <p className="mt-1 line-clamp-3 text-[17px] font-extrabold leading-[21px] text-white">{c.title}</p>
          <p className="mt-1.5 text-[12px] text-white/70">{sub ?? lessonsLabel(c.lessons.length)} · <span style={priceStyle(c)}>{priceLabel(c)}</span></p>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full" style={{ width: `${c.pct}%`, background: c.color }} /></div>
        </div>
      </CourseArt>
    </Link>
  );
}

/** 16:9 grid card used by the filtered view. */
export function GridCard({ c }: { c: Course }) {
  const locked = !c.unlocked && c.price > 0;
  const cta = locked ? "Preview" : c.doneCount > 0 ? "Continue" : "Start reading";
  return (
    <Link href={`/channels/${c.id}`} className="group flex flex-col bg-ab-bg transition-colors hover:bg-ab-surf">
      <CourseArt c={c} className="aspect-[16/9] bg-ab-surf2">
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/35 to-black/10" />
        <span className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-bold text-black shadow-lg transition-transform group-hover:translate-x-0.5">{cta}<ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} /></span>
        {locked ? <div className="absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-[2px]"><span className="flex items-center gap-1.5 rounded-full border border-ab-text/15 bg-ab-bg/70 px-3 py-1 text-[12px] font-semibold text-ab-text"><Lock className="h-3.5 w-3.5" strokeWidth={2} />Unlock · ✦ {c.price}</span></div> : null}
        <span className="absolute bottom-3 left-4 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-white/80"><span className="h-1.5 w-1.5 rounded-full" style={{ background: c.color }} />{c.tag}</span>
      </CourseArt>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-[17px] font-bold leading-[22px] text-ab-text">{c.title}</p>
        <p className="mt-1.5 line-clamp-2 text-[14px] leading-5 text-ab-muted">{c.teaser}</p>
        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-2 text-[13px] text-ab-muted">
            <span className="truncate">{lessonsLabel(c.lessons.length)}{c.holder_handle ? ` · @${c.holder_handle}` : ""}</span>
            {c.doneCount > 0 ? <span className="shrink-0 font-semibold text-ab-text">{c.doneCount}/{c.lessons.length}</span> : <span className="shrink-0 pl-2 text-[12px] font-bold" style={priceStyle(c)}>{priceLabel(c)}</span>}
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-ab-line"><div className="h-full rounded-full" style={{ width: `${c.pct}%`, background: c.color }} /></div>
        </div>
      </div>
    </Link>
  );
}

export function Rail({ title, sub, children, action }: { title: string; sub?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="pt-7" aria-label={title}>
      <div className="flex items-end justify-between px-4 pb-3"><div><h2 className="text-[21px] font-extrabold tracking-[-0.02em] text-ab-text">{title}</h2>{sub ? <p className="text-[13px] text-ab-muted">{sub}</p> : null}</div>{action}</div>
      <div className="ab-noscroll flex snap-x gap-3 overflow-x-auto px-4 pb-1">{children}</div>
    </section>
  );
}

export { lessonsLabel };
