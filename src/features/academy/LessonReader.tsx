"use client";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight, Check, CircleCheck, Lock, Headphones } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose } from "@/components/shell/compose-store";
import { CenterSpinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { siteUrl } from "@/lib/site";
import type { AppError } from "@/lib/errors";
import { paragraphs, takeaways, wordCount, readMinutes } from "./content";
import { StudioPlayer, useStudioAudio } from "./StudioAudio";
import { completeLesson, startCourse, uncompleteLesson } from "./api";
import { recordLearning } from "@/features/learn/learning";
import { Shell, useLinkedCommunity, useStart } from "./CoursePage";
import { LessonFigure } from "./LessonFigure";
import { ListenPill, NarrationPlayer, useNarration } from "./Narration";
import { useAcademy, type Course } from "./useAcademy";
import { CourseArt } from "./ui";
import { search } from "@/lib/api";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import type { Post } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** *emphasis* in the editorial text becomes <em>; everything else is plain text. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*[^*]+\*)/g);
  return <>{parts.map((p, i) => (/^\*[^*]+\*$/.test(p) ? <em key={i}>{p.slice(1, -1)}</em> : <Fragment key={i}>{p}</Fragment>))}</>;
}

/** First paragraph with the design's drop cap; a leading *emphasis* stays balanced. */
function DropCap({ text, color }: { text: string; color: string }) {
  const m = text.match(/^(\*?)(.)/);
  if (!m) return <Rich text={text} />;
  return <><span aria-hidden className="ab-tint float-left mr-3 mt-1 text-[64px] font-extrabold leading-[52px]" style={{ "--tint": color } as CSSProperties}>{m[2]}</span><span className="sr-only">{m[2]}</span><Rich text={m[1] + text.slice(m[0].length)} /></>;
}

export function LessonReader({ id, lessonId }: { id: string; lessonId: string }) {
  const { courses, error, reload, patch } = useAcademy();
  if (!UUID.test(id)) return <Shell><EmptyState title="This lesson doesn't exist" body="The link may be mistyped." action="Browse courses" href="/channels" /></Shell>;
  if (error && !courses) return <Shell><EmptyState tone="error" title="The signal dropped" body={error.message} action="Try again" onAction={reload} /></Shell>;
  if (!courses) return <Shell><CenterSpinner /></Shell>;
  const c = courses.find((x) => x.id === id);
  if (!c) return <Shell><EmptyState title="This course doesn't exist" body="The link may be mistyped, or the course was removed." action="Browse courses" href="/channels" /></Shell>;
  const idx = c.lessons.findIndex((l) => l.id === lessonId);
  if (idx < 0) return <Shell><EmptyState title="This lesson doesn't exist" body={`“${c.title}” has no lesson at this address.`} action="Back to the course" href={`/channels/${c.id}`} /></Shell>;
  // Only paid courses gate their lessons; free courses can be read before enrolling.
  if (!c.unlocked && c.price > 0) return <LockedLesson c={c} title={c.lessons[idx].title} onStarted={() => patch((d) => ({ ...d, channels: d.channels.map((x) => (x.id === c.id ? { ...x, unlocked: true, learners: x.learners + 1 } : x)) }))} />;
  return <Reader key={lessonId} c={c} idx={idx} onPatch={patch} />;
}

/** Notes from people taking the course: posts that reflect on this lesson (the reflection carries the lesson's title). */
function LearnerNotes({ title }: { title: string }) {
  const [notes, setNotes] = useState<Post[] | null>(null);
  useEffect(() => {
    let on = true;
    search(title.slice(0, 80), "posts", 30).then((r) => { if (on) setNotes((r.posts ?? []).filter((p) => !p.deleted && (p.content ?? "").includes(`“${title}”`)).slice(0, 10)); }).catch(() => on && setNotes([]));
    return () => { on = false; };
  }, [title]);
  return (
    <section aria-labelledby="notes-h" className="border-t border-ab-line">
      <h2 id="notes-h" className="px-5 pb-1 pt-5 text-[18px] font-extrabold text-ab-text">Notes from learners</h2>
      {notes === null ? <div className="p-4"><div className="ab-skeleton h-20 rounded-2xl" /></div>
        : notes.length ? notes.map((p) => <TransmissionCard key={p.id} post={p} />)
        : <p className="px-5 pb-8 pt-1 text-[15px] leading-[21px] text-ab-muted">No notes on this lesson yet. Write what stood out to you and complete the lesson: your note opens in the composer, and once you post it, it shows here for everyone taking the course.</p>}
    </section>
  );
}

