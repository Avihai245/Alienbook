"use client";
// /sound: Sound Healing. Sessions are synthesized live in the browser with WebAudio, next to a few composed pieces from
// public/audio; there are no listener counts. Likes, recents and volume are this device's preferences only.
// The page asks one question first (how do you feel?), then offers every kind of sound as a picture.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Gamepad2, Pause, Play } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { practiceDone, useLearning } from "@/features/learn/learning";
import { ScreenHeader } from "@/features/extras/shared/ui";
import { SoundResearch } from "./SoundResearch";
import { SoundArt, kindOf, soundCover } from "./SoundArt";
import { TRACKS, VIDEOS, trackArt, trackById, trackScene, type Category, type Track } from "./sound-engine";
import { hydratePlayer, level, play, setOpen, setScene, setWatch, toggle, usePlayer } from "./player";

type View = Category | "videos" | "breathe";
/** Every section, with the track whose picture stands for it. */
const CATS: [View, string, string, string][] = [
  ["songs", "Healing songs", "Real melodies: piano, handpan, flute and harp", "homecoming"], ["breathe", "Breathe along", "The sound rises and falls. Breathe with it", "sixbreaths"],
  ["sleep", "Deep sleep", "Wind down for the night", "moon"], ["calm", "Calm and unwind", "Slow down and settle", "ocean"],
  ["focus", "Focus and flow", "Study, work and create", "focus"], ["energy", "Raise your energy", "Wake up body and mind", "ignite"],
  ["lift", "Lift your mood", "For low, heavy days", "sun"], ["mind", "Train your mind", "Music to think, study and play by", "clearmind"],
  ["third-eye", "Train your third eye", "Gazing, breath and inner vision", "innereye"], ["chakra", "Chakra journey", "Seven centres, root to crown", "ch3"],
  ["frequency", "Solfeggio frequencies", "The scale of ancient chant", "432"], ["cosmic", "Cosmic sound chambers", "Lineage sound worlds", "pleia"],
  ["videos", "Healing videos", "Music with a living picture", "candle"],
];
const MOODS: [Category, string, string, string][] = [
  ["lift", "Low or sad", "Lift me up", "sun"], ["calm", "Stressed", "Calm me down", "calm"],
  ["calm", "Anxious", "Slow my breath", "anx"], ["sleep", "Can't sleep", "Help me rest", "delta"],
  ["energy", "Tired", "Give me energy", "solar"], ["focus", "Distracted", "Help me focus", "study"],
  ["frequency", "Stuck", "Clear my head", "741"], ["chakra", "Out of balance", "Ground me", "ch0"],
];
const THIRD_EYE: [string, string, string][] = [
  ["anx", "Breathe 4-7-8", "Follow the sound in, hold, and out"],
  ["852", "Rest on 852 Hz", "One steady tone, eyes closed"],
  ["dualnback", "Hold two things at once", "Dual N-Back, a demanding attention game"],
];
const THIRD_QUEUE = ["anx", "852", "ch5", "om"].map((id) => trackById(id)!);
const BREATHE = TRACKS.filter((t) => t.breath);
const tracksOf = (k: View): Track[] => (k === "breathe" ? BREATHE : k === "videos" ? VIDEOS.map((v) => trackById(v.track)).filter((t): t is Track => !!t) : TRACKS.filter((t) => t.cat === k));
const H2 = "text-[23px] font-extrabold leading-7 tracking-[-0.02em] text-ab-text";

/** Three bars that dance while a track plays. */
const Bars = () => <span aria-hidden className="ab-bars flex h-5 items-end gap-[3px]"><i /><i /><i /></span>;

function Row({ children, label }: { children: ReactNode; label: string }) {
  const row = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const measure = useCallback(() => { const e = row.current; if (e) setEdge({ l: e.scrollLeft > 8, r: e.scrollLeft + e.clientWidth < e.scrollWidth - 8 }); }, []);
  useEffect(() => { measure(); window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }, [measure]);
  const go = (d: number) => { const e = row.current; if (e) e.scrollBy({ left: d * e.clientWidth * 0.8, behavior: "smooth" }); };
  const arrow = "absolute top-[calc(50%-48px)] z-10 hidden h-11 w-11 items-center justify-center rounded-full bg-ab-text text-ab-bg shadow-xl transition-transform hover:scale-110 [@media(pointer:fine)]:flex";
  return (
    <div className="relative mt-3">
      {edge.l ? <button onClick={() => go(-1)} aria-label={`Back in ${label}`} className={`${arrow} left-2`}><ChevronLeft className="h-6 w-6" /></button> : null}
      <ul ref={row} onScroll={measure} className="ab-noscroll flex snap-x scroll-pl-4 gap-3.5 overflow-x-auto px-4 pb-1">{children}</ul>
      {edge.r ? <button onClick={() => go(1)} aria-label={`More in ${label}`} className={`${arrow} right-2`}><ChevronRight className="h-6 w-6" /></button> : null}
    </div>
  );
}

