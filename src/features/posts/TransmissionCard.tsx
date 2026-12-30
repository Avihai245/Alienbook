"use client";
import { TranslateLink } from "./Translate";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { memo, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import {
  Orbit, Lock, MoreHorizontal, MessageCircle, Repeat2, PenLine, Heart, ChartNoAxesColumn, Bookmark, Share, Link as LinkIcon,
  Send, MessageSquare, Twitter, User, Frown, Hash, VolumeX, Volume2, Ban, Flag, Pin, Trash2, TrendingUp, Timer, EyeOff, Eye, Share2, Archive, BarChart3, FileSearch, Landmark, GraduationCap, Sparkles, ListPlus, MessageCircleOff, UserPlus, UserCheck, type LucideIcon } from "lucide-react";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { toast } from "@/components/ui/toast";
import { compose } from "@/components/shell/compose-store";
import { useAuth } from "@/features/auth/AuthProvider";
import { Ago } from "@/components/ui/Ago";
import { compact, useNow } from "@/lib/format";
import { segments } from "@/lib/text";
import { deleteTransmission, editTransmission, followUser, isVideoUrl, setBlock, setMute, toggleReaction, unfollowUser } from "@/lib/api";
import { queueView } from "@/lib/api-extra";
import type { AppError } from "@/lib/errors";
import type { Post, ReactionType, ResonateVariant } from "@/lib/types";
import { emitFollowChanged, emitPostPatched, emitPostRemoved, onFollowChanged, onPostPatched } from "./events";
import { QuotedPost } from "./QuotedPost";
import { PollView } from "./PollView";
import { ReportDialog } from "@/features/safety/ReportDialog";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EditPostDialog } from "./EditPostDialog";
import { ShareToFriendDialog } from "./ShareToFriendDialog";
import { siteUrl, timeUntil } from "@/lib/site";
import { canNativeShare, copyLink, nativeShare } from "./share";
import { markStorySeen } from "@/features/stories/api";
import { StoryViewersSheet } from "@/features/stories/StoryViewersSheet";
import { NameMark } from "@/components/ui/VerifiedBadge";
import { PlateTile } from "@/components/ui/PlateTile";
import { hideReply } from "@/features/social/api";
import { replyLimit } from "@/features/social/replyScope";
import { ReplyScopeDialog } from "@/features/social/ReplyScopeDialog";
import { AddToListDialog } from "@/features/lists/AddToListDialog";
import { dispatchOf, ownPath } from "@/features/guides/guides";
import { DispatchCard } from "@/features/guides/DispatchCard";
import { GuideLine, GuideQuestion, TeachingFrame } from "@/features/guides/GuideParts";

export const COSMIC_REACTIONS: { key: ResonateVariant; glyph: string; label: string }[] = [
  { key: "resonate", glyph: "✦", label: "Like" },
  { key: "ignite", glyph: "🔥", label: "Ignite" },
  { key: "awe", glyph: "🌌", label: "Awe" },
  { key: "laugh", glyph: "😆", label: "Laugh" },
];
const SHADOW = "shadow-[0_0_15px_rgba(255,255,255,0.2),0_0_3px_1px_rgba(255,255,255,0.15)]";
const item = "flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.04]";
const red = "flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-danger transition-colors hover:bg-ab-text/[0.04]";
const viewed = new Set<string>();
const LONG_PRESS_MS = 450;
// Why the "For you" ranking picked a post (get_feed('best') → rank_reason). A timeline reads cleanest with no label
// on most posts, so only a first-time poster is marked; the other reasons stay in the data (data-rank-reason).
const RANK_REASONS: Partial<Record<NonNullable<Post["rank_reason"]>, string>> = {
  new_voice: "New voice",
};
// `underline!`: globals.css resets `a { text-decoration: none }` outside the Tailwind layers.
const textLink = "font-medium text-ab-ink underline! decoration-ab-ink/60 decoration-1 underline-offset-2 hover:decoration-2";

type Menu = null | "more" | "repost" | "share";