function LockedLesson({ c, title, onStarted }: { c: Course; title: string; onStarted: () => void }) {
  const s = useStart(c, onStarted);
  return (
    <Shell>
      <div className="mx-auto max-w-[420px] px-6 py-16">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ab-surf2 text-ab-text"><Lock className="h-6 w-6" strokeWidth={1.75} /></span>
        <p className="mt-5 text-[31px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">This lesson is locked</p>
        <p className="mt-2 text-[15px] leading-5 text-ab-muted">“{title}” is part of <Link href={`/channels/${c.id}`} className="font-semibold text-ab-text hover:underline">{c.title}</Link>. {c.price > 0 ? `Unlock the course with ✦ ${c.price.toLocaleString("en-US")} Starseeds to read it.` : "The course is free: start it to read every lesson and save your progress."}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <button onClick={s.start} disabled={s.busy} className="h-11 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-50">{s.busy ? "Starting…" : s.label}</button>
          <Link href={`/channels/${c.id}`} className="flex h-11 items-center rounded-full border border-ab-line2 px-6 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]">View course</Link>
        </div>
      </div>
      {s.dialog}
    </Shell>
  );
}

function useFontScale() {
  const [fs, setFs] = useState(1);
  useEffect(() => { try { const v = Number(localStorage.getItem("ab_read_fs")); if (v >= 0.85 && v <= 1.6) setFs(v); } catch { /* ignore */ } }, []);
  const set = (v: number) => { const n = Math.min(1.6, Math.max(0.85, +v.toFixed(2))); setFs(n); try { localStorage.setItem("ab_read_fs", String(n)); } catch { /* ignore */ } };
  return [fs, set] as const;
}

/** "Book" reading mode: serif type and warmer spacing, remembered per device. */
function useBookMode() {
  const [on, setOn] = useState(false);
  useEffect(() => { try { setOn(localStorage.getItem("ab_read_book") === "1"); } catch { /* ignore */ } }, []);
  const set = (v: boolean) => { setOn(v); try { localStorage.setItem("ab_read_book", v ? "1" : "0"); } catch { /* ignore */ } };
  return [on, set] as const;
}

/** How far through the article the reader has scrolled (0–1). */
function useReadProgress() {
  const [p, setP] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const el = document.getElementById("lesson-body");
      if (!el) return;
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight * 0.6;
      setP(Math.min(1, Math.max(0, (window.innerHeight * 0.4 - r.top) / Math.max(1, total))));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return p;
}

/** Blocks fade and rise into place as they scroll into view (instant with reduced motion). */
function useReveal(count: number) {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("#lesson-body .ab-reveal"));
    if (!("IntersectionObserver" in window)) { els.forEach((e) => e.setAttribute("data-shown", "")); return; }
    const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.setAttribute("data-shown", ""); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [count]);
}

type Patch = ReturnType<typeof useAcademy>["patch"];

