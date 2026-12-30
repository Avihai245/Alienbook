"use client";
// /lens — the camera. Photo or video with a live lens, then to a story, to Reels, to the feed, or out to any other app.
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Check, Clapperboard, Download, Globe, Images, Newspaper, RefreshCw, RotateCcw, Send, Share, SlidersHorizontal, SwitchCamera, Timer, Users, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { publishCreation } from "@/features/creative/publish";
import { toast } from "@/components/ui/toast";
import { siteUrl } from "@/lib/site";
import type { AppError } from "@/lib/errors";
import { LensEngine, type EngineState } from "./engine";
import { LENSES, lensById, lensTag, type LensId } from "./lenses";
import { handOver, keepShot, takeKeptShot, type Shot } from "./keep";

const MAX_SECONDS = 60, MAX_BYTES = 50 * 1024 * 1024;
type Where = "story" | "reel" | "post";
type Trouble = "denied" | "none" | "webgl" | null;
const clock = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
const ext = (b: Blob) => (b.type.includes("mp4") ? "mp4" : b.type.includes("quicktime") ? "mov" : b.type.includes("webm") ? "webm" : b.type.includes("png") ? "png" : b.type.includes("webp") ? "webp" : "jpg");
const round = "flex h-11 w-11 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md transition-colors hover:bg-black/55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-40";

