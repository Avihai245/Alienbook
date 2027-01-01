"use client";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import { usePathname } from "next/navigation";
import { Play, Pause, AudioLines, Heart, Shuffle, SkipBack, SkipForward, Repeat, Volume2, ChevronDown, Clapperboard, Headphones, Maximize2, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ShareButton } from "@/features/share/ShareButton";
import { siteUrl } from "@/lib/site";
import { LivingScene } from "./LivingScene";
import { Place } from "./Place";
import { SCENES } from "./scenes";
import { SoundArt, kindOf, soundCover } from "./SoundArt";
import { LAYERS, VIDEOS, trackArt, trackColor, trackScene } from "./sound-engine";
import { SESSION_LENGTHS, breath, close, level, play, seek, setLayer, setMinutes, setOpen, setScene, setVolume, setWatch, step, toggle, toggleLike, toggleRepeat, toggleShuffle, usePlayer } from "./player";

const fmt = (x: number) => Math.floor(x / 60) + ":" + String(Math.floor(x % 60)).padStart(2, "0");
/** Pages with their own controls along the bottom: the dock shrinks to one round button at the side there. */
const TIGHT = ["/messages", "/ali", "/beams", "/stories", "/create", "/studio", "/calls"];

export default function SoundPlayer() {
  const { cur: track, playing, queue, elapsed, vol, shuffle, repeat, minutes, endsAt, layers, liked, open, watch, scene } = usePlayer();
  const { user } = useAuth();
  const pathname = usePathname() || "/";
  const [idle, setIdle] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const pacing = !!track?.breath;

  // Full-screen player: Escape closes it, Tab stays inside it, the page behind does not scroll.
  useEffect(() => {
    if (!open || watch) return;
    const before = document.body.style.overflow; document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); return; }
      if (e.key !== "Tab" || !dialog.current) return;
      const f = [...dialog.current.querySelectorAll<HTMLElement>("button,input,select,[tabindex='0']")]; if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = before; document.removeEventListener("keydown", onKey); opener.current?.focus(); };
  }, [open, watch]);

  // Keep the screen on while someone is following the breath on it.
  useEffect(() => {
    if (!(open || watch) || !playing || !("wakeLock" in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null, gone = false;
    const ask = () => { if (document.visibilityState === "visible") navigator.wakeLock.request("screen").then((l) => { if (gone) void l.release(); else lock = l; }).catch(() => undefined); };
    ask(); document.addEventListener("visibilitychange", ask);
    return () => { gone = true; document.removeEventListener("visibilitychange", ask); void lock?.release().catch(() => undefined); };
  }, [open, watch, playing]);

  // Watching: the page behind stays put and the controls fade until the viewer moves.
  useEffect(() => {
    if (!watch) return;
    let t: ReturnType<typeof setTimeout>;
    const wake = () => { setIdle(false); clearTimeout(t); t = setTimeout(() => setIdle(true), 4000); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setWatch(false); };
    const evs = ["pointermove", "pointerdown", "keydown"] as const; evs.forEach((k) => window.addEventListener(k, wake)); document.addEventListener("keydown", esc); wake();
    const over = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { clearTimeout(t); evs.forEach((k) => window.removeEventListener(k, wake)); document.removeEventListener("keydown", esc); document.body.style.overflow = over; if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); };
  }, [watch]);

  if (!track) return null;
  const art = { background: trackArt(track) };
  const pic = scene ?? trackScene(track), place = !scene && !pacing; // its own place, unless a moving scene was picked or there is a breath to follow
  const title = VIDEOS.find((v) => v.track === track.id)?.title ?? track.title;
  const pct = Math.min(100, (elapsed / track.dur) * 100);
  const like = liked.includes(track.id);
  const left = endsAt ? fmt(Math.max(0, Math.min(minutes * 60, Math.floor((endsAt - Date.now()) / 1000)))) : "";
  const show = (e: ReactMouseEvent<HTMLElement>) => { opener.current = e.currentTarget; setOpen(true); };
  const onSeek = (e: ReactMouseEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); seek(Math.floor(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * track.dur)); };
  const seekKey = (e: ReactKeyboardEvent) => { if (e.key === "ArrowRight") seek(elapsed + 30); if (e.key === "ArrowLeft") seek(elapsed - 30); };
  const round = "flex items-center justify-center rounded-full hover:bg-white/10";
  const tight = TIGHT.some((p) => pathname === p || pathname.startsWith(p + "/"));
  const status = playing ? (left ? `Ends in ${left}` : "Playing") : "Paused";

  return (
    <>
      {tight ? (
        <button onClick={show} aria-label={`${status}: ${track.title}. Open player`} className="fixed right-2 top-1/2 z-[45] flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border border-white/25 text-white shadow-lg" style={art}>
          {playing ? <AudioLines className="h-5 w-5" strokeWidth={2.5} /> : <Play className="h-5 w-5" strokeWidth={2.5} />}
        </button>
      ) : (
        <section aria-label="Sound player" className={`fixed left-3 right-[84px] z-[45] md:left-1/2 md:right-auto md:w-[420px] md:-translate-x-1/2 ${user ? "bottom-[calc(70px+env(safe-area-inset-bottom))] md:bottom-5" : "bottom-[calc(138px+env(safe-area-inset-bottom))] md:bottom-[92px]"}`}>
          <div className="ab-sheet relative flex h-16 items-center gap-1 overflow-hidden rounded-2xl border border-ab-line bg-ab-surf2/95 pl-1.5 pr-1 shadow-[0_10px_40px_rgba(0,0,0,0.5)] backdrop-blur-xl">
            <button onClick={show} aria-label={`Open player: ${track.title}`} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
              <span className={`h-12 w-12 shrink-0 overflow-hidden rounded-xl`}><SoundArt key={track.id} track={track} eager /></span>
              <span className="min-w-0"><span className="block truncate text-[15px] font-bold text-ab-text">{track.title}</span><span className="block truncate text-[13px] tabular-nums text-ab-muted">{status} · {kindOf(track).label}</span></span>
            </button>
            <button onClick={toggle} aria-label={playing ? "Pause sound" : "Play sound"} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/10">{playing ? <Pause className="h-5 w-5" strokeWidth={2.5} /> : <Play className="h-5 w-5" strokeWidth={2.5} />}</button>
            <button onClick={close} aria-label="Stop and close player" className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/10"><X className="h-4 w-4" strokeWidth={2.5} /></button>
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-ab-line"><span className="block h-full bg-ab-accent" style={{ width: pct + "%" }} /></span>
          </div>
        </section>
      )}

      {open ? (
        <div ref={dialog} className="ab-fade fixed inset-0 z-[90] overflow-y-auto overflow-x-hidden bg-black text-white" role="dialog" aria-modal="true" aria-label="Now playing">
          <div aria-hidden className="ab-stage-bg fixed inset-[-10%] opacity-70" style={{ backgroundImage: `url(${soundCover(track.id)})` }} /><div aria-hidden className="absolute inset-0 bg-black/60" />
          <div className="relative mx-auto flex min-h-full w-full max-w-[1100px] flex-col gap-8 px-5 py-5 lg:flex-row lg:items-start lg:gap-14 lg:px-10">
            <div className="flex w-full flex-col lg:sticky lg:top-5 lg:max-w-[520px]">
              <div className="flex items-center justify-between"><button autoFocus onClick={() => setOpen(false)} aria-label="Close player" className={`${round} h-11 w-11`}><ChevronDown className="h-6 w-6" strokeWidth={2} /></button><p className="text-[14px] font-bold text-white/75">{pacing ? "Breathe with the picture" : "Now playing"}</p><span className="w-11" /></div>
              {watch ? <div className="mt-4 aspect-square w-full max-w-[420px] lg:max-w-[min(420px,44svh)]" /> : (
                <button onClick={() => setWatch(true)} aria-label="Watch full screen" className="group relative mx-auto mt-4 block aspect-square w-full max-w-[420px] lg:max-w-[min(420px,44svh)] overflow-hidden rounded-2xl shadow-[0_30px_80px_rgba(0,0,0,0.6)]">
                  {place ? <Place track={track} playing={playing} level={level} className="h-full w-full" /> : <LivingScene scene={pic} color={trackColor(track)} playing={playing} level={level} breath={breath} breathe className="h-full w-full" />}
                  <span className="absolute right-3 top-3 flex h-10 items-center gap-1.5 rounded-full bg-black/60 px-3.5 text-[13px] font-bold backdrop-blur group-hover:bg-black/80"><Clapperboard className="h-4 w-4" strokeWidth={2} />Watch</span>
                </button>
              )}
              <div className="ab-noscroll mt-3 flex gap-1.5 overflow-x-auto" role="group" aria-label="Picture">
                {pacing ? null : <button aria-pressed={place} onClick={() => setScene(null)} className={`h-10 shrink-0 rounded-full px-3.5 text-[13px] font-semibold ${place ? "bg-white text-black" : "bg-white/10 text-white/80 hover:bg-white/20"}`}>Its place</button>}
                {SCENES.map((x) => <button key={x.key} aria-pressed={!place && pic === x.key} onClick={() => setScene(x.key)} className={`h-10 shrink-0 rounded-full px-3.5 text-[13px] font-semibold ${!place && pic === x.key ? "bg-white text-black" : "bg-white/10 text-white/80 hover:bg-white/20"}`}>{x.label}</button>)}
              </div>
              <div className="mt-6 flex items-start gap-3">
                <div className="min-w-0 flex-1"><p className="text-[26px] font-extrabold leading-8 tracking-[-0.02em]">{track.title}</p><p className="mt-1 text-[15px] text-white/75">{track.desc}</p><p className="mt-1 text-[14px] text-white/70">{kindOf(track).label} · {track.hzLabel}{track.song ? " · By Alienbook" : ""}</p></div>
                <ShareButton compact direct url={`${siteUrl()}/sound/${track.id}`} text={`Listen to ${track.title} with me`} className="[&>button]:h-11 [&>button]:w-11 [&>button]:border-0 [&>button]:text-white/80 [&>button]:hover:bg-white/10" />
                <button onClick={toggleLike} aria-label={like ? "Unlike" : "Like"} aria-pressed={like} className={`${round} h-11 w-11 ${like ? "text-ab-accent" : "text-white/80"}`}><Heart className="h-6 w-6" strokeWidth={2} fill={like ? "currentColor" : "none"} /></button>
              </div>
              <div className="mt-5">
                <div onClick={onSeek} onKeyDown={seekKey} tabIndex={0} role="slider" aria-label="Session position" aria-valuemin={0} aria-valuemax={track.dur} aria-valuenow={Math.floor(elapsed)} aria-valuetext={`${fmt(elapsed)} of ${fmt(track.dur)}`} className="group relative h-5 cursor-pointer"><div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/25"><div className="h-full rounded-full bg-white group-hover:bg-ab-accent" style={{ width: pct + "%" }} /></div></div>
                <div className="flex justify-between text-[12px] tabular-nums text-white/70"><span>{fmt(elapsed)}</span><span>{left ? `ends in ${left}` : fmt(track.dur)}</span></div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <button onClick={toggleShuffle} aria-label="Shuffle" aria-pressed={shuffle} className={`${round} h-11 w-11 ${shuffle ? "text-ab-accent" : "text-white/80"}`}><Shuffle className="h-5 w-5" strokeWidth={2} /></button>
                <button onClick={() => step(-1)} aria-label="Previous" className={`${round} h-12 w-12`}><SkipBack className="h-7 w-7" strokeWidth={2} /></button>
                <button onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105 active:scale-95">{playing ? <Pause className="h-8 w-8" strokeWidth={2.5} /> : <Play className="h-8 w-8" strokeWidth={2.5} />}</button>
                <button onClick={() => step(1)} aria-label="Next" className={`${round} h-12 w-12`}><SkipForward className="h-7 w-7" strokeWidth={2} /></button>
                <button onClick={toggleRepeat} aria-label="Repeat" aria-pressed={repeat} className={`${round} h-11 w-11 ${repeat ? "text-ab-accent" : "text-white/80"}`}><Repeat className="h-5 w-5" strokeWidth={2} /></button>
              </div>
              <label className="mt-4 flex items-center gap-3"><Volume2 className="h-5 w-5 shrink-0 text-white/70" strokeWidth={2} aria-hidden /><input type="range" min={0} max={100} value={vol} onChange={(e) => setVolume(+e.target.value)} aria-label="Volume" className="h-11 w-full accent-ab-accent" /></label>
            </div>

            <div className="w-full min-w-0 flex-1 pb-10">
              <h2 className="text-[17px] font-extrabold">Session length</h2>
              <p className="mt-0.5 text-[13px] text-white/65">{track.cat === "sleep" ? "The sound fades out slowly at the end." : "A soft bowl sounds at the end."}</p>
              <div role="radiogroup" aria-label="Session length" className="mt-2.5 flex flex-wrap gap-2">
                {SESSION_LENGTHS.map((m) => <button key={m} role="radio" aria-checked={minutes === m} onClick={() => setMinutes(m)} className={`h-11 rounded-full border px-4 text-[14px] font-bold ${minutes === m ? "border-ab-accent bg-ab-accent text-ab-onaccent" : "border-white/25 hover:bg-white/10"}`}>{m ? `${m} min` : "Open"}</button>)}
              </div>
              <h2 className="mt-7 text-[17px] font-extrabold">Mix in</h2>
              <div className="mt-1">
                {LAYERS.map((l) => (
                  <label key={l.key} className="flex items-center gap-4 text-[14px] font-semibold"><span className="w-20 shrink-0 text-white/85">{l.label}</span><input type="range" min={0} max={100} value={Math.round(layers[l.key] * 100)} onChange={(e) => setLayer(l.key, +e.target.value / 100)} aria-label={`${l.label} level`} className="h-11 w-full accent-ab-accent" /></label>
                ))}
              </div>
              <p className="mt-3 flex items-start gap-2 text-[13px] leading-5 text-white/65"><Headphones className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />{track.song ? "" : "The binaural beat needs a separate tone in each ear, so use headphones. "}For relaxation, not medical treatment. Don&apos;t use while driving.</p>
              <h2 className="mb-2 mt-7 text-[17px] font-extrabold">Up next</h2>
              <div className="flex flex-col gap-1">
                {queue.map((t) => (
                  <button key={t.id} onClick={() => play(t, queue)} className={`flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-white/10 ${t.id === track.id ? "bg-white/10" : ""}`}>
                    <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl"><SoundArt track={t} /></span><span className="min-w-0 flex-1"><span className="block text-[15px] font-bold leading-[19px]">{t.title}</span><span className="block truncate text-[13px] text-white/70">{kindOf(t).label} · {t.durLabel}</span></span>
                    {t.id === track.id && playing ? <AudioLines className="h-5 w-5 text-ab-accent" strokeWidth={2} /> : null}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {watch ? (
        <div id="ab-watch" role="dialog" aria-modal="true" aria-label={`Watching ${title}`} className={`fixed inset-0 z-[95] bg-black text-white ${idle && playing ? "cursor-none" : ""}`}>
          {place ? <Place track={track} playing={playing} level={level} className="absolute inset-0 h-full w-full" /> : <LivingScene scene={pic} color={trackColor(track)} playing={playing} level={level} breath={breath} breathe={pacing} className="absolute inset-0 h-full w-full" />}
          <div className={`absolute inset-0 transition-opacity duration-700 focus-within:opacity-100 ${idle && playing ? "opacity-0" : "opacity-100"}`}>
            <div className="absolute inset-x-0 top-0 flex items-start gap-3 bg-gradient-to-b from-black/70 to-transparent p-4 pb-14 sm:p-6 sm:pb-16">
              <div className="min-w-0 flex-1"><p className="truncate text-[20px] font-extrabold tracking-[-0.02em] sm:text-[26px]">{title}</p><p className="truncate text-[13px] text-white/75">{track.hzLabel}{track.song ? " · Music by Alienbook" : ""}</p></div>
              <button onClick={() => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); else void document.getElementById("ab-watch")?.requestFullscreen?.().catch(() => undefined); }} aria-label="Full screen" className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/40 hover:bg-black/70 sm:flex"><Maximize2 className="h-5 w-5" strokeWidth={2} /></button>
              <button autoFocus onClick={() => setWatch(false)} aria-label="Close video" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/40 hover:bg-black/70"><X className="h-5 w-5" strokeWidth={2} /></button>
            </div>
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-5 bg-gradient-to-t from-black/70 to-transparent p-6 pt-16">
              <button onClick={() => step(-1)} aria-label="Previous" className={`${round} h-12 w-12`}><SkipBack className="h-6 w-6" strokeWidth={2} /></button>
              <button onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105 active:scale-95">{playing ? <Pause className="h-7 w-7" strokeWidth={2.5} /> : <Play className="h-7 w-7" strokeWidth={2.5} />}</button>
              <button onClick={() => step(1)} aria-label="Next" className={`${round} h-12 w-12`}><SkipForward className="h-6 w-6" strokeWidth={2} /></button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