function Reader({ c, idx, onPatch }: { c: Course; idx: number; onPatch: Patch }) {
  const { user } = useAuth();
  const L = c.lessons[idx];
  const done = c.done.has(L.id);
  const [busy, setBusy] = useState(false);
  const [reflection, setReflection] = useState("");
  const [fs, setFs] = useFontScale();
  const [cm] = useLinkedCommunity(c.community);
  const paras = useMemo(() => paragraphs(L.body), [L.body]);
  const n = useNarration(paras);
  const studio = useStudioAudio(L.id);
  const activePara = studio.available && studio.started ? studio.para : n.para;
  const [book, setBook] = useBookMode();
  const readPct = useReadProgress();
  useReveal(paras.length);
  const paraRefs = useRef<(HTMLParagraphElement | null)[]>([]);
  const take = takeaways(L.body);
  const words = wordCount(L.body);
  const prev = c.lessons[idx - 1], next = c.lessons[idx + 1];
  const num = String(idx + 1).padStart(2, "0");

  const setDone = (on: boolean) => onPatch((d) => ({
    ...d, progress: on ? [...d.progress.filter((p) => !(p.channel_id === c.id && p.lesson_key === L.id)), { channel_id: c.id, lesson_key: L.id, completed_at: new Date().toISOString() }]
      : d.progress.filter((p) => !(p.channel_id === c.id && p.lesson_key === L.id)),
  }));

  // Follow along: keep the paragraph being read in view.
  useEffect(() => {
    if (!n.follow || activePara < 0) return;
    const el = paraRefs.current[activePara];
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }, [activePara, n.follow]);

  const complete = async () => {
    if (!user || busy) return;
    setBusy(true);
    try {
      // Progress is stored for enrolled learners. Reading a free course is open; recording the first
      // completed lesson enrolls the learner (free, no Starseeds involved).
      if (!c.unlocked) {
        if (c.price > 0) return;
        await startCourse(c.id);
        onPatch((d) => ({ ...d, channels: d.channels.map((x) => (x.id === c.id ? { ...x, unlocked: true, learners: x.learners + 1 } : x)) }));
      }
      await completeLesson(user.id, c.id, L.id);
      setDone(true);
      void recordLearning(`lesson:${c.id}:${L.id}`, "read");
      toast(next ? "Lesson complete" : "Course complete", next ? `Next: ${next.title}` : `You finished ${c.title}.`);
      const text = reflection.trim();
      if (text) {
        // The reflection is never posted silently: it opens in the composer for review.
        const member = !!cm?.viewer.role;
        compose.open({ communityId: member ? cm!.id : null, text: `${text}\n\n— reflecting on “${L.title}” (${c.title})${member ? "" : `\n${siteUrl()}/channels/${c.id}`}` });
        setReflection("");
      }
    } catch (e) { toast.error("Couldn't save your progress", (e as AppError).message); }
    finally { setBusy(false); }
  };
  const undo = async () => {
    if (!user) return;
    try { await uncompleteLesson(user.id, c.id, L.id); setDone(false); } catch (e) { toast.error("Couldn't update", (e as AppError).message); }
  };

  const pStyle = { fontSize: Math.round(18 * fs), lineHeight: `${Math.round(30 * fs)}px`, textWrap: "pretty" as const, whiteSpace: "pre-line" as const };
  const p1Style = { fontSize: Math.round(19 * fs), lineHeight: `${Math.round(31 * fs)}px`, textWrap: "pretty" as const, whiteSpace: "pre-line" as const };
  const doneCount = c.doneCount;

  return (
    <main className="@container min-h-screen border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 bg-ab-bg/80 backdrop-blur-xl md:top-0">
        <div className="flex h-[53px] items-center gap-4 px-4">
          <Link href={`/channels/${c.id}`} aria-label="Back to the course" className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.1]"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></Link>
          <div className="min-w-0"><p className="truncate text-[15px] font-bold text-ab-text">{c.title}</p><p className="text-[13px] text-ab-muted">Lesson {idx + 1} of {c.lessons.length}</p></div>
        </div>
        <div className="h-[2px] bg-ab-line" role="progressbar" aria-label="Course progress" aria-valuemin={0} aria-valuemax={c.lessons.length} aria-valuenow={doneCount}>
          <div className="h-full transition-all" style={{ width: `${(doneCount / c.lessons.length) * 100}%`, background: c.color }} />
        </div>
        <div aria-hidden className="h-[3px] origin-left" style={{ transform: `scaleX(${readPct})`, background: `linear-gradient(90deg, ${c.color}, #ffffff)`, boxShadow: `0 0 12px ${c.color}` }} />
      </div>

      <CourseArt c={c} seed={`${c.id}-${idx}`} className="border-b border-ab-line">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
        <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 0%, ${c.color}33, transparent 65%)` }} />
        <div className="relative mx-auto flex min-h-[340px] max-w-[620px] flex-col justify-end px-6 pb-8 pt-16">
          <span className="w-fit rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em]" style={{ background: c.color + "26", color: c.color, borderColor: c.color + "66" }}>{c.tag}</span>
          <p aria-hidden className="mt-4 text-[72px] font-extrabold leading-[64px] tracking-[-0.05em] text-white/20">{num}</p>
          <h1 className="mt-1 text-[34px] font-extrabold leading-[40px] tracking-[-0.025em] text-white @xl:text-[42px] @xl:leading-[46px]">{L.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-white/70">
            <span>{readMinutes(L.body)} min read</span><span>{words.toLocaleString("en-US")} words</span>{c.holder_handle ? <span>@{c.holder_handle}{c.holder?.is_demo ? " · Guide" : ""}</span> : null}
            {studio.available ? (
              <button type="button" onClick={studio.toggle} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/15 px-3 text-[13px] font-bold text-white backdrop-blur hover:bg-white/25">
                <Headphones className="h-4 w-4" aria-hidden />{studio.playing ? "Pause" : "Listen · studio voice"}
              </button>
            ) : <ListenPill n={n} />}
          </div>
        </div>
      </CourseArt>

      <article className="mx-auto max-w-[620px] px-6 pb-16 pt-8">
        {studio.available ? null : <NarrationPlayer n={n} color={c.color} textSize={
          <span className="flex items-center gap-1">
            <button onClick={() => setBook(!book)} aria-pressed={book} className={`h-8 rounded-full px-3 text-[12px] font-bold ${book ? "bg-ab-text text-ab-bg" : "text-ab-text hover:bg-ab-text/[0.08]"}`}>Book</button>
            <button onClick={() => setFs(fs - 0.1)} disabled={fs <= 0.85} aria-label="Smaller text" className="flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-bold text-ab-text hover:bg-ab-text/[0.08] disabled:opacity-30">A-</button>
            <button onClick={() => setFs(fs + 0.1)} disabled={fs >= 1.6} aria-label="Larger text" className="flex h-8 w-8 items-center justify-center rounded-full text-[16px] font-bold text-ab-text hover:bg-ab-text/[0.08] disabled:opacity-30">A+</button>
          </span>
        } />}
        {studio.available ? <StudioPlayer s={studio} color={c.color} textSize={<span className="flex items-center gap-1"><button onClick={() => setBook(!book)} aria-pressed={book} className={`h-8 rounded-full px-3 text-[12px] font-bold ${book ? "bg-ab-text text-ab-bg" : "text-ab-text hover:bg-ab-text/[0.08]"}`}>Book</button>
            <button onClick={() => setFs(fs - 0.1)} disabled={fs <= 0.85} aria-label="Smaller text" className="flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-bold text-ab-text hover:bg-ab-text/[0.08] disabled:opacity-30">A-</button>
            <button onClick={() => setFs(fs + 0.1)} disabled={fs >= 1.6} aria-label="Larger text" className="flex h-8 w-8 items-center justify-center rounded-full text-[16px] font-bold text-ab-text hover:bg-ab-text/[0.08] disabled:opacity-30">A+</button>
          </span>} /> : null}

        {take.length > 1 ? (
          <div className="mb-8 rounded-2xl border border-ab-line bg-ab-surf p-5">
            <p className="ab-tint text-[12px] font-semibold uppercase tracking-[0.2em]" style={{ "--tint": c.color } as CSSProperties}>In this lesson</p>
            <ul className="mt-3 space-y-2.5">{take.map((t) => <li key={t} className="flex gap-3 text-[15px] leading-6 text-ab-text"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: c.color }} /><span>{t}</span></li>)}</ul>
          </div>
        ) : null}
        {L.visual ? <LessonFigure v={L.visual} color={c.color} /> : null}

        <style>{`
          .ab-reveal { opacity: 0; transform: translateY(18px); transition: opacity .7s ease, transform .7s cubic-bezier(.2,.8,.2,1), background-color .3s, box-shadow .3s; }
          .ab-reveal[data-shown] { opacity: 1; transform: none; }
          @media (prefers-reduced-motion: reduce) { .ab-reveal { opacity: 1; transform: none; transition: none; } }
        `}</style>
        <div id="lesson-body" className="space-y-6" style={book ? { fontFamily: "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif", letterSpacing: "0.005em" } : undefined}>
          {paras.map((p, i) => {
            // The paragraph being read aloud gets a soft highlight in the course color.
            const hl = activePara === i ? { background: c.color + "14", boxShadow: `0 0 0 8px ${c.color}14`, borderRadius: 6 } : undefined;
            if (p.startsWith("## ")) return (
              <h2 key={i} ref={(el) => { paraRefs.current[i] = el as unknown as HTMLParagraphElement; }} className="ab-reveal !mt-12 flex items-center gap-3 text-[23px] font-extrabold leading-7 tracking-[-0.01em] text-ab-text" style={hl}>
                <span aria-hidden className="h-px w-8 shrink-0" style={{ background: `linear-gradient(90deg, transparent, ${c.color})` }} />
                <span aria-hidden className="ab-tint" style={{ "--tint": c.color } as CSSProperties}>✦</span>{p.slice(3)}
              </h2>
            );
            return i === 0 ? (
              <p key={i} ref={(el) => { paraRefs.current[i] = el; }} className="ab-reveal text-ab-text" style={{ ...p1Style, ...hl }}><DropCap text={p} color={c.color} /></p>
            ) : <p key={i} ref={(el) => { paraRefs.current[i] = el; }} className="ab-reveal text-ab-text2" style={{ ...pStyle, ...hl }}><Rich text={p} /></p>;
          })}
        </div>

        <div className="mt-12 rounded-2xl border border-ab-line p-5">
          <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-ab-muted">Your note</p>
          <label htmlFor="reflection" className="mt-2 block text-[17px] font-bold text-ab-text">What stood out to you?</label>
          <textarea dir="auto" id="reflection" value={reflection} onChange={(e) => setReflection(e.target.value.slice(0, 600))} rows={3} disabled={done}
            placeholder={done ? "You've completed this lesson." : `Write a reflection (optional). When you complete the lesson it opens in the composer${cm?.viewer.role ? ` for ${cm.name}` : ""}, so you can review it before sharing.`}
            className="mt-3 w-full resize-none rounded-lg border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none disabled:opacity-60" />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            {done ? (
              <span className="flex items-center gap-3"><span className="flex h-11 items-center gap-2 text-[15px] font-bold text-ab-ink"><CircleCheck className="h-5 w-5" strokeWidth={2} />Completed</span>
                <button onClick={undo} className="text-[13px] font-semibold text-ab-muted hover:text-ab-text hover:underline">Mark as not done</button></span>
            ) : user ? (
              <button onClick={complete} disabled={busy} className="flex h-11 items-center gap-2 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-50"><Check className="h-4 w-4" strokeWidth={3} />{busy ? "Saving…" : "Complete lesson"}</button>
            ) : (
              <Link href={`/auth?next=${encodeURIComponent(`/channels/${c.id}/${L.id}`)}`} className="flex h-11 items-center gap-2 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover">Sign in to save progress</Link>
            )}
            <Link href={next ? `/channels/${c.id}/${next.id}` : `/channels/${c.id}`} className="flex h-11 items-center gap-1.5 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06]">{next ? "Next lesson" : "Back to path"}<ArrowRight className="h-4 w-4" strokeWidth={2} /></Link>
          </div>
          {prev ? <Link href={`/channels/${c.id}/${prev.id}`} className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ab-muted hover:text-ab-text"><ArrowLeft className="h-3.5 w-3.5" />Previous: {prev.title}</Link> : null}
        </div>
      </article>
      <LearnerNotes title={L.title} />
    </main>
  );
}
