"use client";
// /beams — vertical short-video feed (design M:1455-1490, S:5239-5271) over REAL video transmissions.
// The design's generated "kin" scene beams, fake counts and canned insights are intentionally gone.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clapperboard, Heart, MessageCircle, Repeat2, Bookmark, Send, Volume2, VolumeX, Plus, Play } from "lucide-react";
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

const Beam = memo(function Beam({ post: initial, muted, active }: { post: Post; muted: boolean; active: boolean }) {
  const router = useRouter();
  const now = useNow();
  const { user } = useAuth();
  const [post, setPost] = useState(initial);
  const [burst, setBurst] = useState(0);
  const [open, setOpen] = useState(false);
  const [paused, setPaused] = useState(false);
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
          {post.content ? (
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
  const items = useMemo(() => src.items.filter((p) => !p.deleted && p.media_urls?.some(isVideoUrl)), [src.items]);
  const scroller = useRef<HTMLDivElement>(null);
  const more = useSentinel(useCallback(() => { void src.loadMore(); }, [src]), !src.done && !src.loading && !src.error);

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
  const empty = !src.loading && !src.error && items.length === 0 && (src.done || tab === "following");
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
