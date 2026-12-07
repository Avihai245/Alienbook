"use client";
// /beams — vertical short-video feed (design M:1455-1490, S:5239-5271) over REAL video transmissions.
// The design's generated "kin" scene beams, fake counts and canned insights are intentionally gone.
import { queueView } from "@/lib/api-extra";
import { compose } from "@/components/shell/compose-store";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clapperboard, Heart, MessageCircle, Repeat2, Bookmark, Send, Volume2, VolumeX, Plus, Play, Eye } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { useFeed, useSentinel } from "@/features/feed/useFeed";
import { emitPostPatched, onPostPatched } from "@/features/posts/events";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import { compact, formatRelative, useNow } from "@/lib/format";
import { isVideoUrl, recordView, toggleReaction } from "@/lib/api";
import { segments } from "@/lib/text";
import { siteUrl } from "@/lib/site";
import type { AppError } from "@/lib/errors";
import type { Post, ReactionType } from "@/lib/types";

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
const Beam = memo(function Beam({ post: initial, muted, active }: { post: Post; muted: boolean; active: boolean }) {
  const router = useRouter();
  const now = useNow();
  const { user } = useAuth();
  const [post, setPost] = useState(initial);
  const [burst, setBurst] = useState(0);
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
  const rail = "flex flex-col items-center gap-1 text-[12px] font-semibold";
  const disc = "flex h-11 w-11 items-center justify-center rounded-full bg-black/45 backdrop-blur transition-transform active:scale-90";

  return (
    <section data-bid={post.id} aria-label={a ? `Beam by ${a.display_name}` : "Beam"} className="relative flex h-full w-full snap-start snap-always items-center justify-center">
      <div className="relative h-full w-full max-w-[470px] overflow-hidden bg-black md:h-[calc(100%-24px)] md:rounded-2xl"
        onDoubleClick={() => { setBurst((b) => b + 1); void react("resonate", true); }}>
        {!video ? <FrequencyCard id={post.id} text={cardText(post.content)} active={active} /> : null}
        {video ? (
          <video ref={vref} src={video} loop playsInline muted={muted} preload={active ? "auto" : "metadata"} className="absolute inset-0 h-full w-full object-cover"
            onClick={() => setPaused((x) => !x)} aria-label="Beam video. Click to pause or play." />
        ) : null}
        {paused && active ? <button onClick={() => setPaused(false)} aria-label="Play" className="absolute inset-0 m-auto flex h-16 w-16 items-center justify-center rounded-full bg-black/50 text-white"><Play className="h-8 w-8" fill="currentColor" /></button> : null}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/85 to-transparent" />
        {burst ? <div key={burst} className="pointer-events-none absolute inset-0 flex items-center justify-center" style={{ animation: "ab-pop .7s ease-out both" }}><Heart className="h-28 w-28 text-[#ff4d6d]" fill="#ff4d6d" strokeWidth={0} /></div> : null}

        <div className="absolute bottom-0 left-0 right-20 p-4 md:right-16">
          <div className="flex items-center gap-2.5">
            <Link href={a ? `/profile/${a.handle}` : "#"} className="block h-11 w-11 shrink-0 overflow-hidden rounded-full border-2" style={{ borderColor: color }} aria-label={a ? `@${a.handle}` : "Author"}><BeingAvatar being={a} /></Link>
            <div className="min-w-0 flex-1">
              <Link href={a ? `/profile/${a.handle}` : "#"} className="block truncate text-[16px] font-extrabold text-white hover:underline">{a?.display_name ?? "Unavailable"}{a?.is_demo ? <span className="ml-1.5 rounded bg-white/20 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wider">Guide</span> : null}</Link>
              <p className="truncate text-[12px] text-white/70">@{a?.handle ?? "unknown"} · {formatRelative(post.created_at, now)}</p>
            </div>
          </div>
          {post.content && video ? (
            <>
              <p onClick={() => setOpen((o) => !o)} className={`mt-3 cursor-pointer text-[15px] leading-5 text-white ${open ? "" : "line-clamp-2"}`} style={{ whiteSpace: "pre-wrap" }}>
                {segments(post.content).map((s, i) => <span key={i} className={s.kind === "hashtag" ? "font-semibold text-[#d3f82b]" : s.kind === "mention" ? "font-semibold" : undefined}>{s.text}</span>)}
              </p>
              {long ? <button onClick={() => setOpen((o) => !o)} className="text-[14px] font-bold text-white/75">{open ? "less" : "more"}</button> : null}
            </>
          ) : null}
        </div>

        <div className="absolute bottom-24 right-3 flex flex-col items-center gap-4 text-white md:bottom-4">
          <button onClick={() => react("resonate")} aria-label={liked ? "Unlike" : "Like"} aria-pressed={liked} className={rail}><span className={disc}><Heart className={`h-6 w-6 ${liked ? "text-[#ff4d6d]" : ""}`} fill={liked ? "#ff4d6d" : "none"} strokeWidth={2} /></span>{compact(post.counts.resonate) || "0"}</button>
          <Link href={`/post/${post.id}`} aria-label="Comments" className={rail}><span className={disc}><MessageCircle className="h-6 w-6" strokeWidth={2} /></span>{compact(post.counts.replies) || "0"}</Link>
          <button onClick={() => react("transmit")} aria-label={reposted ? "Undo repost" : "Repost"} aria-pressed={reposted} className={rail}><span className={disc}><Repeat2 className={`h-6 w-6 ${reposted ? "text-[#00ba7c]" : ""}`} strokeWidth={2} /></span>{compact(post.counts.transmit) || "0"}</button>
          <button onClick={() => react("codex")} aria-label={saved ? "Remove bookmark" : "Bookmark"} aria-pressed={saved} className={rail}><span className={disc}><Bookmark className={`h-6 w-6 ${saved ? "text-[#d3f82b]" : ""}`} fill={saved ? "#d3f82b" : "none"} strokeWidth={2} /></span>Save</button>
          <button onClick={share} aria-label="Share" className={rail}><span className={disc}><Send className="h-6 w-6" strokeWidth={2} /></span>Share</button>
          <span aria-label={`${post.counts.views ?? 0} views`} className={rail}><span className={disc}><Eye className="h-6 w-6" strokeWidth={2} /></span>{compact(post.counts.views ?? 0) || "0"}</span>
        </div>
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
  }, [items]);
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

  const pill = (on: boolean) => `h-9 rounded-full px-4 text-[14px] font-bold transition-colors ${on ? "bg-white text-black" : "text-white/80 hover:bg-white/15"}`;
  const empty = !src.loading && !cards.loading && !src.error && items.length === 0 && (src.done || tab === "following");
  const needsSignIn = tab === "following" && !user;

  return (
    <main className="relative h-[calc(100dvh-106px)] overflow-hidden bg-black md:h-screen md:border-x md:border-ab-line">
      <h1 className="sr-only">Beams</h1>
      <div className="absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 bg-gradient-to-b from-black/70 to-transparent px-3 py-3">
        <div role="tablist" aria-label="Beams feed" className="flex items-center gap-1">
          <button role="tab" aria-selected={tab === "foryou"} onClick={() => setTab("foryou")} className={pill(tab === "foryou")}>For you</button>
          <button role="tab" aria-selected={tab === "following"} onClick={() => setTab("following")} className={pill(tab === "following")}>Following</button>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setMuted((m) => !m)} aria-label={muted ? "Turn sound on" : "Mute"} aria-pressed={!muted} className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur hover:bg-black/60">{muted ? <VolumeX className="h-5 w-5" strokeWidth={2} /> : <Volume2 className="h-5 w-5" strokeWidth={2} />}</button>
          <button onClick={() => (user ? compose.open({ text: `\n\n#${CARD_TAG}` }) : undefined)} className={`h-10 items-center gap-1.5 rounded-full bg-white/15 px-4 text-[14px] font-bold text-white backdrop-blur hover:bg-white/25 ${user ? "flex" : "hidden"}`}>Card</button>
          <Link href="/beams/create" className="flex h-10 items-center gap-1.5 rounded-full bg-ab-accent px-4 text-[14px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><Plus className="h-4 w-4" strokeWidth={2.5} />Create</Link>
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
          {items.map((p) => <Beam key={p.id} post={p} muted={muted} active={active === p.id} />)}
          {!items.length && src.loading ? <div className="flex h-full items-center justify-center"><Spinner label="Loading beams" /></div> : null}
          <div ref={more} className="h-px w-full" />
          {items.length && src.loading ? <div className="flex justify-center py-6"><Spinner label="Loading more beams" /></div> : null}
        </div>
      )}
    </main>
  );
}
