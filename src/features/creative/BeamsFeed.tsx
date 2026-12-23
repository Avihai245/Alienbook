"use client";
// /beams — vertical short-video feed (design M:1455-1490, S:5239-5271) over REAL video transmissions.
// The design's generated "kin" scene beams, fake counts and canned insights are intentionally gone.
import { queueView } from "@/lib/api-extra";
import { compose } from "@/components/shell/compose-store";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clapperboard, Heart, MessageCircle, Repeat2, Bookmark, Send, Volume2, VolumeX, Camera, Play, Eye, Music2, Type } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { useFeed, useSentinel } from "@/features/feed/useFeed";
import { emitPostPatched, onPostPatched } from "@/features/posts/events";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import { compact, formatRelative, useNow } from "@/lib/format";
import { followUser, isVideoUrl, recordView, toggleReaction } from "@/lib/api";
import { segments } from "@/lib/text";
import { siteUrl } from "@/lib/site";
import type { AppError } from "@/lib/errors";
import type { Post, ReactionType } from "@/lib/types";
import { useKnowledge, type Knowledge } from "@/features/learn/knowledge";
import { KnowledgeReel } from "@/features/learn/KnowledgeReel";

const viewed = new Set<string>();

export const CARD_TAG = "FrequencyCard";
const cardText = (c: string) => c.replace(/#\w+/g, "").replace(/\s+\n/g, "\n").trim();
const PALETTES = [
  ["#1a0b3d", "#7c3aed", "#d3f82b"], ["#03121f", "#0891b2", "#a7f3d0"], ["#1f0a1a", "#db2777", "#fde68a"], ["#0b1026", "#4f46e5", "#67e8f9"],
  ["#0d1f12", "#059669", "#d3f82b"], ["#1c1206", "#d97706", "#fef3c7"], ["#12061f", "#9333ea", "#f0abfc"], ["#020617", "#1d4ed8", "#e0e7ff"],
];
/** A Frequency Card: words over a slow, living aura. Colours come from the post id, so every card keeps its look. */
function FrequencyCard({ id, text, active }: { id: string; text: string; active: boolean }) {
  let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const [bg, a, b] = PALETTES[h % PALETTES.length];
  const words = text.split(/(\s+)/);
  const size = text.length < 60 ? "text-[34px] leading-[1.15]" : text.length < 120 ? "text-[27px] leading-[1.2]" : "text-[22px] leading-[1.3]";
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: bg }}>
      <div aria-hidden className="ab-card-blob absolute -left-1/4 top-[8%] h-[70%] w-[90%] rounded-full opacity-70 blur-[70px]" style={{ background: a }} />
      <div aria-hidden className="ab-card-blob absolute -right-1/4 bottom-[5%] h-[55%] w-[80%] rounded-full opacity-50 blur-[80px]" style={{ background: b, animationDelay: "-9s", animationDirection: "reverse" }} />
      {h % 3 === 1 ? <div aria-hidden className="ab-card-spin absolute left-1/2 top-1/2 h-[140%] w-[140%] -translate-x-1/2 -translate-y-1/2 opacity-30 blur-[40px]" style={{ background: `conic-gradient(from 0deg, ${a}, transparent 30%, ${b} 55%, transparent 80%, ${a})` }} /> : null}
      {h % 3 === 2 ? <div aria-hidden className="ab-card-rings absolute inset-0 opacity-40" style={{ backgroundImage: `repeating-radial-gradient(circle at 50% 45%, transparent 0 34px, ${b}55 34px 35px)` }} /> : null}
      <div aria-hidden className="absolute inset-0 opacity-60" style={{ backgroundImage: "radial-gradient(1px 1px at 20% 30%, #fff 50%, transparent 51%), radial-gradient(1px 1px at 70% 15%, #fff 50%, transparent 51%), radial-gradient(1.5px 1.5px at 40% 70%, #fff 50%, transparent 51%), radial-gradient(1px 1px at 85% 60%, #fff 50%, transparent 51%), radial-gradient(1px 1px at 10% 85%, #fff 50%, transparent 51%), radial-gradient(1.5px 1.5px at 60% 45%, #fff 50%, transparent 51%)" }} />
      <div className="absolute inset-0 flex items-center justify-center px-8 pb-28 pr-20">
        <p key={active ? "on" : "off"} className={`max-w-[18ch] whitespace-pre-wrap text-center font-black tracking-[-0.01em] text-white drop-shadow-[0_2px_24px_rgba(0,0,0,0.45)] ${size}`}>
          {words.map((w, i) => /^\s+$/.test(w) ? w : <span key={i} className="ab-card-word inline-block" style={{ animationDelay: active ? `${Math.min(i, 60) * 45}ms` : "0ms" }}>{w}</span>)}
        </p>
      </div>
      <span aria-hidden className="absolute left-4 top-16 text-[11px] font-bold uppercase tracking-[0.24em] text-white/60">{/\?\s*$/.test(text) ? "Question" : /^Did you know/i.test(text) ? "Star fact" : "Frequency card"}</span>
    </div>
  );
}

