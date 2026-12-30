"use client";
import { uuid } from "@/lib/uuid";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  ChevronLeft, ChevronRight, Eye, Flag, Heart, Link as LinkIcon, Lock, MoreHorizontal, Pause, Play, Send, Share, Trash2, Volume2, VolumeX, X,
} from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { ReportDialog } from "@/features/safety/ReportDialog";
import { ShareToFriendDialog } from "@/features/posts/ShareToFriendDialog";
import { createPost } from "@/features/posts/api";
import { emitPostRemoved } from "@/features/posts/events";
import { canNativeShare, copyLink, nativeShare } from "@/features/posts/share";
import { deleteTransmission, toggleReaction } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import { formatRelative, useNow } from "@/lib/format";
import { siteUrl, timeUntil } from "@/lib/site";
import type { Post, Profile } from "@/lib/types";
import { isVideo, markStorySeen } from "./api";
import { TryLens } from "@/features/lens/TryLens";
import { withoutLensTag } from "@/features/lens/lenses";
import { StoryViewersSheet } from "./StoryViewersSheet";

export type StoryGroup = { author: Profile; posts: Post[] };
type Slide = { post: Post; media: string | null; alt: string; index: number };
type Overlay = null | "menu" | "share" | "viewers" | "dm" | "report" | "delete";

const IMAGE_MS = 6000;
const HOLD_MS = 300;

function slidesOf(g: StoryGroup): Slide[] {
  const out: Slide[] = [];
  for (const post of g.posts) {
    const media = post.media_urls ?? [];
    if (media.length === 0) out.push({ post, media: null, alt: "", index: out.length });
    else media.forEach((m, i) => out.push({ post, media: m, alt: post.media_alt?.[i] ?? "", index: out.length }));
  }
  return out;
}
/** Where to start inside a group: the first story this viewer has not seen yet. */
function firstUnseen(g: StoryGroup): number {
  const s = slidesOf(g);
  const i = s.findIndex((x) => !x.post.story?.seen);
  return i < 0 ? 0 : i;
}

/**
 * Full-screen Story viewer. Stories are grouped per author; each photo/video of a story is one slide.
 * Tap right/left (or ← →) to move, hold (or Space / the pause button) to pause, Esc to close.
 * Auto-advance is off when the system asks for reduced motion.
 */
