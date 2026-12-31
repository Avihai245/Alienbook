"use client";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, ArrowUpRight, Play, Search, Sunrise, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { paragraphs, cleanText, readMinutes } from "./content";
import { useAcademy, type Course } from "./useAcademy";
import { CourseArt, GridCard, PosterCard, Rail, lessonsLabel } from "./ui";

type Sort = "new" | "cost" | "humans";

export function AcademyHome({ first }: { first?: ReactNode }) {
  const { user, profile } = useAuth();
  const { courses: all, error, reload } = useAcademy();
  const [q, setQ] = useState("");
  const [f, setF] = useState<string>("all");
  const [sort, setSort] = useState<Sort>("new");

  // Only channels with published lesson content appear in the catalog.
  const courses = useMemo(() => (all ?? []).filter((c) => c.lessons.length > 0), [all]);
  const lineages = useMemo(() => {
    const m = new Map<string, { key: string; name: string; color: string }>();
    courses.forEach((c) => { if (c.speciesKey !== "human" && !m.has(c.speciesKey)) m.set(c.speciesKey, { key: c.speciesKey, name: c.speciesName, color: c.speciesColor }); });
    return [...m.values()];
  }, [courses]);

  const query = q.trim().toLowerCase();
  const list = useMemo(() => {
    let l = courses.filter((c) => (!query || [c.title, c.teaser ?? "", c.tag ?? "", c.holder_handle ?? "", ...c.lessons.map((x) => x.title)].some((s) => s.toLowerCase().includes(query)))
      && (f === "all" || (f === "free" ? c.price === 0 : f === "unlocked" ? c.unlocked : c.speciesKey === f)));
    if (sort === "new") l = [...l].sort((a, b) => b.created_at.localeCompare(a.created_at));
    else if (sort === "cost") l = [...l].sort((a, b) => a.price - b.price);
    else l = [...l].sort((a, b) => Number(b.for_humans) - Number(a.for_humans));
    return l;
  }, [courses, query, f, sort]);

  const browsing = f === "all" && !query;
  const pill = (on: boolean, col?: string) => ({
    className: `h-8 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold transition-colors ${on ? "text-ab-text" : "border-ab-line2 text-ab-muted hover:text-ab-text"}`,
    style: on ? { borderColor: col ?? "#d3f82b", background: (col ?? "#d3f82b") + "22", color: col ?? "var(--ab-text)" } : undefined,
  });

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/95 backdrop-blur-xl md:top-0">
        <div className="flex items-center justify-between gap-3 px-4 pt-3">
          <div className="min-w-0"><h1 className="text-[20px] font-bold leading-6 text-ab-text">Alienbook</h1><p className="text-[13px] text-ab-muted">Courses on the record, the sky, the ancient world and the mind. Every lesson with its sources.</p></div>
          {user && profile ? <span title="Your Starseeds balance" className="flex shrink-0 items-center gap-1 rounded-full border border-ab-line2 px-3 py-1 text-[13px] font-bold tabular-nums text-ab-text">✦ {profile.starseeds_balance.toLocaleString("en-US")}</span> : null}
        </div>
        <div className="px-4 pt-3">
          <div className="flex h-10 items-center gap-2 rounded-full border border-transparent bg-ab-line px-4 focus-within:border-ab-accent focus-within:bg-ab-bg">
            <Search className="h-4 w-4 shrink-0 text-ab-muted" strokeWidth={2} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search courses, guides, topics…" aria-label="Search courses" className="w-full bg-transparent text-[15px] text-ab-text placeholder:text-ab-muted focus:outline-none" />
            {q ? <button onClick={() => setQ("")} aria-label="Clear" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><X className="h-3 w-3" strokeWidth={2.5} /></button> : null}
          </div>
        </div>
        <div className="ab-noscroll flex gap-2 overflow-x-auto px-4 pb-2 pt-3" aria-label="Filter courses">
          <button aria-pressed={f === "all"} onClick={() => setF("all")} {...pill(f === "all")}>All</button>
          <button aria-pressed={f === "free"} onClick={() => setF("free")} {...pill(f === "free")}>Free</button>
          {lineages.map((l) => <button key={l.key} aria-pressed={f === l.key} onClick={() => setF(l.key)} {...pill(f === l.key, l.color)}>{l.name}</button>)}
          {user ? <button aria-pressed={f === "unlocked"} onClick={() => setF("unlocked")} {...pill(f === "unlocked")}>Started</button> : null}
        </div>
        <div className="flex items-center gap-3 px-4 pb-2.5">
          <span className="text-[13px] text-ab-muted">Sort:</span>
          {([["new", "Newest"], ["cost", "Lowest cost"], ["humans", "For humans"]] as [Sort, string][]).map(([k, l]) => (
            <button key={k} aria-pressed={sort === k} onClick={() => setSort(k)} className={`text-[13px] font-semibold ${sort === k ? "text-ab-ink" : "text-ab-muted hover:text-ab-text"}`}>{l}</button>
          ))}
        </div>
      </div>

      {error && !all ? <EmptyState tone="error" title="The signal dropped" body={error.message} action="Try again" onAction={reload} /> : null}
      {!all && !error ? first ?? <CatalogSkeleton /> : null}
      {all && courses.length === 0 ? <EmptyState title="No courses yet" body="Courses appear here as soon as they're published." /> : null}
      {all && courses.length > 0 && list.length === 0 ? (
        <div className="mx-auto max-w-[380px] px-6 py-12"><p className="text-[24px] font-extrabold leading-8 text-ab-text">No courses match this filter yet.</p><button onClick={() => { setF("all"); setQ(""); }} className="mt-3 text-[15px] font-bold text-ab-ink hover:underline">Show all courses</button></div>
      ) : null}

      {all && courses.length > 0 && browsing ? <Browse courses={courses} signedIn={!!user} balance={profile?.starseeds_balance ?? null} onTag={(t) => setQ(t)} /> : null}
      {all && !browsing && list.length > 0 ? <div className="grid grid-cols-1 gap-px bg-ab-line sm:grid-cols-2">{list.map((c) => <GridCard key={c.id} c={c} />)}</div> : null}
    </main>
  );
}