const beamViewed = new Set<string>();
const Beam = memo(function Beam({ post: initial, muted, active, showFollow }: { post: Post; muted: boolean; active: boolean; showFollow: boolean }) {
  const router = useRouter();
  const now = useNow();
  const { user } = useAuth();
  const [post, setPost] = useState(initial);
  const [burst, setBurst] = useState<{ n: number; x: number; y: number } | null>(null);
  const [followed, setFollowed] = useState(false);
  const [progress, setProgress] = useState(0);
  const lastTap = useRef(0);
  const down = useRef({ x: 0, y: 0 });
  const [open, setOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  // A Beam counts as a view after 1.5 s on screen, once per session.
  useEffect(() => {
    if (!active || beamViewed.has(post.id)) return;
    const t = setTimeout(() => { beamViewed.add(post.id); queueView(post.id); }, 1500);
    return () => clearTimeout(t);
  }, [active, post.id]);
  const vref = useRef<HTMLVideoElement>(null);
  const video = post.media_urls.find(isVideoUrl);
  const a = post.author;
  const color = a ? SPECIES[speciesKeyFromName(a.species)].badgeColor : "#d3f82b";

  useEffect(() => setPost(initial), [initial]);
  useEffect(() => onPostPatched(({ id, patch }) => { if (id === post.id) setPost((p) => ({ ...p, ...patch } as Post)); }), [post.id]);

  // Autoplay (muted unless the viewer turned sound on) only while this beam is the visible one.
  useEffect(() => {
    const v = vref.current; if (!v) return;
    v.muted = muted;
    if (active && !paused) { void v.play().catch(() => { v.muted = true; void v.play().catch(() => setPaused(true)); }); }
    else v.pause();
  }, [active, muted, paused]);
  useEffect(() => { if (!active) setPaused(false); }, [active]);
  useEffect(() => {
    if (!active || !user || viewed.has(post.id)) return;
    const t = setTimeout(() => { viewed.add(post.id); void recordView(post.id); }, 1500);
    return () => clearTimeout(t);
  }, [active, user, post.id]);

  const requireAuth = () => { if (!user) { router.push("/auth?next=/beams"); return false; } return true; };
  async function react(type: ReactionType, on?: boolean) {
    if (!requireAuth()) return;
    const before = post;
    const has = !!post.viewer?.[type];
    const turningOn = on ?? !has;
    if (turningOn === has) return;
    const key = type as "resonate" | "transmit" | "codex";
    const viewer = { ...post.viewer }; if (turningOn) viewer[type] = type === "resonate" ? "resonate" : "on"; else delete viewer[type];
    setPost({ ...post, viewer, counts: { ...post.counts, [key]: Math.max(0, (post.counts[key] ?? 0) + (turningOn ? 1 : -1)) } });
    try {
      const r = await toggleReaction(post.id, type, type === "resonate" ? "resonate" : undefined, turningOn);
      const patch = { viewer: r.viewer, counts: { ...post.counts, ...r.counts } };
      setPost((p) => ({ ...p, ...patch })); emitPostPatched({ id: post.id, patch });
    } catch (e) { setPost(before); toast.error("Couldn't update", (e as AppError).message); }
  }
  async function share() {
    const url = `${siteUrl()}/post/${post.id}`;
    try {
      if (navigator.share) await navigator.share({ url, title: a ? `${a.display_name} on Alienbook` : "Alienbook beam" });
      else { await navigator.clipboard.writeText(url); toast("Link copied"); }
    } catch { /* share sheet dismissed */ }
  }
  const liked = !!post.viewer?.resonate, saved = !!post.viewer?.codex, reposted = !!post.viewer?.transmit;
  const long = post.content.length > 90 || post.content.split("\n").length > 2;
  // Reels-style rail: bare icons with a soft shadow, numbers only when there is something to count.
  const rail = "flex flex-col items-center gap-1 text-[12px] font-semibold [text-shadow:0_1px_3px_rgba(0,0,0,.6)] transition-transform active:scale-90";
  const ico = "h-7 w-7 drop-shadow-[0_1px_3px_rgba(0,0,0,.55)]";
  const n = (v: number | undefined) => (v ? compact(v) : "");
  const isMe = !!user && a?.id === user.id;

  // One tap pauses a video; a double tap anywhere likes it, with the heart where the finger was.
  function onTap(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("a,button")) return;
    if (Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > 10) return; // a swipe, not a tap
    const now = Date.now(), r = e.currentTarget.getBoundingClientRect();
    if (now - lastTap.current < 300) {
      lastTap.current = 0;
      setBurst({ n: now, x: e.clientX - r.left, y: e.clientY - r.top });
      void react("resonate", true);
    } else {
      lastTap.current = now;
      if (video) setTimeout(() => { if (lastTap.current === now) setPaused((x) => !x); }, 300);
    }
  }
  async function follow() {
    if (!requireAuth() || !a) return;
    setFollowed(true);
    try { await followUser(a.id); } catch (e) { setFollowed(false); toast.error("Couldn't follow", (e as AppError).message); }
  }

  return (
    <section data-bid={post.id} aria-label={a ? `Beam by ${a.display_name}` : "Beam"} className="relative flex h-full w-full snap-start snap-always items-center justify-center">
      <div className="relative h-full w-full max-w-[470px] select-none overflow-hidden bg-black md:h-[calc(100%-24px)] md:rounded-2xl" onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY }; }} onPointerUp={onTap}>
        {!video ? <FrequencyCard id={post.id} text={cardText(post.content)} active={active} /> : null}
        {video ? (
          <video ref={vref} src={video} loop playsInline muted={muted} preload={active ? "auto" : "metadata"} className="absolute inset-0 h-full w-full object-cover"
            onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration) setProgress(v.currentTime / v.duration); }} aria-label="Beam video. Tap to pause or play, double tap to like." />
        ) : null}
        {paused && active ? <span aria-hidden className="pointer-events-none absolute inset-0 m-auto flex h-20 w-20 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm"><Play className="h-10 w-10 translate-x-0.5" fill="currentColor" strokeWidth={0} /></span> : null}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/50 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
        {burst ? (
          <div key={burst.n} className="pointer-events-none absolute" style={{ left: burst.x - 56, top: burst.y - 56, animation: "ab-heart 0.9s ease-out both" }}>
            <Heart className="h-28 w-28 text-[#ff3b5c] drop-shadow-[0_6px_20px_rgba(255,59,92,.5)]" fill="#ff3b5c" strokeWidth={0} />
          </div>
        ) : null}

        <div className="absolute bottom-0 left-0 right-16 px-3.5 pb-4">
          <div className="flex items-center gap-2.5">
            <Link href={a ? `/profile/${a.handle}` : "#"} className="block h-8 w-8 shrink-0 overflow-hidden rounded-full ring-2" style={{ ["--tw-ring-color" as string]: color }} aria-label={a ? `@${a.handle}` : "Author"}><BeingAvatar being={a} /></Link>
            <Link href={a ? `/profile/${a.handle}` : "#"} className="min-w-0 truncate text-[14px] font-bold text-white [text-shadow:0_1px_3px_rgba(0,0,0,.6)]">{a?.handle ?? "unknown"}</Link>
            {a?.is_demo ? <span className="shrink-0 rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">Guide</span> : null}
            {showFollow && a && !isMe ? (
              <button onClick={follow} disabled={followed} className="shrink-0 rounded-lg border border-white/70 px-2.5 py-1 text-[13px] font-semibold text-white backdrop-blur-sm transition-colors enabled:hover:bg-white/15 disabled:border-white/30 disabled:text-white/60">{followed ? "Following" : "Follow"}</button>
            ) : null}
          </div>
          {post.content && video ? (
            <p onClick={() => setOpen((o) => !o)} className={`mt-2.5 cursor-pointer text-[14px] leading-[19px] text-white [text-shadow:0_1px_3px_rgba(0,0,0,.6)] ${open ? "max-h-40 overflow-y-auto" : "line-clamp-2"}`} style={{ whiteSpace: "pre-wrap" }}>
              {segments(post.content).map((sg, i) => <span key={i} className={sg.kind === "hashtag" ? "font-semibold text-[#d3f82b]" : sg.kind === "mention" ? "font-semibold" : undefined}>{sg.text}</span>)}
              {long && !open ? <span className="font-semibold text-white/70"> … more</span> : null}
            </p>
          ) : null}
          <div className="mt-2.5 flex items-center gap-2 text-[12.5px] text-white/90">
            <Music2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
            <span className="ab-marquee-wrap min-w-0 flex-1 overflow-hidden whitespace-nowrap"><span className={active ? "ab-marquee inline-block" : "inline-block"}>{video ? `Original audio · ${a?.display_name ?? "Alienbook"}` : `Frequency · ${a?.display_name ?? "Alienbook"}`} · {formatRelative(post.created_at, now)}</span></span>
          </div>
        </div>

        <div className="absolute bottom-4 right-2 flex w-14 flex-col items-center gap-[18px] text-white">
          <button onClick={() => react("resonate")} aria-label={liked ? "Unlike" : "Like"} aria-pressed={liked} className={rail}><Heart className={`${ico} ${liked ? "text-[#ff3b5c]" : ""}`} fill={liked ? "#ff3b5c" : "none"} strokeWidth={1.9} />{n(post.counts.resonate)}</button>
          <Link href={`/post/${post.id}`} aria-label="Comments" className={rail}><MessageCircle className={`${ico} -scale-x-100`} strokeWidth={1.9} />{n(post.counts.replies)}</Link>
          <button onClick={() => react("transmit")} aria-label={reposted ? "Undo repost" : "Repost"} aria-pressed={reposted} className={rail}><Repeat2 className={`${ico} ${reposted ? "text-[var(--ab-repost)]" : ""}`} strokeWidth={1.9} />{n(post.counts.transmit)}</button>
          <button onClick={share} aria-label="Share" className={rail}><Send className={ico} strokeWidth={1.9} /></button>
          <button onClick={() => react("codex")} aria-label={saved ? "Remove bookmark" : "Save"} aria-pressed={saved} className={rail}><Bookmark className={`${ico} ${saved ? "text-[#d3f82b]" : ""}`} fill={saved ? "#d3f82b" : "none"} strokeWidth={1.9} /></button>
          <span aria-label={`${post.counts.views ?? 0} views`} className={rail}><Eye className="h-6 w-6 drop-shadow-[0_1px_3px_rgba(0,0,0,.55)]" strokeWidth={1.9} />{n(post.counts.views)}</span>
          <Link href={a ? `/profile/${a.handle}` : "#"} aria-label="Sound" className={`mt-1 block h-8 w-8 overflow-hidden rounded-full border-[3px] border-neutral-800 ring-1 ring-white/40 ${active ? "ab-disc" : ""}`}><BeingAvatar being={a} /></Link>
        </div>
        {video ? <div aria-hidden className="absolute inset-x-0 bottom-0 h-[2px] bg-white/20"><div className="h-full bg-white" style={{ width: `${(progress * 100).toFixed(2)}%` }} /></div> : null}
      </div>
    </section>
  );
});

