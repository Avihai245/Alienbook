"use client";
// /studio — Being Studio (design M:417-705). Your Avatar Studio being (or your own photo) is staged in one
// of eight animated scenes from ab-stage.js, styled with the Beam filters, text and stickers, then
// exported on-device as a photo or a short looping clip and posted for real.
// The design's AI "DNA rewrite" of a face photo needs a server image model that is not deployed, so
// photos are staged as they are (never transformed), and the live lineage video is shown as unavailable.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Palette, Upload, Image as ImageIcon, Video, Send, UserCircle2, Download, Circle, Square, Sparkles, ScanFace, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { AlienSpeciesAvatar } from "@/features/species/AlienSpeciesAvatar";
import { SPECIES, defaultAvatarConfig, loadAvatarConfig, type AvatarConfig, type SpeciesKey } from "@/features/species/species";
import { configFromSaved, getSavedAvatar, uploadAvatarImage } from "@/features/avatar/api";
import { loadSvg } from "@/features/avatar/export";
import { updateMyProfile } from "@/lib/api";
import { isLaunched } from "@/components/shell/nav";
import { toast } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/Spinner";
import type { AppError } from "@/lib/errors";
import { LazyOverlayEditor, OverlayLayer, chip } from "./OverlayLayer";
import { drawOverlaysSync, loadImage, type Overlay } from "./overlays";
import { PRESETS, pickRecorderMime, type PresetKey } from "./presets";
import { STAGE_H, STAGE_SCENES, STAGE_W, paintStage, rgba } from "./stage";
import { canvasToBlob, publishCreation } from "./publish";

const TINTS = ["#d3f82b", "#7ec8e3", "#b58cff", "#ff6bd6", "#ffb14a", "#3fd07d", "#ff6b6b", "#ffffff"];
const CLIP_SECONDS = 6;
type Subject = "avatar" | "photo";

