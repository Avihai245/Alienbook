"use client";
// /create — Post Studio (design M:1536-1561, S:5102-5146). Photos are cropped, filtered, adjusted and
// overlaid with text/stickers on-device, rendered to 1080-wide JPEGs, uploaded and posted for real.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Upload, Type, ImagePlus, X, Plus, Send, Clapperboard, Crop, Sparkles, SlidersHorizontal, Smile, PenLine } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { getTrending, search, type Profile } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/Spinner";
import type { AppError } from "@/lib/errors";
import type { Visibility } from "@/lib/types";
import { LazyOverlayEditor, OverlayLayer, chip } from "./OverlayLayer";
import { drawOverlays, type Overlay } from "./overlays";
import { canvasFilterSupported, canvasToBlob, publishCreation } from "./publish";

const MAX_ITEMS = 4; // transmissions accept at most 4 media items
const MAX_IMAGE = 10 * 1024 * 1024, MAX_VIDEO = 50 * 1024 * 1024;
const FIL: Record<string, [string, string]> = {
  none: ["Original", ""], clarendon: ["Clarendon", "contrast(1.2) saturate(1.35)"], gingham: ["Gingham", "brightness(1.05) hue-rotate(-10deg)"],
  juno: ["Juno", "saturate(1.4) contrast(1.1) sepia(.1)"], lark: ["Lark", "brightness(1.12) saturate(1.2) contrast(.95)"], moon: ["Moon", "grayscale(1) contrast(1.1) brightness(1.1)"],
  reyes: ["Reyes", "sepia(.22) brightness(1.1) contrast(.85) saturate(.75)"], slumber: ["Slumber", "saturate(.66) brightness(1.05) sepia(.12)"], aden: ["Aden", "hue-rotate(-20deg) contrast(.9) saturate(.85) brightness(1.2)"],
  ludwig: ["Ludwig", "brightness(1.05) contrast(1.05) saturate(1.1) sepia(.06)"], pleiadian: ["Pleiadian", "saturate(1.3) hue-rotate(-16deg) brightness(1.06)"], sirian: ["Sirian", "hue-rotate(12deg) saturate(1.25) contrast(1.12)"],
  lyran: ["Lyran", "sepia(.35) saturate(1.4) brightness(1.06)"], reptilian: ["Reptilian", "hue-rotate(50deg) saturate(1.5) contrast(1.2)"], aurora: ["Aurora", "hue-rotate(100deg) saturate(1.7)"], solar: ["Solar", "sepia(.5) saturate(1.5) brightness(1.1)"],
};
type Aspect = "1:1" | "4:5" | "16:9" | "9:16";
const ASP: Record<Aspect, [number, number]> = { "1:1": [1080, 1080], "4:5": [1080, 1350], "16:9": [1280, 720], "9:16": [1080, 1920] };
type Adj = { b: number; c: number; s: number; f: number; bl: number };
type Item = { id: string; file: File; url: string; kind: "image" | "video"; aspect: Aspect; filter: string; adj: Adj; z: number; ox: number; oy: number; overlays: Overlay[] };
type Tab = "crop" | "filters" | "adjust" | "overlays";
const NO_ADJ: Adj = { b: 1, c: 1, s: 1, f: 0, bl: 0 };
const EMOJIS = ["✨", "🌀", "🛸", "💫", "🌙", "☀️", "🙏", "💚", "🌱", "🪐", "🔮", "🧬"];

const cssFilter = (x: Item) => ((FIL[x.filter] || FIL.none)[1] + " brightness(" + (x.adj.b * (1 + 0.08 * x.adj.f)).toFixed(3) + ") contrast(" + (x.adj.c * (1 - 0.15 * x.adj.f)).toFixed(3) + ") saturate(" + x.adj.s + ")" + (x.adj.bl ? " blur(" + x.adj.bl + "px)" : "")).trim();

async function renderImage(x: Item): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = x.url; });
  const [W, H] = ASP[x.aspect];
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"); if (!g) throw new Error("canvas_unavailable");
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  g.filter = cssFilter(x);
  const sc = Math.max(W / img.width, H / img.height) * x.z; const w = img.width * sc, h = img.height * sc;
  g.drawImage(img, (W - w) / 2 + (x.ox / 100) * W, (H - h) / 2 + (x.oy / 100) * H, w, h);
  g.filter = "none";
  await drawOverlays(g, x.overlays, W, H);
  return canvasToBlob(c, "image/jpeg", 0.92);
}

