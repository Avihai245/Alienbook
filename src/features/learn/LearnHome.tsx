"use client";
// /learn — the learning hub: your streak and karma from learning, today's three-part quest, and paths that take you
// through Alienbook's knowledge step by step. Everything here opens inside Alienbook.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Award, BookOpen, Check, Flame, Newspaper, Orbit, Sparkles } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { useAuth } from "@/features/auth/AuthProvider";
import { supabase } from "@/lib/supabase/client";
import { DAILY_CAP, hrefFor, isDone, useLearning } from "./learning";
import { PATHS, dayIndex } from "./paths";
import { LineageLeague } from "./LineageLeague";

type Pick = { ref: string; title: string; summary: string | null };

export function LearnHome() {
  const { user } = useAuth();
  const l = useLearning();
  const [wire, setWire] = useState<Pick[] | null>(null);
  const [atlas, setAtlas] = useState<Pick[] | null>(null);
  useEffect(() => {
    let on = true;
    (async () => {
      const [w, a] = await Promise.all([
        supabase().from("briefs").select("ref,title,summary").eq("kind", "wire").order("updated_at", { ascending: false }).limit(40),
        supabase().from("briefs").select("ref,title,summary").in("kind", ["archive", "timeline"]).order("ref").limit(80),
      ]);
      if (!on) return;
      setWire((w.data ?? []) as Pick[]);
      setAtlas((a.data ?? []) as Pick[]);
    })().catch(() => { if (on) { setWire([]); setAtlas([]); } });
    return () => { on = false; };
  }, []);

  const quest = useMemo(() => {
    const d = dayIndex();
    const unread = (xs: Pick[] | null) => (xs ?? []).filter((x) => !isDone(l, x.ref));
    const w = unread(wire)[0] ?? (wire ?? [])[0];
    const atl = unread(atlas);
    const a = atl.length ? atl[d % atl.length] : (atlas ?? [])[d % Math.max(1, (atlas ?? []).length)];
    const steps = PATHS.flatMap((p) => p.steps.filter((s) => s.ref.startsWith("lesson:")));
    const nextLesson = steps.find((s) => !isDone(l, s.ref)) ?? steps[d % steps.length];
    return [
      w ? { icon: Newspaper, label: "Today on the Wire", ref: w.ref, title: w.title, summary: w.summary } : null,
      a ? { icon: Orbit, label: "From the Record", ref: a.ref, title: a.title, summary: a.summary } : null,
      nextLesson ? { icon: BookOpen, label: "Your next lesson", ref: nextLesson.ref, title: nextLesson.title, summary: null } : null,
    ].filter(Boolean) as { icon: typeof Newspaper; label: string; ref: string; title: string; summary: string | null }[];
  }, [wire, atlas, l]);
  const questDone = quest.filter((q) => isDone(l, q.ref)).length;

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="Learn" sub="Raise your frequency, one piece at a time" />
      <section className="border-b border-ab-line px-5 py-6 md:px-8">
        <div className="grid grid-cols-3 gap-3">
          <Stat icon={<Flame className={`h-5 w-5 ${l.streak ? "text-orange-500" : "text-ab-muted"}`} />} value={user ? String(l.streak) : "–"} label="day streak" />
          <Stat icon={<Sparkles className="h-5 w-5 text-ab-ink" />} value={user ? `${l.today}/${DAILY_CAP}` : "–"} label="karma today" />
          <Stat icon={<Award className="h-5 w-5 text-ab-ink" />} value={user ? String(l.total) : "–"} label="learning karma" />
        </div>
        <p className="mt-4 text-[14px] leading-6 text-ab-muted">
          Read to the end: +1 karma. Each right answer in a quick check: +2. Up to {DAILY_CAP} learning karma a day, and karma raises how far your own posts reach.
          {!user ? <> <Link href="/auth?mode=signup&next=/learn" className="font-bold text-ab-ink hover:underline">Join to start your streak.</Link></> : null}
        </p>
      </section>

      <section className="border-b border-ab-line px-5 py-6 md:px-8">
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-extrabold text-ab-text">Today&apos;s quest</h2>
          <span className="text-[13px] font-bold text-ab-muted">{questDone}/{quest.length || 3}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ab-surf"><div className="h-full rounded-full bg-ab-accent transition-all" style={{ width: `${(questDone / Math.max(1, quest.length)) * 100}%` }} /></div>
        <ul className="mt-4 grid gap-2">
          {wire === null ? [0, 1, 2].map((k) => <li key={k} className="ab-skeleton h-20 rounded-2xl" />) : quest.map((q) => {
            const done = isDone(l, q.ref);
            return (
              <li key={q.ref}>
                <Link href={hrefFor(q.ref)} className={`flex items-start gap-3 rounded-2xl border p-4 transition-colors hover:bg-ab-text/[0.03] ${done ? "border-ab-accent/50" : "border-ab-line"}`}>
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${done ? "bg-ab-accent text-ab-onaccent" : "bg-ab-accent/10 text-ab-ink"}`}>{done ? <Check className="h-5 w-5" /> : <q.icon className="h-5 w-5" />}</span>
                  <div className="min-w-0">
                    <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-ab-muted">{q.label}</p>
                    <p className="mt-0.5 text-[16px] font-bold leading-6 text-ab-text">{q.title}</p>
                    {q.summary ? <p className="mt-1 line-clamp-2 text-[14px] leading-5 text-ab-muted">{q.summary}</p> : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <LineageLeague />

      <section className="px-5 py-6 md:px-8">
        <h2 className="text-[20px] font-extrabold text-ab-text">Paths</h2>
        <p className="mt-1 text-[14px] text-ab-muted">Short journeys, in order. Finish one to earn its badge.</p>
        <ul className="mt-4 grid gap-3">
          {PATHS.map((p) => {
            const n = p.steps.filter((s) => isDone(l, s.ref)).length;
            const next = p.steps.find((s) => !isDone(l, s.ref));
            const complete = n === p.steps.length;
            return (
              <li key={p.id} className="rounded-2xl border border-ab-line p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[17px] font-extrabold leading-6 text-ab-text">{p.title}</p>
                    <p className="mt-1 text-[14px] leading-5 text-ab-muted">{p.blurb}</p>
                  </div>
                  {complete ? <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold text-white" style={{ background: p.color }}>{p.badge}</span> : <span className="shrink-0 text-[13px] font-bold text-ab-muted">{n}/{p.steps.length}</span>}
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ab-surf"><div className="h-full rounded-full transition-all" style={{ width: `${(n / p.steps.length) * 100}%`, background: p.color }} /></div>
                <ol className="mt-3 space-y-1">
                  {p.steps.map((s, i) => {
                    const d = isDone(l, s.ref);
                    return (
                      <li key={s.ref}>
                        <Link href={hrefFor(s.ref)} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5 text-[14px] hover:bg-ab-text/[0.04]">
                          <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${d ? "text-white" : "border border-ab-line2 text-ab-muted"}`} style={d ? { background: p.color } : undefined}>{d ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
                          <span className={d ? "text-ab-muted line-through decoration-ab-muted/50" : s.ref === next?.ref ? "font-bold text-ab-text" : "text-ab-text"}>{s.title}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}

function Stat({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-2xl border border-ab-line p-3 text-center">
      <div className="flex justify-center">{icon}</div>
      <p className="mt-1 text-[22px] font-black leading-7 text-ab-text">{value}</p>
      <p className="text-[12px] text-ab-muted">{label}</p>
    </div>
  );
}
