"use client";
// /sound — Sound Healing (port of SoundHealing.dc.html). Sessions are synthesized live in the browser with WebAudio,
// next to a few composed pieces from public/audio; there are no listener counts. Likes, recents and volume are this
// device's preferences only.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AudioLines, Brain, Gamepad2, Pause, Play } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { practiceDone, useLearning } from "@/features/learn/learning";
import { SoundResearch } from "./SoundResearch";
import { TRACKS, VIDEOS, trackArt, trackById, trackColor, trackScene, type Category, type Track } from "./sound-engine";
import { hydratePlayer, level, play, setScene, setWatch, toggle, usePlayer } from "./player";

const CATS: [Category, string, string][] = [
  ["songs", "Healing songs", "Real melodies: piano, handpan, flute and harp"], ["mind", "Train your mind", "Music to think, study and play by"], ["third-eye", "Train your third eye", "Gazing, breath and inner vision"],
  ["lift", "Lift your mood", "For low, heavy days"], ["calm", "Calm and unwind", "Slow your breath and settle"], ["sleep", "Deep sleep", "Wind down for the night"],
  ["energy", "Raise your energy", "Wake up body and mind"], ["focus", "Focus and flow", "Study, work and create"], ["frequency", "Solfeggio frequencies", "The scale of ancient chant"],
  ["chakra", "Chakra journey", "Seven centres, root to crown"], ["cosmic", "Cosmic sound chambers", "Lineage sound worlds"],
];
const MOODS: [Category, string, string, string][] = [
  ["lift", "Low or sad", "Lift me up", "linear-gradient(135deg,#f59e0b,#db2777)"], ["calm", "Stressed", "Calm me down", "linear-gradient(135deg,#0ea5e9,#4338ca)"],
  ["calm", "Anxious", "Slow my breath", "linear-gradient(135deg,#14b8a6,#0f766e)"], ["sleep", "Can't sleep", "Help me rest", "linear-gradient(135deg,#312e81,#0f172a)"],
  ["energy", "Tired", "Give me energy", "linear-gradient(135deg,#84cc16,#15803d)"], ["focus", "Distracted", "Help me focus", "linear-gradient(135deg,#6366f1,#7c3aed)"],
  ["frequency", "Stuck", "Raise my frequency", "linear-gradient(135deg,#a855f7,#ec4899)"], ["chakra", "Out of balance", "Realign me", "linear-gradient(135deg,#ef4444,#8b5cf6)"],
];
const CHIPS: [string, string][] = [["all", "All"], ["videos", "Healing videos"], ...CATS.map(([k, t]): [string, string] => [k, t])];
const THIRD_EYE: [string, string, string][] = [
  ["anx", "Breathe 4-7-8", "Follow the sound in, hold, and out"],
  ["852", "Rest on 852 Hz", "One steady tone, eyes closed"],
  ["dualnback", "Hold two things at once", "Dual N-Back, a demanding attention game"],
];
const THIRD_QUEUE = ["anx", "852", "ch5", "om"].map((id) => trackById(id)!);