function CatalogSkeleton() {
  return (
    <div aria-hidden>
      <div className="ab-skeleton aspect-[16/10] w-full sm:aspect-[21/9]" />
      <div className="flex gap-3 overflow-hidden px-4 pt-6">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="ab-skeleton aspect-[3/4] w-[230px] shrink-0 rounded-2xl" />)}</div>
    </div>
  );
}

const firstSentence = (body: string) => (paragraphs(cleanText(body))[0]?.match(/[^.!?]+[.!?]/g) ?? [])[0]?.trim() ?? "";

function Browse({ courses, signedIn, balance, onTag }: { courses: Course[]; signedIn: boolean; balance: number | null; onTag: (t: string) => void }) {
  const dayN = Math.floor(Date.now() / 86400000);
  const started = courses.filter((c) => c.doneCount > 0 && c.doneCount < c.lessons.length);
  const feat = started[0] ?? courses.find((c) => c.price === 0 && !c.unlocked) ?? courses[0];
  const free = courses.filter((c) => c.price === 0 && !c.unlocked);
  const totalLessons = courses.reduce((n, c) => n + c.lessons.length, 0);
  const completed = courses.reduce((n, c) => n + c.doneCount, 0);
  const popular = courses.filter((c) => c.learners > 0).sort((a, b) => b.learners - a.learners);

  // Today's lesson rotates daily through the free courses (a deterministic pick, not a metric).
  const freeWith = courses.filter((c) => c.price === 0);
  const dc = freeWith[dayN % Math.max(1, freeWith.length)];
  const dl = dc ? dc.lessons[dayN % dc.lessons.length] : null;

  const facts: { text: string; c: Course; lessonId: string; from: string }[] = [];
  for (let n = 0; n < courses.length * 3 && facts.length < 14; n++) {
    const c = courses[(n * 7 + dayN) % courses.length];
    const l = c.lessons[(n + dayN) % c.lessons.length];
    const s = firstSentence(l.body);
    if (s.length < 60 || s.length > 230 || facts.some((x) => x.text === s)) continue;
    facts.push({ text: s, c, lessonId: l.id, from: l.title });
  }

  const groups = new Map<string, Course[]>();
  courses.forEach((c) => { if (c.tag) groups.set(c.tag, [...(groups.get(c.tag) ?? []), c]); });
  const rails = [...groups.entries()].filter(([, a]) => a.length >= 2).sort((a, b) => b[1].length - a[1].length).slice(0, 6);

  return (
    <>
      {feat ? (
        <Link href={`/channels/${feat.id}`} className="group relative block overflow-hidden border-b border-ab-line">
          <CourseArt c={feat} className="aspect-[16/10] w-full sm:aspect-[21/9]">
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/10" />
            <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
              <span className="inline-flex items-center rounded-full bg-ab-accent px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-ab-onaccent">{started[0] ? "Continue your course" : "Featured course"}</span>
              <p className="mt-3 max-w-[560px] text-[30px] font-extrabold leading-[34px] tracking-[-0.025em] text-white sm:text-[40px] sm:leading-[44px]">{feat.title}</p>
              <p className="mt-2 line-clamp-2 max-w-[520px] text-[15px] leading-[22px] text-white/80">{feat.teaser}</p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <span className="flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[15px] font-extrabold text-black"><Play className="h-4 w-4" strokeWidth={2.5} />{feat.doneCount > 0 ? "Continue" : "Start reading"}</span>
                <span className="text-[13px] font-semibold text-white/75">{lessonsLabel(feat.lessons.length)}{feat.holder_handle ? ` · @${feat.holder_handle}` : ""}</span>
              </div>
            </div>
          </CourseArt>
        </Link>
      ) : null}

      <div className="grid grid-cols-3 border-b border-ab-line text-center">
        <div className="py-3"><p className="text-[18px] font-extrabold text-ab-text">{courses.length} courses</p><p className="text-[12px] text-ab-muted">to explore</p></div>
        <div className="border-x border-ab-line py-3"><p className="text-[18px] font-extrabold text-ab-text">{totalLessons} lessons</p><p className="text-[12px] text-ab-muted">to read</p></div>
        <div className="py-3">{signedIn && balance != null
          ? <><p className="text-[18px] font-extrabold text-ab-text">{completed}</p><p className="text-[12px] text-ab-muted">{completed === 1 ? "lesson" : "lessons"} completed</p></>
          : <><p className="text-[18px] font-extrabold text-ab-text">{freeWith.length}</p><p className="text-[12px] text-ab-muted">free courses</p></>}</div>
      </div>

      {dc && dl ? (
        <section className="px-4 pt-6" aria-label="Today's post">
          <Link href={`/channels/${dc.id}/${dl.id}`} className="group grid overflow-hidden rounded-3xl border border-ab-line bg-ab-surf transition-colors hover:border-ab-accent sm:grid-cols-[minmax(0,1fr)_220px]">
            <div className="flex flex-col p-5">
              <p className="flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-[0.16em] text-ab-ink"><Sunrise className="h-4 w-4" strokeWidth={2} />Today&apos;s post</p>
              <p className="mt-2 text-[22px] font-extrabold leading-[27px] tracking-[-0.02em] text-ab-text">{dl.title}</p>
              <p className="mt-1 text-[13px] font-semibold text-ab-muted">{dc.title} · {readMinutes(dl.body)} min read</p>
              <p className="mt-3 line-clamp-4 text-[15px] leading-[23px] text-ab-text2">{paragraphs(cleanText(dl.body))[0]}</p>
              <span className="mt-4 inline-flex h-10 w-fit items-center gap-2 rounded-full bg-ab-accent px-5 text-[14px] font-extrabold text-ab-onaccent">Read<ArrowRight className="h-4 w-4" strokeWidth={2.5} /></span>
            </div>
            <CourseArt c={dc} seed={dc.id + dl.id} className="hidden min-h-[220px] sm:block" />
          </Link>
        </section>
      ) : null}

      {facts.length > 2 ? (
        <Rail title="First lines" sub="How each lesson opens. Tap to read on.">
          {facts.map((x) => (
            <Link key={x.c.id + x.lessonId} href={`/channels/${x.c.id}/${x.lessonId}`} className="flex w-[280px] shrink-0 snap-start flex-col justify-between rounded-2xl border border-ab-line bg-ab-surf p-4 transition-colors hover:border-ab-accent">
              <p className="text-[15px] font-semibold leading-[22px] text-ab-text">“{x.text}”</p>
              <p className="mt-4 flex items-center gap-2 text-[12px] font-bold text-ab-muted"><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: x.c.color }} /><span className="truncate">{x.from}</span><ArrowUpRight className="ml-auto h-3.5 w-3.5 shrink-0" strokeWidth={2.5} /></p>
            </Link>
          ))}
        </Rail>
      ) : null}

      {started.length ? <Rail title="Continue learning">{started.map((c) => <PosterCard key={c.id} c={c} sub={`${c.doneCount} of ${c.lessons.length} done`} />)}</Rail> : null}
      {popular.length >= 3 ? <Rail title="Most learners" sub="Courses with the most people enrolled.">{popular.slice(0, 10).map((c) => <PosterCard key={c.id} c={c} sub={`${c.learners.toLocaleString("en-US")} ${c.learners === 1 ? "learner" : "learners"}`} />)}</Rail> : null}
      {free.length ? <Rail title="Start free" sub="Every course is free. Start reading right away.">{free.map((c) => <PosterCard key={c.id} c={c} />)}</Rail> : null}
      {rails.map(([tag, a]) => (
        <Rail key={tag} title={tag} sub={`${a.length} courses`} action={<button onClick={() => onTag(tag)} className="h-9 rounded-full px-3 text-[14px] font-bold text-ab-ink hover:bg-ab-text/[0.06]">See all</button>}>
          {a.map((c) => <PosterCard key={c.id} c={c} />)}
        </Rail>
      ))}
      <div className="h-10" />
    </>
  );
}