export function PostStudio() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [idx, setIdx] = useState(0);
  const [textOnly, setTextOnly] = useState(false);
  const [tab, setTab] = useState<Tab>("filters");
  const [sel, setSel] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [place, setPlace] = useState("");
  const [pq, setPq] = useState("");
  const [people, setPeople] = useState<string[]>([]);
  const [sug, setSug] = useState<Profile[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [audience, setAudience] = useState<Visibility>("public");
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(0);
  const [err, setErr] = useState("");
  const [drag, setDrag] = useState(false);
  const it = items[idx];
  const filterOk = useRef(true);

  useEffect(() => { filterOk.current = canvasFilterSupported(); }, []);
  useEffect(() => () => items.forEach((x) => URL.revokeObjectURL(x.url)), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Suggested tags: real trending hashtags.
  useEffect(() => { getTrending(72).then((t) => setTags(t.hashtags.map((h) => h.tag).filter((t2) => t2.length > 2).slice(0, 10))).catch(() => setTags([])); }, []);
  // Tag people: real search, debounced.
  useEffect(() => {
    const q = pq.trim().replace(/^@/, "");
    if (q.length < 1) { setSug([]); return; }
    const t = setTimeout(() => { search(q, "beings", 6).then((r) => setSug(r.beings.filter((b) => b.id !== user?.id && !people.includes(b.handle)).slice(0, 5))).catch(() => setSug([])); }, 220);
    return () => clearTimeout(t);
  }, [pq, people, user?.id]);

  const upItem = useCallback((patch: Partial<Item>) => setItems((xs) => xs.map((x, i) => (i === idx ? { ...x, ...patch } : x))), [idx]);
  const setOverlays = useCallback((fn: (o: Overlay[]) => Overlay[]) => setItems((xs) => xs.map((x, i) => (i === idx ? { ...x, overlays: fn(x.overlays) } : x))), [idx]);

  function addFiles(files: FileList | File[]) {
    const all = [...files];
    const ok = all.filter((f) => /^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm|quicktime))$/.test(f.type));
    const sized = ok.filter((f) => f.size <= (f.type.startsWith("video") ? MAX_VIDEO : MAX_IMAGE));
    const room = MAX_ITEMS - items.length;
    if (!ok.length) return setErr("Choose photos (JPG, PNG, WebP, GIF) or a video (MP4, WebM, MOV).");
    if (sized.length < ok.length) setErr("Some files were skipped: photos must be under 10 MB and videos under 50 MB.");
    else if (sized.length > room) setErr(`Up to ${MAX_ITEMS} per post. The extra files were skipped.`);
    else setErr("");
    const add: Item[] = sized.slice(0, Math.max(0, room)).map((f) => ({
      id: "i" + Math.random().toString(36).slice(2), file: f, url: URL.createObjectURL(f), kind: f.type.startsWith("video") ? "video" : "image",
      aspect: "4:5", filter: "none", adj: { ...NO_ADJ }, z: 1, ox: 0, oy: 0, overlays: [],
    }));
    if (!add.length) return;
    setItems((xs) => [...xs, ...add]); setIdx(items.length); setTextOnly(false); setSel(null);
  }

  function removeItem(i: number) {
    URL.revokeObjectURL(items[i].url);
    const a = items.filter((_, j) => j !== i);
    setItems(a); setIdx(Math.max(0, Math.min(idx, a.length - 1))); setSel(null);
  }

  const capLeft = 2200 - caption.length;
  const ok = items.length > 0 || caption.trim().length > 0;

  async function share() {
    if (!user) { router.push("/auth?next=/create"); return; }
    if (!ok || busy) return;
    setBusy(true); setProg(0); setErr("");
    try {
      const files: Blob[] = [];
      for (let i = 0; i < items.length; i++) {
        const x = items[i];
        files.push(x.kind === "image" ? await renderImage(x) : x.file);
        setProg(((i + 1) / items.length) * 0.3);
      }
      let body = caption.trim();
      if (people.length) body += (body ? "\n" : "") + "with " + people.map((h) => "@" + h).join(" ");
      if (place.trim()) body += (body ? "\n" : "") + "📍 " + place.trim();
      const id = await publishCreation(user.id, {
        files, content: body, visibility: audience,
        postType: !items.length ? "text" : items.some((x) => x.kind === "video") ? "video" : "image",
        onProgress: (p) => setProg(0.3 + p * 0.7),
      });
      items.forEach((x) => URL.revokeObjectURL(x.url));
      toast("Post shared");
      router.push(`/post/${id}`);
    } catch (e) {
      setBusy(false);
      setErr((e as AppError).message || "Couldn't upload. Check your connection and try again.");
    }
  }

  const tabs: [Tab, string, typeof Crop][] = [["crop", "Crop", Crop], ["filters", "Filters", Sparkles], ["adjust", "Adjust", SlidersHorizontal], ["overlays", "Text & stickers", Smile]];
  const sl = (label: string, v: number, min: number, max: number, step: number, on: (n: number) => void) => (
    <label key={label} className="block"><span className="text-[13px] font-semibold text-ab-text">{label}</span>
      <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => on(+e.target.value)} className="mt-1 w-full accent-[var(--ab-accent)]" /></label>
  );
  const hasEditor = items.length > 0 || textOnly;

  return (
    <main className="@container min-h-screen border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 flex items-center gap-3 border-b border-ab-line bg-ab-bg/80 px-4 py-2.5 backdrop-blur-xl md:top-0">
        <button onClick={() => (window.history.length > 1 ? router.back() : router.push("/feed"))} aria-label="Back" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-ab-text/[0.08]"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></button>
        <div className="min-w-0"><h1 className="text-[20px] font-bold leading-6 text-ab-text">Create post</h1><p className="truncate text-[13px] text-ab-muted">Photos, video and text. Crop, filters, text and stickers included.</p></div>
      </div>
      {err ? <p role="alert" className="mx-4 mt-3 rounded-xl border border-ab-danger/40 bg-ab-danger/10 px-3 py-2 text-[13px] text-ab-danger">{err}</p> : null}
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime" multiple className="hidden" aria-label="Choose photos or videos" onChange={(e) => { addFiles(e.target.files || []); e.target.value = ""; }} />

      {!hasEditor ? (
        <div onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files || []); }} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          className={`m-4 flex flex-col items-center rounded-3xl border-2 border-dashed px-6 py-16 text-center transition-colors ${drag ? "border-ab-accent bg-ab-accent/5" : "border-ab-line2"}`}>
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><ImagePlus className="h-8 w-8" strokeWidth={1.75} /></span>
          <p className="mt-4 text-[22px] font-extrabold text-ab-text">Drag photos and videos here</p>
          <p className="mt-1 text-[14px] text-ab-muted">Up to {MAX_ITEMS} per post · photos 10 MB, video 50 MB</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button onClick={() => fileRef.current?.click()} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><Upload className="h-4 w-4" strokeWidth={2} />Select from device</button>
            <button onClick={() => setTextOnly(true)} className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Type className="h-4 w-4" strokeWidth={2} />Text only</button>
          </div>
          {!user ? <p className="mt-5 text-[13px] text-ab-muted"><Link href="/auth?next=/create" className="font-semibold text-ab-ink underline underline-offset-2">Sign in</Link> to share what you make.</p> : null}
        </div>
      ) : (
        <div className="grid gap-5 p-4 @3xl:grid-cols-[1fr_380px]">
          {items.length ? (
            <div className="min-w-0">
              <div className="mx-auto w-full max-w-[520px]">
                <div className="@container relative overflow-hidden rounded-2xl border border-ab-line bg-black" style={{ aspectRatio: it ? it.aspect.replace(":", " / ") : "4 / 5" }}>
                  {it?.kind === "image" ? (
                    <>
                      <div role="img" aria-label="Photo preview" className="absolute inset-0" style={{ backgroundImage: `url(${it.url})`, backgroundSize: "cover", backgroundPosition: "center", filter: cssFilter(it), transform: `translate(${it.ox}%,${it.oy}%) scale(${it.z})`, transition: "filter .15s" }} />
                      <OverlayLayer overlays={it.overlays} selected={sel} onSelect={(id) => { setSel(id); if (id) setTab("overlays"); }} onChange={(id, patch) => setOverlays((os) => os.map((o) => (o.id === id ? ({ ...o, ...patch } as Overlay) : o)))} />
                    </>
                  ) : it ? <video key={it.url} src={it.url} controls playsInline className="absolute inset-0 h-full w-full object-contain" /> : null}
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <div className="ab-noscroll flex min-w-0 flex-1 gap-2 overflow-x-auto">
                  {items.map((x, i) => (
                    <div key={x.id} className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${i === idx ? "border-ab-accent" : "border-ab-line"}`}>
                      <button onClick={() => { setIdx(i); setSel(null); }} aria-label={`Select item ${i + 1}`} aria-pressed={i === idx} className="absolute inset-0 bg-ab-surf2 bg-cover bg-center" style={x.kind === "image" ? { backgroundImage: `url(${x.url})`, filter: cssFilter(x) } : undefined}>
                        {x.kind === "video" ? <Clapperboard className="mx-auto h-5 w-5 text-ab-text" strokeWidth={1.75} /> : null}
                      </button>
                      <button onClick={() => removeItem(i)} aria-label={`Remove item ${i + 1}`} className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white"><X className="h-3 w-3" strokeWidth={2.5} /></button>
                    </div>
                  ))}
                </div>
                {items.length < MAX_ITEMS ? <button onClick={() => fileRef.current?.click()} aria-label="Add more" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-ab-line2 text-ab-muted hover:text-ab-text"><Plus className="h-5 w-5" strokeWidth={2} /></button> : null}
              </div>
            </div>
          ) : (
            <div className="flex min-h-[200px] flex-col items-center justify-center rounded-2xl border border-dashed border-ab-line2 p-6 text-center">
              <PenLine className="h-7 w-7 text-ab-muted" strokeWidth={1.75} />
              <p className="mt-2 text-[15px] font-bold text-ab-text">Text post</p>
              <button onClick={() => fileRef.current?.click()} className="mt-3 inline-flex h-10 items-center gap-2 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><ImagePlus className="h-4 w-4" strokeWidth={2} />Add photos or video</button>
            </div>
          )}

          <div className="min-w-0">
            {items.length ? (
              <>
                <div role="tablist" aria-label="Edit" className="ab-noscroll flex gap-1 overflow-x-auto">
                  {tabs.map(([k, l, I]) => (
                    <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={"flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold transition-colors " + (tab === k ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:bg-ab-text/[0.06]")}><I className="h-4 w-4" strokeWidth={2} />{l}</button>
                  ))}
                </div>
                <div className="mt-4 rounded-2xl border border-ab-line p-4">
                  {it?.kind === "video" ? (
                    <p className="text-[14px] leading-5 text-ab-muted">Videos are posted as they are. For trim, filters, text and music, <Link href="/beams/create" className="font-semibold text-ab-ink underline underline-offset-2">make a beam</Link> instead.</p>
                  ) : it ? (
                    <>
                      {tab === "crop" ? (
                        <>
                          <p className="text-[13px] font-semibold text-ab-text">Aspect ratio</p>
                          <div className="mt-2 flex flex-wrap gap-2">{(Object.keys(ASP) as Aspect[]).map((a) => <button key={a} aria-pressed={it.aspect === a} onClick={() => upItem({ aspect: a })} className={chip(it.aspect === a)}>{a}</button>)}</div>
                          <div className="mt-4 space-y-3">
                            {sl("Zoom", it.z, 1, 3, 0.02, (n) => upItem({ z: n }))}
                            {sl("Move horizontally", it.ox, -40, 40, 1, (n) => upItem({ ox: n }))}
                            {sl("Move vertically", it.oy, -40, 40, 1, (n) => upItem({ oy: n }))}
                          </div>
                          <button onClick={() => upItem({ z: 1, ox: 0, oy: 0 })} className="mt-3 text-[13px] font-semibold text-ab-muted underline underline-offset-4 hover:text-ab-text">Reset</button>
                        </>
                      ) : null}
                      {tab === "filters" ? (
                        <div className="grid grid-cols-4 gap-2">
                          {Object.entries(FIL).map(([k, [name, f]]) => (
                            <button key={k} aria-pressed={it.filter === k} onClick={() => upItem({ filter: k })} className={"flex flex-col items-center gap-1.5 rounded-xl border p-1.5 text-[12px] font-semibold " + (it.filter === k ? "border-ab-accent text-ab-text" : "border-ab-line text-ab-muted hover:border-ab-line2")}>
                              <span className="block aspect-square w-full rounded-lg bg-cover bg-center" style={{ backgroundImage: `url(${it.url})`, filter: f }} />{name}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      {tab === "adjust" ? (
                        <>
                          <div className="space-y-3">
                            {sl("Brightness", it.adj.b, 0.6, 1.5, 0.02, (n) => upItem({ adj: { ...it.adj, b: n } }))}
                            {sl("Contrast", it.adj.c, 0.6, 1.5, 0.02, (n) => upItem({ adj: { ...it.adj, c: n } }))}
                            {sl("Saturation", it.adj.s, 0, 2, 0.02, (n) => upItem({ adj: { ...it.adj, s: n } }))}
                            {sl("Fade", it.adj.f, 0, 1, 0.02, (n) => upItem({ adj: { ...it.adj, f: n } }))}
                            {sl("Soften", it.adj.bl, 0, 4, 0.2, (n) => upItem({ adj: { ...it.adj, bl: n } }))}
                          </div>
                          <button onClick={() => upItem({ adj: { ...NO_ADJ }, filter: "none" })} className="mt-3 text-[13px] font-semibold text-ab-muted underline underline-offset-4 hover:text-ab-text">Reset all</button>
                        </>
                      ) : null}
                      {tab === "overlays" ? <LazyOverlayEditor overlays={it.overlays} selected={sel} onSelect={setSel} setOverlays={setOverlays} species={profile?.species} /> : null}
                      {!filterOk.current && (tab === "filters" || tab === "adjust") ? <p className="mt-3 text-[12px] text-ab-muted">This browser can&apos;t bake filters into the exported photo; it will be posted without them.</p> : null}
                    </>
                  ) : null}
                </div>
              </>
            ) : null}

            <div className={`${items.length ? "mt-4" : ""} space-y-3 rounded-2xl border border-ab-line p-4`}>
              <label className="block"><span className="sr-only">Caption</span>
                <textarea dir="auto" value={caption} onChange={(e) => setCaption(e.target.value.slice(0, 2200))} rows={4} placeholder="Write a caption" className="w-full resize-none rounded-xl border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent" />
              </label>
              <div className="flex items-center justify-between gap-2">
                <div className="ab-noscroll flex gap-1 overflow-x-auto">{EMOJIS.map((e) => <button key={e} aria-label={`Add ${e}`} onClick={() => setCaption((c) => (c + e).slice(0, 2200))} className="h-9 w-9 shrink-0 rounded-lg text-[20px] hover:bg-ab-text/[0.08]">{e}</button>)}</div>
                <span className={"text-[12px] tabular-nums " + (capLeft < 100 ? "text-ab-danger" : "text-ab-muted")}>{capLeft}</span>
              </div>
              {tags.length ? <div className="flex flex-wrap gap-1.5" aria-label="Trending tags">{tags.map((t) => <button key={t} onClick={() => setCaption((c) => (c + (c && !/\s$/.test(c) ? " " : "") + "#" + t + " ").slice(0, 2200))} className="rounded-full bg-ab-accent/15 px-2.5 py-1 text-[12px] font-semibold text-ab-ink hover:bg-ab-accent/25">#{t}</button>)}</div> : null}
              <label className="block"><span className="sr-only">Location</span>
                <input value={place} onChange={(e) => setPlace(e.target.value.slice(0, 60))} placeholder="Add location (optional)" className="h-11 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent" />
              </label>
              <div>
                <label className="block"><span className="sr-only">Tag people</span>
                  <input value={pq} onChange={(e) => setPq(e.target.value)} placeholder="Tag people" className="h-11 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent" />
                </label>
                {sug.length ? <div className="mt-1 overflow-hidden rounded-xl border border-ab-line">{sug.map((u) => <button key={u.id} onClick={() => { setPeople((p) => [...p, u.handle].slice(0, 10)); setPq(""); }} className="block w-full px-3 py-2 text-left text-[14px] text-ab-text hover:bg-ab-text/[0.06]">{u.display_name} <span className="text-ab-muted">@{u.handle}</span></button>)}</div> : null}
                {people.length ? <div className="mt-2 flex flex-wrap gap-1.5">{people.map((h) => <button key={h} aria-label={`Remove @${h}`} onClick={() => setPeople((p) => p.filter((x) => x !== h))} className="rounded-full bg-ab-surf2 px-2.5 py-1 text-[13px] text-ab-text">@{h} ×</button>)}</div> : null}
              </div>
              <div>
                <p className="text-[13px] font-semibold text-ab-text">Audience</p>
                <div className="mt-1 flex flex-wrap gap-2">{([["public", "Everyone"], ["followers", "Followers"]] as [Visibility, string][]).map(([k, l]) => <button key={k} aria-pressed={audience === k} onClick={() => setAudience(k)} className={chip(audience === k)}>{l}</button>)}</div>
              </div>
              {busy ? <div className="h-2 overflow-hidden rounded-full bg-ab-surf2" role="progressbar" aria-valuenow={Math.round(prog * 100)} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-ab-accent transition-[width]" style={{ width: Math.round(prog * 100) + "%" }} /></div> : null}
              <div className="flex flex-wrap gap-2">
                <button onClick={share} disabled={!ok || busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-50">{busy ? <Spinner size={5} label="Sharing" /> : <Send className="h-4 w-4" strokeWidth={2} />}{busy ? "Sharing…" : user ? "Share post" : "Sign in to share"}</button>
                <Link href="/beams/create" className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Clapperboard className="h-4 w-4" strokeWidth={2} />Make a beam instead</Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
