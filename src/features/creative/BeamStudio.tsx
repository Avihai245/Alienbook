"use client";
// /beams/create — Reel Studio (design M:1492-1534, S:5147-5226). Record with the camera or upload a
// video (≤50 MB, MP4/WebM/MOV), or start from an animated template; edit on-device (filters, FX, text,
// captions, synthesized music, trim, speed) and post as a real `beam` post.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Send, Clapperboard, Upload, Video, Circle, Square, Play, Pause, Search, Sparkles, Type, Captions,
  Music, SlidersHorizontal, LayoutTemplate, Plus, Trash2, Check, Download,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import type { Visibility } from "@/lib/types";
import { chip } from "./OverlayLayer";
import { CATALOG, CATS, PRESETS, ReelEngine, SCENES, TRACKS, fillTokens, sceneThumb, type Caption, type FxKey, type Params, type PresetKey, type TextLayer } from "./reel-engine";
import { publishCreation } from "./publish";
import { takeHandedOver } from "@/features/lens/keep";
import { lensTag } from "@/features/lens/lenses";

const MAX_BYTES = 50 * 1024 * 1024;
const MAX_SECONDS = 90;
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
type Tab = "template" | "filters" | "text" | "captions" | "music" | "edit" | "post";
const SW = ["#ffffff", "#d3f82b", "#ffe53b", "#ff4d6d", "#7ec8e3", "#b58cff", "#000000"];
const fmt = (n: number) => { n = Math.max(0, n || 0); return Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0"); };
const PREF_KEY = "ab_tpl_pref";
type Pref = { used: Record<string, number>; cats: Record<string, number> };
const readPref = (): Pref => { try { const p = JSON.parse(localStorage.getItem(PREF_KEY) || "{}"); return { used: p.used || {}, cats: p.cats || {} }; } catch { return { used: {}, cats: {} }; } };

export function BeamStudio() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const eng = useRef<ReelEngine | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const audRef = useRef<HTMLInputElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const recTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const srcFile = useRef<Blob | null>(null); // original upload / camera recording, posted as-is when nothing was edited
  const srcUrl = useRef<string | null>(null);

  const [step, setStep] = useState<"source" | "edit">("source");
  const [tab, setTab] = useState<Tab>("filters");
  const [cam, setCam] = useState(false);
  const [camStarting, setCamStarting] = useState(false);   // the camera can take seconds to start: show it at once
  const [recording, setRecording] = useState(false);
  const [recSecs, setRecSecs] = useState(0);
  const [scene, setScene] = useState<string | null>(null);
  const [dur, setDur] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [p, setP] = useState<Params>(ReelEngine.defaults());
  const [sel, setSel] = useState<string | null>(null);
  const [script, setScript] = useState("");
  const [caption, setCaption] = useState("");
  const [audience, setAudience] = useState<Visibility>("public");
  const [customName, setCustomName] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "post" | "save">(null);
  const [prog, setProg] = useState(0);
  const [err, setErr] = useState("");
  const [tq, setTq] = useState("");
  const [tcat, setTcat] = useState("foryou");
  const [tn, setTn] = useState(20);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [pref, setPref] = useState<Pref>({ used: {}, cats: {} });

  const who = useMemo(() => ({
    lineage: SPECIES[speciesKeyFromName(profile?.species)]?.name ?? "Starseed",
    handle: profile?.handle ?? "you",
    name: String(profile?.display_name || profile?.handle || "you").split(" ")[0],
  }), [profile]);

  // Engine lifecycle.
  useEffect(() => {
    if (!canvasRef.current) return;
    const e = new ReelEngine(canvasRef.current);
    e.onTick = (t, pl) => { setTime(t); setPlaying(pl); };
    eng.current = e;
    setPref(readPref());
    const h = takeHandedOver();       // "Edit" in the lens camera
    if (h) { setCaption(lensTag(h.lens) ? `\n\n${lensTag(h.lens)}` : ""); void loadSrc(h.blob); }
    return () => {
      e.destroy(); eng.current = null;
      stream.current?.getTracks().forEach((t) => t.stop());
      if (recTimer.current) clearInterval(recTimer.current);
      if (srcUrl.current) URL.revokeObjectURL(srcUrl.current);
    };
  }, []);

  const set = useCallback((patch: Partial<Params>) => {
    setP((cur) => ({ ...cur, ...patch }));
    const e = eng.current; if (!e) return;
    e.set(patch);
    if ("music" in patch && e.playing) e.startMusic();
  }, []);

  async function loadSrc(blob: Blob) {
    const e = eng.current; if (!e) return;
    try {
      setErr("");
      if (srcUrl.current) URL.revokeObjectURL(srcUrl.current);
      const url = URL.createObjectURL(blob); srcUrl.current = url; srcFile.current = blob;
      const d = await e.load(url);
      const t1 = Math.min(d, MAX_SECONDS);
      e.set({ trim: [0, t1] });
      setP((cur) => ({ ...cur, trim: [0, t1] })); setDur(d); setTime(0); setScene(null); setStep("edit"); setTab("filters");
      if (d > MAX_SECONDS) setErr(`Reels can be up to ${MAX_SECONDS} seconds. The end was trimmed; adjust it under Edit.`);
      e.seek(0);
    } catch { srcFile.current = null; setErr("This video can't be opened. Try an MP4 or WebM file."); }
  }

  function onFile(f: File | undefined) {
    if (!f) return;
    if (!VIDEO_TYPES.includes(f.type)) return setErr("Choose an MP4, WebM or MOV video.");
    if (f.size > MAX_BYTES) return setErr("Videos must be under 50 MB.");
    void loadSrc(f);
  }

  async function startCam() {
    if (camStarting) return;
    setCamStarting(true); setErr("");
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 1280 } }, audio: true });
      stream.current = st;
      const e = eng.current!; e.useScene = false; e.v.src = ""; e.v.srcObject = st; e.v.muted = true; await e.v.play();
      setCam(true); setErr("");
    } catch { setErr("Camera or microphone access was blocked. Allow it in your browser settings, or upload a video instead."); }
    finally { setCamStarting(false); }
  }
  function stopCamStream() { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; const e = eng.current; if (e) { e.v.srcObject = null; e.v.muted = false; } }
  function cancelCam() { if (rec.current?.state === "recording") { rec.current.onstop = null; rec.current.stop(); } stopCamStream(); setCam(false); setRecording(false); if (recTimer.current) clearInterval(recTimer.current); }
  function record() {
    const st = stream.current; if (!st || typeof MediaRecorder === "undefined") return setErr("Recording isn't supported in this browser.");
    const chunks: Blob[] = [];
    const mime = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
    const mr = new MediaRecorder(st, mime ? { mimeType: mime } : undefined); rec.current = mr;
    mr.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
    mr.onstop = () => {
      if (recTimer.current) clearInterval(recTimer.current);
      const type = (mr.mimeType || mime || "video/webm").split(";")[0];
      stopCamStream(); setRecording(false); setCam(false);
      void loadSrc(new Blob(chunks, { type: VIDEO_TYPES.includes(type) ? type : "video/webm" }));
    };
    mr.start(250); setRecording(true); setRecSecs(0);
    const started = Date.now();
    recTimer.current = setInterval(() => { const s = Math.floor((Date.now() - started) / 1000); setRecSecs(s); if (s >= 60 && mr.state === "recording") mr.stop(); }, 250);
  }
  const stopRec = () => { if (rec.current?.state === "recording") rec.current.stop(); };

  function applyTemplate(id: string) {
    const S = SCENES[id], e = eng.current; if (!e) return;
    const pr = readPref(); pr.used[id] = (pr.used[id] || 0) + 1; if (S.cat) pr.cats[S.cat] = (pr.cats[S.cat] || 0) + 1;
    try { localStorage.setItem(PREF_KEY, JSON.stringify(pr)); } catch { /* private mode */ } setPref(pr);
    const texts = S.slots.map((q) => fillTokens(q[1], who));
    srcFile.current = null;
    const d = e.loadScene(id, texts, S.color);
    const music = id === "frequency" ? "heart" : "drift";
    e.set({ sceneTexts: texts, sceneColor: S.color, music });
    setP((cur) => ({ ...cur, sceneTexts: texts, sceneColor: S.color, trim: [0, d], music }));
    setScene(id); setDur(d); setTime(0); setStep("edit"); setTab("template"); setErr("");
    e.seek(0); setTimeout(() => e.play(), 120);
  }

  // Template list ("For you" = your own usage on this device, then a stable daily shuffle).
  const list = useMemo(() => {
    const q = tq.trim().toLowerCase(); const day = new Date().toDateString();
    const hs = (s: string) => { let x = 0; for (const ch of s) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x; };
    let ids = [...CATALOG];
    if (tcat === "foryou") ids.sort((a, b) => ((pref.cats[SCENES[b].cat!] || 0) - (pref.used[b] ? 3 : 0) + (hs(b + day) % 30) / 10) - ((pref.cats[SCENES[a].cat!] || 0) - (pref.used[a] ? 3 : 0) + (hs(a + day) % 30) / 10));
    else if (tcat !== "all") ids = ids.filter((id) => SCENES[id].cat === tcat);
    if (q) ids = ids.filter((id) => { const S = SCENES[id]; return (S.name + " " + S.desc + " " + S.cat + " " + (S.tags || []).join(" ")).toLowerCase().includes(q); });
    return ids;
  }, [tq, tcat, pref]);
  const shown = list.slice(0, tn);
  useEffect(() => {
    if (step !== "source") return;
    const missing = shown.filter((id) => !thumbs[id]);
    if (!missing.length) return;
    const t = setTimeout(() => setThumbs((th) => { const n = { ...th }; missing.forEach((id) => (n[id] = sceneThumb(id))); return n; }), 30);
    return () => clearTimeout(t);
  }, [shown, thumbs, step]);

  // Drag selected text on the canvas.
  useEffect(() => {
    const el = canvasRef.current; if (!el) return;
    let on = false;
    const drag = (ev: PointerEvent) => {
      if (!sel || step !== "edit") return;
      const b = el.getBoundingClientRect();
      const x = Math.min(0.95, Math.max(0.05, (ev.clientX - b.left) / b.width)), y = Math.min(0.95, Math.max(0.05, (ev.clientY - b.top) / b.height));
      setP((cur) => { const texts = cur.texts.map((q) => (q.id === sel ? { ...q, x, y } : q)); eng.current?.set({ texts }); return { ...cur, texts }; });
    };
    const down = (ev: PointerEvent) => { on = true; drag(ev); };
    const mv = (ev: PointerEvent) => { if (on) drag(ev); };
    const up = () => (on = false);
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
    return () => { el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); };
  }, [sel, step]);

  const selText = p.texts.find((x) => x.id === sel);
  const upText = (id: string, patch: Partial<TextLayer>) => set({ texts: p.texts.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const upCap = (i: number, patch: Partial<Caption>) => set({ caps: p.caps.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

  /** True when the source video can be posted unchanged (no re-encode, best quality). */
  const untouched = !scene && !!srcFile.current && p.filter === "none" && !Object.values(p.fx).some(Boolean) && !p.texts.some((t) => t.text.trim()) && !p.caps.length
    && p.music === "none" && p.speed === 1 && p.adj.b === 1 && p.adj.c === 1 && p.adj.s === 1 && p.trim[0] < 0.05 && p.trim[1] >= dur - 0.05;

  async function render(): Promise<Blob> {
    if (untouched && srcFile.current) return srcFile.current;
    const e = eng.current!;
    const blob = await e.export((v) => setProg(v * 0.85));
    if (blob.size > MAX_BYTES) throw { message: "The rendered reel is over 50 MB. Trim it shorter and try again." };
    return blob;
  }

  async function publish() {
    if (!user) { router.push("/auth?next=/beams/create"); return; }
    if (busy) return;
    setBusy("post"); setProg(0); setErr("");
    try {
      eng.current?.pause();
      const blob = await render();
      await publishCreation(user.id, { files: [blob], content: caption.trim(), postType: "beam", visibility: audience, onProgress: (v) => setProg(0.85 + v * 0.15) });
      toast("Your reel is live", "It appears in Reels and on your profile.");
      router.push("/beams");
    } catch (e) {
      setBusy(null);
      const m = (e as AppError).message;
      setErr(m && !/recording_unsupported/.test(m) ? m : "Rendering failed in this browser. Try Chrome or Firefox, or post the original video without edits.");
    }
  }

  async function download() {
    setBusy("save"); setProg(0);
    try {
      const blob = await render();
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "alienbook-beam." + (blob.type.includes("mp4") ? "mp4" : blob.type.includes("quicktime") ? "mov" : "webm"); a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch { setErr("Rendering failed."); }
    finally { setBusy(null); }
  }

  function startOver() {
    eng.current?.pause(); srcFile.current = null;
    const d = ReelEngine.defaults(); eng.current?.set(d); setP(d);
    setStep("source"); setScene(null); setSel(null); setScript(""); setCustomName(null); setErr("");
  }

  const stp = step !== "edit" ? 1 : busy === "post" || tab === "post" ? 3 : 2;
  const seg = (n: number) => "h-1 flex-1 rounded-full transition-colors duration-300 " + (stp >= n ? "bg-ab-accent" : "bg-ab-line2");
  const tabs: [Tab, string, typeof Sparkles][] = [...(scene ? [["template", "Template", LayoutTemplate] as [Tab, string, typeof Sparkles]] : []), ["filters", "Filters", Sparkles], ["text", "Text", Type], ["captions", "Captions", Captions], ["music", "Music", Music], ["edit", "Edit", SlidersHorizontal], ["post", "Post", Send]];
  const range = (label: string, v: number, min: number, max: number, step2: number, on: (n: number) => void, right?: string) => (
    <label className="block"><span className="flex justify-between text-[13px] font-semibold text-ab-text"><span>{label}</span>{right ? <span className="tabular-nums text-ab-muted">{right}</span> : null}</span>
      <input type="range" min={min} max={max} step={step2} value={v} onChange={(e) => on(+e.target.value)} className="mt-1 w-full accent-[var(--ab-accent)]" /></label>
  );
  const errBox = err ? <p role="alert" className="mt-3 rounded-xl border border-ab-danger/40 bg-ab-danger/10 px-3 py-2 text-[13px] text-ab-danger">{err}</p> : null;
  const primaryBtn = "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-50";
  const ghostBtn = "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]";

  return (
    <main className="@container min-h-screen border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/85 px-4 pb-2.5 pt-2.5 backdrop-blur-xl md:top-0">
        <div className="flex items-center gap-3">
          <button onClick={() => { eng.current?.pause(); router.push("/beams"); }} aria-label="Back to Reels" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-ab-text/[0.08]"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></button>
          <div className="min-w-0 flex-1">
            <h1 className="text-[18px] font-extrabold leading-6 text-ab-text">New reel · <span className="text-ab-ink">{["Select", "Edit", "Share"][stp - 1]}</span></h1>
            <p className="truncate text-[13px] text-ab-muted">{stp === 1 ? "Pick a template, upload a video or record one." : stp === 2 ? "Add filters, text, captions or music. Tap Next when you're happy." : "Write a caption and share your reel."}</p>
          </div>
          {stp === 2 && !busy ? <button onClick={() => setTab("post")} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ab-accent px-4 text-[14px] font-extrabold text-ab-onaccent hover:bg-ab-accent-hover">Next<ArrowRight className="h-4 w-4" strokeWidth={2.5} /></button> : null}
          {stp === 3 && !busy ? <button onClick={publish} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ab-accent px-4 text-[14px] font-extrabold text-ab-onaccent hover:bg-ab-accent-hover"><Send className="h-4 w-4" strokeWidth={2.5} />Share</button> : null}
        </div>
        <div className="mt-2.5 flex items-center gap-1.5" role="progressbar" aria-label={`Step ${stp} of 3`} aria-valuenow={stp} aria-valuemin={1} aria-valuemax={3}><span className={seg(1)} /><span className={seg(2)} /><span className={seg(3)} /></div>
      </div>

      <input ref={fileRef} type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" aria-label="Choose a video" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={audRef} type="file" accept="audio/*" className="hidden" aria-label="Choose an audio file" onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
        if (f.size > 20 * 1024 * 1024) return setErr("Audio files must be under 20 MB.");
        try { await eng.current!.setMusicFile(f); set({ music: "custom" }); setCustomName(f.name); } catch { setErr("That audio file can't be read."); }
      }} />

      <div className="grid gap-5 p-4 @3xl:grid-cols-[320px_1fr]">
        <div className={`mx-auto w-full max-w-[320px] ${step === "source" && !cam ? "hidden @3xl:block" : ""} @3xl:sticky @3xl:top-[130px] @3xl:self-start`}>
          <div className="relative aspect-[9/16] overflow-hidden rounded-2xl border border-ab-line bg-black">
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" aria-label="Reel preview" />
            {step === "source" ? (
              <div className={`absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center ${cam ? "justify-end bg-gradient-to-t from-black/80 to-transparent" : "bg-black/85"}`}>
                {!cam ? (
                  <>
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><Clapperboard className="h-7 w-7" strokeWidth={1.75} /></span>
                    <p className="text-[20px] font-extrabold text-white">Start a new reel</p>
                    <button onClick={() => fileRef.current?.click()} className={`w-full ${primaryBtn}`}><Upload className="h-4 w-4" strokeWidth={2} />Upload video</button>
                    <button onClick={startCam} disabled={camStarting} aria-busy={camStarting} className={`w-full ${ghostBtn} !border-white/40 !text-white disabled:opacity-70`}><Video className="h-4 w-4" strokeWidth={2} />{camStarting ? "Starting camera…" : "Record with camera"}</button>
                    <p className="text-[12px] text-white/60">Or pick a template on the right</p>
                  </>
                ) : (
                  <>
                    {recording ? <p className="flex items-center gap-2 text-[14px] font-bold tabular-nums text-white"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#f4212e]" />{fmt(recSecs)} / 1:00</p> : null}
                    {!recording ? <button onClick={record} className={`w-full ${primaryBtn}`}><Circle className="h-4 w-4" strokeWidth={2} />Start recording</button>
                      : <button onClick={stopRec} className={`w-full ${primaryBtn} !bg-ab-danger !text-white`}><Square className="h-4 w-4" strokeWidth={2} />Stop</button>}
                    <button onClick={cancelCam} className="text-[13px] font-semibold text-white/70 hover:text-white">Cancel</button>
                  </>
                )}
              </div>
            ) : null}
          </div>
          {step === "edit" ? (
            <div className="mt-3 flex items-center gap-3">
              <button onClick={() => { const e = eng.current; if (!e) return; if (e.playing) e.pause(); else e.play(); }} aria-label={playing ? "Pause" : "Play"} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-text text-ab-bg">{playing ? <Pause className="h-4 w-4" strokeWidth={2} /> : <Play className="h-4 w-4" strokeWidth={2} />}</button>
              <input type="range" aria-label="Scrub" min={0} max={dur || 1} step={0.05} value={Math.round(time * 100) / 100} onChange={(e) => eng.current?.seek(+e.target.value)} className="min-w-0 flex-1 accent-[var(--ab-accent)]" />
              <span className="shrink-0 text-[12px] tabular-nums text-ab-muted">{fmt(time - p.trim[0])} / {fmt(p.trim[1] - p.trim[0])}</span>
            </div>
          ) : null}
          {step === "edit" || cam ? errBox : null}
        </div>

        <div className="min-w-0">
          {step === "source" ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => fileRef.current?.click()} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ab-accent px-4 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><Upload className="h-4 w-4" strokeWidth={2} />Upload video</button>
                <button onClick={startCam} disabled={camStarting} aria-busy={camStarting} className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-ab-line2 px-4 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-70"><Video className="h-4 w-4" strokeWidth={2} />{camStarting ? "Starting camera…" : "Record"}</button>
              </div>
              <p className="mt-2 text-[12px] text-ab-muted">MP4, WebM or MOV · up to 50 MB · reels are up to {MAX_SECONDS} seconds.</p>
              {!cam ? errBox : null}
              <h2 className="mt-6 text-[22px] font-extrabold text-ab-text">Or start from a template</h2>
              <p className="mt-1 text-[14px] text-ab-muted">Animated scenes rendered on your device. Edit every line before you share.</p>
              <label className="mt-3 flex h-11 items-center gap-2 rounded-full bg-ab-line px-4 focus-within:ring-1 focus-within:ring-ab-accent">
                <Search className="h-4 w-4 text-ab-muted" strokeWidth={2} /><span className="sr-only">Search templates</span>
                <input value={tq} onChange={(e) => { setTq(e.target.value); setTn(20); }} placeholder={`Search ${CATALOG.length} templates`} className="w-full bg-transparent text-[15px] text-ab-text outline-none placeholder:text-ab-muted" />
              </label>
              <div className="ab-noscroll mt-3 flex gap-2 overflow-x-auto">
                {[["foryou", "For you"], ["all", "All"], ...CATS.map((c) => [c, c])].map(([k, l]) => <button key={k} aria-pressed={tcat === k} onClick={() => { setTcat(k); setTn(20); }} className={chip(tcat === k)}>{l}</button>)}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 @xl:grid-cols-3 @4xl:grid-cols-4">
                {shown.map((id) => { const S = SCENES[id]; return (
                  <button key={id} onClick={() => applyTemplate(id)} className="group text-left">
                    <span className="relative block aspect-[9/16] overflow-hidden rounded-xl border border-ab-line bg-cover bg-center transition-transform group-hover:scale-[1.02]" style={{ backgroundColor: "#070a10", backgroundImage: thumbs[id] ? `url(${thumbs[id]})` : undefined }}>
                      {!thumbs[id] ? <span className="ab-skeleton absolute inset-0" /> : null}
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2"><span className="block text-[13px] font-bold text-white">{S.name}</span><span className="block text-[11px] text-white/70">{S.cat} · {S.dur}s</span></span>
                    </span>
                  </button>
                ); })}
              </div>
              {!list.length ? <p className="py-8 text-center text-[14px] text-ab-muted">No templates match your search.</p> : null}
              {list.length > tn ? <button onClick={() => setTn(tn + 20)} className={`mx-auto mt-4 flex ${ghostBtn}`}>Show {list.length - tn} more</button> : null}
            </>
          ) : (
            <>
              <div role="tablist" aria-label="Edit reel" className="ab-noscroll flex gap-1 overflow-x-auto">
                {tabs.map(([k, l, I]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={"flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold transition-colors " + (tab === k ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:bg-ab-text/[0.06]")}><I className="h-4 w-4" strokeWidth={2} />{l}</button>)}
              </div>
              <div className="mt-4 rounded-2xl border border-ab-line p-4">
                {tab === "template" && scene ? (
                  <>
                    <p className="text-[15px] font-extrabold text-ab-text">{SCENES[scene].name}</p>
                    <div className="mt-3 space-y-3">
                      {SCENES[scene].slots.map((q, i) => (
                        <label key={i} className="block"><span className="text-[12px] font-semibold uppercase tracking-wider text-ab-muted">{q[0]}</span>
                          <input value={p.sceneTexts[i] || ""} onChange={(e) => { const a = [...p.sceneTexts]; a[i] = e.target.value.slice(0, 80); set({ sceneTexts: a }); }} className="mt-1 h-11 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text outline-none focus:border-ab-accent" /></label>
                      ))}
                    </div>
                    <p className="mt-4 text-[12px] font-semibold uppercase tracking-wider text-ab-muted">Accent</p>
                    <div className="mt-2 flex flex-wrap gap-2">{["#d3f82b", "#7ec8e3", "#b58cff", "#ff6bd6", "#ffb14a", "#3fd07d"].map((c) => <button key={c} aria-label={`Accent ${c}`} aria-pressed={p.sceneColor === c} onClick={() => set({ sceneColor: c })} className={"h-8 w-8 rounded-full border-2 " + (p.sceneColor === c ? "border-white" : "border-transparent")} style={{ background: c }} />)}</div>
                  </>
                ) : null}
                {tab === "filters" ? (
                  <>
                    <div className="ab-noscroll flex gap-2 overflow-x-auto pb-1">
                      {(Object.keys(PRESETS) as PresetKey[]).map((k) => <button key={k} aria-pressed={p.filter === k} onClick={() => set({ filter: k })} className={"flex w-[76px] shrink-0 flex-col items-center gap-1.5 rounded-xl border p-2 text-[12px] font-semibold " + (p.filter === k ? "border-ab-accent bg-ab-accent/10 text-ab-text" : "border-ab-line text-ab-muted hover:border-ab-line2")}><span className="h-8 w-8 rounded-full" style={{ background: PRESETS[k].tint || (k === "void" ? "#444" : "#888") }} />{PRESETS[k].name}</button>)}
                    </div>
                    <div className="mt-4">{range("Intensity", p.k, 0, 1, 0.02, (n) => set({ k: n }), Math.round(p.k * 100) + "%")}</div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {([["vignette", "Vignette"], ["grain", "Film grain"], ["glow", "Glow"], ["scan", "Scanlines"], ["flash", "Pulse flash"]] as [FxKey, string][]).map(([k, l]) => <button key={k} aria-pressed={p.fx[k]} onClick={() => set({ fx: { ...p.fx, [k]: !p.fx[k] } })} className={chip(p.fx[k])}>{l}</button>)}
                    </div>
                  </>
                ) : null}
                {tab === "text" ? (
                  <>
                    <button onClick={() => { const id = "t" + Date.now(); set({ texts: [...p.texts, { id, text: "Your text", x: 0.5, y: 0.4, size: 56, color: "#ffffff", style: "outline" }] }); setSel(id); }} className={ghostBtn}><Plus className="h-4 w-4" strokeWidth={2} />Add text</button>
                    <p className="mt-2 text-[12px] text-ab-muted">Select a line, then drag on the video to place it.</p>
                    <div className="mt-3 space-y-2">
                      {p.texts.map((x) => (
                        <div key={x.id} className={"flex items-center gap-2 rounded-xl border p-2 " + (sel === x.id ? "border-ab-accent bg-ab-accent/5" : "border-ab-line")}>
                          <input aria-label="Text" value={x.text} onFocus={() => setSel(x.id)} onChange={(e) => upText(x.id, { text: e.target.value.slice(0, 120) })} className="h-9 min-w-0 flex-1 bg-transparent text-[15px] text-ab-text outline-none" />
                          <button onClick={() => { set({ texts: p.texts.filter((q) => q.id !== x.id) }); if (sel === x.id) setSel(null); }} aria-label="Delete text" className="text-ab-muted hover:text-ab-danger"><Trash2 className="h-4 w-4" strokeWidth={2} /></button>
                        </div>
                      ))}
                    </div>
                    {selText ? (
                      <div className="mt-4 space-y-3">
                        {range("Size", selText.size, 20, 140, 2, (n) => upText(selText.id, { size: n }))}
                        <div className="flex flex-wrap gap-2">{SW.map((c) => <button key={c} aria-label={`Color ${c}`} aria-pressed={selText.color === c} onClick={() => upText(selText.id, { color: c })} className={"h-8 w-8 rounded-full border-2 " + (selText.color === c ? "border-ab-accent" : "border-ab-line2")} style={{ background: c }} />)}</div>
                        <div className="flex flex-wrap gap-2">{([["outline", "Outline"], ["plain", "Shadow"], ["box", "Box"], ["neon", "Neon"]] as [TextLayer["style"], string][]).map(([k, l]) => <button key={k} aria-pressed={selText.style === k} onClick={() => upText(selText.id, { style: k })} className={chip(selText.style === k)}>{l}</button>)}</div>
                      </div>
                    ) : null}
                  </>
                ) : null}
                {tab === "captions" ? (
                  <>
                    <label className="block"><span className="sr-only">Script</span>
                      <textarea dir="auto" value={script} onChange={(e) => setScript(e.target.value)} rows={3} placeholder="Paste or type your script. Captions are timed across your clip." className="w-full resize-none rounded-xl border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent" /></label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button onClick={() => {
                        const words = script.trim().split(/\s+/).filter(Boolean); if (!words.length) return setErr("Paste your script first.");
                        const chunks: string[] = []; for (let i = 0; i < words.length; i += 5) chunks.push(words.slice(i, i + 5).join(" "));
                        const span = (p.trim[1] - p.trim[0]) / chunks.length;
                        set({ caps: chunks.map((c, i) => ({ s: p.trim[0] + i * span, e: p.trim[0] + (i + 1) * span - 0.05, text: c })) }); setErr("");
                        toast("Captions timed", `${chunks.length} lines across your clip`);
                      }} className={primaryBtn}><Captions className="h-4 w-4" strokeWidth={2} />Auto-time captions</button>
                      <button onClick={() => { const a = Math.max(p.trim[0], time); set({ caps: [...p.caps, { s: a, e: Math.min(p.trim[1], a + 2.5), text: "New caption" }].sort((x, y) => x.s - y.s) }); }} className={ghostBtn}><Plus className="h-4 w-4" strokeWidth={2} />Add line</button>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">{([["pop", "Pop"], ["classic", "Classic"], ["neon", "Neon"]] as [Params["capStyle"], string][]).map(([k, l]) => <button key={k} aria-pressed={p.capStyle === k} onClick={() => set({ capStyle: k })} className={chip(p.capStyle === k)}>{l}</button>)}</div>
                    {!p.caps.length ? <p className="mt-3 text-[13px] text-ab-muted">No captions yet.</p> : null}
                    <div className="mt-3 space-y-2">
                      {p.caps.map((c, i) => (
                        <div key={i} className="rounded-xl border border-ab-line p-2">
                          <div className="flex items-center gap-2">
                            <input aria-label={`Caption ${i + 1}`} value={c.text} onChange={(e) => upCap(i, { text: e.target.value.slice(0, 140) })} className="h-9 min-w-0 flex-1 bg-transparent text-[15px] text-ab-text outline-none" />
                            <button onClick={() => eng.current?.seek(c.s)} aria-label="Jump to caption" className="text-ab-muted hover:text-ab-text"><Play className="h-4 w-4" strokeWidth={2} /></button>
                            <button onClick={() => set({ caps: p.caps.filter((_, j) => j !== i) })} aria-label="Delete caption" className="text-ab-muted hover:text-ab-danger"><Trash2 className="h-4 w-4" strokeWidth={2} /></button>
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-[12px] text-ab-muted">
                            <input aria-label="Start second" inputMode="decimal" defaultValue={c.s.toFixed(1)} onBlur={(e) => upCap(i, { s: Math.max(0, +e.target.value || 0) })} className="h-8 w-16 rounded-lg border border-ab-line2 bg-transparent px-2 text-ab-text" /> to
                            <input aria-label="End second" inputMode="decimal" defaultValue={c.e.toFixed(1)} onBlur={(e) => upCap(i, { e: Math.max(0, +e.target.value || 0) })} className="h-8 w-16 rounded-lg border border-ab-line2 bg-transparent px-2 text-ab-text" /> sec
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : null}
                {tab === "music" ? (
                  <>
                    <div className="space-y-2">
                      {TRACKS.map((tk) => <button key={tk.id} aria-pressed={p.music === tk.id} onClick={() => set({ music: tk.id })} className={"flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left " + (p.music === tk.id ? "border-ab-accent bg-ab-accent/10" : "border-ab-line hover:border-ab-line2")}><span><span className="block text-[15px] font-bold text-ab-text">{tk.name}</span>{tk.note ? <span className="block text-[12px] text-ab-muted">{tk.note}</span> : null}</span>{p.music === tk.id ? <Check className="h-4 w-4 text-ab-ink" strokeWidth={2.5} /> : null}</button>)}
                    </div>
                    <button onClick={() => audRef.current?.click()} className={`mt-3 ${ghostBtn}`}><Upload className="h-4 w-4" strokeWidth={2} />{p.music === "custom" && customName ? `Your audio: ${customName.slice(0, 28)}` : "Upload your own audio"}</button>
                    <p className="mt-2 text-[12px] text-ab-muted">Only use audio you have the rights to share.</p>
                    <div className="mt-4 space-y-3">
                      {range("Music volume", p.mv, 0, 1, 0.02, (n) => set({ mv: n }))}
                      {!scene ? range("Original audio", p.ov, 0, 1, 0.02, (n) => set({ ov: n })) : null}
                    </div>
                  </>
                ) : null}
                {tab === "edit" ? (
                  <>
                    <p className="text-[13px] font-semibold text-ab-text">Trim · {fmt(p.trim[1] - p.trim[0])}</p>
                    <div className="mt-1 space-y-2">
                      {range("Start", p.trim[0], 0, dur || 1, 0.1, (n) => { const t0 = Math.min(n, p.trim[1] - 0.5); set({ trim: [t0, Math.min(p.trim[1], t0 + MAX_SECONDS)] }); eng.current?.seek(t0); }, fmt(p.trim[0]))}
                      {range("End", p.trim[1], 0, dur || 1, 0.1, (n) => { const t1 = Math.max(n, p.trim[0] + 0.5); set({ trim: [Math.max(p.trim[0], t1 - MAX_SECONDS), t1] }); }, fmt(p.trim[1]))}
                    </div>
                    <p className="mt-4 text-[13px] font-semibold text-ab-text">Speed</p>
                    <div className="mt-1 flex flex-wrap gap-2">{[0.5, 1, 1.5, 2].map((v) => <button key={v} aria-pressed={p.speed === v} onClick={() => set({ speed: v })} className={chip(p.speed === v)}>{v}x</button>)}</div>
                    <div className="mt-4 space-y-3">
                      {range("Brightness", p.adj.b, 0.5, 1.6, 0.02, (n) => set({ adj: { ...p.adj, b: n } }))}
                      {range("Contrast", p.adj.c, 0.5, 1.6, 0.02, (n) => set({ adj: { ...p.adj, c: n } }))}
                      {range("Saturation", p.adj.s, 0.5, 1.6, 0.02, (n) => set({ adj: { ...p.adj, s: n } }))}
                    </div>
                  </>
                ) : null}
                {tab === "post" ? (
                  <>
                    <label className="block"><span className="sr-only">Caption</span>
                      <textarea dir="auto" value={caption} onChange={(e) => setCaption(e.target.value.slice(0, 300))} rows={3} placeholder="Write a caption. Add #tags to be found." className="w-full resize-none rounded-xl border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent" /></label>
                    <p className="mt-1 text-right text-[12px] tabular-nums text-ab-muted">{300 - caption.length}</p>
                    <p className="text-[13px] font-semibold text-ab-text">Audience</p>
                    <div className="mt-1 flex flex-wrap gap-2">{([["public", "Everyone"], ["followers", "Followers"]] as [Visibility, string][]).map(([k, l]) => <button key={k} aria-pressed={audience === k} onClick={() => setAudience(k)} className={chip(audience === k)}>{l}</button>)}</div>
                    <p className="mt-3 text-[12px] text-ab-muted">{untouched ? "No edits: your original video is posted as is." : "Your edits are rendered on this device in real time, then uploaded."}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button onClick={publish} disabled={!!busy} className={primaryBtn}><Send className="h-4 w-4" strokeWidth={2} />{user ? "Post reel" : "Sign in to post"}</button>
                      <button onClick={download} disabled={!!busy} className={ghostBtn}><Download className="h-4 w-4" strokeWidth={2} />Save to device</button>
                      <button onClick={startOver} disabled={!!busy} className="h-11 rounded-full px-4 text-[14px] font-bold text-ab-muted hover:text-ab-text">Start over</button>
                    </div>
                  </>
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>

      {busy ? (
        <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-black/75 backdrop-blur-md" role="status" aria-live="polite">
          <div className="relative h-20 w-20"><span className="absolute inset-0 animate-spin rounded-full border-[3px] border-white/15 border-t-ab-accent" /><span className="absolute inset-0 flex items-center justify-center text-[16px] font-extrabold tabular-nums text-white">{Math.round(prog * 100)}%</span></div>
          <p className="text-[18px] font-extrabold text-white">{busy === "post" ? "Sharing your reel" : "Rendering your reel"}</p>
          <div className="h-1.5 w-56 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-ab-accent transition-[width] duration-200" style={{ width: Math.round(prog * 100) + "%" }} /></div>
          <p className="text-[13px] text-white/70">{untouched ? "Uploading." : "Rendering and uploading. Keep this tab open."}</p>
        </div>
      ) : null}
      {!user ? <p className="px-4 pb-6 text-[13px] text-ab-muted"><Link href="/auth?next=/beams/create" className="font-semibold text-ab-ink underline underline-offset-2">Sign in</Link> to post your reel.</p> : null}
    </main>
  );
}