export function LensCamera({ initial = "none" }: { initial?: LensId }) {
  const router = useRouter();
  const params = useSearchParams();
  const box = useRef<HTMLDivElement>(null);
  const eng = useRef<LensEngine | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const fileUrl = useRef<string | null>(null);
  const audioCtx = useRef<{ ac: AudioContext; out: MediaStreamAudioDestinationNode } | null>(null);
  const alive = useRef(true);
  const session = useRef(0);

  const [lens, setLens] = useState<LensId>(initial);
  const lensRef = useRef<LensId>(initial);
  const [st, setSt] = useState<EngineState>({ face: false, tracking: "off", result: null });
  const [ready, setReady] = useState(false);
  const [trouble, setTrouble] = useState<Trouble>(null);
  const [back, setBack] = useState(false);
  const [mode, setMode] = useState<"photo" | "video">(initial === "none" ? "photo" : "video");
  const [delay, setDelay] = useState(false);
  const [count, setCount] = useState(0);
  const [rec, setRec] = useState(false);
  const [secs, setSecs] = useState(0);
  const [file, setFile] = useState<File | null>(null);       // a photo or video from the library, instead of the camera
  const [shot, setShot] = useState<Shot | null>(null);

  // ── camera ──
  const stopCamera = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; }, []);
  const startCamera = useCallback(async (rear: boolean) => {
    const id = ++session.current;
    stopCamera(); setReady(false); setTrouble(null);
    if (!navigator.mediaDevices?.getUserMedia) { setTrouble("none"); return; }
    const want: MediaTrackConstraints = { facingMode: rear ? "environment" : "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
    try {
      // Without a microphone the camera still works, silently.
      const s = await navigator.mediaDevices.getUserMedia({ video: want, audio: true }).catch((e) => { if ((e as DOMException).name === "NotFoundError" || (e as DOMException).name === "NotAllowedError") return navigator.mediaDevices.getUserMedia({ video: want }); throw e; });
      if (!alive.current || id !== session.current) { s.getTracks().forEach((t) => t.stop()); return; }
      stream.current = s;
      const v = video.current!; v.src = ""; v.srcObject = s; v.muted = true; v.loop = false; await v.play().catch(() => undefined);
      if (id !== session.current) return;
      eng.current?.setSource(v, !rear); setReady(true);
    } catch (e) { if (alive.current && id === session.current) setTrouble((e as DOMException).name === "NotAllowedError" ? "denied" : "none"); }
  }, [stopCamera]);

  useEffect(() => {
    alive.current = true;
    const v = document.createElement("video"); v.playsInline = true; v.muted = true; video.current = v;
    // iOS only plays a video that is in the page.
    v.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none"; v.setAttribute("aria-hidden", "true"); box.current!.appendChild(v);
    const c = document.createElement("canvas"); c.className = "h-full w-full object-cover"; c.setAttribute("role", "img"); c.setAttribute("aria-label", "Camera preview"); box.current!.appendChild(c);
    try { eng.current = new LensEngine(c, (s) => alive.current && setSt(s)); } catch { setTrouble("webgl"); }
    if (process.env.NODE_ENV !== "production") Object.assign(c, { lensEngine: eng.current });   // lets a visual check hold a pose (open mouth, closed eyes)
    if (eng.current) {
      eng.current.setLens(lensRef.current);
      const resume = new URLSearchParams(window.location.search).get("resume");
      if (resume) void takeKeptShot().then((s) => { if (!alive.current) return; if (s) { lensRef.current = s.lens; setLens(s.lens); eng.current!.paused = true; setShot(s); } else void startCamera(false); });
      else void startCamera(false);
    }
    const overflow = document.body.style.overflow; document.body.style.overflow = "hidden";
    const hide = () => { if (document.hidden) eng.current?.stopRecording(); };
    document.addEventListener("visibilitychange", hide);
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the latest value is what must be outdated here
      alive.current = false; session.current++; document.removeEventListener("visibilitychange", hide); document.body.style.overflow = overflow;
      eng.current?.destroy(); eng.current = null; stopCamera(); c.remove(); v.remove(); void audioCtx.current?.ac.close().catch(() => undefined); audioCtx.current = null;
      if (fileUrl.current) URL.revokeObjectURL(fileUrl.current);
    };
  }, [startCamera, stopCamera]);

  // ── lenses ──
  const choose = useCallback((id: LensId, scroll = true) => {
    if (scroll) strip.current?.querySelector<HTMLElement>(`[data-lens="${id}"]`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    if (lensRef.current === id) return;
    lensRef.current = id; setLens(id); eng.current?.setLens(id);
    window.history.replaceState(null, "", id === "none" ? "/lens" : `/lens/${id}`);
  }, []);
  useEffect(() => {      // open with the asked-for lens already under the shutter
    const s = strip.current, el = s?.querySelector<HTMLElement>(`[data-lens="${lensRef.current}"]`);
    if (s && el) s.scrollLeft = el.offsetLeft - s.clientWidth / 2 + el.offsetWidth / 2;
  }, [shot]);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onScroll = () => {
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const s = strip.current; if (!s || rec) return; const mid = s.scrollLeft + s.clientWidth / 2;
      let best: HTMLElement | null = null, bd = 1e9; s.querySelectorAll<HTMLElement>("[data-lens]").forEach((el) => { const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = el; } });
      const id = (best as HTMLElement | null)?.dataset.lens as LensId | undefined; if (id) choose(id, false);
    }, 110);
  };

  // ── shooting ──
  const finish = (blob: Blob) => { if (!alive.current) return; if (blob.size > MAX_BYTES) { toast.error("That video is over 50 MB", "Record a shorter one."); return; } if (eng.current) eng.current.paused = true; setShot({ blob, lens: eng.current && lensRef.current === "which" ? "which" : lensRef.current }); };
  const wait = async () => { if (!delay) return true; for (let i = 3; i > 0; i--) { setCount(i); await new Promise((r) => setTimeout(r, 1000)); if (!alive.current) return false; } setCount(0); return true; };
  const photo = async () => { if (!(await wait()) || !eng.current) return; try { finish(await eng.current.photo()); } catch { toast.error("Couldn't take the photo", "Please try again."); } };
  const record = async (tracks?: MediaStreamTrack[], respin = true) => {
    const e = eng.current; if (!e || e.recording) return;
    if (!(await wait())) return;
    if (respin) { if (lensRef.current === "which") e.spin(); else e.transform(); }        // the change happens on camera
    setRec(true); setSecs(0); const t0 = Date.now();
    const iv = setInterval(() => { const s = (Date.now() - t0) / 1000; setSecs(s); if (s >= MAX_SECONDS) e.stopRecording(); }, 200);
    try { const blob = await e.startRecording(tracks ?? stream.current?.getAudioTracks().map((t) => t.clone()) ?? []); if (Date.now() - t0 > 700) finish(blob); }
    catch { if (alive.current) toast.error("Recording isn't available in this browser", "You can still take photos."); }
    finally { clearInterval(iv); if (alive.current) setRec(false); }
  };
  const shootFile = async () => {
    if (!file || !eng.current) return;
    if (lens === "none") { finish(file); return; }
    if (file.type.startsWith("image/")) { await photo(); return; }
    const v = video.current!;
    try {
      if (!audioCtx.current) { const ac = new AudioContext(), out = ac.createMediaStreamDestination(); ac.createMediaElementSource(v).connect(out); audioCtx.current = { ac, out }; }
      await audioCtx.current.ac.resume();
    } catch { /* the picture still renders without sound */ }
    v.loop = false; v.muted = false; v.currentTime = 0;
    v.onended = () => { eng.current?.stopRecording(); v.onended = null; v.loop = true; v.muted = true; };
    await v.play().catch(() => undefined);
    await record(audioCtx.current?.out.stream.getAudioTracks().map((t) => t.clone()), true);
  };
  const shoot = () => { if (eng.current?.recording) eng.current.stopRecording(); else if (count) return; else if (file) void shootFile(); else if (mode === "photo") void photo(); else void record(); };
  // Photo mode: tap for a photo, hold for a video.
  const hold = useRef<{ t: ReturnType<typeof setTimeout> | null; on: boolean }>({ t: null, on: false });
  const press = (e: RPointerEvent) => { if (e.button !== 0 || file || mode !== "photo" || rec || delay) return; hold.current = { on: false, t: setTimeout(() => { hold.current.on = true; void record(); }, 380) }; };
  const release = () => { if (hold.current.t) clearTimeout(hold.current.t); hold.current.t = null; if (hold.current.on) eng.current?.stopRecording(); };
  const click = () => { if (hold.current.on) { hold.current.on = false; return; } shoot(); };

  function onFile(f: File | undefined) {
    if (!f) return;
    const img = f.type.startsWith("image/"), vid = /^video\/(mp4|webm|quicktime)$/.test(f.type);
    if (!img && !vid) { toast.error("That file can't be used", "Choose a photo, or an MP4, WebM or MOV video."); return; }
    if (f.size > MAX_BYTES) { toast.error("That file is over 50 MB"); return; }
    session.current++; stopCamera(); setTrouble(null); if (fileUrl.current) URL.revokeObjectURL(fileUrl.current);
    const url = URL.createObjectURL(f); fileUrl.current = url; const bad = () => toast.error("That file can't be opened", "Try another one.");
    if (img) { const im = new Image(); im.onload = () => { eng.current?.setSource(im, false); eng.current?.transform(); setFile(f); setReady(true); }; im.onerror = bad; im.src = url; }
    else { const v = video.current!; v.srcObject = null; v.src = url; v.muted = true; v.loop = true; v.onloadeddata = () => { v.onloadeddata = null; if (v.duration > 90) { toast.error("Choose a video of up to 90 seconds"); closeFile(); return; } eng.current?.setSource(v, false); setFile(f); setReady(true); }; v.onerror = bad; void v.play().catch(() => undefined); }
  }
  const closeFile = () => { const v = video.current; if (v) { v.onerror = null; v.onended = null; v.pause(); v.removeAttribute("src"); } setFile(null); void startCamera(back); };
  const again = () => {
    setShot(null); if (eng.current) eng.current.paused = false;
    if (file) void video.current?.play().catch(() => undefined);
    else if (!stream.current?.active || stream.current.getVideoTracks().some((t) => t.readyState === "ended")) void startCamera(back);
    eng.current?.setLens(lensRef.current);
  };
  const close = () => { if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) router.back(); else router.push(params.get("next")?.startsWith("/") && !params.get("next")!.startsWith("//") ? params.get("next")! : "/feed"); };

  const L = lensById(lens)!;
  const looking = !L.anywhere && st.tracking === "on" && !st.face && ready && !shot;
  const msg = st.tracking === "loading" && lens !== "none" ? "Waking the lens…" : st.tracking === "failed" && !L.anywhere ? "This lens can't start in this browser" : looking ? "Show your face" : L.hint;

  return (
    <main className="fixed inset-0 z-[80] flex items-center justify-center bg-black text-white">
      <h1 className="sr-only">Camera</h1>
      <div className="relative h-full w-full overflow-hidden bg-[#0b0b12] md:aspect-[9/16] md:h-[min(96dvh,960px)] md:w-auto md:rounded-3xl">
        <div ref={box} className="absolute inset-0" onClick={() => { if (!shot && lens === "which") eng.current?.spin(); else if (!shot) eng.current?.transform(); }} />
        {shot ? <Review shot={shot} onAgain={again} /> : (
          <>
            <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/70 to-transparent" />
            <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3 pt-[calc(12px+env(safe-area-inset-top))]">
              <button onClick={file ? closeFile : close} aria-label={file ? "Back to the camera" : "Close the camera"} className={round}><X className="h-6 w-6" /></button>
              {rec ? <span role="timer" className="mt-1.5 flex items-center gap-2 rounded-full bg-[#ff3b5c] px-3 py-1.5 text-[14px] font-bold tabular-nums"><span className="h-2 w-2 animate-pulse rounded-full bg-white" />{clock(secs)}</span> : null}
              <div className={`flex flex-col gap-2 ${rec ? "invisible" : ""}`}>
                {!file ? <button onClick={() => { const n = !back; setBack(n); void startCamera(n); }} aria-label={back ? "Use the front camera" : "Use the back camera"} disabled={!ready} className={round}><SwitchCamera className="h-[22px] w-[22px]" /></button> : null}
                {!file ? <button onClick={() => setDelay((d) => !d)} aria-pressed={delay} aria-label="3 second timer" className={`${round} ${delay ? "!bg-white !text-black" : ""}`}><Timer className="h-[22px] w-[22px]" /></button> : null}
              </div>
            </div>

            {count ? <p key={count} role="status" className="pointer-events-none absolute inset-0 flex animate-rise items-center justify-center text-[140px] font-extrabold [text-shadow:0_4px_40px_rgba(0,0,0,.5)]">{count}</p> : null}
            {!ready && !trouble ? <p role="status" className="absolute inset-0 flex items-center justify-center px-10 text-center text-[16px] text-white/80">Starting your camera…</p> : null}
            {trouble ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center px-8 pb-40 text-center">
                <p className="text-[22px] font-extrabold">{trouble === "denied" ? "The camera is off for Alienbook" : trouble === "webgl" ? "Lenses can't run in this browser" : "No camera found"}</p>
                <p className="mt-2 max-w-[320px] text-[15px] leading-[22px] text-white/75">{trouble === "denied" ? "Allow the camera in your browser's settings for this site, then try again. You can also put a lens on a photo or video you already have." : trouble === "webgl" ? "Open this page in an up-to-date Chrome, Safari or Firefox." : "Put a lens on a photo or video you already have."}</p>
                {trouble !== "webgl" ? <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <button onClick={() => pick.current?.click()} className="h-11 rounded-full bg-[#d3f82b] px-6 text-[15px] font-bold text-black">Choose a photo or video</button>
                  <button onClick={() => void startCamera(back)} className="h-11 rounded-full border border-white/40 px-5 text-[15px] font-bold">Try again</button>
                </div> : null}
              </div>
            ) : null}

            {!trouble ? (
              <div className="absolute inset-x-0 bottom-0 pb-[calc(14px+env(safe-area-inset-bottom))]">
                <div className={`pointer-events-none mb-3 px-6 text-center transition-opacity [text-shadow:0_1px_8px_rgba(0,0,0,.8)] ${rec ? "opacity-0" : ""}`}>
                  {lens !== "none" ? <p className="text-[18px] font-extrabold">{L.name}</p> : null}
                  <p role="status" className="min-h-5 text-[14px] leading-5 text-white/90">{msg}</p>
                </div>
                {/* The lens under the ring is the one that is on; that same button takes the shot. */}
                <div className="relative h-[92px]">
                  <div ref={strip} onScroll={onScroll} className={`ab-noscroll absolute inset-0 flex snap-x snap-mandatory items-center gap-3 overflow-x-auto px-[calc(50%-34px)] ${rec ? "!overflow-hidden" : ""}`} role="group" aria-label="Lenses">
                    {LENSES.map((l) => {
                      const on = l.id === lens;
                      return (
                        <button key={l.id} data-lens={l.id} onClick={() => (on ? click() : rec ? undefined : choose(l.id))} onPointerDown={on ? press : undefined} onPointerUp={on ? release : undefined} onPointerCancel={on ? release : undefined} onPointerLeave={on ? release : undefined} onContextMenu={(e) => e.preventDefault()}
                          aria-label={on ? (rec ? "Stop recording" : file ? "Use this lens" : mode === "photo" ? "Take a photo" : "Start recording") : l.name} aria-pressed={on ? undefined : false} title={l.name}
                          className={`relative h-[68px] w-[68px] shrink-0 snap-center select-none overflow-hidden rounded-full transition-all duration-200 [-webkit-touch-callout:none] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${on ? "" : `scale-[.78] ${rec ? "opacity-0" : "opacity-90"}`}`}
                          style={"css" in l.thumb ? { background: l.thumb.css } : undefined}>
                          {"src" in l.thumb ? <img src={l.thumb.src} alt="" draggable={false} className="h-full w-full object-cover" /> : null}
                          {on && rec ? <span className="absolute inset-0 flex items-center justify-center bg-black/35"><span className="h-7 w-7 rounded-[7px] bg-[#ff3b5c]" /></span> : on && file ? <span className="absolute inset-0 flex items-center justify-center bg-black/45"><Check className="h-8 w-8" strokeWidth={3} /></span> : on && mode === "video" ? <span className="absolute inset-0 m-auto h-6 w-6 rounded-full bg-[#ff3b5c] ring-2 ring-white" /> : null}
                        </button>
                      );
                    })}
                  </div>
                  <svg aria-hidden viewBox="0 0 92 92" className="pointer-events-none absolute left-1/2 top-0 h-[92px] w-[92px] -translate-x-1/2 -rotate-90"><circle cx="46" cy="46" r="41" fill="none" stroke="#fff" strokeOpacity={rec ? 0.35 : 1} strokeWidth="5" />{rec ? <circle cx="46" cy="46" r="41" fill="none" stroke="#ff3b5c" strokeWidth="5" strokeLinecap="round" pathLength={1} strokeDasharray={`${Math.min(1, secs / MAX_SECONDS)} 1`} /> : null}</svg>
                </div>
                <div className={`mt-3 grid grid-cols-[1fr_auto_1fr] items-center px-4 ${rec ? "invisible" : ""}`}>
                  <button onClick={() => pick.current?.click()} aria-label="Choose a photo or video" className={round}><Images className="h-[22px] w-[22px]" /></button>
                  {file ? <span className="text-[14px] font-bold text-white/85">Tap to use it</span> : (
                    <div role="radiogroup" aria-label="Camera mode" className="flex rounded-full bg-black/35 p-1 text-[14px] font-bold backdrop-blur-md">
                      {(["photo", "video"] as const).map((m) => <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={`h-9 rounded-full px-4 ${mode === m ? "bg-white text-black" : "text-white/85"}`}>{m === "photo" ? "Photo" : "Video"}</button>)}
                    </div>
                  )}
                  {lens === "which" && st.result ? <button onClick={() => eng.current?.spin()} aria-label="Spin again" className={`${round} justify-self-end`}><RefreshCw className="h-5 w-5" /></button> : <span />}
                </div>
              </div>
            ) : null}
            <input ref={pick} type="file" accept="image/*,video/mp4,video/webm,video/quicktime" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
          </>
        )}
      </div>
    </main>
  );
}

