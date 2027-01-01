"use client";
// Type a name, hear it, watch the figure it draws, and send it. Everything happens on this device: the name is only in
// a link or a film that someone chooses to share.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Clapperboard, Download, Pause, Play, Send, X } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/features/auth/AuthProvider";
import { Cymatics } from "@/features/brand/Cymatics";
import { JoinLink } from "@/features/landing/chrome";
import { ShareButton } from "@/features/share/ShareButton";
import { toAppError } from "@/lib/errors";
import { siteUrl } from "@/lib/site";
import { pause as pausePlayer } from "./player";
import { publishCreation } from "./publish";
import { SoundEngine } from "./sound-engine";
import { filmMime, filmSeconds, isRtl, recordName } from "./name-film";
import { NAME_MAX, nameLine, nameShare, nameSound, nameTrack, type NameSound } from "./name-sound";

const display = { fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" } as const;
const ghost = "inline-flex h-12 items-center gap-2 rounded-full border border-white/40 bg-black/30 px-5 text-[16px] font-bold text-white transition-colors hover:bg-white/10";
const lime = "inline-flex h-14 items-center justify-center gap-2.5 rounded-full bg-[#d3f82b] px-7 text-[17px] font-extrabold text-black transition-[background-color,transform] hover:bg-[#c2e620] active:scale-95";

/** The melody as points on a line, higher for higher notes. The one that is sounding lights up. */
function Notes({ s, on }: { s: NameSound; on: number }) {
  const n = s.notes.length, rtl = isRtl(s.name), x = (i: number) => { const p = (i + 0.5) / n; return (rtl ? 1 - p : p) * 100; }, y = (v: number) => 88 - (v / 8) * 76;
  return (
    <div aria-hidden className="relative mx-auto mt-3 h-12 lg:mx-0" style={{ width: `min(100%, ${n * 38}px)` }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full"><polyline points={s.notes.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke="rgba(255,255,255,.4)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /></svg>
      {s.notes.map((v, i) => <span key={i} className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full transition-[transform,background-color,box-shadow] duration-300" style={{ left: `${x(i)}%`, top: `${y(v)}%`, background: i === on ? s.color : "#fff", transform: `translate(-50%,-50%) scale(${i === on ? 1.7 : 1})`, boxShadow: i === on ? `0 0 22px ${s.color}` : "none" }} />)}
    </div>
  );
}

function Film({ file, s, onClose }: { file: File; s: NameSound; onClose: () => void }) {
  const { user, profile } = useAuth(), [src, setSrc] = useState(""), [state, setState] = useState<"idle" | "busy" | "done">("idle"), [post, setPost] = useState(""), [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null), url = `${siteUrl()}/my-sound/${s.slug}`, canSend = typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [file] });
  const followers = profile?.privacy?.default_post_audience === "followers";
  useEffect(() => { const u = URL.createObjectURL(file); setSrc(u); return () => URL.revokeObjectURL(u); }, [file]);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null, over = document.body.style.overflow; document.body.style.overflow = "hidden"; box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab" || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>("button,a[href],video")]; if (!f.length) return;
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === box.current)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener("keydown", key); return () => { document.removeEventListener("keydown", key); document.body.style.overflow = over; was?.focus?.(); };
  }, [onClose]);
  const send = () => { void navigator.share({ files: [file], text: `${nameShare(s)} ${url}` }).catch(() => undefined); };
  const save = () => { const a = document.createElement("a"); a.href = src; a.download = file.name; a.click(); };
  const publish = async () => {
    if (!user || state === "busy") return; setState("busy"); setError("");
    try { setPost(await publishCreation(user.id, { files: [file], content: `${nameShare(s)} ${url}`, postType: "beam", visibility: followers ? "followers" : "public" })); setState("done"); }
    catch (e) { setError(toAppError(e).message); setState("idle"); }
  };
  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Your video" className="ab-fade fixed inset-0 z-[95] overflow-y-auto bg-black/90 text-white outline-none backdrop-blur-xl">
      <div className="mx-auto flex min-h-full w-full max-w-[420px] flex-col items-center justify-center gap-4 p-5">
        <div className="flex w-full items-center justify-between"><h2 className="text-[22px] font-extrabold">Your video is ready</h2><button onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><X className="h-5 w-5" strokeWidth={2.2} /></button></div>
        {src ? <video src={src} controls playsInline loop className="max-h-[58svh] w-auto rounded-3xl bg-black" /> : null}
        <div className="flex w-full flex-col gap-2.5">
          {state === "done" ? <p role="status" className="flex items-center justify-between rounded-2xl bg-white/10 py-2 pl-4 pr-2 text-[16px] font-bold">It is on Alienbook.<Link href={`/post/${post}`} className="flex h-11 items-center rounded-full bg-white px-5 text-[15px] text-black hover:text-black">See it</Link></p>
            : user ? <button onClick={() => void publish()} disabled={state === "busy"} className={`${lime} w-full disabled:opacity-60`}>{state === "busy" ? "Posting" : followers ? "Post to my followers" : "Post to Alienbook"}</button> : null}
          <div className="flex gap-2.5">{canSend ? <button onClick={send} className={`${user ? ghost : lime} h-14 flex-1 justify-center`}><Send className="h-5 w-5" strokeWidth={2} />Send</button> : null}<button onClick={save} disabled={!src} className={`${user || canSend ? ghost : lime} h-14 flex-1 justify-center`}><Download className="h-5 w-5" strokeWidth={2} />Save</button></div>
          {user ? null : <p className="text-center text-[15px] text-white/75"><JoinLink className="!h-auto !bg-transparent text-[15px] !text-[#d3f82b] underline">Join Alienbook</JoinLink> to post it and hear other names.</p>}
          {error ? <p role="alert" className="text-[15px] font-semibold text-[#ff8d99]">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}