export const TransmissionCard = memo(function TransmissionCard({ post: initial, showThreadLine, compactCard, onRemoved, threadAuthorId, hiddenReply, onHiddenChange }: {
  post: Post; showThreadLine?: boolean; compactCard?: boolean; onRemoved?: (id: string) => void;
  /** On the post page: who started this conversation. They can hide replies, and their own replies are marked. */
  threadAuthorId?: string | null; hiddenReply?: boolean; onHiddenChange?: (id: string, hidden: boolean) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const now = useNow();
  const { user, profile: me } = useAuth();
  const [post, setPost] = useState(initial);
  const [menu, setMenu] = useState<Menu>(null);
  // Glyph picker: "hover" follows the mouse; "sticky" (long-press, keyboard, context menu) stays until dismissed.
  const [pop, setPop] = useState<false | "hover" | "sticky">(false);
  const [altOpen, setAltOpen] = useState<number | null>(null);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [shareSheet, setShareSheet] = useState(false);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  const heartRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [following, setFollowing] = useState<boolean | null>(null);
  const [dialog, setDialog] = useState<null | "report" | "block" | "delete" | "edit" | "share" | "scope" | "list">(null);
  useEffect(() => { setShareSheet(canNativeShare()); }, []);
  const [hidden, setHidden] = useState(false);
  const [muted, setMuted] = useState(false);
  const popTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => setPost(initial), [initial]);
  useEffect(() => onPostPatched(({ id, patch }) => { if (id === post.id) setPost((p) => ({ ...p, ...patch } as Post)); }), [post.id]);
  useEffect(() => onFollowChanged(({ userId, state }) => { if (userId === post.author_id) setFollowing(state === "following"); }), [post.author_id]);

  // Count a view once per session when at least 60% of the card stays visible for 1s.
  useEffect(() => {
    if (!ref.current || viewed.has(post.id)) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) t = setTimeout(() => {
        viewed.add(post.id); queueView(post.id); io.disconnect();
        // A burst read in a feed or on its own page counts as seen, exactly like in the burst viewer.
        if (user && post.is_burst && !post.parent_id && post.author_id !== user.id && !post.story?.seen) void markStorySeen(post.id);
      }, 1000);
      else if (t) clearTimeout(t);
    }, { threshold: 0.6 });
    io.observe(ref.current);
    return () => { io.disconnect(); if (t) clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post.id, user]);

  const a = post.author;
  // A Guide sharing one of our articles: its summary stays text, the article becomes a briefing, the question a prompt.
  const dispatch = dispatchOf(post);
  const mine = !!user && post.author_id === user.id;
  const url = `${siteUrl()}/post/${post.id}`;
  const tags = segments(post.content).filter((s) => s.kind === "hashtag").map((s) => (s as { tag: string }).tag);
  const viewer = post.viewer ?? {};
  const resonated = viewer.resonate as ResonateVariant | undefined;
  const reposted = !!viewer.transmit, saved = !!viewer.codex;
  // Long posts fold at ten lines in lists and open in place; the post's own page always shows everything.
  const [expanded, setExpanded] = useState(false);
  const clamped = !expanded && pathname !== `/post/${post.id}` && ((post.content?.length ?? 0) > 560 || (post.content?.split("\n").length ?? 0) > 10);
  const showFollow = !!user && !mine && !!a && following === false;
  const showFollowing = !!user && !mine && !!a && following === true;
  const images = (post.media_urls ?? []).filter((u) => !isVideoUrl(u));
  const video = (post.media_urls ?? []).find(isVideoUrl);

  const requireAuth = () => { if (!user) { router.push("/auth?next=" + encodeURIComponent(location.pathname)); return false; } return true; };

  /** Applies a reaction optimistically. Resolves true only when the server saved it (QA-04). */
  async function react(type: ReactionType, variant?: ResonateVariant, on?: boolean): Promise<boolean> {
    if (!requireAuth()) return false;
    const before = post;
    const has = !!post.viewer?.[type];
    const turningOn = on ?? (type === "resonate" && variant && has && post.viewer.resonate !== variant ? true : !has);
    const delta = turningOn === has ? 0 : turningOn ? 1 : -1;
    const nextViewer = { ...post.viewer } as Post["viewer"];
    if (turningOn) nextViewer[type] = type === "resonate" ? (variant ?? "resonate") : "on"; else delete nextViewer[type];
    if (type === "resonate" && turningOn) delete nextViewer.dissonance;
    if (type === "dissonance" && turningOn) delete nextViewer.resonate;
    const countKey = type === "dissonance" ? null : (type as "resonate" | "activate" | "transmit" | "codex");
    const optimistic: Post = { ...post, viewer: nextViewer, counts: countKey ? { ...post.counts, [countKey]: Math.max(0, (post.counts[countKey] ?? 0) + delta) } : post.counts };
    setPost(optimistic);
    try {
      const r = await toggleReaction(post.id, type, variant, turningOn);
      const patch = { viewer: r.viewer, counts: { ...optimistic.counts, ...r.counts } };
      setPost((p) => ({ ...p, ...patch }));
      emitPostPatched({ id: post.id, patch });
      return true;
    } catch (e) {
      setPost(before);
      toast.error("Couldn't update", (e as AppError).message);
      return false;
    }
  }

  // ── glyph picker (QA-09): hover, long-press on touch, context menu, ArrowUp/ArrowDown on the keyboard ──
  const openPicker = (focus: boolean) => {
    if (popTimer.current) clearTimeout(popTimer.current);
    setPop("sticky");
    if (focus) requestAnimationFrame(() => (popRef.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? popRef.current?.querySelector<HTMLElement>("button"))?.focus());
  };
  const closePicker = (refocus: boolean) => { setPop(false); if (refocus) heartRef.current?.focus(); };
  const heartPointerDown = (e: PointerEvent) => {
    longPressed.current = false;
    if (e.pointerType === "mouse") return;
    pressTimer.current = setTimeout(() => { longPressed.current = true; openPicker(false); }, LONG_PRESS_MS);
  };
  const cancelPress = () => { if (pressTimer.current) { clearTimeout(pressTimer.current); pressTimer.current = null; } };
  const heartKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); openPicker(true); }
    else if (e.key === "Escape" && pop) { e.preventDefault(); closePicker(true); }
  };
  const pickerKeyDown = (e: KeyboardEvent) => {
    const btns = [...(popRef.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const i = btns.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
    else if (e.key === "Home") { e.preventDefault(); btns[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); btns[btns.length - 1]?.focus(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePicker(true); }
    else if (e.key === "Tab") setPop(false);
  };

  async function toggleFollowAuthor() {
    if (!requireAuth() || !a) return;
    const was = following;
    setFollowing(!was);
    try {
      if (was) { await unfollowUser(a.id); emitFollowChanged(a.id, "none"); }
      else {
        const r = await followUser(a.id);
        if (r.state === "requested") { setFollowing(false); toast("Follow request sent", `@${a.handle} approves followers.`); }
        emitFollowChanged(a.id, r.state);
      }
    } catch (e) { setFollowing(was); toast.error("Couldn't update follow", (e as AppError).message); }
  }

  const close = (fn: () => unknown) => () => { setMenu(null); void fn(); };
  const copy = async () => { await copyLink(url); };
  const shareVia = async () => { if (!(await nativeShare({ url, title: a ? `${a.display_name} on Alienbook` : "Alienbook", text: post.content.slice(0, 120) || undefined }))) await copyLink(url); };
  const openPost = () => router.push(`/post/${post.id}`);

  const menuItems: { icon: typeof User; label: string; cls: string; click: () => void; divider?: boolean }[] = mine ? [
    // The server allows edits for 24 hours (longer for members); after that the item is gone.
    ...(!post.parent_id && !post.deleted && Date.now() - new Date(post.created_at).getTime() < (me?.membership?.edit_hours ?? 24) * 3_600_000 ? [{ icon: PenLine, label: "Edit post", cls: item, click: close(() => setDialog("edit")) }] : []),
    ...(!post.parent_id ? [{ icon: Pin, label: post.pinned ? "Unpin from your profile" : "Pin to your profile", cls: item, click: close(async () => {
      try { await editTransmission(post.id, { pinned: !post.pinned }); setPost((p) => ({ ...p, pinned: !p.pinned })); toast(post.pinned ? "Unpinned from your profile" : "Pinned to your profile"); }
      catch (e) { toast.error("Couldn't pin", (e as AppError).message); }
    }) }] : []),
    ...(post.is_burst && !post.parent_id ? [
      { icon: Eye, label: "See who viewed", cls: item, click: close(() => setViewersOpen(true)) },
      { icon: Archive, label: "Burst archive", cls: item, click: close(() => router.push("/stories/archive")) },
    ] : []),
    ...(!post.parent_id && !post.deleted && post.reply_scope ? [{ icon: MessageCircle, label: "Change who can reply", cls: item, click: close(() => setDialog("scope")) }] : []),
    ...(!post.deleted ? [{ icon: BarChart3, label: "View insights", cls: item, click: close(() => router.push(`/insights/post/${post.id}`)) }] : []),
    { icon: Trash2, label: "Delete", cls: red, click: close(() => setDialog("delete")) },
    { icon: LinkIcon, label: "Copy link", cls: item, divider: true, click: close(copy) },
  ] : [
    ...(a ? [{ icon: User, label: `View @${a.handle}`, cls: item, click: close(() => router.push(`/profile/${a.handle}`)) }] : []),
    ...(a && following !== null ? [{ icon: following ? UserCheck : UserPlus, label: following ? `Unfollow @${a.handle}` : `Follow @${a.handle}`, cls: item, click: close(toggleFollowAuthor) }] : []),
    ...(a && user ? [{ icon: ListPlus, label: `Add @${a.handle} to a list`, cls: item, click: close(() => setDialog("list")) }] : []),
    ...(user && threadAuthorId === user.id && post.parent_id ? [{ icon: hiddenReply ? Eye : MessageCircleOff, label: hiddenReply ? "Unhide reply" : "Hide reply", cls: item, click: close(async () => {
      try { await hideReply(post.id, !hiddenReply); toast(hiddenReply ? "Reply is visible again" : "Reply hidden", hiddenReply ? undefined : "Anyone can still open it under Hidden replies."); onHiddenChange?.(post.id, !hiddenReply); }
      catch (e) { toast.error("Couldn't update", (e as AppError).message); }
    }) }] : []),
    { icon: Frown, label: "Not interested in this post", cls: item, click: close(async () => { if (await react("dissonance", undefined, true)) { setHidden(true); toast("Thanks — you'll see fewer posts like this"); } }) },
    ...(tags[0] ? [{ icon: Hash, label: `Mute #${tags[0]}`, cls: item, click: close(async () => { if (!requireAuth()) return; try { await setMute("keyword", "#" + tags[0], true); toast(`#${tags[0]} muted`); } catch (e) { toast.error("Couldn't mute", (e as AppError).message); } }) }] : []),
    ...(a ? [{ icon: muted ? Volume2 : VolumeX, label: muted ? `Unmute @${a.handle}` : `Mute @${a.handle}`, cls: item, click: close(async () => {
      if (!requireAuth()) return;
      try { await setMute("being", a.id, !muted); setMuted(!muted); toast(muted ? `@${a.handle} unmuted` : `@${a.handle} muted — you won't see their posts`); } catch (e) { toast.error("Couldn't mute", (e as AppError).message); }
    }) }] : []),
    ...(a ? [{ icon: Ban, label: `Block @${a.handle}`, cls: item, click: close(() => { if (requireAuth()) setDialog("block"); }) }] : []),
    { icon: LinkIcon, label: "Copy link", cls: item, divider: true, click: close(copy) },
    { icon: Flag, label: "Report post", cls: red, click: close(() => { if (requireAuth()) setDialog("report"); }) },
  ];

  if (hidden) {
    return (
      <div className="flex items-center justify-between border-b border-ab-line px-4 py-3 text-[15px] text-ab-muted">
        <span>This post is hidden for you.</span>
        <button onClick={async () => { if (post.viewer?.dissonance && !(await react("dissonance", undefined, false))) return; setHidden(false); }} className="font-bold text-ab-ink hover:underline">Undo</button>
      </div>
    );
  }

  // Context badges: a Burst, or a post that is really trending (engagement counts come only from real reactions).
  // The default frequency tag no longer shows a badge on every card.
  const badge = post.is_burst ? { label: "Burst", icon: Timer, cls: "text-ab-ink" }
    : post.counts.resonate > 500 && Date.now() - new Date(post.created_at).getTime() < 3 * 86400_000 ? { label: "Trending", icon: TrendingUp, cls: "text-ab-ink" }
    : null;
  const visLabel = post.visibility === "followers" ? "Followers" : null;
  const heartGlyph = resonated ? COSMIC_REACTIONS.find((r) => r.key === resonated)?.glyph : null;
  const why = post.rank_reason ? RANK_REASONS[post.rank_reason] ?? null : null;
  const expired = post.is_burst && !!post.expires_at && new Date(post.expires_at).getTime() <= now;
  const alts = post.media_alt ?? [];
  const altOf = (src: string) => (alts[(post.media_urls ?? []).indexOf(src)] ?? "").trim();

  return (
    <article ref={ref} aria-label={`Post by ${a?.display_name ?? "a deleted account"}`} className="relative border-b border-ab-line px-4 pt-3 transition-colors duration-150 hover:bg-ab-text/[0.02]">
      {post.reposted_by ? (
        <div className="mb-1.5 flex items-center gap-1.5 pl-[52px] text-[13px] font-bold leading-4 text-ab-muted"><Repeat2 className="h-3.5 w-3.5" strokeWidth={2} /><Link href={`/profile/${post.reposted_by.handle}`} className="!min-h-0 -my-1 py-1 hover:underline">{post.reposted_by.display_name} reposted</Link></div>
      ) : null}
      {!compactCard && (post.community || post.flair || badge || visLabel || (why && !post.reposted_by)) ? (
        <div className="mb-1.5 flex items-center gap-1.5 pl-[52px] text-[13px] font-medium leading-4 text-ab-muted">
          {[
            post.community ? <Link key="c" href={`/communities/${post.community.slug}`} className="flex items-center gap-1.5 !min-h-0 -my-1 py-1 hover:underline"><Orbit className="h-3.5 w-3.5" strokeWidth={2} />{post.community.name}</Link> : null,
            post.flair ? <span key="f" className="truncate rounded-full border px-2 text-[12px] font-semibold leading-[18px] text-ab-text" style={{ borderColor: post.flair.color }}>{post.flair.label}</span> : null,
            badge ? <span key="b" className={`flex items-center gap-1 ${badge.cls}`}><badge.icon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />{badge.label}</span> : null,
            visLabel ? <span key="v" className="flex items-center gap-1"><Lock className="h-3 w-3" strokeWidth={2} />{visLabel}</span> : null,
            why && !post.reposted_by ? <span key="w" className="truncate" title="Why you're seeing this" data-rank-reason={post.rank_reason}><span className="sr-only">Why you&apos;re seeing this: </span>{why}</span> : null,
          ].filter(Boolean).flatMap((el, i) => (i ? [<span key={`s${i}`} aria-hidden>·</span>, el] : [el]))}
        </div>
      ) : null}
      <div className="flex gap-3">
        <div className="flex shrink-0 flex-col items-center">
          {a ? (
            <Link href={`/profile/${a.handle}`} aria-label={`@${a.handle}`} className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2 transition-opacity hover:opacity-90"><BeingAvatar being={a} /></Link>
          ) : <div className="h-10 w-10 shrink-0 rounded-full bg-ab-surf2" />}
          {showThreadLine ? <div className="mt-1 w-0.5 flex-1 bg-ab-line2" /> : null}
        </div>
        <div className="min-w-0 max-w-[720px] flex-1 pb-1">
          <header className="flex items-start gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1 text-[15px] leading-5">
              {a ? <Link href={`/profile/${a.handle}`} className="!min-h-0 -my-0.5 truncate py-0.5 font-bold text-ab-text hover:underline">{a.display_name}</Link> : <span className="font-bold text-ab-muted">Deleted account</span>}
              <NameMark being={a}  />
              {a ? <span className="truncate text-ab-muted">@{a.handle}</span> : null}
              <span className="text-ab-muted" aria-hidden>·</span>
              <Link href={`/post/${post.id}`} className="!min-h-0 -my-0.5 shrink-0 py-0.5 text-ab-muted hover:underline"><Ago iso={post.created_at} title /></Link>
              {post.edited_at ? <span className="shrink-0 text-ab-muted">· Edited</span> : null}
              {a?.is_demo && !compactCard ? <GuideLine being={a} /> : null}
            </div>
            {threadAuthorId && post.parent_id && post.author_id === threadAuthorId ? <span className="mt-0.5 shrink-0 rounded border border-ab-line2 px-1.5 text-[12px] font-semibold leading-[18px] text-ab-muted">Author</span> : null}
            <div className="-mt-1 flex shrink-0 items-center gap-1">
              {showFollow ? <button onClick={toggleFollowAuthor} className="h-7 rounded-full bg-ab-text px-3.5 text-[13px] font-bold text-ab-bg transition-colors hover:bg-ab-text/85">Follow</button> : null}
              {showFollowing ? <button onClick={toggleFollowAuthor} className="group/f h-7 min-w-[92px] rounded-full border border-ab-line2 px-3.5 text-[13px] font-bold text-ab-text transition-colors hover:border-ab-danger/25 hover:bg-ab-danger/10 hover:text-ab-danger"><span className="group-hover/f:hidden">Following</span><span className="hidden group-hover/f:inline">Unfollow</span></button> : null}
              {!post.deleted ? <Link href={`/ali?post=${post.id}`} aria-label="Ask Ali about this post" title="Ask Ali: explain, check or find more" className="flex h-[34px] w-[34px] items-center justify-center rounded-full transition-colors hover:bg-ab-accent/10"><AliGlyph size={20} still /></Link> : null}
              {!post.deleted ? (
                <div className="relative">
                  <button aria-label="More" aria-haspopup="menu" aria-expanded={menu === "more"} onClick={() => setMenu(menu === "more" ? null : "more")} className="flex h-[34px] w-[34px] items-center justify-center rounded-full text-ab-muted transition-colors hover:bg-ab-accent/10 hover:text-ab-ink"><MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={2} /></button>
                  {menu === "more" ? (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
                      <div role="menu" className={`absolute right-0 top-9 z-50 w-[300px] overflow-hidden rounded-xl border border-ab-line bg-ab-bg py-1 ${SHADOW}`}>
                        {menuItems.map((m) => (
                          <div key={m.label}>
                            {m.divider ? <div className="my-1 border-t border-ab-line" /> : null}
                            <button role="menuitem" onClick={m.click} className={m.cls}><m.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} /><span className="truncate">{m.label}</span></button>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>
          </header>

          {mine && post.moderation_state !== "visible" ? (
            <p className="mt-1 flex flex-wrap items-center gap-1.5 rounded-md bg-ab-danger/10 px-2 py-1 text-[13px] font-semibold text-ab-danger"><EyeOff className="h-3.5 w-3.5" />{post.moderation_state === "hidden" ? "Hidden from others while moderators review it." : post.community ? `Removed by the moderators of ${post.community.name}.` : "Removed by moderators for breaking the Community Guidelines."} <Link href={`/safety/appeal?type=post&id=${post.id}`} className="underline">Request a review</Link></p>
          ) : null}

          {post.deleted ? (
            <p className="mt-0.5 text-[15px] leading-5 text-ab-muted">This post was deleted by its author.</p>
          ) : (
            <>
              <TeachingFrame post={post}>
              {post.content ? (
                <p dir="auto" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) return; if (!window.getSelection()?.toString()) openPost(); }} className={`mt-0.5 cursor-pointer whitespace-pre-wrap break-words text-[15px] leading-5 text-ab-text ${clamped ? "line-clamp-[10]" : ""}`}>
                  {segments(dispatch?.body ?? post.content).map((s, i) =>
                    s.kind === "text" ? <span key={i}>{s.text}</span>
                    : s.kind === "hashtag" ? <Link key={i} href={`/explore?q=${encodeURIComponent("#" + s.tag)}`} className={textLink}>{s.text}</Link>
                    : s.kind === "mention" ? <Link key={i} href={`/profile/${s.handle}`} className={textLink}>{s.text}</Link>
                    : <a key={i} href={s.href} target="_blank" rel="noopener noreferrer nofollow ugc" className={textLink}>{s.text}</a>)}
                </p>
              ) : null}
              {post.content && clamped ? (
                <button type="button" onClick={(e) => { e.stopPropagation(); setExpanded(true); }} className="mt-1 text-[15px] font-semibold text-ab-ink hover:underline">Show more</button>
              ) : null}
              {post.content ? <TranslateLink id={post.id} content={post.content} /> : null}
              </TeachingFrame>
              {images.length > 1 ? (
                <div className="ab-noscroll mt-3 flex snap-x snap-mandatory gap-1 overflow-x-auto rounded-2xl">
                  {images.map((src, i) => (
                    <div key={src} className="relative w-[85%] shrink-0 snap-start">
                      <img src={src} alt={altOf(src) || `Photo ${i + 1} of ${images.length}, no description`} loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-2xl border border-ab-line object-cover" />
                      {altOf(src) ? <AltBadge open={altOpen === i} onToggle={() => setAltOpen(altOpen === i ? null : i)} n={i + 1} /> : null}
                    </div>
                  ))}
                </div>
              ) : images.length === 1 ? (
                <div className="relative mt-3">
                  <img src={images[0]} alt={altOf(images[0]) || (a ? `Photo by ${a.display_name}, no description` : "Photo, no description")} loading="lazy" decoding="async" onDoubleClick={() => react("resonate", "resonate", true)} className="aspect-[4/3] w-full rounded-2xl border border-ab-line object-cover" />
                  {altOf(images[0]) ? <AltBadge open={altOpen === 0} onToggle={() => setAltOpen(altOpen === 0 ? null : 0)} n={1} /> : null}
                </div>
              ) : null}
              {altOpen !== null && images[altOpen] && altOf(images[altOpen]) ? (
                <p id={`alt-${post.id}`} className="mt-2 rounded-xl border border-ab-line px-3 py-2 text-[14px] leading-5 text-ab-text"><span className="font-bold">Photo description{images.length > 1 ? ` (${altOpen + 1})` : ""}: </span>{altOf(images[altOpen])}</p>
              ) : null}
              {video ? (
                <div className="relative mt-3 aspect-video w-full overflow-hidden rounded-2xl border border-ab-line bg-black">
                  <video src={video} controls playsInline preload="metadata" muted aria-label={altOf(video) || (a ? `Video by ${a.display_name}` : "Video")} className="absolute inset-0 h-full w-full object-contain" />
                </div>
              ) : null}
              {dispatch && a ? (
                <>
                  <DispatchCard author={a} dispatch={dispatch} postId={post.id} />
                  {dispatch.question ? <GuideQuestion postId={post.id} question={dispatch.question} /> : null}
                </>
              ) : post.link_url && !post.media_urls?.length && ownPath(post.link_url) ? (
                <Link href={ownPath(post.link_url)!} onClick={(e) => e.stopPropagation()} className="mt-3 flex overflow-hidden rounded-2xl border border-ab-line transition-colors hover:bg-ab-text/[0.03]">
                  <PlateTile icon={ownIcon(ownPath(post.link_url)!)} size={null} className="min-h-[108px] w-[108px] self-stretch rounded-none border-0 border-r border-ab-line sm:w-[128px]" />
                  <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-3 py-2.5">
                    <span className="truncate text-[13px] leading-4 text-ab-muted">alienbook.io · {ownSection(ownPath(post.link_url)!)}</span>
                    <span className="line-clamp-2 text-[15px] leading-5 text-ab-text">{post.link_preview?.title ?? "Read on Alienbook"}</span>
                    {post.link_preview?.description ? <span className="line-clamp-2 text-[14px] leading-[18px] text-ab-muted">{post.link_preview.description}</span> : null}
                  </span>
                </Link>
              ) : post.link_url && !post.media_urls?.length ? (
                pathname === `/post/${post.id}` ? (
                <a href={post.link_url} target="_blank" rel="noopener noreferrer nofollow ugc" className="mt-3 block overflow-hidden rounded-2xl border border-ab-line transition-colors hover:bg-ab-text/[0.03]">
                  {post.link_preview?.image_url ? <div className="aspect-[1.91/1] w-full bg-cover bg-center" style={{ backgroundImage: `url("${encodeURI(post.link_preview.image_url)}")` }} /> : null}
                  <div className="px-3 py-2">
                    <p className="truncate text-[13px] text-ab-muted">{safeHost(post.link_url)}{post.link_preview?.site_name && post.link_preview.site_name.toLowerCase() !== safeHost(post.link_url).toLowerCase() ? <span> · {post.link_preview.site_name}</span> : null}</p>
                    {post.link_preview?.title ? <p className="truncate text-[15px] text-ab-text">{post.link_preview.title}</p> : null}
                    {post.link_preview?.description ? <p className="line-clamp-2 text-[13px] text-ab-muted">{post.link_preview.description}</p> : null}
                  </div>
                </a>
                ) : (
                <Link href={`/post/${post.id}`} onClick={(e) => e.stopPropagation()} className="mt-3 block overflow-hidden rounded-2xl border border-ab-line transition-colors hover:bg-ab-text/[0.03]">
                  {post.link_preview?.image_url ? <div className="aspect-[1.91/1] w-full bg-cover bg-center" style={{ backgroundImage: `url("${encodeURI(post.link_preview.image_url)}")` }} /> : null}
                  <div className="px-3 py-2">
                    <p className="truncate text-[13px] text-ab-muted">{safeHost(post.link_url)}{post.link_preview?.site_name && post.link_preview.site_name.toLowerCase() !== safeHost(post.link_url).toLowerCase() ? <span> · {post.link_preview.site_name}</span> : null}</p>
                    {post.link_preview?.title ? <p className="truncate text-[15px] text-ab-text">{post.link_preview.title}</p> : null}
                    {post.link_preview?.description ? <p className="line-clamp-2 text-[13px] text-ab-muted">{post.link_preview.description}</p> : null}
                  </div>
                </Link>
                )
              ) : null}
              {post.quote ? <div className="mt-3"><QuotedPost post={post.quote as Post} /></div> : null}
              {post.poll ? <PollView post={post} onChange={(poll) => setPost((p) => ({ ...p, poll }))} /> : null}
              {post.is_burst && post.expires_at && !post.parent_id ? (
                <p className="mt-2 flex flex-wrap items-center gap-x-2 text-[13px] text-ab-muted">
                  <span>{expired ? (mine ? "Expired — in your archive. Only you can see it." : "Expired") : `Disappears ${timeUntil(post.expires_at, now)}`}</span>
                  {mine && post.story ? <><span aria-hidden>·</span><button onClick={() => setViewersOpen(true)} aria-haspopup="dialog" className="!min-h-6 font-bold text-ab-ink underline decoration-ab-ink/50 underline-offset-2">Seen by {(post.story.views ?? 0).toLocaleString("en-US")}</button></> : null}
                </p>
              ) : null}
            </>
          )}

          {post.thread && post.thread.pos === 1 && post.thread.count > 1 && pathname !== `/post/${post.id}` && !post.deleted ? (
            <Link href={`/post/${post.id}`} className="mt-1 inline-block text-[15px] font-semibold text-ab-ink hover:underline">Show this thread ({post.thread.count} posts)</Link>
          ) : null}
          {!post.deleted && !post.parent_id && replyLimit(post.reply_scope, a?.handle) ? (
            <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-ab-muted"><MessageCircleOff className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden />{replyLimit(post.reply_scope, a?.handle)}</p>
          ) : null}

          {!post.deleted ? (
            <div className="-ml-2 mt-1 flex max-w-[480px] items-center justify-between text-ab-muted">
              <button onClick={() => { if (!requireAuth()) return; compose.open({ replyTo: post }); }} aria-label={`Reply, ${post.counts.replies} replies`} className="group flex items-center text-[13px] transition-colors hover:text-ab-ink">
                <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full transition-colors group-hover:bg-ab-accent/10"><MessageCircle className="h-[18px] w-[18px]" strokeWidth={1.75} /></span>
                <span className="min-w-[2ch] tabular-nums">{compact(post.counts.replies)}</span>
              </button>
              <div className="relative">
                <button onClick={() => setMenu(menu === "repost" ? null : "repost")} aria-label={`Repost, ${post.counts.transmit}`} aria-pressed={reposted}
                  className={`group flex items-center text-[13px] transition-colors hover:text-[var(--ab-repost)] ${reposted ? "text-[var(--ab-repost)]" : ""}`}>
                  <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full transition-colors group-hover:bg-[var(--ab-repost)]/10"><Repeat2 className="h-[18px] w-[18px]" strokeWidth={1.75} /></span>
                  <span className="min-w-[2ch] tabular-nums">{compact(post.counts.transmit)}</span>
                </button>
                {menu === "repost" ? (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
                    <div role="menu" className={`absolute left-0 top-9 z-50 w-48 overflow-hidden rounded-xl border border-ab-line bg-ab-bg py-1 ${SHADOW}`}>
                      <button role="menuitem" onClick={close(async () => { if (await react("transmit")) toast(reposted ? "Repost removed" : "Reposted to your feed"); })} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.04]"><Repeat2 className="h-[18px] w-[18px]" strokeWidth={1.75} />{reposted ? "Undo repost" : "Repost"}</button>
                      <button role="menuitem" onClick={close(() => { if (requireAuth()) compose.open({ quote: post }); })} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.04]"><PenLine className="h-[18px] w-[18px]" strokeWidth={1.75} />Quote</button>
                    </div>
                  </>
                ) : null}
              </div>
              <div className="relative"
                onMouseEnter={() => { if (pop === "sticky") return; if (popTimer.current) clearTimeout(popTimer.current); popTimer.current = setTimeout(() => setPop((p) => p || "hover"), 450); }}
                onMouseLeave={() => { if (popTimer.current) clearTimeout(popTimer.current); popTimer.current = setTimeout(() => setPop((p) => (p === "hover" ? false : p)), 250); }}>
                <button ref={heartRef} aria-label={`${resonated ? `Reacted: ${COSMIC_REACTIONS.find((r) => r.key === resonated)?.label ?? "Like"}` : "Like"}, ${post.counts.resonate}. Hold, or press the up arrow, for more reactions`}
                  aria-pressed={!!resonated} aria-haspopup="menu" aria-expanded={!!pop} aria-controls={pop ? `glyphs-${post.id}` : undefined}
                  onClick={() => { if (longPressed.current) { longPressed.current = false; return; } void react("resonate", resonated ?? "resonate"); }}
                  onPointerDown={heartPointerDown} onPointerLeave={cancelPress} onPointerCancel={cancelPress}
                  onPointerUp={() => { cancelPress(); if (longPressed.current) setTimeout(() => { longPressed.current = false; }, 350); /* swallow only the click of this press */ }}
                  onContextMenu={(e) => { e.preventDefault(); cancelPress(); openPicker(false); }} onKeyDown={heartKeyDown}
                  style={{ WebkitTouchCallout: "none", touchAction: "manipulation" }}
                  className={`group flex select-none items-center text-[13px] transition-colors hover:text-ab-ink ${resonated ? "text-ab-ink" : ""}`}>
                  <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full transition-colors group-hover:bg-ab-accent/10">
                    {heartGlyph && resonated !== "resonate" ? <span className="text-[16px] leading-none" aria-hidden>{heartGlyph}</span> : <Heart className="h-[18px] w-[18px]" strokeWidth={1.75} fill={resonated ? "currentColor" : "none"} />}
                  </span>
                  <span className="min-w-[2ch] tabular-nums">{compact(post.counts.resonate)}</span>
                </button>
                {pop ? (
                  <>
                    {pop === "sticky" ? <div className="fixed inset-0 z-[55]" onClick={() => setPop(false)} onContextMenu={(e) => { e.preventDefault(); setPop(false); }} /> : null}
                    <div ref={popRef} id={`glyphs-${post.id}`} role="menu" aria-label="Choose a reaction" onKeyDown={pickerKeyDown}
                      className={`absolute bottom-full left-0 z-[60] mb-1 flex items-center gap-0.5 rounded-full border border-ab-line bg-ab-bg p-1 ${SHADOW}`}>
                      {COSMIC_REACTIONS.map((r) => (
                        <button key={r.key} role="menuitemradio" aria-checked={resonated === r.key} aria-label={resonated === r.key ? `${r.label}, selected. Activate to remove` : r.label} title={r.label}
                          onClick={() => { const refocus = pop === "sticky"; setPop(false); if (refocus) heartRef.current?.focus(); void react("resonate", r.key, resonated === r.key ? false : true); }}
                          className={`flex h-10 w-10 items-center justify-center rounded-full transition-transform hover:scale-125 focus-visible:scale-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ab-accent motion-reduce:transition-none motion-reduce:hover:scale-100 ${resonated === r.key ? "bg-ab-accent/15" : ""}`}><span className="text-[20px] leading-none" aria-hidden>{r.glyph}</span></button>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>
              <span className="group flex items-center text-[13px]" title="Views">
                <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full"><ChartNoAxesColumn className="h-[18px] w-[18px]" strokeWidth={1.75} /></span>
                <span className="min-w-[2ch] tabular-nums">{compact(post.counts.views)}</span>
              </span>
              <div className="flex items-center">
                <button onClick={async () => { if (await react("codex")) toast(saved ? "Removed from Bookmarks" : "Saved to Bookmarks"); }} aria-label={saved ? "Remove from Bookmarks" : "Save to Bookmarks"} aria-pressed={saved}
                  className={`group flex items-center text-[13px] transition-colors hover:text-ab-ink ${saved ? "text-ab-ink" : ""}`}>
                  <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full transition-colors group-hover:bg-ab-accent/10"><Bookmark className="h-[18px] w-[18px]" strokeWidth={1.75} fill={saved ? "currentColor" : "none"} /></span>
                </button>
                <div className="relative">
                  <button onClick={() => setMenu(menu === "share" ? null : "share")} aria-label="Share" aria-haspopup="menu" className="group flex items-center text-ab-muted transition-colors hover:text-ab-ink">
                    <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full transition-colors group-hover:bg-ab-accent/10"><Share className="h-[18px] w-[18px]" strokeWidth={1.75} /></span>
                  </button>
                  {menu === "share" ? (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
                      <div role="menu" className={`absolute right-0 top-9 z-50 w-60 overflow-hidden rounded-xl border border-ab-line bg-ab-bg py-1 ${SHADOW}`}>
                        <button role="menuitem" onClick={close(copy)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.04]"><LinkIcon className="h-[18px] w-[18px]" strokeWidth={1.75} />Copy link</button>
                        {shareSheet ? <button role="menuitem" onClick={close(shareVia)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.04]"><Share2 className="h-[18px] w-[18px]" strokeWidth={1.75} />Share via…</button> : null}
                        <button role="menuitem" onClick={close(() => { if (requireAuth()) setDialog("share"); })} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.04]"><Send className="h-[18px] w-[18px]" strokeWidth={1.75} />Send to a friend</button>
                        <ShareOut href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}`} icon={Twitter} label="Share to X" onDone={() => setMenu(null)} />
                        <ShareOut href={`https://wa.me/?text=${encodeURIComponent(url)}`} icon={MessageSquare} label="WhatsApp" onDone={() => setMenu(null)} />
                        <ShareOut href={`https://t.me/share/url?url=${encodeURIComponent(url)}`} icon={Send} label="Telegram" onDone={() => setMenu(null)} />
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          ) : <div className="h-3" />}
        </div>
      </div>

      <ReportDialog open={dialog === "report"} onClose={() => setDialog(null)} targetType={post.parent_id ? "comment" : "transmission"} targetId={post.id} onReported={() => setHidden(true)} />
      <ConfirmDialog open={dialog === "block"} onClose={() => setDialog(null)} title={`Block @${a?.handle}?`} confirmLabel="Block" danger
        body="They won't be able to follow you or see your posts, and you won't see theirs. Existing follows between you are removed."
        onConfirm={async () => { if (!a) return; try { await setBlock(a.id, true); setHidden(true); toast(`@${a.handle} blocked`); } catch (e) { toast.error("Couldn't block", (e as AppError).message); } }} />
      <ConfirmDialog open={dialog === "delete"} onClose={() => setDialog(null)} title="Delete post?" confirmLabel="Delete" danger
        body="This can't be undone. If others have replied, their replies stay and your post is shown as deleted."
        onConfirm={async () => {
          try { const r = await deleteTransmission(post.id); toast("Your post was deleted");
            if (r.result === "tombstoned") setPost((p) => ({ ...p, deleted: true, content: "", media_urls: [] }));
            else { emitPostRemoved(post.id); onRemoved?.(post.id); setHidden(true); }
          } catch (e) { toast.error("Couldn't delete", (e as AppError).message); }
        }} />
      {dialog === "edit" ? <EditPostDialog post={post} onClose={() => setDialog(null)} onSaved={(content) => setPost((p) => ({ ...p, content, edited_at: new Date().toISOString() }))} /> : null}
      {dialog === "scope" ? <ReplyScopeDialog id={post.id} value={post.reply_scope ?? "everyone"} onClose={() => setDialog(null)} onSaved={(s) => { setPost((p) => ({ ...p, reply_scope: s })); emitPostPatched({ id: post.id, patch: { reply_scope: s } }); }} /> : null}
      {dialog === "list" && a ? <AddToListDialog member={a} onClose={() => setDialog(null)} /> : null}
      {dialog === "share" ? <ShareToFriendDialog url={url} onClose={() => setDialog(null)} /> : null}
      {viewersOpen ? <StoryViewersSheet tone="app" postId={post.id} onClose={() => setViewersOpen(false)} onCount={(n) => setPost((p) => ({ ...p, story: { seen: true, views: n } }))} /> : null}
    </article>
  );
});

function ShareOut({ href, icon: I, label, onDone }: { href: string; icon: typeof Send; label: string; onDone: () => void }) {
  return (
    <a role="menuitem" href={href} target="_blank" rel="noopener noreferrer" onClick={(e: MouseEvent) => { e.stopPropagation(); onDone(); }}
      className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.04]"><I className="h-[18px] w-[18px]" strokeWidth={1.75} />{label}</a>
  );
}

/** "ALT" chip on a photo that has a description: toggles the text for sighted readers too. */
function AltBadge({ open, onToggle, n }: { open: boolean; onToggle: () => void; n: number }) {
  return (
    <button onClick={onToggle} aria-expanded={open} aria-label={open ? `Hide description of photo ${n}` : `Show description of photo ${n}`}
      className="absolute bottom-2 left-2 flex h-7 items-center rounded-md bg-black/75 px-2 text-[12px] font-extrabold tracking-wide text-white backdrop-blur focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">ALT</button>
  );
}

function safeHost(u: string) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } }

const ownSection = (path: string) => (path.startsWith("/wire") ? "News" : path.startsWith("/atlas") ? "The Record" : path.startsWith("/channels") ? "Course" : "Alienbook");
const ownIcon = (path: string): LucideIcon => (path.startsWith("/wire") ? FileSearch : path.startsWith("/atlas") ? Landmark : path.startsWith("/channels") ? GraduationCap : Sparkles);
