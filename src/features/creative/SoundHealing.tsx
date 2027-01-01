"use client";
// /sound: Sound Healing. Sessions are synthesized live in the browser with WebAudio, next to a few composed pieces from
// public/audio; there are no listener counts. Likes, recents and volume are this device's preferences only.
// The page asks one question first (how do you feel?), then offers every kind of sound as a picture.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Gamepad2, Pause, Play } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { practiceDone, useLearning } from "@/features/learn/learning";
import { ScreenHeader } from "@/features/extras/shared/ui";
import { SoundResearch } from "./SoundResearch";
import { ShareButton } from "@/features/share/ShareButton";
import { siteUrl } from "@/lib/site";
import { Place } from "./Place";
import { Ripples, type Cover } from "./Ripples";
import { SoundArt, kindOf } from "./SoundArt";
import { TRACKS, VIDEOS, trackById, trackScene, type Category, type Track } from "./sound-engine";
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
/** Where the light is in the opening picture. */
const LAKE: Cover = { w: 1920, h: 1080, x: 0.785, y: 0.53, pos: 0.78 };
const display = { fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" } as const;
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

/** `start` is the sound a shared link opened. */
export function SoundHealing({ start }: { start?: string }) {
  const p = usePlayer();
  const { cur: track, playing, recent, liked, error: err } = p;
  const [hour, setHour] = useState(12);
  const [day, setDay] = useState(1); // set after mount: this page is prerendered, so the date must not come from the build
  const [view, setView] = useState<View | null>(null);
  const [week, setWeek] = useState<number | null>(null);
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

  const shared = trackById(start ?? null), heroT = track ?? shared;
  const today = hour >= 21 || hour < 5 ? trackById("delta")! : TRACKS[(day * 7) % TRACKS.length];
  const isOn = (t: Track) => track?.id === t.id && playing;
  const pick = (k: View | null) => { setView(k); window.history.pushState(null, "", k ? `/sound?cat=${k}` : "/sound"); window.scrollTo({ top: 0 }); };
  const openVideo = (id: string) => { const t = trackById(id); if (!t) return; if (track?.id !== id || !playing) play(t, tracksOf("videos")); setScene(trackScene(t)); setWatch(true); };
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
          const inner = <><span className="relative block h-20 w-20 shrink-0 overflow-hidden rounded-xl sm:h-auto sm:w-full sm:aspect-[4/3]">{t ? <SoundArt track={t} className="transition-transform duration-500 group-hover:scale-105" /> : <img src="/sound/art/figure.webp" alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />}<span className="absolute left-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[14px] font-extrabold text-black">{on ? <Bars /> : i + 1}</span></span><span className="min-w-0 sm:mt-2.5 sm:block"><span className="block text-[16px] font-extrabold leading-5 text-ab-text">{h}</span><span className="mt-0.5 block text-[14px] leading-[18px] text-ab-muted">{sub}</span></span></>;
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
          <div className="ab-in relative isolate mt-1 flex min-h-[420px] items-end overflow-hidden rounded-3xl bg-black text-white">
            <Place track={on ? track! : rep} playing={on} level={level} className="absolute inset-0 -z-20 h-full w-full" /><span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
            <div className="relative flex w-full flex-col items-start gap-4 p-5">
              <div className="min-w-0"><h2 className="text-[42px] leading-[1.02] sm:text-[54px]" style={display}>{c[1]}</h2><p className="mt-1 text-[16px] font-medium text-white/85">{c[2]}</p></div>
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

  const hk = heroT ? kindOf(heroT) : null, on = !!track && playing;
  return (
    <main className="min-h-screen w-full pb-16 md:border-x md:border-ab-line">
      <header className="relative isolate flex min-h-[min(82svh,680px)] flex-col justify-end overflow-hidden bg-[#020409] text-white sm:min-h-[640px]">
        {heroT ? <Place track={heroT} playing={on} level={level} className="absolute inset-x-0 top-0 -z-20 h-[78%]" />
          : <><img src="/sound/hero.webp" alt="" fetchPriority="high" className="absolute inset-x-0 top-0 -z-20 h-[78%] w-full object-cover object-[78%_center]" /><Ripples level={level} playing={false} cover={LAKE} className="absolute inset-x-0 top-0 -z-20 !h-[78%]" /></>}
        <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black from-[22%] via-black/45 via-45% to-transparent to-70%" />
        <div className="w-full px-5 pb-8 pt-10 sm:px-7">
          {heroT ? <p className="text-[15px] font-bold text-white/85">{track ? (playing ? "Playing now" : "Paused") : "Someone sent you a sound"}</p> : null}
          <h1 className="text-balance text-[clamp(44px,8.4vw,76px)] leading-[.98]" style={display}>{heroT ? heroT.title : "Sound healing"}</h1>
          {heroT && hk ? <p className="mt-2 flex items-center gap-1.5 text-[16px] font-semibold text-white/85"><hk.icon aria-hidden className="h-4 w-4" />{hk.label} · {heroT.durLabel}</p>
            : <p className="mt-2 max-w-[440px] text-[17px] leading-6 text-white/85">Sixty places on one distant world. Each one is a sound, here to help you rest, sleep and focus.</p>}
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button onClick={() => (track ? toggle() : play(shared ?? today))} className="flex h-14 items-center gap-2.5 rounded-full bg-[#d3f82b] px-7 text-[18px] font-extrabold text-black transition-transform hover:scale-[1.03] active:scale-95">
              {on ? <Pause className="h-5 w-5" fill="currentColor" strokeWidth={0} /> : <Play className="h-5 w-5" fill="currentColor" strokeWidth={0} />}{on ? "Pause" : track ? "Resume" : shared ? "Play" : "Play today's sound"}
            </button>
            {track ? <button onClick={() => setOpen(true)} className="h-14 whitespace-nowrap rounded-full bg-white/15 px-5 text-[16px] font-bold backdrop-blur hover:bg-white/25">Open player</button> : null}
            {heroT ? <ShareButton direct url={`${siteUrl()}/sound/${heroT.id}`} text={`Listen to ${heroT.title} with me`} className="[&>button]:h-14 [&>button]:border-white/35 [&>button]:bg-black/25 [&>button]:text-white" /> : null}
          </div>
          <p className="mt-4 text-[14px] font-semibold text-white/80">{heroT ? "" : `Today: ${today.title}. `}{heardToday ? "Today's stillness is done." : "Listen for 3 minutes today for +3 karma."}{week ? ` ${week} ${week === 1 ? "minute" : "minutes"} this week.` : ""}</p>
          {err ? <p role="alert" className="mt-3 text-[14px] font-semibold">{err}</p> : null}
        </div>
      </header>

      <section className="px-4 pt-6">
        <h2 className={H2}>How do you feel right now?</h2>
        <p className="text-[14px] text-ab-muted">Tap one and the sound starts.</p>
        <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {MOODS.map(([cat, l, sub, id]) => {
            const t = trackById(id)!, on = isOn(t);
            return (
              <li key={l}><button onClick={() => play(t, TRACKS.filter((x) => x.cat === cat))} aria-pressed={on} className={`group relative block aspect-[6/5] w-full overflow-hidden bg-black rounded-2xl text-left text-white transition-transform hover:-translate-y-0.5 active:scale-[0.97] sm:aspect-square ${on ? "ring-4 ring-ab-accent" : ""}`}>
                <SoundArt track={t} eager className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105" /><span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 via-55% to-transparent" />
                {on ? <span className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-white text-black"><Bars /></span> : null}
                <span className="absolute inset-x-3 bottom-2.5"><span className="block text-[18px] font-extrabold leading-5">{l}</span><span className="block text-[13px] font-semibold text-white/85">{sub}</span></span>
              </button></li>
            );
          })}
        </ul>
      </section>

      <section className="px-4 pt-9" aria-label="The sound of your name">
        <Link href="/my-sound" className="group relative isolate flex min-h-[520px] flex-col justify-end overflow-hidden rounded-3xl bg-black p-5 text-white hover:text-white sm:min-h-[440px] sm:p-7">
          <img src="/sound/full/name.webp" alt="" loading="lazy" className="absolute left-0 top-0 -z-20 aspect-square w-full max-w-none object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-[1.03] sm:aspect-auto sm:h-full sm:w-[148%] sm:object-[center_60%]" /><span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black from-[25%] via-black/20 via-60% to-transparent sm:bg-gradient-to-r sm:from-black/75 sm:from-0% sm:via-black/25" />
          <h2 className="text-balance text-[40px] leading-[1] sm:max-w-[360px] sm:text-[52px]" style={display}>What does your name sound like?</h2>
          <p className="mt-2 max-w-[300px] text-[16px] leading-[23px] text-white/85">Every letter is a note. Hear yours and send it as a video.</p>
          <span className="mt-4 inline-flex h-12 w-fit items-center rounded-full bg-[#d3f82b] px-6 text-[16px] font-extrabold text-black">Hear my name</span>
        </Link>
      </section>

      <section className="px-4 pt-9">
        <h2 className={H2}>All sounds</h2>
        <p className="text-[14px] text-ab-muted">Pick a kind to see everything in it.</p>
        <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {CATS.map(([k, title, sub, id], i) => (
            <li key={k} className={i ? "" : "col-span-2 sm:col-span-3"}><button onClick={() => pick(k)} className={`group relative isolate block w-full overflow-hidden rounded-2xl bg-black text-left text-white ${i ? "aspect-[4/5]" : "aspect-[16/9] sm:aspect-[5/2]"}`}>
              {i ? <SoundArt track={trackById(id)!} className="absolute inset-0 -z-20 transition-transform duration-700 ease-out group-hover:scale-[1.06]" /> : <img src={`/sound/full/${id}.webp`} alt="" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover object-[center_45%] transition-transform duration-700 ease-out group-hover:scale-[1.04]" />}
              <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/20 via-55% to-transparent" />
              <span className="absolute inset-x-3.5 bottom-3"><span className="block text-[19px] font-extrabold leading-[22px] tracking-[-0.01em]">{title}</span><span className="mt-0.5 block text-[13px] leading-[17px] text-white/85">{i ? `${tracksOf(k).length} sounds` : sub}</span></span>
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