export function NameRoom({ name, className = "" }: { name?: string; className?: string }) {
  const given = useState(() => nameSound(name))[0];
  const [s, setS] = useState<NameSound | null>(given), [yours, setYours] = useState(!given), [value, setValue] = useState(""), [error, setError] = useState("");
  const [playing, setPlaying] = useState(false), [on, setOn] = useState(-1), [pct, setPct] = useState<number | null>(null), [film, setFilm] = useState<File | null>(null), [canFilm, setCanFilm] = useState(false);
  const eng = useRef<SoundEngine | null>(null), last = useRef({ i: -1, at: 0 }), take = useRef(0), stop = useRef<AbortController | null>(null), head = useRef<HTMLHeadingElement>(null), input = useRef<HTMLInputElement>(null);
  useEffect(() => { setCanFilm(!!filmMime()); return () => { stop.current?.abort(); eng.current?.close(); eng.current = null; }; }, []);
  const level = useCallback(() => eng.current?.level() ?? 0.2, []);
  const shut = useCallback(() => setFilm(null), []);

  const start = (x: NameSound, fresh = false) => {
    try {
      pausePlayer();
      const e = (eng.current ??= new SoundEngine());
      e.onnote = (i) => { last.current = { i, at: performance.now() }; setOn(i); };
      e.onInterrupt = (running) => { if (!running) { stop.current?.abort(); setPlaying(false); } };
      if (fresh) { take.current++; last.current = { i: -1, at: 0 }; setOn(-1); }
      const t = nameTrack(x); e.play({ ...t, id: `${t.id}#${take.current}` }, 80); setPlaying(true); setError("");
      return true;
    } catch { setPlaying(false); setError("Audio couldn't start in this browser."); return false; }
  };
  const halt = () => { eng.current?.pause(); setPlaying(false); };
  const submit = (e: FormEvent) => {
    e.preventDefault(); const x = nameSound(value);
    if (!x) { setError("Type a name with at least one letter."); input.current?.focus(); return; }
    input.current?.blur(); setS(x); setYours(true); start(x, true); requestAnimationFrame(() => head.current?.focus({ preventScroll: true }));
  };
  const again = () => { stop.current?.abort(); halt(); setS(null); setValue(""); setOn(-1); setYours(true); requestAnimationFrame(() => input.current?.focus()); };
  const shoot = async () => {
    if (!s || pct !== null || !start(s, true)) return;
    const tap = eng.current!.tap(); if (!tap) return; const ctl = (stop.current = new AbortController()); setPct(0);
    try { const f = await recordName(s, tap.stream, level, () => last.current, setPct, ctl.signal); if (f) { halt(); setFilm(f); } }
    catch { setError("The video couldn't be made in this browser. You can still send the link."); }
    finally { tap.done(); setPct(null); }
  };
  const size: CSSProperties = s ? { ...display, fontSize: `clamp(40px, ${s.name.length <= 7 ? 11 : s.name.length <= 12 ? 8 : 5.6}vw, ${s.name.length <= 7 ? 128 : s.name.length <= 12 ? 96 : 68}px)` } : display;
  const pic = s ? `/sound/full/${s.place}.webp` : "/sound/full/name.webp";

  return (
    <section aria-label="The sound of your name" className={`relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-[#010202] text-white ${className}`}>
      <img key={pic} src={pic} alt="" className={`ab-fade absolute left-0 top-0 -z-20 max-w-none object-cover ${s ? "h-full w-full" : "h-[70svh] w-full lg:h-full lg:w-[132%]"}`} />
      <div aria-hidden className={`absolute inset-0 -z-10 ${s ? "bg-gradient-to-t from-black via-black/40 to-black/50" : "bg-gradient-to-t from-[#010202] from-30% via-[#010202]/50 via-50% to-transparent lg:bg-gradient-to-r lg:from-black/70 lg:from-0% lg:via-black/20 lg:to-transparent"}`} />
      {!s ? (
        <div className="mx-auto mt-auto w-full max-w-[1240px] px-5 pb-12 pt-[40svh] sm:px-8 lg:my-auto lg:py-28">
          <div className="ab-in max-w-[640px]">
            <h1 className="text-balance text-[clamp(42px,5.8vw,84px)] leading-[.98]" style={display}>Your name has a sound.</h1>
            <p className="mt-4 max-w-[500px] text-[18px] leading-[27px] text-white/85 md:text-[20px] md:leading-[29px]">Every letter is a note. Type your name, hear its melody, and watch the figure it draws.</p>
            <form onSubmit={submit} noValidate className="mt-7 flex flex-col gap-2.5 sm:flex-row">
              <input ref={input} value={value} onChange={(e) => setValue(e.target.value)} maxLength={NAME_MAX} dir="auto" autoComplete="given-name" autoCapitalize="words" spellCheck={false} enterKeyHint="go" aria-label="Your name" aria-invalid={!!error} placeholder="Your name" className="h-14 w-full min-w-0 shrink-0 sm:w-auto sm:flex-1 sm:shrink rounded-full border border-white/40 bg-black/50 px-6 text-[19px] font-semibold text-white outline-none backdrop-blur placeholder:text-white/60 focus:border-[#d3f82b]" />
              <button type="submit" className={lime}><Play className="h-5 w-5" fill="currentColor" strokeWidth={0} />Hear it</button>
            </form>
            <p role={error ? "alert" : undefined} className={`mt-3 text-[14px] ${error ? "font-semibold text-[#ff8d99]" : "text-white/70"}`}>{error || "Made on your device. We don't keep the name."}</p>
          </div>
        </div>
      ) : (
        <div className="mx-auto grid w-full max-w-[1240px] flex-1 content-end items-center gap-x-10 px-5 pb-10 pt-[84px] sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:content-center lg:py-28">
          <button type="button" onClick={() => (playing ? halt() : start(s))} disabled={pct !== null} aria-label={playing ? "Pause" : `Play the sound of ${s.name}`} className="relative mx-auto block aspect-square w-[min(84vw,40svh)] lg:order-2 lg:w-full lg:max-w-[600px]"><Cymatics key={s.name} figure={s.figure} color={s.color} playing={playing} level={level} /></button>
          <div className="min-w-0 text-center lg:text-left">
            <p className="text-[16px] font-bold" style={{ color: s.color }}>The sound of</p>
            <h1 ref={head} tabIndex={-1} dir="auto" className="mt-1 break-words leading-[1.02] outline-none lg:!text-left" style={size}>{s.name}</h1>
            <Notes s={s} on={playing ? on : -1} />
            <p className="mt-4 text-[17px] leading-[25px] text-white/85">{nameLine(s)}</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 lg:justify-start">
              {yours ? <>
                {canFilm ? <button type="button" onClick={() => void shoot()} disabled={pct !== null} className={`${lime} relative min-w-[190px] overflow-hidden`}><span aria-hidden className="absolute inset-y-0 left-0 bg-black/15" style={{ width: `${(pct ?? 0) * 100}%` }} /><Clapperboard className="relative h-5 w-5" strokeWidth={2.2} /><span className="relative">{pct === null ? "Make my video" : `Recording, ${Math.ceil(filmSeconds(s) * (1 - pct))} s`}</span></button> : null}
                <button type="button" onClick={() => (playing ? halt() : start(s))} disabled={pct !== null} className={ghost}>{playing ? <Pause className="h-5 w-5" strokeWidth={2.2} /> : <Play className="h-5 w-5" strokeWidth={2.2} />}{playing ? "Pause" : "Play"}</button>
                <ShareButton direct url={`${siteUrl()}/my-sound/${s.slug}`} text={nameShare(s)} label="Send link" className="[&>button]:h-12 [&>button]:border-white/40 [&>button]:bg-black/30 [&>button]:text-white" />
                <button type="button" onClick={again} className="h-12 px-3 text-[16px] font-bold text-white/85 hover:text-white">Another name</button>
              </> : <>
                <button type="button" onClick={() => (playing ? halt() : start(s))} className={lime}>{playing ? <Pause className="h-5 w-5" fill="currentColor" strokeWidth={0} /> : <Play className="h-5 w-5" fill="currentColor" strokeWidth={0} />}{playing ? "Pause" : "Hear it"}</button>
                <button type="button" onClick={again} className={`${ghost} h-14`}>Hear my name</button>
              </>}
            </div>
            <p role={error ? "alert" : undefined} className={`mt-3 text-[14px] ${error ? "font-semibold text-[#ff8d99]" : "text-white/70"}`}>{error || (pct !== null ? "Keep this page open while it records." : yours ? "The video and the link show this name." : "Best with sound on.")}</p>
          </div>
        </div>
      )}
      {film && s ? <Film file={film} s={s} onClose={shut} /> : null}
    </section>
  );
}