export function BeingStudio() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const canvas = useRef<HTMLCanvasElement>(null);
  const svgBox = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const subjectImg = useRef<HTMLImageElement | null>(null);
  const stickerImgs = useRef(new Map<string, HTMLImageElement>());
  const burn = useRef(false);
  const [mode, setMode] = useState<"photo" | "video">("photo");
  const [cfg, setCfg] = useState<AvatarConfig | null>(null);
  const [subject, setSubject] = useState<Subject>("avatar");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [scene, setScene] = useState(1);
  const [tint, setTint] = useState(TINTS[0]);
  const [filter, setFilter] = useState<PresetKey>("none");
  const [k, setK] = useState(0.8);
  const [overlays, setOverlaysState] = useState<Overlay[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState<null | "post" | "profile" | "record" | "download">(null);
  const [clip, setClip] = useState<{ blob: Blob; url: string } | null>(null);
  const [recLeft, setRecLeft] = useState(0);
  const [err, setErr] = useState("");
  const [thumbs, setThumbs] = useState<string[]>([]);
  const setOverlays = useCallback((fn: (o: Overlay[]) => Overlay[]) => setOverlaysState(fn), []);

  // The being: saved Avatar Studio design → this device's draft → profile species.
  useEffect(() => {
    let alive = true;
    (async () => {
      let c: AvatarConfig | null = null;
      if (user) { try { const row = await getSavedAvatar(user.id); if (row) c = configFromSaved(row); } catch { /* fall back */ } }
      const sp = profile?.species && SPECIES[profile.species as SpeciesKey] ? (profile.species as SpeciesKey) : "lyran";
      if (alive) setCfg(c ?? loadAvatarConfig() ?? defaultAvatarConfig(sp));
    })();
    return () => { alive = false; };
  }, [user, profile?.species]);
  useEffect(() => { if (cfg) setTint(cfg.auraColor); }, [cfg]);

  // Rasterize the chosen subject once it changes.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (subject === "photo" && photoUrl) subjectImg.current = await loadImage(photoUrl);
        else if (cfg) {
          await new Promise((r) => requestAnimationFrame(r));
          const svg = svgBox.current?.querySelector("svg");
          if (svg && alive) subjectImg.current = await loadSvg(svg as SVGSVGElement, 600);
        }
      } catch { if (alive) setErr("That image couldn't be opened."); }
    })();
    return () => { alive = false; };
  }, [subject, photoUrl, cfg]);

  // Scene thumbnails (one static frame each).
  useEffect(() => {
    const out: string[] = [];
    const c = document.createElement("canvas"); c.width = STAGE_W; c.height = STAGE_H; const x = c.getContext("2d")!;
    const s = document.createElement("canvas"); s.width = 144; s.height = 180; const sx = s.getContext("2d")!;
    STAGE_SCENES.forEach((_, i) => { x.clearRect(0, 0, STAGE_W, STAGE_H); paintStage(x, i, 1.2, "#d3f82b"); sx.drawImage(c, 0, 0, 144, 180); out.push(s.toDataURL("image/jpeg", 0.8)); });
    setThumbs(out);
  }, []);

  // Preload sticker images so animation frames and the clip can draw them synchronously.
  useEffect(() => { overlays.forEach((o) => { if (o.kind === "sticker" && !stickerImgs.current.has(o.url)) void loadImage(o.url).then((i) => stickerImgs.current.set(o.url, i)).catch(() => undefined); }); }, [overlays]);

  const draw = useCallback((x: CanvasRenderingContext2D, t: number, withOverlays: boolean) => {
    x.save();
    x.filter = (PRESETS[filter]?.f(k) || "none") || "none";
    paintStage(x, scene, t, tint);
    const img = subjectImg.current;
    if (img) {
      const bob = Math.sin(t * 1.6) * 6;
      if (subject === "avatar") {
        const w = STAGE_W * 0.74, h = (w * 210) / 200, cx = STAGE_W / 2, cy = STAGE_H * 0.47 + bob;
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, w * 0.62); g.addColorStop(0, rgba(tint, 0.42)); g.addColorStop(1, rgba(tint, 0));
        x.fillStyle = g; x.fillRect(0, 0, STAGE_W, STAGE_H);
        x.shadowColor = tint; x.shadowBlur = 24; x.drawImage(img, cx - w / 2, cy - h / 2, w, h); x.shadowBlur = 0;
      } else {
        const w = STAGE_W * 0.66, h = w * 1.22, px = (STAGE_W - w) / 2, py = STAGE_H * 0.45 - h / 2 + bob, r = w / 2;
        x.save(); x.beginPath(); x.moveTo(px, py + r); x.arc(px + r, py + r, r, Math.PI, 0); x.lineTo(px + w, py + h); x.lineTo(px, py + h); x.closePath();
        x.shadowColor = tint; x.shadowBlur = 40; x.fillStyle = "#000"; x.fill(); x.shadowBlur = 0; x.clip();
        const sc = Math.max(w / img.width, h / img.height), iw = img.width * sc, ih = img.height * sc;
        x.drawImage(img, px + (w - iw) / 2, py + (h - ih) / 2, iw, ih); x.restore();
        x.strokeStyle = tint; x.lineWidth = 4; x.beginPath(); x.moveTo(px, py + r); x.arc(px + r, py + r, r, Math.PI, 0); x.lineTo(px + w, py + h); x.lineTo(px, py + h); x.closePath(); x.stroke();
      }
    }
    x.restore();
    const pr = PRESETS[filter];
    if (pr?.tint && k > 0) { x.save(); x.globalCompositeOperation = "soft-light"; x.globalAlpha = 0.45 * k; x.fillStyle = pr.tint; x.fillRect(0, 0, STAGE_W, STAGE_H); x.restore(); }
    if (withOverlays) drawOverlaysSync(x, overlays, STAGE_W, STAGE_H, stickerImgs.current);
  }, [filter, k, scene, tint, subject, overlays]);

  // Live preview loop (overlays are DOM on top, except while recording a clip).
  useEffect(() => {
    const c = canvas.current; if (!c) return;
    c.width = STAGE_W; c.height = STAGE_H; const x = c.getContext("2d"); if (!x) return;
    let raf = 0; const t0 = performance.now();
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    // 30 fps is enough for the gentle bob (clips are recorded at 30 fps too); with reduced motion the frame is static,
    // so it is only refreshed 4× a second (picks up images that finish loading). Filters + shadows are costly per frame
    // on devices without GPU-accelerated canvas.
    // Frame budget: drawing may use at most ~25% of the main thread. A device without GPU-accelerated canvas, where one
    // filtered frame can take hundreds of milliseconds, gets fewer frames instead of a page that stops responding.
    // The filter and shadows are rasterised when the frame is painted, after draw() returns, so the cost is measured as the
    // time from a draw to the next animation frame, minus one normal frame (~17 ms).
    let last = -Infinity, drewAt = 0, cost = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (drewAt) { const extra = Math.max(0, now - drewAt - 17); cost = cost ? cost * 0.7 + extra * 0.3 : extra; drewAt = 0; }
      const still = reduce && !burn.current;
      if (now - last < Math.max(still ? 250 : 1000 / 30, cost * 4) - 1) return;
      last = now;
      draw(x, still ? 1.2 : (now - t0) / 1000, burn.current);
      drewAt = performance.now();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [draw]);

  async function stillBlob(square = false): Promise<Blob> {
    await Promise.all(overlays.filter((o) => o.kind === "sticker").map((o) => loadImage(o.url).then((i) => stickerImgs.current.set(o.url, i)).catch(() => undefined)));
    const c = document.createElement("canvas"); c.width = STAGE_W; c.height = STAGE_H; const x = c.getContext("2d")!;
    draw(x, 1.2, true);
    if (!square) return canvasToBlob(c, "image/jpeg", 0.92);
    const s = document.createElement("canvas"); s.width = s.height = 1024;
    s.getContext("2d")!.drawImage(c, 0, STAGE_H * 0.47 - STAGE_W / 2, STAGE_W, STAGE_W, 0, 0, 1024, 1024);
    return canvasToBlob(s, "image/png");
  }

  function requireUser() { if (user) return true; router.push("/auth?next=/studio"); return false; }

  async function postStill() {
    if (!requireUser() || !user) return;
    setBusy("post"); setErr("");
    try {
      const id = await publishCreation(user.id, { files: [await stillBlob()], content: caption, postType: "image" });
      toast("Posted to your feed"); router.push(`/post/${id}`);
    } catch (e) { setErr((e as AppError).message || "Couldn't post. Please try again."); setBusy(null); }
  }
  async function setProfilePicture() {
    if (!requireUser() || !user) return;
    setBusy("profile"); setErr("");
    try {
      const url = await uploadAvatarImage(user.id, await stillBlob(true));
      await updateMyProfile(user.id, { avatar_url: url });
      toast("Profile picture updated");
    } catch (e) { setErr((e as AppError).message || "Couldn't update your profile picture."); }
    finally { setBusy(null); }
  }
  async function download() {
    setBusy("download");
    try { const b = clip?.blob ?? (await stillBlob()); const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `alienbook-being.${clip ? "webm" : "jpg"}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); }
    catch { setErr("Export failed."); } finally { setBusy(null); }
  }
  async function recordClip() {
    const c = canvas.current; const mime = pickRecorderMime();
    if (!c || !mime || typeof c.captureStream !== "function") return setErr("Recording a clip isn't supported in this browser.");
    setErr(""); setBusy("record"); setSel(null);
    await Promise.all(overlays.filter((o) => o.kind === "sticker").map((o) => loadImage(o.url).then((i) => stickerImgs.current.set(o.url, i)).catch(() => undefined)));
    burn.current = true;
    const stream = c.captureStream(30); const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3e6 });
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise<Blob>((res) => (rec.onstop = () => res(new Blob(chunks, { type: mime.split(";")[0] }))));
    rec.start(250);
    for (let s = CLIP_SECONDS; s > 0; s--) { setRecLeft(s); await new Promise((r) => setTimeout(r, 1000)); }
    rec.stop(); stream.getTracks().forEach((tk) => tk.stop());
    const blob = await done; burn.current = false; setRecLeft(0); setBusy(null);
    if (clip) URL.revokeObjectURL(clip.url);
    setClip({ blob, url: URL.createObjectURL(blob) });
  }
  async function postClip() {
    if (!requireUser() || !user || !clip) return;
    setBusy("post"); setErr("");
    try { const id = await publishCreation(user.id, { files: [clip.blob], content: caption, postType: "video" }); toast("Clip posted"); router.push(`/post/${id}`); }
    catch (e) { setErr((e as AppError).message || "Couldn't post the clip."); setBusy(null); }
  }

  const steps = useMemo(() => [["1", "Being"], ["2", "Scene"], ["3", mode === "photo" ? "Share" : "Record"]], [mode]);
  const tabCls = (on: boolean) => `flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg text-[13px] font-bold transition-colors ${on ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:text-ab-text"}`;
  const card = "rounded-xl border border-ab-line bg-ab-bg p-3";

  return (
    <main className="flex min-h-screen flex-col gap-4 p-3 md:flex-row md:items-start md:border-x md:border-ab-line md:p-4">
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Choose a photo of yourself" onChange={(e) => {
        const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
        if (f.size > 10 * 1024 * 1024) return setErr("Photos must be under 10 MB.");
        if (photoUrl) URL.revokeObjectURL(photoUrl);
        setPhotoUrl(URL.createObjectURL(f)); setSubject("photo"); setErr("");
      }} />
      {/* Hidden render of the being's SVG, rasterized for the canvas. */}
      <div ref={svgBox} aria-hidden className="pointer-events-none fixed -left-[9999px] top-0 h-[280px] w-[280px]">
        {cfg ? <AlienSpeciesAvatar species={cfg.species} auraColor={cfg.auraColor} skinVariant={cfg.skinVariant} eyeStyle={cfg.eyeStyle} marking={cfg.marking} accessories={cfg.accessories} expression={cfg.expression} auraIntensity={cfg.auraIntensity} auraFx={cfg.auraFx} size="xl" /> : null}
      </div>

      <aside className="flex w-full shrink-0 flex-col rounded-2xl border border-ab-line bg-ab-surf md:sticky md:top-4 md:max-h-[calc(100vh-2rem)] md:w-[320px]">
        <div className="px-4 pb-3 pt-4"><h1 className="text-[22px] font-extrabold leading-7 tracking-[-0.02em] text-ab-text">Being Studio</h1><p className="text-[13px] text-ab-muted">Stage, style and animate who you are here.</p></div>
        <div role="tablist" aria-label="Output" className="mx-3 flex gap-1 rounded-xl border border-ab-line bg-ab-bg p-1">
          <button role="tab" aria-selected={mode === "photo"} onClick={() => setMode("photo")} className={tabCls(mode === "photo")}><ImageIcon className="h-4 w-4" strokeWidth={1.75} />Photo</button>
          <button role="tab" aria-selected={mode === "video"} onClick={() => setMode("video")} className={tabCls(mode === "video")}><Video className="h-4 w-4" strokeWidth={1.75} />Video</button>
        </div>
        <ol className="mx-3 mt-3 grid grid-cols-3 gap-1.5" aria-label="Steps">
          {steps.map(([n, l]) => <li key={n} className="flex items-center gap-1.5 rounded-full border border-ab-line px-2 py-1 text-[12px] font-semibold text-ab-text2"><span className="flex h-4 w-4 items-center justify-center rounded-full bg-ab-accent text-[10px] font-extrabold text-ab-onaccent">{n}</span><span className="truncate">{l}</span></li>)}
        </ol>
        <div className="ab-noscroll mt-3 flex-1 space-y-2 overflow-y-auto px-3 pb-3">
          <div className={card}>
            <p className="text-[13px] font-semibold text-ab-text">1 · Your being</p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button aria-pressed={subject === "avatar"} onClick={() => setSubject("avatar")} className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-[12px] font-bold ${subject === "avatar" ? "border-ab-accent text-ab-text" : "border-ab-line text-ab-muted"}`}>
                <span className="h-14 w-14">{cfg ? <AlienSpeciesAvatar species={cfg.species} auraColor={cfg.auraColor} skinVariant={cfg.skinVariant} eyeStyle={cfg.eyeStyle} size="md" /> : <span className="ab-skeleton block h-full w-full rounded-full" />}</span>My avatar
              </button>
              <button aria-pressed={subject === "photo"} onClick={() => (photoUrl ? setSubject("photo") : fileRef.current?.click())} className={`relative flex flex-col items-center gap-1 rounded-lg border p-2 text-[12px] font-bold ${subject === "photo" ? "border-ab-accent text-ab-text" : "border-ab-line text-ab-muted"}`}>
                {photoUrl ? <span className="h-14 w-14 overflow-hidden rounded-full bg-cover bg-center" style={{ backgroundImage: `url(${photoUrl})` }} /> : <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ab-surf2"><Upload className="h-5 w-5" strokeWidth={1.75} /></span>}My photo
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between text-[12px]">
              {isLaunched("/avatar") ? <Link href="/avatar" className="inline-flex items-center gap-1 font-semibold text-ab-ink hover:underline"><Palette className="h-3.5 w-3.5" strokeWidth={2} />Edit avatar</Link> : <span />}
              {photoUrl ? <button onClick={() => { URL.revokeObjectURL(photoUrl); setPhotoUrl(null); setSubject("avatar"); }} className="inline-flex items-center gap-1 font-semibold text-ab-muted hover:text-ab-text"><X className="h-3.5 w-3.5" strokeWidth={2} />Remove photo</button>
                : <button onClick={() => fileRef.current?.click()} className="font-semibold text-ab-muted hover:text-ab-text">Upload a photo</button>}
            </div>
            <p className="mt-2 text-[11px] leading-4 text-ab-muted">Photos stay on your device until you share. Only use photos of yourself.</p>
          </div>
          <div className={card}>
            <p className="text-[13px] font-semibold text-ab-text">2 · Scene</p>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {STAGE_SCENES.map((n, i) => <button key={n} title={n} aria-label={n} aria-pressed={scene === i} onClick={() => setScene(i)} className={`aspect-[4/5] overflow-hidden rounded-lg border-2 bg-ab-surf2 bg-cover bg-center ${scene === i ? "border-ab-accent" : "border-transparent"}`} style={thumbs[i] ? { backgroundImage: `url(${thumbs[i]})` } : undefined} />)}
            </div>
            <p className="mt-1.5 text-[12px] text-ab-muted">{STAGE_SCENES[scene]}</p>
            <p className="mt-2 text-[12px] font-semibold text-ab-text">Accent</p>
            <div className="mt-1.5 flex flex-wrap gap-2">{(cfg && !TINTS.includes(cfg.auraColor.toLowerCase()) ? [cfg.auraColor, ...TINTS] : TINTS).map((c) => <button key={c} aria-label={`Accent ${c}`} aria-pressed={tint === c} onClick={() => setTint(c)} className={`h-7 w-7 rounded-full border-2 ${tint === c ? "border-ab-text" : "border-transparent"}`} style={{ background: c }} />)}</div>
          </div>
          <div className={card}>
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ab-text"><Sparkles className="h-4 w-4" strokeWidth={2} />Filter</p>
            <div className="mt-2 flex flex-wrap gap-1.5">{(Object.keys(PRESETS) as PresetKey[]).map((f) => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)} className={chip(filter === f)}>{PRESETS[f].name}</button>)}</div>
            {filter !== "none" ? <label className="mt-2 block"><span className="text-[12px] font-semibold text-ab-text">Intensity</span><input type="range" min={0} max={1} step={0.02} value={k} onChange={(e) => setK(+e.target.value)} className="w-full accent-[var(--ab-accent)]" /></label> : null}
          </div>
          {mode === "video" ? (
            <div className={card}>
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ab-text"><ScanFace className="h-4 w-4" strokeWidth={2} />Live lineage video</p>
              <p className="mt-1 text-[12px] leading-4 text-ab-muted">Turning your live camera into your lineage needs face-tracking models we don&apos;t run yet. You can record your staged being as a {CLIP_SECONDS}-second clip, or <Link href="/beams/create" className="font-semibold text-ab-ink underline underline-offset-2">record a beam</Link>.</p>
            </div>
          ) : null}
          {err ? <p role="alert" className="flex gap-2 rounded-xl border border-ab-danger/30 bg-ab-danger/[0.06] p-3 text-[13px] leading-[18px] text-ab-text">{err}</p> : null}
        </div>
        <div className="flex gap-2 border-t border-ab-line p-3">
          {mode === "photo" ? (
            <button onClick={postStill} disabled={!!busy || !cfg} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-ab-accent text-[16px] font-extrabold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-60">{busy === "post" ? <Spinner size={5} label="Posting" /> : <Send className="h-[18px] w-[18px]" strokeWidth={2} />}{user ? "Post to your feed" : "Sign in to post"}</button>
          ) : clip ? (
            <button onClick={postClip} disabled={!!busy} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-ab-accent text-[16px] font-extrabold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-60">{busy === "post" ? <Spinner size={5} label="Posting" /> : <Send className="h-[18px] w-[18px]" strokeWidth={2} />}{user ? "Post clip" : "Sign in to post"}</button>
          ) : (
            <button onClick={recordClip} disabled={!!busy || !cfg} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-ab-accent text-[16px] font-extrabold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-60">{busy === "record" ? <><Square className="h-[18px] w-[18px]" strokeWidth={2} />Recording… {recLeft}s</> : <><Circle className="h-[18px] w-[18px]" strokeWidth={2} />Record {CLIP_SECONDS}s clip</>}</button>
          )}
        </div>
      </aside>

      <section className="@container min-w-0 flex-1">
        <div className="grid items-start gap-5 @2xl:grid-cols-[minmax(0,400px)_1fr]">
          <div className="mx-auto w-full max-w-[440px] @2xl:sticky @2xl:top-4">
            <div className="@container relative aspect-[4/5] overflow-hidden rounded-3xl border border-ab-line bg-black shadow-[0_0_60px_rgba(0,0,0,0.5)]">
              {clip && mode === "video" ? <video src={clip.url} autoPlay loop muted playsInline controls className="absolute inset-0 h-full w-full object-cover" /> : null}
              <canvas ref={canvas} aria-label="Being preview" className={`absolute inset-0 h-full w-full ${clip && mode === "video" ? "invisible" : ""}`} />
              {!(clip && mode === "video") && busy !== "record" ? <OverlayLayer overlays={overlays} selected={sel} onSelect={setSel} onChange={(id, patch) => setOverlays((os) => os.map((o) => (o.id === id ? ({ ...o, ...patch } as Overlay) : o)))} /> : null}
              {!cfg ? <div className="absolute inset-0 flex items-center justify-center"><Spinner label="Loading your being" /></div> : null}
              {busy === "record" ? <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 text-[12px] font-bold text-white"><span className="h-2 w-2 animate-pulse rounded-full bg-[#f4212e]" />REC {recLeft}s</span> : null}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {mode === "photo" ? <button onClick={setProfilePicture} disabled={!!busy || !cfg} className="flex h-11 items-center justify-center gap-1.5 rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-50">{busy === "profile" ? <Spinner size={5} label="Saving" /> : <UserCircle2 className="h-4 w-4" strokeWidth={2} />}Use as profile</button>
                : <button onClick={() => { if (clip) URL.revokeObjectURL(clip.url); setClip(null); }} disabled={!clip || !!busy} className="flex h-11 items-center justify-center gap-1.5 rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-50">Discard clip</button>}
              <button onClick={download} disabled={!!busy || !cfg || (mode === "video" && !clip)} className="flex h-11 items-center justify-center gap-1.5 rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-50"><Download className="h-4 w-4" strokeWidth={2} />Download</button>
            </div>
            <label className="mt-3 block"><span className="sr-only">Caption</span>
              <textarea dir="auto" value={caption} onChange={(e) => setCaption(e.target.value.slice(0, 2200))} rows={2} placeholder="Add a caption (optional)" className="w-full resize-none rounded-xl border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent" />
            </label>
          </div>
          <div className="min-w-0 rounded-2xl border border-ab-line p-4">
            <h2 className="text-[22px] font-extrabold leading-6 text-ab-text">Text and stickers</h2>
            <p className="mb-4 mt-1 text-[13px] text-ab-muted">Everything updates live and is baked into what you share.</p>
            <LazyOverlayEditor overlays={overlays} selected={sel} onSelect={setSel} setOverlays={setOverlays} species={cfg?.species ?? profile?.species} />
          </div>
        </div>
      </section>
    </main>
  );
}