function Card({ t, q, on }: { t: Track; q: Track[]; on: boolean }) {
  const k = kindOf(t);
  return (
    <button onClick={() => play(t, q)} aria-label={`${on ? "Pause" : "Play"} ${t.title}. ${k.label}, ${t.durLabel}`} aria-pressed={on} className="group block w-full text-left">
      <span className={`relative block aspect-square overflow-hidden rounded-2xl ${on ? "ring-4 ring-ab-accent" : ""}`}>
        <SoundArt track={t} className="transition-transform duration-500 ease-out group-hover:scale-[1.06]" />
        <span className={`absolute bottom-2 right-2 flex h-12 w-12 items-center justify-center rounded-full bg-white text-black shadow-lg transition-all duration-200 ${on ? "" : "translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-90"}`}>{on ? <Bars /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" strokeWidth={0} />}</span>
      </span>
      <span className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold text-ab-muted"><k.icon aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />{k.label} · {t.durLabel}</span>
      <span className="mt-0.5 block text-[15px] font-extrabold leading-[19px] text-ab-text [text-wrap:balance]">{t.title}</span>
    </button>
  );
}

function VideoCard({ id, title, sub, onOpen }: { id: string; title: string; sub: string; onOpen: (id: string) => void }) {
  const t = trackById(id); if (!t) return null;
  return (
    <button onClick={() => onOpen(id)} aria-label={`Watch ${title}`} className="group block w-full text-left">
      <span className="relative block aspect-video overflow-hidden rounded-2xl bg-ab-surf2">
        <img src={`/sound/${trackScene(t)}.jpg`} alt="" loading="lazy" width={640} height={360} className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]" />
        <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-black shadow-xl transition-transform group-hover:scale-110"><Play className="ml-0.5 h-6 w-6" fill="currentColor" strokeWidth={0} /></span>
        <span className="absolute bottom-2.5 right-2.5 rounded-lg bg-black/70 px-2 py-0.5 text-[13px] font-bold text-white">{t.durLabel}</span>
      </span>
      <span className="mt-2 block text-[16px] font-extrabold leading-5 text-ab-text">{title}</span><span className="block text-[14px] text-ab-muted">{sub}</span>
    </button>
  );
}