export function SoundHealing() {
  const viz = useRef<HTMLCanvasElement>(null);
  const p = usePlayer();
  const { cur: track, playing, recent, liked, error: err } = p;
  const cur = track?.id ?? null;
  const [hour, setHour] = useState(12);
  const [day, setDay] = useState(1); // set after mount: this page is prerendered, so the date must not come from the build
  const chips = useRef<HTMLDivElement>(null);
  const [view, setView] = useState("all"); // which category is shown
  const [week, setWeek] = useState<number | null>(null);
  const l = useLearning();
  const heardToday = practiceDone(l, "listen");
  useEffect(() => { setHour(new Date().getHours()); setDay(new Date().getDate()); hydratePlayer(); const want = new URLSearchParams(window.location.search).get("cat"); if (want && CHIPS.some(([k]) => k === want)) setView(want); }, []);
  useEffect(() => { // minutes listened in the last seven days, from the server
    let on = true;
    void (async () => {
      const { data: s } = await supabase().auth.getSession(); if (!s.session) return;
      const { data } = await supabase().rpc("my_practice");
      if (on) setWeek((data as { listen_minutes_week?: number } | null)?.listen_minutes_week ?? 0);
    })().catch(() => undefined);
    return () => { on = false; };
  }, [heardToday]);

  // Hero visualizer driven by the analyser level.
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const el = viz.current; if (!el) return;
      const r = el.getBoundingClientRect();
      if (el.width !== Math.round(r.width) || el.height !== Math.round(r.height)) { el.width = Math.round(r.width); el.height = Math.round(r.height); }
      const x = el.getContext("2d"); if (!x) return;
      const W = el.width, H = el.height, tm = performance.now() / 1000; x.clearRect(0, 0, W, H);
      const lvl = level(); const col = track ? trackColor(track) : "#d3f82b";
      for (let k = 0; k < 4; k++) {
        x.beginPath();
        for (let i = 0; i <= W; i += 6) { const y = H * 0.62 + Math.sin(i / (90 + k * 30) + tm * (0.6 + k * 0.25)) * 26 * lvl * (1 + k * 0.4) + Math.sin(i / 37 + tm * 1.7) * 6 * lvl; if (i) x.lineTo(i, y); else x.moveTo(i, y); }
        x.strokeStyle = col; x.globalAlpha = 0.18 + (0.12 * (3 - k)) / 3; x.lineWidth = 1.5; x.stroke();
      }
      x.globalAlpha = 1;
    };
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!reduce && !p.open && !p.watch) loop();
    return () => cancelAnimationFrame(raf);
  }, [track, p.open, p.watch]);

  const greeting = hour < 5 ? "Rest deeply tonight" : hour < 12 ? "Good morning. Tune your day." : hour < 18 ? "Slow down for a minute" : "Unwind and let go";
  const heroT = useMemo(() => track ?? (hour >= 21 || hour < 5 ? trackById("delta")! : TRACKS[(day * 7) % TRACKS.length]), [track, hour, day]);
  const art = (t: Track) => ({ background: trackArt(t) });

  const pick = (k: string) => { setView(k); if ((chips.current?.getBoundingClientRect().top ?? 0) < 0) chips.current?.scrollIntoView(); window.history.replaceState(null, "", k === "all" ? "/sound" : `/sound?cat=${k}`); };
  const videoTracks = VIDEOS.map((v) => trackById(v.track)).filter((t): t is Track => !!t);
  const openVideo = (id: string) => { const t = trackById(id); if (!t) return; if (cur !== id || !playing) play(t, videoTracks); setScene(null); setWatch(true); };

  const card = (t: Track, q: Track[]) => {
    const on = cur === t.id && playing;
    return (
      <button key={t.id} onClick={() => play(t, q)} aria-label={`${on ? "Pause" : "Play"} ${t.title}`} aria-pressed={on} className="group w-[168px] shrink-0 snap-start text-left">
        <div className="relative aspect-square overflow-hidden rounded-xl bg-ab-surf2">
          <div className="absolute inset-0 transition-transform duration-700 group-hover:scale-[1.07]" style={art(t)} />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/5 to-transparent" />
          <span className="absolute left-2.5 top-2.5 rounded-md bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur">{t.hzLabel}</span>
          <span className={`absolute bottom-2.5 right-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent shadow-lg transition-all ${on ? "opacity-100" : "translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}>{on ? <Pause className="h-5 w-5" strokeWidth={2.5} /> : <Play className="h-5 w-5" strokeWidth={2.5} />}</span>
        </div>
        <p className="mt-2 line-clamp-2 text-[14px] font-bold leading-[18px] text-ab-text">{t.title}</p>
        <p className="mt-0.5 line-clamp-1 text-[12px] text-ab-muted">{t.durLabel} · {t.desc}</p>
      </button>
    );
  };

  return (
    <main className="min-h-screen w-full pb-16 md:border-x md:border-ab-line">
      <header className="relative overflow-hidden border-b border-ab-line">
        <div className="absolute inset-0" style={{ background: trackArt(heroT) }} />
        <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/55 to-ab-bg" />
        <canvas ref={viz} aria-hidden className="absolute inset-0 h-full w-full opacity-80" />
        <div className="relative px-5 pb-8 pt-10 sm:px-8 sm:pt-14">
          <p className="text-[12px] font-bold uppercase tracking-[0.22em] text-white/80">Breath &amp; Sound</p>
          <h1 className="mt-2 max-w-[620px] text-[40px] font-extrabold leading-[42px] tracking-[-0.035em] text-white sm:text-[56px] sm:leading-[58px]">{greeting}</h1>
          <p className="mt-3 max-w-[520px] text-[16px] leading-6 text-white/80">Healing songs, frequencies and singing bowls, with living pictures to watch. Start one and keep exploring: it plays on while you read.</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button onClick={() => (track ? toggle() : play(heroT))} className="flex h-14 items-center gap-2.5 rounded-full bg-ab-accent px-7 text-[17px] font-extrabold text-ab-onaccent transition-transform hover:scale-[1.03] active:scale-95">
              {track && playing ? <Pause className="h-5 w-5" strokeWidth={2.5} /> : <Play className="h-5 w-5" strokeWidth={2.5} />}{track && playing ? "Pause" : track ? "Resume" : "Play"}
            </button>
            <div className="min-w-0"><p className="truncate text-[15px] font-bold text-white">{track ? "Now playing · " : "Today's frequency · "}{heroT.title}</p><p className="text-[13px] text-white/70">{heroT.hzLabel} · {heroT.desc}</p></div>
          </div>
          <p className="mt-4 text-[13px] font-semibold text-white/80">{heardToday ? "Today's stillness is done." : "Listen for 3 minutes today for +3 karma."}{week ? ` ${week} ${week === 1 ? "minute" : "minutes"} this week.` : ""}</p>
          {err ? <p role="alert" className="mt-4 text-[13px] font-semibold text-white">{err}</p> : null}
        </div>
      </header>

      <div ref={chips} className="scroll-mt-[53px] md:scroll-mt-0" />
      <div className="ab-noscroll sticky top-[53px] z-20 flex gap-1.5 overflow-x-auto border-b border-ab-line bg-ab-bg/95 px-4 py-2.5 backdrop-blur-xl sm:px-6 md:top-0" role="group" aria-label="Categories">
        {CHIPS.map(([k, l]) => <button key={k} aria-pressed={view === k} onClick={() => pick(k)} className={`h-9 shrink-0 rounded-full px-4 text-[14px] font-semibold transition-colors ${view === k ? "bg-ab-text text-ab-bg" : "bg-ab-surf2 text-ab-text2 hover:bg-ab-text/[0.08]"}`}>{l}</button>)}
      </div>

      {view === "all" || view === "videos" ? (
        <section className="pt-6">
          <div className="px-4 pb-3 sm:px-6"><h2 className="text-[21px] font-extrabold tracking-[-0.02em] text-ab-text">Healing videos</h2><p className="text-[13px] text-ab-muted">Music with a living picture. It moves with the sound and never repeats.</p></div>
          <div className={view === "videos" ? "grid gap-4 px-4 sm:grid-cols-2 sm:px-6" : "ab-noscroll flex snap-x scroll-px-4 gap-3 sm:scroll-px-6 overflow-x-auto px-4 pb-1 sm:px-6"}>
            {VIDEOS.map((v) => {
              const t = trackById(v.track); if (!t) return null;
              return (
                <button key={v.track} onClick={() => openVideo(v.track)} aria-label={`Watch ${v.title}`} className={`group text-left ${view === "videos" ? "min-w-0" : "w-[276px] shrink-0 snap-start"}`}>
                  <span className="relative block aspect-video overflow-hidden rounded-2xl bg-ab-surf2">
                    <img src={`/sound/${trackScene(t)}.jpg`} alt="" loading="lazy" width={640} height={360} className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]" />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                    <span className="absolute bottom-2.5 left-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent shadow-lg transition-transform group-hover:scale-110"><Play className="h-5 w-5" strokeWidth={2.5} /></span>
                    <span className="absolute bottom-3 right-3 rounded-md bg-black/60 px-2 py-0.5 text-[12px] font-bold text-white">{t.durLabel}</span>
                  </span>
                  <span className="mt-2 block text-[15px] font-bold leading-5 text-ab-text">{v.title}</span><span className="block text-[13px] text-ab-muted">{v.sub}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {view === "all" ? <section className="px-4 pt-7 sm:px-6">
        <h2 className="text-[21px] font-extrabold tracking-[-0.02em] text-ab-text">How do you feel right now?</h2>
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {MOODS.map(([cat, l, sub, g]) => (
            <button key={l} onClick={() => { const q = TRACKS.filter((t) => t.cat === cat); play(q[Math.floor(Math.random() * q.length)], q); }} className="relative flex h-[84px] flex-col items-start justify-end overflow-hidden rounded-xl p-3 text-left transition-transform hover:scale-[1.02] active:scale-95" style={{ background: g }}>
              <span className="relative text-[16px] font-extrabold leading-5 text-white">{l}</span><span className="relative mt-0.5 text-[12px] font-semibold text-white/80">{sub}</span>
            </button>
          ))}
        </div>
      </section> : null}

      {view === "all" || view === "third-eye" ? (<section className="px-4 pt-7 sm:px-6">
        <h2 className="text-[21px] font-extrabold tracking-[-0.02em] text-ab-text">The third eye practice</h2>
        <p className="text-[13px] text-ab-muted">Many traditions place inner sight between the brows. Three steps: settle the breath, rest on one tone, then train attention.</p>
        <ol className="mt-3 grid gap-2.5 sm:grid-cols-3">
          {THIRD_EYE.map(([id, h, sub], i) => {
            const t = trackById(id), on = cur === id && playing;
            const inner = <><span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent">{on ? <Pause className="h-5 w-5" strokeWidth={2.5} /> : t ? <Play className="h-5 w-5" strokeWidth={2.5} /> : <Brain className="h-5 w-5" strokeWidth={2.5} />}</span><span className="min-w-0"><span className="block text-[15px] font-bold text-ab-text">{i + 1}. {h}</span><span className="block text-[13px] leading-[18px] text-ab-muted">{sub}</span></span></>;
            const cls = "flex min-h-[72px] w-full items-center gap-3 rounded-xl border border-ab-line bg-ab-surf p-3 text-left transition-colors hover:bg-ab-surf2";
            return <li key={id}>{t ? <button onClick={() => play(t, THIRD_QUEUE)} aria-pressed={on} className={cls}>{inner}</button> : <Link href={`/games?game=${id}`} className={cls}>{inner}</Link>}</li>;
          })}
        </ol>
      </section>) : null}

      {view === "all" && recent.length ? (
        <section className="pt-7">
          <h2 className="px-4 pb-3 text-[21px] font-extrabold tracking-[-0.02em] text-ab-text sm:px-6">Jump back in</h2>
          <div className="ab-noscroll flex gap-3 overflow-x-auto px-4 pb-1 sm:px-6">
            {recent.map((id) => trackById(id)).filter((t): t is Track => !!t).map((t) => (
              <button key={t.id} onClick={() => play(t)} className="flex w-[260px] shrink-0 items-center gap-3 overflow-hidden rounded-xl bg-ab-surf pr-3 text-left hover:bg-ab-surf2">
                <span className="h-16 w-16 shrink-0" style={art(t)} /><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-bold text-ab-text">{t.title}</span><span className="block truncate text-[12px] text-ab-muted">{t.hzLabel}</span></span>
                {cur === t.id && playing ? <AudioLines className="h-5 w-5 text-ab-ink" strokeWidth={2} /> : null}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {view === "all" && liked.length ? (
        <section className="pt-7">
          <h2 className="px-4 pb-3 text-[21px] font-extrabold tracking-[-0.02em] text-ab-text sm:px-6">Liked sounds</h2>
          <div className="ab-noscroll flex gap-3 overflow-x-auto px-4 pb-1 sm:px-6">
            {(() => { const lt = liked.map((id) => trackById(id)).filter((t): t is Track => !!t); return lt.map((t) => card(t, lt)); })()}
          </div>
        </section>
      ) : null}

      {CATS.filter(([k]) => view === "all" || view === k).map(([k, title, sub]) => {
        const q = TRACKS.filter((t) => t.cat === k);
        return (
          <section key={k} className="pt-7">
            <div className="flex items-end justify-between px-4 pb-3 sm:px-6">
              <div><h2 className="text-[21px] font-extrabold tracking-[-0.02em] text-ab-text">{title}</h2><p className="text-[13px] text-ab-muted">{sub}</p></div>
              {k === "mind" || k === "third-eye" ? <Link href={`/games?goal=${k}`} className="ml-auto mr-2 flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Gamepad2 className="h-4 w-4" strokeWidth={2} />Games</Link> : null}
              <button onClick={() => play(q[0], q)} aria-label={`Play ${title}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent transition-transform hover:scale-105 active:scale-95"><Play className="h-5 w-5" strokeWidth={2.5} /></button>
            </div>
            <div className={view === k ? "flex flex-wrap gap-x-3 gap-y-5 px-4 sm:px-6" : "ab-noscroll flex snap-x scroll-px-4 gap-3 sm:scroll-px-6 overflow-x-auto px-4 pb-1 sm:px-6"}>{q.map((t) => card(t, q))}</div>
          </section>
        );
      })}

      <SoundResearch />

      <p className="px-6 pt-8 text-center text-[12px] text-ab-muted">Composed songs are made with AI and labelled in the player. These sessions support relaxation and mood. They are not a medical treatment. If you are struggling, please also reach out to a professional or someone you trust.</p>

    </main>
  );
}