function Review({ shot, onAgain }: { shot: Shot; onAgain: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const isVideo = shot.blob.type.startsWith("video/");
  const [url, setUrl] = useState("");
  const [where, setWhere] = useState<Where>("story");
  const [followers, setFollowers] = useState(false);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(0);
  const [err, setErr] = useState("");
  const L = lensById(shot.lens)!;
  const name = `alienbook-${shot.lens === "none" ? "camera" : shot.lens}.${ext(shot.blob)}`;
  useEffect(() => { const u = URL.createObjectURL(shot.blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [shot]);

  const save = () => { const a = document.createElement("a"); a.href = url; a.download = name; a.click(); };
  async function out() {
    const f = new File([shot.blob], name, { type: shot.blob.type });
    const text = shot.lens === "none" ? `Made on Alienbook ${siteUrl()}` : `${shot.lens === "which" ? "Which being are you?" : L.line} Try it on your face: ${siteUrl()}/lens/${shot.lens}`;
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], text }); } catch { /* closed the sheet */ } return; }
    save(); try { await navigator.clipboard.writeText(text); toast("Saved to your device", "The link to the lens is copied. Paste it with your video."); } catch { toast("Saved to your device"); }
  }
  async function post() {
    if (busy) return;
    if (!user) { await keepShot(shot); router.push(`/auth?next=${encodeURIComponent("/lens?resume=1")}`); return; }
    setBusy(true); setErr(""); setProg(0.1);
    try {
      const tag = lensTag(shot.lens), content = [caption.trim(), tag].filter(Boolean).join("\n\n");
      const id = await publishCreation(user.id, { files: [shot.blob], content, story: where === "story", postType: where === "reel" ? "beam" : undefined, visibility: followers ? "followers" : "public", onProgress: (p) => setProg(0.1 + p * 0.9) });
      if (where === "story") { toast("Your story is up", "It stays for 24 hours."); router.push("/feed"); }
      else if (where === "reel") { toast("Your reel is live"); router.push("/beams"); }
      else { toast("Posted"); router.push(`/post/${id}`); }
    } catch (e) { setBusy(false); setErr((e as AppError).message || "Couldn't post. Please try again."); }
  }
  const places: { id: Where; label: string; sub: string; icon: typeof Send }[] = [
    { id: "story", label: "Story", sub: "24 hours", icon: Timer }, ...(isVideo ? [{ id: "reel" as const, label: "Reel", sub: "In Reels", icon: Clapperboard }] : []), { id: "post", label: "Feed", sub: "A regular post", icon: Newspaper },
  ];
  const side = "flex flex-col items-center gap-1 text-[12px] font-bold [text-shadow:0_1px_6px_rgba(0,0,0,.8)]";
  return (
    <div className="absolute inset-0 bg-[#0b0b12]">
      {url ? isVideo ? <video src={url} autoPlay loop playsInline controls={false} aria-label="Your video" className="h-full w-full object-cover" onClick={(e) => { const v = e.currentTarget; if (v.paused) void v.play(); else v.pause(); }} /> : <img src={url} alt="Your photo" className="h-full w-full object-cover" /> : null}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[420px] bg-gradient-to-t from-black/90 via-black/55 to-transparent" />
      <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3 pt-[calc(12px+env(safe-area-inset-top))]">
        <button onClick={onAgain} disabled={busy} aria-label="Take another" className={round}><RotateCcw className="h-5 w-5" /></button>
        <div className="flex flex-col gap-3">
          <button onClick={() => void out()} disabled={busy} className={side}><span className={round}><Share className="h-5 w-5" /></span>Send</button>
          <button onClick={save} disabled={busy} className={side}><span className={round}><Download className="h-5 w-5" /></span>Save</button>
          {isVideo ? <button onClick={() => { handOver(shot); router.push("/beams/create"); }} disabled={busy} className={side}><span className={round}><SlidersHorizontal className="h-5 w-5" /></span>Edit</button> : null}
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 px-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
        <label className="sr-only" htmlFor="lens-caption">Caption</label>
        <input id="lens-caption" dir="auto" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2000} placeholder="Say something…" autoComplete="off" disabled={busy}
          className="mb-3 h-12 w-full rounded-2xl border border-white/25 bg-black/40 px-4 text-[16px] text-white backdrop-blur-md placeholder:text-white/70 focus:border-white focus:outline-none" />
        <div role="radiogroup" aria-label="Where to share" className="mb-3 flex gap-2">
          {places.map((p) => (
            <button key={p.id} role="radio" aria-checked={where === p.id} onClick={() => setWhere(p.id)} disabled={busy} className={`flex min-h-[60px] flex-1 flex-col items-start justify-center rounded-2xl border px-3 text-left backdrop-blur-md transition-colors ${where === p.id ? "border-white bg-white text-black" : "border-white/25 bg-black/40 text-white"}`}>
              <span className="flex items-center gap-1.5 text-[15px] font-extrabold"><p.icon className="h-4 w-4" />{p.label}</span><span className={`text-[12px] leading-4 ${where === p.id ? "text-black/65" : "text-white/75"}`}>{p.sub}</span>
            </button>
          ))}
        </div>
        {err ? <p role="alert" className="mb-3 rounded-xl bg-[#ff3b5c]/90 px-3 py-2 text-[14px] font-semibold">{err}</p> : null}
        <div className="flex gap-2">
          <button onClick={() => setFollowers((f) => !f)} disabled={busy} aria-pressed={followers} className="flex h-[52px] items-center gap-2 rounded-full border border-white/25 bg-black/40 px-4 text-[14px] font-bold backdrop-blur-md">{followers ? <><Users className="h-[18px] w-[18px]" />Followers</> : <><Globe className="h-[18px] w-[18px]" />Everyone</>}</button>
          <button onClick={() => void post()} disabled={busy} className="relative flex h-[52px] flex-1 items-center justify-center gap-2 overflow-hidden rounded-full bg-[#d3f82b] text-[16px] font-extrabold text-black disabled:opacity-90">
            {busy ? <span aria-hidden className="absolute inset-y-0 left-0 bg-black/15 transition-[width] duration-500" style={{ width: `${prog * 100}%` }} /> : null}
            <span className="relative flex items-center gap-2">{busy ? "Sharing…" : !user ? "Join to share it" : where === "story" ? "Add to your story" : where === "reel" ? "Share reel" : "Post"}<Send className="h-[18px] w-[18px]" /></span>
          </button>
        </div>
      </div>
    </div>
  );
}