export function SoundHealing() {
  const p = usePlayer();
  const { cur: track, playing, recent, liked, error: err } = p;
  const [hour, setHour] = useState(12);
  const [day, setDay] = useState(1); // set after mount: this page is prerendered, so the date must not come from the build
  const [view, setView] = useState<View | null>(null);
  const [week, setWeek] = useState<number | null>(null);
  const disc = useRef<HTMLSpanElement>(null);
  const heardToday = practiceDone(useLearning(), "listen");
  useEffect(() => {
    setHour(new Date().getHours()); setDay(new Date().getDate()); hydratePlayer();
    const read = () => { const want = new URLSearchParams(window.location.search).get("cat"); setView(CATS.some(([k]) => k === want) ? (want as View) : null); };
    read(); window.addEventListener("popstate", read); return () => window.removeEventListener("popstate", read);
  }, []);
  useEffect(() => { // minutes listened in the last seven days, from the server
    let on = true;
    void (async () => {
      const { data: s } = await supabase().auth.getSession(); if (!s.session) return;
      const { data } = await supabase().rpc("my_practice");
      if (on) setWeek((data as { listen_minutes_week?: number } | null)?.listen_minutes_week ?? 0);
    })().catch(() => undefined);
    return () => { on = false; };
  }, [heardToday]);

  // The picture in the hero swells with the sound that is really playing.
  useEffect(() => {
    if (!playing || p.open || p.watch || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, v = 0; const el = disc.current;
    const f = () => { raf = requestAnimationFrame(f); v += (level() - v) * 0.08; if (el) el.style.transform = `scale(${1 + Math.min(1, v) * 0.09})`; };
    raf = requestAnimationFrame(f);
    return () => { cancelAnimationFrame(raf); if (el) el.style.transform = ""; };
  }, [playing, p.open, p.watch, view]);

  const greeting = hour < 5 ? "Rest deeply tonight" : hour < 12 ? "Good morning" : hour < 18 ? "Slow down for a minute" : "Unwind and let go";
  const heroT = useMemo(() => track ?? (hour >= 21 || hour < 5 ? trackById("delta")! : TRACKS[(day * 7) % TRACKS.length]), [track, hour, day]);
  const isOn = (t: Track) => track?.id === t.id && playing;
  const pick = (k: View | null) => { setView(k); window.history.pushState(null, "", k ? `/sound?cat=${k}` : "/sound"); window.scrollTo({ top: 0 }); };
  const openVideo = (id: string) => { const t = trackById(id); if (!t) return; if (track?.id !== id || !playing) play(t, tracksOf("videos")); setScene(null); setWatch(true); };
  const byId = (ids: string[]) => ids.map((id) => trackById(id)).filter((t): t is Track => !!t);
  const shelf = (title: string, sub: string | null, q: Track[], all?: View) => (
    <section className="ab-reveal pt-9" aria-label={title}>
      <div className="flex items-end justify-between gap-3 px-4"><div className="min-w-0"><h2 className={H2}>{title}</h2>{sub ? <p className="text-[14px] text-ab-muted">{sub}</p> : null}</div>
        {all ? <button onClick={() => pick(all)} aria-label={`See all ${title}`} className="h-10 shrink-0 rounded-full px-3 text-[14px] font-bold text-ab-ink hover:bg-ab-text/[0.06]">See all {q.length}</button> : null}</div>
      <Row label={title}>{q.map((t) => <li key={t.id} className="w-[156px] shrink-0 snap-start sm:w-[176px]"><Card t={t} q={q} on={isOn(t)} /></li>)}</Row>
    </section>
  );
  const thirdEye = (
    <section className="px-4 pt-9">
      <h2 className={H2}>The third eye practice</h2>
      <p className="text-[14px] text-ab-muted">Many traditions place inner sight between the brows. Three steps: settle the breath, rest on one tone, then train attention.</p>
      <ol className="mt-3 grid gap-2.5 sm:grid-cols-3">
        {THIRD_EYE.map(([id, h, sub], i) => {
          const t = trackById(id), on = !!t && isOn(t);
          const cls = "group flex w-full items-center gap-3.5 rounded-2xl border border-ab-line bg-ab-surf p-2.5 text-left transition-colors hover:border-ab-line2 sm:block sm:p-3";
          const inner = <><span className="relative block h-20 w-20 shrink-0 overflow-hidden rounded-xl sm:h-auto sm:w-full sm:aspect-[4/3]">{t ? <SoundArt track={t} className="transition-transform duration-500 group-hover:scale-105" /> : <img src="/games/dualnback.webp" alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />}<span className="absolute left-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[14px] font-extrabold text-black">{on ? <Bars /> : i + 1}</span></span><span className="min-w-0 sm:mt-2.5 sm:block"><span className="block text-[16px] font-extrabold leading-5 text-ab-text">{h}</span><span className="mt-0.5 block text-[14px] leading-[18px] text-ab-muted">{sub}</span></span></>;
          return <li key={id}>{t ? <button onClick={() => play(t, THIRD_QUEUE)} aria-pressed={on} className={cls}>{inner}</button> : <Link href={`/games?game=${id}`} className={cls}>{inner}</Link>}</li>;
        })}
      </ol>
    </section>
  );

  if (view) {
    const c = CATS.find(([k]) => k === view)!, q = tracksOf(view), rep = trackById(c[3])!, on = playing && !!track && q.some((t) => t.id === track.id);
    return (
      <main className="min-h-screen w-full pb-16 md:border-x md:border-ab-line">
        <ScreenHeader title="Sound" />
        <div className="px-4 pt-4">
          <button onClick={() => pick(null)} className="-ml-2 flex h-11 items-center gap-1 rounded-full px-2 text-[15px] font-bold text-ab-text2 hover:bg-ab-text/[0.06]"><ChevronLeft className="h-5 w-5" strokeWidth={2} />All sounds</button>
          <div className="ab-in relative mt-1 flex min-h-[320px] items-end overflow-hidden rounded-3xl text-white sm:min-h-[270px]" style={{ background: trackArt(rep) }}>
            <span aria-hidden className="absolute inset-0 scale-125 blur-2xl"><SoundArt track={rep} eager /></span><span aria-hidden className="absolute inset-0 bg-black/45" />
            <span aria-hidden className="absolute right-0 top-0 aspect-square h-[190px] [mask-image:radial-gradient(closest-side,#000_62%,transparent)] sm:h-[300px] sm:-top-3"><SoundArt track={rep} eager /></span>
            <div className="relative flex w-full flex-col items-start gap-4 p-5">
              <div className="min-w-0 sm:max-w-[290px]"><h2 className="text-[34px] font-extrabold leading-9 tracking-[-0.03em]">{c[1]}</h2><p className="mt-1 text-[16px] font-medium text-white/85">{c[2]}</p></div>
              <div className="flex gap-2">
                {view === "mind" || view === "third-eye" ? <Link href={`/games?goal=${view}`} className="flex h-12 items-center gap-2 rounded-full bg-black/60 px-5 text-[15px] font-bold text-white hover:bg-black/80 hover:text-white"><Gamepad2 className="h-5 w-5" strokeWidth={2} />Games</Link> : null}
                <button onClick={() => (view === "videos" ? openVideo(q[0].id) : on ? toggle() : play(q[0], q))} className="flex h-12 items-center gap-2 rounded-full bg-[#d3f82b] px-6 text-[16px] font-extrabold text-black transition-transform hover:scale-105 active:scale-95">{on && view !== "videos" ? <Pause className="h-5 w-5" fill="currentColor" strokeWidth={0} /> : <Play className="h-5 w-5" fill="currentColor" strokeWidth={0} />}{on && view !== "videos" ? "Pause" : "Play all"}</button>
              </div>
            </div>
          </div>
        </div>
        {view === "third-eye" ? thirdEye : null}
        {view === "videos" ? <ul className="mt-6 grid gap-5 px-4 sm:grid-cols-2">{VIDEOS.map((v, i) => <li key={v.track} className="ab-in" style={{ animationDelay: `${i * 40}ms` }}><VideoCard id={v.track} title={v.title} sub={v.sub} onOpen={openVideo} /></li>)}</ul>
          : <ul className="mt-6 grid grid-cols-2 gap-x-3.5 gap-y-6 px-4 sm:grid-cols-3">{q.map((t, i) => <li key={t.id} className="ab-in" style={{ animationDelay: `${Math.min(i, 9) * 40}ms` }}><Card t={t} q={q} on={isOn(t)} /><p className="mt-1 text-[13px] leading-[17px] text-ab-muted">{t.desc}</p></li>)}</ul>}
        {err ? <p role="alert" className="px-4 pt-4 text-[14px] font-semibold text-ab-danger">{err}</p> : null}
      </main>
    );
  }

  const hk = kindOf(heroT);
  return (
    <main className="min-h-screen w-full pb-16 md:border-x md:border-ab-line">
      <header className="relative overflow-hidden bg-[#07060d] text-white">
        <span aria-hidden className="absolute inset-0 scale-125 opacity-60 blur-3xl"><img key={heroT.id} src={soundCover(heroT.id)} alt="" className="ab-fade h-full w-full object-cover" /></span>
        <span aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/45 to-black" />
        <div className="relative flex flex-col-reverse items-center gap-4 px-5 pb-6 pt-6 sm:flex-row sm:gap-8 sm:px-7 sm:pb-10 sm:pt-10">
          <div className="w-full min-w-0 flex-1 text-center sm:text-left">
            <h1 className="text-[36px] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-[46px]">{greeting}</h1>
            <p className="mt-4 text-[14px] font-bold text-white/75">{track ? (playing ? "Playing now" : "Paused") : "Today's sound"}</p>
            <p className="text-[21px] font-extrabold leading-6">{heroT.title}</p>
            <p className="mt-0.5 flex items-center justify-center gap-1.5 text-[14px] font-semibold text-white/75 sm:justify-start"><hk.icon aria-hidden className="h-4 w-4" />{hk.label} · {heroT.durLabel}</p>
            <div className="mt-5 flex justify-center gap-2.5 sm:justify-start">
              <button onClick={() => (track ? toggle() : play(heroT))} className="flex h-14 items-center gap-2.5 rounded-full bg-[#d3f82b] px-7 text-[18px] font-extrabold text-black transition-transform hover:scale-[1.03] active:scale-95">
                {track && playing ? <Pause className="h-5 w-5" fill="currentColor" strokeWidth={0} /> : <Play className="h-5 w-5" fill="currentColor" strokeWidth={0} />}{track && playing ? "Pause" : track ? "Resume" : "Play"}
              </button>
              {track ? <button onClick={() => setOpen(true)} className="h-14 whitespace-nowrap rounded-full bg-white/15 px-5 text-[16px] font-bold hover:bg-white/25">Open player</button> : null}
            </div>
            <p className="mt-4 text-[14px] font-semibold text-white/80">{heardToday ? "Today's stillness is done." : "Listen for 3 minutes today for +3 karma."}{week ? ` ${week} ${week === 1 ? "minute" : "minutes"} this week.` : ""}</p>
            {err ? <p role="alert" className="mt-3 text-[14px] font-semibold">{err}</p> : null}
          </div>
          <span ref={disc} aria-hidden className="block w-[min(44vw,190px)] shrink-0 will-change-transform sm:w-[250px]"><span key={heroT.id} className="ab-in block aspect-square overflow-hidden rounded-3xl shadow-[0_24px_70px_rgba(0,0,0,.6)] ring-1 ring-white/20"><SoundArt track={heroT} eager /></span></span>
        </div>
      </header>

      <section className="px-4 pt-6">
        <h2 className={H2}>How do you feel right now?</h2>
        <p className="text-[14px] text-ab-muted">Tap one and the sound starts.</p>
        <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {MOODS.map(([cat, l, sub, id]) => {
            const t = trackById(id)!, on = isOn(t);
            return (
              <li key={l}><button onClick={() => play(t, TRACKS.filter((x) => x.cat === cat))} aria-pressed={on} className={`group relative block aspect-[5/4] w-full overflow-hidden bg-black rounded-2xl text-left text-white transition-transform hover:-translate-y-0.5 active:scale-[0.97] sm:aspect-square ${on ? "ring-4 ring-ab-accent" : ""}`}>
                <SoundArt track={t} eager className="absolute inset-x-0 -top-[13%] transition-transform duration-500 group-hover:scale-105" /><span className="absolute inset-0 bg-gradient-to-t from-black via-black/20 via-55% to-transparent" />
                {on ? <span className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-white text-black"><Bars /></span> : null}
                <span className="absolute inset-x-3 bottom-2.5"><span className="block text-[18px] font-extrabold leading-5">{l}</span><span className="block text-[13px] font-semibold text-white/85">{sub}</span></span>
              </button></li>
            );
          })}
        </ul>
      </section>

      <section className="px-4 pt-9">
        <h2 className={H2}>All sounds</h2>
        <p className="text-[14px] text-ab-muted">Pick a kind to see everything in it.</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {CATS.map(([k, title, sub, id]) => (
            <li key={k}><button onClick={() => pick(k)} className="group flex w-full items-center gap-3.5 rounded-2xl bg-ab-surf p-2 pr-3 text-left transition-colors hover:bg-ab-surf2">
              <span className="h-[68px] w-[68px] shrink-0 overflow-hidden rounded-xl"><SoundArt track={trackById(id)!} className="transition-transform duration-500 group-hover:scale-110" /></span>
              <span className="min-w-0 flex-1"><span className="block text-[16px] font-extrabold leading-5 text-ab-text">{title}</span><span className="mt-0.5 block text-[13px] leading-[17px] text-ab-muted">{sub}</span></span>
              <span className="flex shrink-0 items-center gap-1 text-[14px] font-bold text-ab-muted">{tracksOf(k).length}<ChevronRight aria-hidden className="h-5 w-5 transition-transform group-hover:translate-x-0.5" /></span>
            </button></li>
          ))}
        </ul>
      </section>

      {recent.length ? shelf("Jump back in", null, byId(recent)) : null}
      {liked.length ? shelf("Liked sounds", null, byId(liked)) : null}
      {shelf("Healing songs", "Real melodies: piano, handpan, flute and harp", tracksOf("songs"), "songs")}

      <section className="ab-reveal pt-9" aria-label="Healing videos">
        <div className="flex items-end justify-between gap-3 px-4"><div><h2 className={H2}>Healing videos</h2><p className="text-[14px] text-ab-muted">Music with a living picture that moves with the sound.</p></div><button onClick={() => pick("videos")} aria-label="See all Healing videos" className="h-10 shrink-0 rounded-full px-3 text-[14px] font-bold text-ab-ink hover:bg-ab-text/[0.06]">See all {VIDEOS.length}</button></div>
        <Row label="Healing videos">{VIDEOS.map((v) => <li key={v.track} className="w-[276px] shrink-0 snap-start"><VideoCard id={v.track} title={v.title} sub={v.sub} onOpen={openVideo} /></li>)}</Row>
      </section>

      {shelf("Breathe along", "The sound rises and falls. Breathe with it.", BREATHE, "breathe")}
      {thirdEye}
      {shelf("Deep sleep", "Wind down for the night", tracksOf("sleep"), "sleep")}

      <SoundResearch />

      <p className="px-6 pt-8 text-center text-[13px] text-ab-muted">Songs marked By Alienbook are our own. <Link href="/about/editorial" className="font-semibold text-ab-text! underline!">How we make them</Link>. These sessions support relaxation and mood. They are not a medical treatment. If you are struggling, please also reach out to a professional or someone you trust.</p>
    </main>
  );
}