export function StoryViewer({ groups: initial, startGroup, startPostId, onClose, onRemoved }: {
  groups: StoryGroup[]; startGroup: number; startPostId?: string; onClose: () => void; onRemoved?: (id: string) => void;
}) {
  const router = useRouter();
  const now = useNow();
  const { user } = useAuth();
  const [groups, setGroups] = useState(initial);
  const [pos, setPos] = useState(() => {
    const g = Math.min(Math.max(startGroup, 0), initial.length - 1);
    const s = startPostId ? slidesOf(initial[g]).findIndex((x) => x.post.id === startPostId) : firstUnseen(initial[g]);
    return { g, s: Math.max(0, s) };
  });
  const reduced = useMemo(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const [userPaused, setUserPaused] = useState(reduced);
  const [holding, setHolding] = useState(false);
  const [typing, setTyping] = useState(false);
  const [hiddenTab, setHiddenTab] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [muted, setMuted] = useState(true);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const elapsed = useRef(0);
  const holdAt = useRef(0);
  const replyId = useRef(uuid());

  const group = groups[pos.g];
  const slides = useMemo(() => (group ? slidesOf(group) : []), [group]);
  const slide = slides[Math.min(pos.s, slides.length - 1)];
  const post = slide?.post;
  const mine = !!user && !!post && post.author_id === user.id;
  const video = !!slide?.media && isVideo(slide.media);
  const expired = !!post?.expires_at && new Date(post.expires_at).getTime() <= now;
  const paused = userPaused || holding || typing || hiddenTab || overlay !== null;
  const url = post ? `${siteUrl()}/post/${post.id}` : "";

  const close = useCallback(() => onClose(), [onClose]);

  const step = useCallback((d: 1 | -1) => {
    setPos((p) => {
      const cur = slidesOf(groups[p.g]);
      const s = p.s + d;
      if (s >= 0 && s < cur.length) return { g: p.g, s };
      const g = p.g + d;
      if (g < 0) return { g: p.g, s: 0 };
      if (g >= groups.length) { queueMicrotask(close); return p; }
      return { g, s: d > 0 ? firstUnseen(groups[g]) : slidesOf(groups[g]).length - 1 };
    });
  }, [groups, close]);

  // Mount: lock scroll, remember focus, trap it inside the dialog.
  useEffect(() => {
    setMounted(true);
    const prev = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const vis = () => setHiddenTab(document.hidden);
    document.addEventListener("visibilitychange", vis);
    const t = setTimeout(() => boxRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus(), 30);
    return () => { clearTimeout(t); document.body.style.overflow = overflow; document.removeEventListener("visibilitychange", vis); prev?.focus?.(); };
  }, []);

  // Keyboard: arrows move, Space pauses, Escape closes. Nested dialogs handle their own keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (overlay === "dm" || overlay === "report" || overlay === "delete") return;
      const el = e.target as HTMLElement | null;
      const inField = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
      if (e.key === "Escape") { e.preventDefault(); if (overlay) setOverlay(null); else if (inField) el?.blur(); else close(); return; }
      if (overlay || inField) return;
      if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
      else if (e.key === " " && (!el || el.tagName !== "BUTTON")) { e.preventDefault(); setUserPaused((v) => !v); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [overlay, step, close]);

  const trapTab = (e: ReactKeyboardEvent) => {
    if (e.key !== "Tab" || !boxRef.current) return;
    const f = [...boxRef.current.querySelectorAll<HTMLElement>("a[href],button:not([disabled]),input,textarea,[tabindex]:not([tabindex='-1'])")].filter((x) => x.offsetParent !== null);
    if (f.length === 0) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  // A new slide: reset progress; a seen-by-me story is recorded on the server (never for my own).
  useEffect(() => {
    elapsed.current = 0; setMediaError(false);
    if (barRef.current) barRef.current.style.transform = "scaleX(0)";
    if (!post || !user || post.author_id === user.id || post.story?.seen) return;
    void markStorySeen(post.id);
    setGroups((gs) => gs.map((g) => ({ ...g, posts: g.posts.map((p) => (p.id === post.id ? { ...p, story: { seen: true, views: p.story?.views ?? null } } : p)) })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id, slide?.index, user?.id]);

  // Auto-advance for text and photos (videos drive the bar themselves).
  useEffect(() => {
    if (!slide || video || paused) return;
    let raf = 0, last = performance.now();
    const tick = (t: number) => {
      elapsed.current += t - last; last = t;
      const p = Math.min(1, elapsed.current / IMAGE_MS);
      if (barRef.current) barRef.current.style.transform = `scaleX(${p})`;
      if (p >= 1) step(1); else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [slide, video, paused, step]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !video) return;
    if (paused) v.pause(); else void v.play().catch(() => setUserPaused(true));
  }, [video, paused, slide]);

  // Preload the next photo so a tap never shows an empty frame.
  useEffect(() => {
    const next = slides[pos.s + 1] ?? (groups[pos.g + 1] ? slidesOf(groups[pos.g + 1])[0] : undefined);
    if (next?.media && !isVideo(next.media)) { const img = new Image(); img.src = next.media; }
  }, [slides, pos, groups]);

  if (!mounted || !group || !slide || !post) return null;
  const a = group.author;

  const pointerDown = (e: ReactPointerEvent) => { if (e.button !== 0) return; holdAt.current = performance.now(); setHolding(true); };
  const pointerUp = (e: ReactPointerEvent) => {
    if (!holding) return;
    setHolding(false);
    if (performance.now() - holdAt.current > HOLD_MS) return;       // it was a hold (pause), not a tap
    const r = e.currentTarget.getBoundingClientRect();
    step(e.clientX - r.left < r.width / 3 ? -1 : 1);
  };

  const patchPost = (id: string, patch: Partial<Post>) =>
    setGroups((gs) => gs.map((g) => ({ ...g, posts: g.posts.map((p) => (p.id === id ? { ...p, ...patch } : p)) })));

  const requireAuth = () => { if (user) return true; close(); router.push("/auth?next=" + encodeURIComponent(`/post/${post.id}`)); return false; };

  const resonate = async () => {
    if (!requireAuth()) return;
    const before = { viewer: post.viewer, counts: post.counts };
    const has = !!post.viewer?.resonate;
    const viewer = { ...post.viewer }; if (has) delete viewer.resonate; else viewer.resonate = "resonate";
    patchPost(post.id, { viewer, counts: { ...post.counts, resonate: Math.max(0, post.counts.resonate + (has ? -1 : 1)) } });
    try { const r = await toggleReaction(post.id, "resonate", "resonate", !has); patchPost(post.id, { viewer: r.viewer, counts: { ...post.counts, ...r.counts } }); }
    catch (e) { patchPost(post.id, before); toast.error("Couldn't update", (e as AppError).message); }
  };

  const sendReply = async () => {
    const text = reply.trim();
    if (!text || sending || !requireAuth()) return;
    setSending(true);
    try {
      await createPost({ id: replyId.current, content: text, parent_id: post.id });
      replyId.current = uuid();
      setReply(""); patchPost(post.id, { counts: { ...post.counts, replies: post.counts.replies + 1 } });
      toast("Reply sent", a ? `@${a.handle} will be notified.` : undefined);
      (document.activeElement as HTMLElement | null)?.blur();
    } catch (e) { toast.error("Couldn't send your reply", (e as AppError).message); }
    finally { setSending(false); }
  };

  const remove = async () => {
    try {
      await deleteTransmission(post.id);
      toast("Your story was deleted");
      emitPostRemoved(post.id); onRemoved?.(post.id);
      const rest = groups.map((g) => ({ ...g, posts: g.posts.filter((p) => p.id !== post.id) })).filter((g) => g.posts.length > 0);
      if (rest.length === 0) { close(); return; }
      const g = Math.min(pos.g, rest.length - 1);
      setGroups(rest); setPos({ g, s: Math.min(pos.s, slidesOf(rest[g]).length - 1) });
    } catch (e) { toast.error("Couldn't delete", (e as AppError).message); }
  };

  const btn = "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
  const sheetItem = "flex min-h-12 w-full items-center gap-3 px-5 py-3 text-left text-[15px] font-bold text-white transition-colors hover:bg-white/10";
  const views = post.story?.views ?? 0;
  const label = `Story ${slide.index + 1} of ${slides.length} by ${a.display_name}`;

  return createPortal(
    <>
      <div ref={boxRef} role="dialog" aria-modal="true" aria-label={`Stories by ${a.display_name} (@${a.handle})`} onKeyDown={trapTab}
        className="fixed inset-0 z-[90] flex items-center justify-center bg-black md:bg-black/95" data-testid="story-viewer">
        <p className="sr-only" role="status" aria-live="polite">{label}. {slide.media ? (slide.alt || (video ? "Video" : "Photo without a description")) + ". " : ""}{post.content}</p>

        <button onClick={() => step(-1)} aria-label="Previous story" disabled={pos.g === 0 && pos.s === 0}
          className={`${btn} absolute left-4 top-1/2 z-20 hidden -translate-y-1/2 bg-white/10 disabled:opacity-30 md:flex`}><ChevronLeft className="h-6 w-6" /></button>
        <button onClick={() => step(1)} aria-label="Next story"
          className={`${btn} absolute right-4 top-1/2 z-20 hidden -translate-y-1/2 bg-white/10 md:flex`}><ChevronRight className="h-6 w-6" /></button>

        <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#0b0b12] md:aspect-[9/16] md:h-[min(94vh,900px)] md:w-auto md:rounded-2xl">
          {/* media / text */}
          <div className="absolute inset-0 flex items-center justify-center" onPointerDown={pointerDown} onPointerUp={pointerUp} onPointerCancel={() => setHolding(false)} onPointerLeave={() => setHolding(false)}
            onContextMenu={(e) => e.preventDefault()} style={{ touchAction: "manipulation", WebkitTouchCallout: "none", userSelect: "none" }} data-testid="story-surface">
            {slide.media && mediaError ? (
              <p className="px-8 text-center text-[15px] text-white/80">This {video ? "video" : "photo"} couldn&apos;t be loaded.</p>
            ) : slide.media && video ? (
              <video key={slide.media} ref={videoRef} src={slide.media} playsInline muted={muted} autoPlay={!paused} preload="auto" aria-label={slide.alt || `Video by ${a.display_name}`}
                onTimeUpdate={(e) => { const v = e.currentTarget; if (barRef.current && v.duration) barRef.current.style.transform = `scaleX(${Math.min(1, v.currentTime / v.duration)})`; }}
                onEnded={() => step(1)} onError={() => setMediaError(true)} className="h-full w-full object-contain" />
            ) : slide.media ? (
              <img key={slide.media} src={slide.media} alt={slide.alt || `Photo by ${a.display_name}`} draggable={false} onError={() => setMediaError(true)} className="h-full w-full object-contain" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(120%_90%_at_20%_10%,#3a1d6e_0%,#141a3a_55%,#0b0b12_100%)] px-8">
                <p dir="auto" className="max-h-[70%] overflow-hidden whitespace-pre-wrap break-words text-center text-[24px] font-bold leading-8 text-white">{post.content}</p>
              </div>
            )}
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/70 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/80 to-transparent" />

          {/* progress + header */}
          <div className="relative z-10 px-3 pt-3">
            <div className="flex gap-1" aria-hidden>
              {slides.map((x) => (
                <span key={x.index} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
                  <span ref={x.index === slide.index ? barRef : undefined} className="block h-full origin-left bg-white" style={{ transform: x.index < slide.index ? "scaleX(1)" : "scaleX(0)" }} />
                </span>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <Link href={`/profile/${a.handle}`} onClick={close} className="flex min-w-0 items-center gap-2 rounded-full pr-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-white/10"><BeingAvatar being={a} /></span>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-bold leading-5 text-white">{mine ? "Your story" : a.display_name}</span>
                  <span className="flex items-center gap-1 text-[12px] leading-4 text-white/80">
                    <time dateTime={post.created_at}>{formatRelative(post.created_at, now)}</time>
                    {post.visibility === "followers" ? <><span aria-hidden>·</span><Lock className="h-3 w-3" aria-hidden /><span>Followers</span></> : null}
                    {expired ? <><span aria-hidden>·</span><span>Expired</span></> : post.expires_at ? <><span aria-hidden>·</span><span>ends {timeUntil(post.expires_at, now)}</span></> : null}
                  </span>
                </span>
              </Link>
              <span className="ml-auto flex items-center">
                <button data-autofocus onClick={() => setUserPaused((v) => !v)} aria-label={userPaused ? "Play" : "Pause"} aria-pressed={userPaused} className={btn}>{userPaused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}</button>
                {video ? <button onClick={() => setMuted((v) => !v)} aria-label={muted ? "Turn sound on" : "Turn sound off"} aria-pressed={!muted} className={btn}>{muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}</button> : null}
                <button onClick={() => setOverlay("menu")} aria-label="More options" aria-haspopup="menu" aria-expanded={overlay === "menu"} className={btn}><MoreHorizontal className="h-5 w-5" /></button>
                <button onClick={close} aria-label="Close stories" className={btn}><X className="h-5 w-5" /></button>
              </span>
            </div>
            {reduced && userPaused ? <p className="mt-1 text-[12px] text-white/80">Autoplay is off because your device asks for reduced motion. Press play or use the arrows.</p> : null}
            {expired && mine ? <p className="mt-1 text-[12px] text-white/80">Expired — in your archive. Only you can see it.</p> : null}
          </div>

          {/* keyboard / screen-reader navigation on phones (the tap zones are pointer-only) */}
          <div className="relative z-10 flex justify-between px-2 md:hidden">
            <button onClick={() => step(-1)} className="sr-only rounded bg-black/70 px-3 py-2 text-[13px] font-bold text-white focus:not-sr-only">Previous story</button>
            <button onClick={() => step(1)} className="sr-only rounded bg-black/70 px-3 py-2 text-[13px] font-bold text-white focus:not-sr-only">Next story</button>
          </div>

          {/* caption + actions */}
          <div className="relative z-10 mt-auto px-3 pb-3">
            {slide.media ? <TryLens content={post.content} over className="mb-2.5" onClick={close} /> : null}
            {slide.media && withoutLensTag(post.content) ? <p dir="auto" className="mb-3 line-clamp-4 whitespace-pre-wrap break-words px-1 text-[15px] leading-5 text-white [text-shadow:0_1px_8px_rgba(0,0,0,.9)]">{withoutLensTag(post.content)}</p> : null}
            {mine ? (
              <div className="flex items-center gap-2">
                <button onClick={() => setOverlay("viewers")} aria-haspopup="dialog" className="flex h-11 min-w-0 items-center gap-2 rounded-full bg-white/15 px-4 text-[14px] font-bold text-white hover:bg-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" data-testid="story-seen-by">
                  <Eye className="h-[18px] w-[18px]" />Seen by {views.toLocaleString("en-US")}
                </button>
                <span className="ml-auto flex items-center">
                  <button onClick={() => setOverlay("share")} aria-label="Share story" aria-haspopup="menu" className={btn}><Share className="h-5 w-5" /></button>
                  <button onClick={() => setOverlay("delete")} aria-label="Delete story" className={btn}><Trash2 className="h-5 w-5" /></button>
                </span>
              </div>
            ) : expired ? null : (
              <form onSubmit={(e) => { e.preventDefault(); void sendReply(); }} className="flex items-center gap-1">
                <label className="sr-only" htmlFor="story-reply">Reply to {a.display_name}</label>
                <input id="story-reply" value={reply} onChange={(e) => setReply(e.target.value)} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} maxLength={2200} autoComplete="off"
                  placeholder={user ? `Reply to @${a.handle}…` : "Sign in to reply"} readOnly={!user} onClick={() => { if (!user) requireAuth(); }}
                  className="h-11 min-w-0 flex-1 rounded-full border border-white/50 bg-black/30 px-4 text-[15px] text-white placeholder:text-white/75 focus:border-white focus:outline-none" />
                {reply.trim() ? (
                  <button type="submit" disabled={sending} aria-label="Send reply" className={btn}><Send className="h-5 w-5" /></button>
                ) : (
                  <>
                    <button type="button" onClick={resonate} aria-label={post.viewer?.resonate ? "Unlike" : "Like"} aria-pressed={!!post.viewer?.resonate} className={btn} data-testid="story-resonate">
                      <Heart className="h-[22px] w-[22px]" fill={post.viewer?.resonate ? "var(--ab-accent)" : "none"} stroke={post.viewer?.resonate ? "var(--ab-accent)" : "currentColor"} />
                    </button>
                    <button type="button" onClick={() => setOverlay("share")} aria-label="Share story" aria-haspopup="menu" className={btn}><Share className="h-5 w-5" /></button>
                  </>
                )}
              </form>
            )}
          </div>

          {/* sheets */}
          {overlay === "menu" || overlay === "share" ? (
            <div className="absolute inset-0 z-30 flex items-end bg-black/50" onClick={() => setOverlay(null)}>
              <div role="menu" aria-label={overlay === "menu" ? "Story options" : "Share story"} onClick={(e) => e.stopPropagation()} className="w-full rounded-t-2xl bg-[#16161f] pb-3 pt-2">
                {overlay === "share" ? (
                  <>
                    <button role="menuitem" autoFocus className={sheetItem} onClick={() => { setOverlay(null); void copyLink(url); }}><LinkIcon className="h-5 w-5" />Copy link</button>
                    {canNativeShare() ? <button role="menuitem" className={sheetItem} onClick={async () => { setOverlay(null); if (!(await nativeShare({ url, title: `Story by ${a.display_name} on Alienbook` }))) void copyLink(url); }}><Share className="h-5 w-5" />Share via…</button> : null}
                    <button role="menuitem" className={sheetItem} onClick={() => { if (requireAuth()) setOverlay("dm"); }}><Send className="h-5 w-5" />Send in a message</button>
                    {post.visibility === "followers" ? <p className="px-5 pt-1 text-[13px] text-white/75">Only {mine ? "your" : `@${a.handle}'s`} followers can open this link, and only until the story expires.</p>
                      : <p className="px-5 pt-1 text-[13px] text-white/75">The link stops working for others when the story expires.</p>}
                  </>
                ) : mine ? (
                  <>
                    <button role="menuitem" autoFocus className={sheetItem} onClick={() => setOverlay("viewers")}><Eye className="h-5 w-5" />See who viewed</button>
                    <button role="menuitem" className={sheetItem} onClick={() => { setOverlay(null); void copyLink(url); }}><LinkIcon className="h-5 w-5" />Copy link</button>
                    <Link role="menuitem" href="/stories/archive" onClick={close} className={sheetItem}><Eye className="h-5 w-5 opacity-0" aria-hidden />Story archive</Link>
                    <button role="menuitem" className={`${sheetItem} !text-[#ff6b81]`} onClick={() => setOverlay("delete")}><Trash2 className="h-5 w-5" />Delete story</button>
                  </>
                ) : (
                  <>
                    <button role="menuitem" autoFocus className={sheetItem} onClick={() => { setOverlay(null); void copyLink(url); }}><LinkIcon className="h-5 w-5" />Copy link</button>
                    <Link role="menuitem" href={`/post/${post.id}`} onClick={close} className={sheetItem}><Send className="h-5 w-5 opacity-0" aria-hidden />Open as a post</Link>
                    <button role="menuitem" className={`${sheetItem} !text-[#ff6b81]`} onClick={() => { if (requireAuth()) setOverlay("report"); }}><Flag className="h-5 w-5" />Report story</button>
                  </>
                )}
                <button role="menuitem" className={`${sheetItem} justify-center text-white/80`} onClick={() => setOverlay(null)}>Cancel</button>
              </div>
            </div>
          ) : null}
          {overlay === "viewers" && mine ? <StoryViewersSheet postId={post.id} onClose={() => setOverlay(null)} onNavigate={close} onCount={(n) => patchPost(post.id, { story: { seen: true, views: n } })} /> : null}
        </div>
      </div>
      {/* app dialogs above the viewer */}
      <div className="relative z-[100]">
        {overlay === "dm" ? <ShareToFriendDialog url={url} onClose={() => setOverlay(null)} /> : null}
        <ReportDialog open={overlay === "report"} onClose={() => setOverlay(null)} targetType="transmission" targetId={post.id} onReported={() => step(1)} />
        <ConfirmDialog open={overlay === "delete"} onClose={() => setOverlay(null)} title="Delete this story?" confirmLabel="Delete" danger
          body="It disappears for everyone right away and is not kept in your archive. This can't be undone." onConfirm={remove} />
      </div>
    </>,
    document.body,
  );
}