export function BeamsFeed() {
  const { user } = useAuth();
  const [tab, setTab] = useState<"foryou" | "following">("foryou");
  const [muted, setMuted] = useState(true);
  const [active, setActive] = useState<string | null>(null);
  const forYou = useFeed("media", { tag: "video", enabled: tab === "foryou" });
  const following = useFeed("following", { enabled: tab === "following" && !!user });
  const src = tab === "foryou" ? forYou : following;
  const cards = useFeed("hashtag", { tag: CARD_TAG, enabled: tab === "foryou" });
  // For you mixes Frequency Cards (words over a living aura) with videos: two cards, then a video.
  const items = useMemo(() => {
    const vids = src.items.filter((p) => !p.deleted && p.media_urls?.some(isVideoUrl));
    if (tab !== "foryou") return vids;
    const cs = cards.items.filter((p) => !p.deleted && !p.media_urls?.length && p.content.length <= 220);
    const out: Post[] = []; let v = 0, c = 0;
    while (v < vids.length || c < cs.length) { for (let k = 0; k < 2 && c < cs.length; k++) out.push(cs[c++]); if (v < vids.length) out.push(vids[v++]); }
    return out;
  }, [src.items, cards.items, tab]);
  // Knowledge reels (a 60-second read with one question) join For you after every fourth beam.
  const knowledge = useKnowledge();
  const stream = useMemo(() => {
    const out: ({ t: "p"; p: Post } | { t: "k"; k: Knowledge })[] = [];
    items.forEach((p, i) => { out.push({ t: "p", p }); if (tab === "foryou" && knowledge.length && i % 4 === 3) out.push({ t: "k", k: knowledge[Math.floor(i / 4) % knowledge.length] }); });
    return out;
  }, [items, knowledge, tab]);
  const scroller = useRef<HTMLDivElement>(null);
  const more = useSentinel(useCallback(() => { void src.loadMore(); if (tab === "foryou" && !cards.done) void cards.loadMore(); }, [src, cards, tab]), (!src.done || (tab === "foryou" && !cards.done)) && !src.loading && !cards.loading && !src.error);

  // The beam that fills most of the viewport is the active one.
  useEffect(() => {
    const root = scroller.current; if (!root) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting && e.intersectionRatio >= 0.6) setActive((e.target as HTMLElement).dataset.bid ?? null); });
    }, { root, threshold: [0.6] });
    root.querySelectorAll("section[data-bid]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [stream]);
  useEffect(() => { if (!active && items[0]) setActive(items[0].id); }, [items, active]);

  // Keyboard: ↑/↓ (or j/k) step between beams, m toggles sound.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (t && /input|textarea|select/i.test(t.tagName)) return;
      const root = scroller.current; if (!root) return;
      if (e.key === "ArrowDown" || e.key === "j") { e.preventDefault(); root.scrollBy({ top: root.clientHeight, behavior: "smooth" }); }
      else if (e.key === "ArrowUp" || e.key === "k") { e.preventDefault(); root.scrollBy({ top: -root.clientHeight, behavior: "smooth" }); }
      else if (e.key === "m") setMuted((m) => !m);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pill = (on: boolean) => `relative py-1 text-[17px] font-extrabold tracking-[-0.01em] transition-colors [text-shadow:0_1px_4px_rgba(0,0,0,.5)] ${on ? "text-white after:absolute after:inset-x-1 after:-bottom-0.5 after:h-[2px] after:rounded-full after:bg-white" : "text-white/55 hover:text-white/80"}`;
  const empty = !src.loading && !cards.loading && !src.error && items.length === 0 && (src.done || tab === "following");
  const needsSignIn = tab === "following" && !user;

  return (
    <main className="relative h-[calc(100dvh-54px-env(safe-area-inset-bottom))] overflow-hidden bg-black md:h-screen md:border-x md:border-ab-line">
      <h1 className="sr-only">Beams</h1>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 pt-[calc(10px+env(safe-area-inset-top))] [&>*]:pointer-events-auto">
        <div role="tablist" aria-label="Beams feed" className="flex items-center gap-4 pl-1">
          <button role="tab" aria-selected={tab === "foryou"} onClick={() => setTab("foryou")} className={pill(tab === "foryou")}>For you</button>
          <button role="tab" aria-selected={tab === "following"} onClick={() => setTab("following")} className={pill(tab === "following")}>Following</button>
        </div>
        <div className="flex items-center gap-1 text-white">
          <button onClick={() => setMuted((m) => !m)} aria-label={muted ? "Turn sound on" : "Mute"} aria-pressed={!muted} className="flex h-10 w-10 items-center justify-center rounded-full drop-shadow-[0_1px_3px_rgba(0,0,0,.6)] hover:bg-white/10">{muted ? <VolumeX className="h-6 w-6" strokeWidth={1.9} /> : <Volume2 className="h-6 w-6" strokeWidth={1.9} />}</button>
          {user ? <button onClick={() => compose.open({ text: `\n\n#${CARD_TAG}` })} aria-label="Make a frequency card" className="flex h-10 w-10 items-center justify-center rounded-full drop-shadow-[0_1px_3px_rgba(0,0,0,.6)] hover:bg-white/10"><Type className="h-6 w-6" strokeWidth={1.9} /></button> : null}
          <Link href="/beams/create" aria-label="Create a beam" className="flex h-10 w-10 items-center justify-center rounded-full drop-shadow-[0_1px_3px_rgba(0,0,0,.6)] hover:bg-white/10"><Camera className="h-[26px] w-[26px]" strokeWidth={1.9} /></Link>
        </div>
      </div>

      {needsSignIn ? (
        <div className="flex h-full flex-col items-center justify-center px-8 text-center">
          <p className="text-[22px] font-extrabold text-white">Beams from people you follow</p>
          <p className="mt-1 max-w-[320px] text-[14px] leading-5 text-white/70">Sign in to see videos from beings you follow.</p>
          <Link href="/auth?next=/beams" className="mt-5 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Sign in</Link>
        </div>
      ) : src.error && !items.length ? (
        <div className="flex h-full items-center justify-center [&_p]:!text-white"><EmptyState tone="error" title="Beams didn't load" body={src.error.message} action="Try again" onAction={() => void src.reload()} /></div>
      ) : empty ? (
        <div className="flex h-full flex-col items-center justify-center px-8 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-ab-accent/15 text-[#d3f82b]"><Clapperboard className="h-8 w-8" strokeWidth={1.75} /></span>
          <p className="mt-4 text-[22px] font-extrabold text-white">No beams here yet</p>
          <p className="mt-1 max-w-[320px] text-[14px] leading-5 text-white/70">{tab === "following" ? "Beams are videos only. Follow people to fill this tab, or upload the first video yourself." : "Beams are videos only. Be the first to share one."}</p>
          <Link href="/beams/create" className="mt-5 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Make a beam</Link>
        </div>
      ) : (
        <div ref={scroller} className="ab-noscroll h-full snap-y snap-mandatory overflow-y-auto scroll-smooth">
          {stream.map((x, i) => x.t === "p"
            ? <Beam key={x.p.id} post={x.p} muted={muted} active={active === x.p.id} showFollow={tab === "foryou"} />
            : <KnowledgeReel key={`k${i}:${x.k.ref}`} k={x.k} active={active === `k:${x.k.ref}`} />)}
          {!items.length && src.loading ? <div className="flex h-full items-center justify-center"><Spinner label="Loading beams" /></div> : null}
          <div ref={more} className="h-px w-full" />
          {items.length && src.loading ? <div className="flex justify-center py-6"><Spinner label="Loading more beams" /></div> : null}
        </div>
      )}
    </main>
  );
}
