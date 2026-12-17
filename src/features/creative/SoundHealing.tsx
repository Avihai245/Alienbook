"use client";
// /sound — Sound Healing (port of SoundHealing.dc.html). Everything is synthesized live in the browser
// with WebAudio; there are no listener counts or remote audio. Likes, recents and volume are this
// device's preferences only.
import { LivingMandala } from "./LivingMandala";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import { Play, Pause, AudioLines, Heart, Shuffle, SkipBack, SkipForward, Repeat, Timer, ListMusic, Volume2, ChevronUp, ChevronDown, Headphones } from "lucide-react";
import { SoundEngine, TRACKS, trackArt, trackColor, type Category, type Track } from "./sound-engine";

const CATS: [Category, string, string][] = [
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
const TIMERS = [0, 15, 30, 60];
const byId = (id: string | null) => TRACKS.find((t) => t.id === id) ?? null;
const fmt = (x: number) => Math.floor(x / 60) + ":" + String(Math.floor(x % 60)).padStart(2, "0");
function ls<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } }
function lsSet(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }

export function SoundHealing() {
  const eng = useRef<SoundEngine | null>(null);
  const viz = useRef<HTMLCanvasElement>(null);
  const [cur, setCur] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [queue, setQueue] = useState<Track[]>(TRACKS);
  const [liked, setLiked] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [vol, setVol] = useState(70);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [timer, setTimer] = useState(0);
  const [timerEnd, setTimerEnd] = useState(0);
  const [open, setOpen] = useState(false);
  const [elapsed, setElapsed] = useState(0); // seconds into the current session
  const [hour, setHour] = useState(12);
  const [err, setErr] = useState("");
  const track = byId(cur);
  const level = useCallback(() => eng.current?.level() ?? 0.2, []);

  useEffect(() => {
    setLiked(ls("ab_sound_liked", [])); setRecent(ls("ab_sound_recent", [])); setVol(ls("ab_sound_vol", 70)); setHour(new Date().getHours());
    eng.current = new SoundEngine();
    return () => { eng.current?.close(); eng.current = null; };
  }, []);

  const play = useCallback((t: Track, q?: Track[]) => {
    const e = eng.current; if (!e) return;
    try {
      if (cur === t.id) { if (playing) { e.pause(); setPlaying(false); } else { e.resume(vol); setPlaying(true); } return; }
      e.play(t, vol); setCur(t.id); setPlaying(true); setElapsed(0); setErr("");
      setQueue(q ?? TRACKS.filter((x) => x.cat === t.cat));
      setRecent((r) => { const n = [t.id, ...r.filter((x) => x !== t.id)].slice(0, 8); lsSet("ab_sound_recent", n); return n; });
    } catch { setErr("Audio couldn't start in this browser."); }
  }, [cur, playing, vol]);

  const toggle = useCallback(() => { const t = byId(cur); if (t) play(t, queue); }, [cur, play, queue]);
  const step = useCallback((d: number) => {
    const q = queue.length ? queue : TRACKS; const i = q.findIndex((x) => x.id === cur);
    const t = shuffle && d > 0 ? q[Math.floor(Math.random() * q.length)] : q[(i + d + q.length) % q.length];
    if (!t || !eng.current) return;
    eng.current.play(t, vol); setCur(t.id); setPlaying(true); setElapsed(0);
    setRecent((r) => { const n = [t.id, ...r.filter((x) => x !== t.id)].slice(0, 8); lsSet("ab_sound_recent", n); return n; });
  }, [queue, cur, shuffle, vol]);

  // Session clock, sleep timer and end-of-session advance.
  useEffect(() => {
    if (!playing) return;
    const iv = setInterval(() => {
      if (timerEnd && Date.now() > timerEnd) { eng.current?.stop(true); setPlaying(false); setTimer(0); setTimerEnd(0); return; }
      setElapsed((s) => {
        const t = byId(cur);
        if (t && s + 1 >= t.dur) { if (repeat) return 0; setTimeout(() => step(1), 0); return s; }
        return s + 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [playing, timerEnd, cur, repeat, step]);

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
      const lvl = eng.current?.level() ?? 0.15; const col = track ? trackColor(track) : "#d3f82b";
      for (let k = 0; k < 4; k++) {
        x.beginPath();
        for (let i = 0; i <= W; i += 6) { const y = H * 0.62 + Math.sin(i / (90 + k * 30) + tm * (0.6 + k * 0.25)) * 26 * lvl * (1 + k * 0.4) + Math.sin(i / 37 + tm * 1.7) * 6 * lvl; if (i) x.lineTo(i, y); else x.moveTo(i, y); }
        x.strokeStyle = col; x.globalAlpha = 0.18 + (0.12 * (3 - k)) / 3; x.lineWidth = 1.5; x.stroke();
      }
      x.globalAlpha = 1;
    };
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!reduce) loop();
    return () => cancelAnimationFrame(raf);
  }, [track]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey); return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const like = () => { if (!track) return; setLiked((l) => { const n = l.includes(track.id) ? l.filter((x) => x !== track.id) : [track.id, ...l]; lsSet("ab_sound_liked", n); return n; }); };
  const onVol = (v: number) => { setVol(v); lsSet("ab_sound_vol", v); eng.current?.setVolume(v); };
  const cycleTimer = () => { const nx = TIMERS[(TIMERS.indexOf(timer) + 1) % TIMERS.length]; setTimer(nx); setTimerEnd(nx ? Date.now() + nx * 60000 : 0); };
  const seek = (e: ReactMouseEvent<HTMLDivElement>) => { if (!track) return; const r = e.currentTarget.getBoundingClientRect(); setElapsed(Math.floor(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * track.dur)); };
  const seekKey = (e: ReactKeyboardEvent) => { if (!track) return; if (e.key === "ArrowRight") setElapsed((s) => Math.min(track.dur - 1, s + 30)); if (e.key === "ArrowLeft") setElapsed((s) => Math.max(0, s - 30)); };

  const greeting = hour < 5 ? "Rest deeply tonight" : hour < 12 ? "Good morning. Tune your day." : hour < 18 ? "Reset your frequency" : "Unwind and let go";
  const heroT = useMemo(() => track ?? (hour >= 21 || hour < 5 ? byId("delta")! : TRACKS[(new Date().getDate() * 7) % TRACKS.length]), [track, hour]);
  const pct = track ? Math.min(100, (elapsed / track.dur) * 100) : 0;
  const timerLeft = timerEnd ? fmt(Math.max(0, Math.floor((timerEnd - Date.now()) / 1000))) : "";
  const iconBtn = (on: boolean) => `flex h-11 w-11 items-center justify-center rounded-full hover:bg-ab-text/[0.06] ${on ? "text-[#1ed760]" : "text-ab-text2"}`;
  const art = (t: Track) => ({ background: trackArt(t) });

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
          <p className="mt-3 max-w-[520px] text-[16px] leading-6 text-white/80">Healing frequencies, binaural beats and singing bowls, generated live on your device. Put on headphones for the full effect.</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button onClick={() => (track ? toggle() : play(heroT))} className="flex h-14 items-center gap-2.5 rounded-full bg-ab-accent px-7 text-[17px] font-extrabold text-ab-onaccent transition-transform hover:scale-[1.03] active:scale-95">
              {track && playing ? <Pause className="h-5 w-5" strokeWidth={2.5} /> : <Play className="h-5 w-5" strokeWidth={2.5} />}{track && playing ? "Pause" : track ? "Resume" : "Play"}
            </button>
            <div className="min-w-0"><p className="truncate text-[15px] font-bold text-white">{track ? "Now playing · " : "Today's frequency · "}{heroT.title}</p><p className="text-[13px] text-white/70">{heroT.hzLabel} · {heroT.desc}</p></div>
          </div>
          {err ? <p role="alert" className="mt-4 text-[13px] font-semibold text-white">{err}</p> : null}
        </div>
      </header>

      <section className="px-4 pt-6 sm:px-6">
        <h2 className="text-[21px] font-extrabold tracking-[-0.02em] text-ab-text">How do you feel right now?</h2>
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {MOODS.map(([cat, l, sub, g]) => (
            <button key={l} onClick={() => { const q = TRACKS.filter((t) => t.cat === cat); play(q[Math.floor(Math.random() * q.length)], q); }} className="relative flex h-[84px] flex-col items-start justify-end overflow-hidden rounded-xl p-3 text-left transition-transform hover:scale-[1.02] active:scale-95" style={{ background: g }}>
              <span className="relative text-[16px] font-extrabold leading-5 text-white">{l}</span><span className="relative mt-0.5 text-[12px] font-semibold text-white/80">{sub}</span>
            </button>
          ))}
        </div>
      </section>

      {recent.length ? (
        <section className="pt-7">
          <h2 className="px-4 pb-3 text-[21px] font-extrabold tracking-[-0.02em] text-ab-text sm:px-6">Jump back in</h2>
          <div className="ab-noscroll flex gap-3 overflow-x-auto px-4 pb-1 sm:px-6">
            {recent.map((id) => byId(id)).filter((t): t is Track => !!t).map((t) => (
              <button key={t.id} onClick={() => play(t)} className="flex w-[260px] shrink-0 items-center gap-3 overflow-hidden rounded-xl bg-ab-surf pr-3 text-left hover:bg-ab-surf2">
                <span className="h-16 w-16 shrink-0" style={art(t)} /><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-bold text-ab-text">{t.title}</span><span className="block truncate text-[12px] text-ab-muted">{t.hzLabel}</span></span>
                {cur === t.id && playing ? <AudioLines className="h-5 w-5 text-ab-ink" strokeWidth={2} /> : null}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {liked.length ? (
        <section className="pt-7">
          <h2 className="px-4 pb-3 text-[21px] font-extrabold tracking-[-0.02em] text-ab-text sm:px-6">Liked sounds</h2>
          <div className="ab-noscroll flex gap-3 overflow-x-auto px-4 pb-1 sm:px-6">
            {(() => { const lt = liked.map((id) => byId(id)).filter((t): t is Track => !!t); return lt.map((t) => card(t, lt)); })()}
          </div>
        </section>
      ) : null}

      {CATS.map(([k, title, sub]) => {
        const q = TRACKS.filter((t) => t.cat === k);
        return (
          <section key={k} className="pt-7">
            <div className="flex items-end justify-between px-4 pb-3 sm:px-6">
              <div><h2 className="text-[21px] font-extrabold tracking-[-0.02em] text-ab-text">{title}</h2><p className="text-[13px] text-ab-muted">{sub}</p></div>
              <button onClick={() => play(q[0], q)} aria-label={`Play ${title}`} className="flex h-11 w-11 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent transition-transform hover:scale-105 active:scale-95"><Play className="h-5 w-5" strokeWidth={2.5} /></button>
            </div>
            <div className="ab-noscroll flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:px-6">{q.map((t) => card(t, q))}</div>
          </section>
        );
      })}

      <p className="px-6 pt-10 text-center text-[12px] text-ab-muted">These sessions support relaxation and mood. It is not a medical treatment. If you are struggling, please also reach out to a professional or someone you trust.</p>

      {track ? (
        <div className="sticky bottom-14 z-40 mt-6 md:bottom-0">
          <div className="border-t border-ab-line bg-ab-bg/95 backdrop-blur-xl">
            <div onClick={seek} onKeyDown={seekKey} tabIndex={0} role="slider" aria-label="Session position" aria-valuemin={0} aria-valuemax={track.dur} aria-valuenow={elapsed} aria-valuetext={`${fmt(elapsed)} of ${fmt(track.dur)}`} className="group relative -mt-1.5 h-3 cursor-pointer">
              <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 bg-ab-line"><div className="relative h-full bg-ab-text group-hover:bg-[#1ed760]" style={{ width: pct + "%" }} /></div>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 pb-2.5 pt-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:px-4">
              <div className="flex min-w-0 items-center gap-3">
                <button onClick={() => setOpen(true)} aria-label="Open player" className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md shadow-lg" style={art(track)}><span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity hover:opacity-100"><ChevronUp className="h-6 w-6 text-white" strokeWidth={2} /></span></button>
                <button onClick={() => setOpen(true)} className="min-w-0 text-left"><p className="truncate text-[14px] font-bold text-ab-text hover:underline">{track.title}</p><p className="truncate text-[12px] text-ab-muted">{track.hzLabel}</p></button>
                <button onClick={like} aria-label={liked.includes(track.id) ? "Unlike" : "Like"} aria-pressed={liked.includes(track.id)} className={iconBtn(liked.includes(track.id))}><Heart className="h-[18px] w-[18px]" strokeWidth={2} fill={liked.includes(track.id) ? "currentColor" : "none"} /></button>
              </div>
              <div className="flex flex-col items-center">
                <div className="flex items-center gap-1 sm:gap-2">
                  <button onClick={() => setShuffle((s) => !s)} aria-label="Shuffle" aria-pressed={shuffle} className={`hidden sm:flex ${iconBtn(shuffle)}`}><Shuffle className="h-[18px] w-[18px]" strokeWidth={2} /></button>
                  <button onClick={() => step(-1)} aria-label="Previous" className="hidden h-10 w-10 items-center justify-center rounded-full text-ab-text2 hover:text-ab-text sm:flex"><SkipBack className="h-5 w-5" strokeWidth={2} /></button>
                  <button onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="flex h-11 w-11 items-center justify-center rounded-full bg-ab-text text-ab-bg transition-transform hover:scale-105 active:scale-95">{playing ? <Pause className="h-5 w-5" strokeWidth={2.5} /> : <Play className="h-5 w-5" strokeWidth={2.5} />}</button>
                  <button onClick={() => step(1)} aria-label="Next" className="flex h-10 w-10 items-center justify-center rounded-full text-ab-text2 hover:text-ab-text"><SkipForward className="h-5 w-5" strokeWidth={2} /></button>
                  <button onClick={() => setRepeat((r) => !r)} aria-label="Repeat" aria-pressed={repeat} className={`hidden sm:flex ${iconBtn(repeat)}`}><Repeat className="h-[18px] w-[18px]" strokeWidth={2} /></button>
                </div>
                <p className="hidden text-[11px] tabular-nums text-ab-muted sm:block">{fmt(elapsed)} / {fmt(track.dur)}{timerEnd ? ` · sleep in ${timerLeft}` : ""}</p>
              </div>
              <div className="hidden items-center justify-end gap-2 sm:flex">
                <button onClick={cycleTimer} aria-label="Sleep timer" title="Sleep timer" className={`flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold ${timer ? "bg-ab-accent/15 text-ab-ink" : "text-ab-text2 hover:bg-ab-text/[0.06]"}`}><Timer className="h-4 w-4" strokeWidth={2} />{timer ? timer + " min" : "Timer"}</button>
                <button onClick={() => setOpen(true)} aria-label="Queue" title="Queue" className="flex h-9 w-9 items-center justify-center rounded-full text-ab-text2 hover:text-ab-text"><ListMusic className="h-[18px] w-[18px]" strokeWidth={2} /></button>
                <Volume2 className="h-[18px] w-[18px] text-ab-text2" strokeWidth={2} />
                <input type="range" min={0} max={100} value={vol} onChange={(e) => onVol(+e.target.value)} aria-label="Volume" className="w-24 accent-[#1ed760]" />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {open && track ? (
        <div className="fixed inset-0 z-[90] overflow-y-auto bg-black text-white" role="dialog" aria-modal="true" aria-label="Now playing">
          <div className="absolute inset-0 scale-110 opacity-40 blur-3xl" style={art(track)} /><div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/70 to-black" />
          <div className="relative mx-auto flex min-h-full w-full max-w-[1100px] flex-col gap-8 px-5 py-5 lg:flex-row lg:items-center lg:gap-14 lg:px-10">
            <div className="flex w-full flex-col lg:max-w-[520px]">
              <div className="flex items-center justify-between"><button autoFocus onClick={() => setOpen(false)} aria-label="Close player" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><ChevronDown className="h-6 w-6" strokeWidth={2} /></button><p className="text-[12px] font-bold uppercase tracking-[0.18em] text-white/70">Now playing</p><span className="w-11" /></div>
              <LivingMandala color={trackColor(track)} playing={playing} level={level} className="mx-auto mt-4 aspect-square w-full max-w-[460px] shadow-[0_30px_80px_rgba(0,0,0,0.6)]" />
              <div className="mt-6 flex items-start gap-3">
                <div className="min-w-0 flex-1"><p className="text-[26px] font-extrabold leading-8 tracking-[-0.02em]">{track.title}</p><p className="mt-1 text-[15px] text-white/70">{track.desc}</p><p className="mt-1 text-[13px] text-white/50">{track.hzLabel}</p></div>
                <button onClick={like} aria-label={liked.includes(track.id) ? "Unlike" : "Like"} aria-pressed={liked.includes(track.id)} className={`flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10 ${liked.includes(track.id) ? "text-[#1ed760]" : "text-white/80"}`}><Heart className="h-6 w-6" strokeWidth={2} fill={liked.includes(track.id) ? "currentColor" : "none"} /></button>
              </div>
              <div className="mt-5">
                <div onClick={seek} onKeyDown={seekKey} tabIndex={0} role="slider" aria-label="Session position" aria-valuemin={0} aria-valuemax={track.dur} aria-valuenow={elapsed} className="group relative h-5 cursor-pointer"><div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/25"><div className="h-full rounded-full bg-white group-hover:bg-[#1ed760]" style={{ width: pct + "%" }} /></div></div>
                <div className="flex justify-between text-[12px] tabular-nums text-white/60"><span>{fmt(elapsed)}</span><span>{fmt(track.dur)}</span></div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <button onClick={() => setShuffle((s) => !s)} aria-label="Shuffle" aria-pressed={shuffle} className={`flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10 ${shuffle ? "text-[#1ed760]" : "text-white/80"}`}><Shuffle className="h-5 w-5" strokeWidth={2} /></button>
                <button onClick={() => step(-1)} aria-label="Previous" className="flex h-12 w-12 items-center justify-center rounded-full hover:bg-white/10"><SkipBack className="h-7 w-7" strokeWidth={2} /></button>
                <button onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105 active:scale-95">{playing ? <Pause className="h-8 w-8" strokeWidth={2.5} /> : <Play className="h-8 w-8" strokeWidth={2.5} />}</button>
                <button onClick={() => step(1)} aria-label="Next" className="flex h-12 w-12 items-center justify-center rounded-full hover:bg-white/10"><SkipForward className="h-7 w-7" strokeWidth={2} /></button>
                <button onClick={() => setRepeat((r) => !r)} aria-label="Repeat" aria-pressed={repeat} className={`flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10 ${repeat ? "text-[#1ed760]" : "text-white/80"}`}><Repeat className="h-5 w-5" strokeWidth={2} /></button>
              </div>
              <div className="mt-4 flex items-center gap-3">
                <button onClick={cycleTimer} className="flex h-10 items-center gap-1.5 rounded-full border border-white/25 px-4 text-[13px] font-bold hover:bg-white/10"><Timer className="h-4 w-4" strokeWidth={2} />{timer ? `${timer} min${timerLeft ? " · " + timerLeft : ""}` : "Timer"}</button>
                <Volume2 className="ml-auto h-5 w-5 text-white/70" strokeWidth={2} />
                <input type="range" min={0} max={100} value={vol} onChange={(e) => onVol(+e.target.value)} aria-label="Volume" className="w-32 accent-white" />
              </div>
              <p className="mt-4 flex items-center gap-2 text-[12px] text-white/50"><Headphones className="h-4 w-4" strokeWidth={2} />Use headphones: the binaural beat needs a separate tone in each ear.</p>
            </div>
            <div className="w-full min-w-0 flex-1 pb-10">
              <p className="mb-2 text-[17px] font-extrabold">Up next</p>
              <div className="flex flex-col gap-1">
                {queue.map((t) => (
                  <button key={t.id} onClick={() => play(t, queue)} className={`flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-white/10 ${t.id === track.id ? "bg-white/10" : ""}`}>
                    <span className="h-12 w-12 shrink-0 rounded-md" style={art(t)} /><span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold">{t.title}</span><span className="block truncate text-[12px] text-white/60">{t.hzLabel}</span></span>
                    {t.id === track.id && playing ? <AudioLines className="h-5 w-5 text-[#1ed760]" strokeWidth={2} /> : null}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
