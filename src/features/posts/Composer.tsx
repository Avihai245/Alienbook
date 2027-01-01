"use client";
import { authHref } from "@/features/auth/links";
import { usePathname } from "next/navigation";
import { uuid } from "@/lib/uuid";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { Image as ImageIcon, ListTodo, Smile, X, Plus, Globe, Users, ChevronDown, Check, Tag, CircleDashed, WandSparkles, Clapperboard, CalendarClock, Moon, Orbit, ChevronLeft, ChevronRight, Ellipsis, ListPlus, MessageCircle } from "lucide-react";
import { nextMoon } from "@/features/sky/sky";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { useAuth } from "@/features/auth/AuthProvider";
import { getThread, isVideoUrl, uploadMedia } from "@/lib/api";
import { supabase } from "@/lib/supabase/client";
import { toast } from "@/components/ui/toast";
import { compose } from "@/components/shell/compose-store";
import { firstUrl } from "@/lib/text";
import { toAppError, type AppError } from "@/lib/errors";
import type { FrequencyTag, Post, ReplyScope, Visibility } from "@/lib/types";
import { emitPostCreated, emitPostPatched } from "./events";
import { QuotedPost } from "./QuotedPost";
import { createPost } from "./api";
import { clearDraft, draftKey, loadDraft, loadDraftThread, loadDraftTitle, onDraftCleared, saveDraft } from "./drafts";
import { publishPosts } from "@/features/social/api";
import { REPLY_SCOPES } from "@/features/social/replyScope";
import { useMyCommunities } from "./useMyCommunities";
import { useMentionSuggest } from "./useMentionSuggest";

const FREE_MAX = 2200;
const EMOJI = ["🛸", "👽", "🌌", "🪐", "☄️", "🚀", "🌠", "🔭", "✨", "🌟", "💫", "☀️", "🌈", "🔮", "🧿", "🕉️", "🙏", "💚", "🔥", "🌊", "🌱", "🦋", "🐉", "🦄", "🎉", "💯", "🫶", "😂", "😍", "🥹", "😎", "🤯", "❤️", "👏", "🤝", "🌙"];
export const FREQUENCIES: { key: FrequencyTag; label: string }[] = [
  { key: "StarMessage", label: "Star Message" },
  { key: "Mission", label: "Mission" },
  { key: "Activation", label: "Activation" },
  { key: "EarthReport", label: "Earth Report" },
  { key: "CosmicArt", label: "Cosmic Art" },
];
const AUDIENCES: { key: Visibility; label: string; sub: string; icon: typeof Globe }[] = [
  { key: "public", label: "Public", sub: "Anyone across the galaxy", icon: Globe },
  { key: "followers", label: "Followers only", sub: "Only people who follow you", icon: Users },
];

type Media = { file: File; url: string; kind: "image" | "video"; alt: string; uploaded?: string };
const ALT_MAX = 1000;
const VIDEO_MAX_MB = 50, GIF_MAX_MB = 10;      // same limits as the post-media bucket
const IMAGE_MAX_MB = 80;                       // photos are made smaller before they are sent, so a big camera file is fine
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/heic", "image/heif"];
const newId = () => uuid();
const THREAD_MAX = 25;
const showMenu = (el: HTMLDivElement | null) => el?.scrollIntoView({ block: "nearest" });

export function Composer({ variant, replyTo, quote, communityId, startPoll, startMedia, startBurst, initialText = "", initialMedia, prompt = null, onDone, onClose, dirty, autoFocus }: {
  variant: "inline" | "modal" | "reply";
  replyTo?: Post | null;
  quote?: Post | null;
  communityId?: string | null;
  startPoll?: boolean;
  startMedia?: boolean;
  startBurst?: boolean;
  initialText?: string;
  /** Already-hosted image URLs (e.g. a generated scene) to attach without re-uploading. */
  initialMedia?: string[];
  /** The question this post answers. Its hashtag is added when the post is sent. */
  prompt?: { q: string; tag: string } | null;
  onDone?: (id: string) => void;
  /** Dialog only: the header (Close, title, Post) belongs to the composer, so Post stays above the phone keyboard. */
  onClose?: () => void;
  /** Tells the dialog whether closing would lose attached photos (text is kept as a draft). */
  dirty?: RefObject<boolean>;
  autoFocus?: boolean;
}) {
  const { user, profile } = useAuth();
  const MAX = profile?.membership?.post_chars ?? FREE_MAX;      // longer for members; the server enforces it
  const pathname = usePathname() || "/feed";
  const [text, setText] = useState(initialText);
  const [focused, setFocused] = useState(variant !== "inline");
  const [media, setMedia] = useState<Media[]>(() => (initialMedia ?? []).slice(0, 4).map((u) => ({ file: new File([], "image.jpg", { type: "image/jpeg" }), url: u, kind: "image" as const, alt: "", uploaded: u })));
  const [poll, setPoll] = useState<string[] | null>(startPoll ? ["", ""] : null);
  const [pollDays, setPollDays] = useState(1);
  const [audience, setAudience] = useState<Visibility>(() => (profile?.privacy?.default_post_audience === "followers" ? "followers" : "public"));
  const [audOpen, setAudOpen] = useState(false);
  const [freq, setFreq] = useState<FrequencyTag>("StarMessage");
  const [more, setMore] = useState(false);
  const [ask, setAsk] = useState(prompt);
  const [sent, setSent] = useState<number[] | null>(null);      // how much of each attachment has been uploaded
  const [over, setOver] = useState(false);
  const dragFrom = useRef<number | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [burst, setBurst] = useState(!!startBurst);
  // Scheduling (top-level posts only): a local date-time, or null to post now.
  const [schedule, setSchedule] = useState<string | null>(null);
  const [schedOpen, setSchedOpen] = useState(false);
  // A thread: further posts under the first one, published together.
  const [extras, setExtras] = useState<{ id: string; text: string }[]>([]);
  const [scope, setScope] = useState<ReplyScope>("everyone");
  const [scopeOpen, setScopeOpen] = useState(false);
  const [community, setCommunity] = useState<string | null>(communityId ?? null);
  const [flair, setFlair] = useState<string | null>(null);
  const [title, setTitle] = useState("");      // a discussion in a community
  const [rulesOpen, setRulesOpen] = useState(false);
  const { mine: myCommunities, detail: room } = useMyCommunities(audOpen, replyTo ? null : community);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  // One id per composed post: a retry after a dropped connection can never publish it twice (QA-07).
  const postId = useRef(newId());
  const [altOpen, setAltOpen] = useState<number | null>(null);
  const [restored, setRestored] = useState(false);
  const dKey = user ? draftKey(user.id, { replyTo: replyTo?.id, quote: quote?.id, communityId: prompt ? `ask:${prompt.tag}` : communityId }) : null;
  const mention = useMentionSuggest({ taRef, text, setText, listId: `mention-${variant}`, excludeId: user?.id });

  // Drafts: text survives closing the composer, navigation and reloads (this browser, this being).
  useEffect(() => {
    if (!dKey || initialText) return;
    const d = loadDraft(dKey);
    const x = loadDraftThread(dKey);
    const h = loadDraftTitle(dKey);
    if (d || x.length || h) { setText(d); setTitle(h); setRestored(true); }
    if (x.length && !replyTo && !quote) setExtras(x.map((t) => ({ id: newId(), text: t })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dKey]);
  useEffect(() => {
    if (!dKey) return;
    const t = setTimeout(() => saveDraft(dKey, text, extras.map((x) => x.text), title), 400);
    return () => clearTimeout(t);
  }, [dKey, text, extras, title]);
  // Flush on unmount/tab close so the last keystrokes are not lost to the debounce.
  const latest = useRef({ dKey, text, extras, title });
  latest.current = { dKey, text, extras, title };
  useEffect(() => {
    const flush = () => { const l = latest.current; if (l.dKey) saveDraft(l.dKey, l.text, l.extras.map((x) => x.text), l.title); };
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, []);
  // Another composer for the same context (inline + modal) published or discarded this draft.
  useEffect(() => onDraftCleared((k) => { if (k === latest.current.dKey && (latest.current.text || latest.current.extras.length || latest.current.title)) { latest.current = { dKey: k, text: "", extras: [], title: "" }; setText(""); setExtras([]); setTitle(""); setRestored(false); } }), []);

  useEffect(() => { if (startMedia) setTimeout(() => fileRef.current?.click(), 80); }, [startMedia]);
  const mediaRef = useRef<Media[]>([]);
  mediaRef.current = media;
  if (dirty) dirty.current = media.length > 0;
  useEffect(() => () => mediaRef.current.forEach((m) => URL.revokeObjectURL(m.url)), []);

  const suffix = ask ? `\n\n#${ask.tag}` : "";
  const body = () => `${text.trim()}${text.trim() ? suffix : suffix.trim()}`;
  const remaining = MAX - text.length - suffix.length;
  const pollValid = !poll || (poll.filter((o) => o.trim()).length >= 2 && poll.every((o) => o.trim().length <= 80));
  // A title belongs to a discussion in a community: not to a story, a quote or a post that goes out later.
  const titled = !!community && !replyTo && !quote && !burst && !schedule && !ask;
  const head = titled ? title.trim().replace(/\s+/g, " ") : "";
  const headOk = !head || head.length >= 5;
  const canPost = headOk && !!user && !busy && remaining >= 0 && pollValid && extras.every((x) => x.text.trim() && x.text.length <= MAX) && (head.length > 0 || text.trim().length > 0 || media.length > 0 || !!quote);
  const placeholder = replyTo ? "Post your reply" : user ? "What's on your mind?" : "Share something with the community…";
  const linkUrl = useMemo(() => firstUrl(text), [text]);

  const addFiles = async (files: FileList | File[] | null) => {
    if (!files?.length) return;
    const list = Array.from(files);
    const next = [...media];
    for (const f of list) {
      const kind = f.type.startsWith("video/") ? "video" : f.type.startsWith("image/") ? "image" : null;
      if (!kind) { toast.error("Unsupported file", "Use a photo (JPG, PNG, WebP, GIF) or a video (MP4, WebM)."); continue; }
      if (kind === "video" && (next.length > 0)) { toast.error("One video per post", "Remove other media to attach a video."); continue; }
      if (next.some((m) => m.kind === "video")) { toast.error("One video per post"); continue; }
      if (next.length >= 4) { toast.error("Up to 4 photos"); break; }
      if (kind === "video" && !["video/mp4", "video/webm", "video/quicktime"].includes(f.type)) { toast.error("Unsupported video", "Use MP4, WebM or MOV."); continue; }
      if (kind === "image" && !PHOTO_TYPES.includes(f.type)) { toast.error("Unsupported photo", "Use JPG, PNG, WebP or GIF."); continue; }
      // iPhone photos (HEIC) open in Safari only; elsewhere say so now, not after the person has written the post.
      if (/hei[cf]/.test(f.type)) { try { (await createImageBitmap(f)).close(); } catch { toast.error("This browser can't open that photo", "It is an iPhone HEIC photo. Save it as JPG and try again."); continue; } }
      if (f.size > (kind === "video" ? VIDEO_MAX_MB : f.type === "image/gif" ? GIF_MAX_MB : IMAGE_MAX_MB) * 1024 * 1024) { toast.error("File too large", kind === "video" ? `Videos up to ${VIDEO_MAX_MB} MB.` : f.type === "image/gif" ? `GIFs up to ${GIF_MAX_MB} MB.` : `Photos up to ${IMAGE_MAX_MB} MB.`); continue; }
      next.push({ file: f, url: URL.createObjectURL(f), kind, alt: "" });
    }
    setMedia(next);
    if (next.length) { setPoll(null); setFocused(true); }
  };
  const move = (from: number, to: number) => { if (to < 0 || to >= media.length || from === to) return; const m = [...media]; m.splice(to, 0, ...m.splice(from, 1)); setMedia(m); setAltOpen(null); };

  const submit = async () => {
    if (!user || !canPost) return;
    setBusy(true);
    try {
      // Uploads are remembered per attachment, so a retry after a failed publish does not upload them again.
      const share: number[] = media.map((m) => (m.uploaded ? 1 : 0));
      if (share.some((x) => !x)) setSent([...share]);
      const urls = await Promise.all(media.map(async (m, i) => {
        m.uploaded ??= await uploadMedia(user.id, m.file, "post-media", (x) => { share[i] = x; setSent([...share]); });
        return m.uploaded;
      }));
      const alts = media.map((m) => (m.kind === "image" ? m.alt.trim() : ""));
      if (schedule && !replyTo && !quote && !poll && !burst) {
        const at = new Date(schedule);
        const { error } = await supabase().rpc("schedule_transmission", { _content: body(), _media_urls: urls, _media_alt: alts.some(Boolean) ? alts : [], _frequency_tag: freq, _visibility: audience, _community_id: community, _publish_at: at.toISOString() });
        if (error) throw toAppError(error);
        media.forEach((m) => URL.revokeObjectURL(m.url));
        setText(""); setMedia([]); setSchedule(null); setAltOpen(null); setRestored(false); setFocused(variant !== "inline");
        if (dKey) { latest.current = { dKey, text: "", extras: [], title: "" }; clearDraft(dKey); }
        toast("Scheduled", `It goes out ${at.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}. See it under Scheduled.`);
        onDone?.("");
        return;
      }
      const pollData = poll && !replyTo ? { options: poll.map((o) => o.trim()).filter(Boolean), closes_at: new Date(Date.now() + pollDays * 86400_000).toISOString() } : null;
      const chain = extras.map((x) => ({ id: x.id, content: x.text.trim(), link_url: firstUrl(x.text) }));
      const { id } = !replyTo && (chain.length > 0 || scope !== "everyone" || flair || head) ? await publishPosts(
        [{ id: postId.current, content: body(), media_urls: urls, media_alt: alts.some(Boolean) ? alts : [], link_url: urls.length === 0 ? linkUrl : null }, ...chain],
        { frequency_tag: freq, visibility: audience, community_id: community, quote_of: quote?.id ?? null, is_burst: burst && !chain.length, poll_options: pollData?.options, poll_closes_at: pollData?.closes_at, reply_scope: scope, flair_id: flair, ...(head ? { title: head } : {}) },
      ) : await createPost({
        id: postId.current,
        content: body(),
        frequency_tag: freq,
        visibility: replyTo ? undefined : audience,
        parent_id: replyTo?.id ?? null,
        quote_of: quote?.id ?? null,
        community_id: replyTo ? null : community,
        media_urls: urls,
        media_alt: alts.some(Boolean) ? alts : [],
        link_url: urls.length === 0 ? linkUrl : null,
        is_burst: burst && !replyTo,
        // The poll is created in the same transaction as the post: both exist or neither does.
        poll: pollData,
      });
      for (const c of chain) if (c.link_url) void supabase().functions.invoke("link-preview", { body: { url: c.link_url } }).catch(() => undefined);
      postId.current = newId();
      if (urls.length === 0 && linkUrl) {
        // Fetch the Open Graph preview server-side (SSRF-guarded Edge Function), then refresh the card.
        void supabase().functions.invoke("link-preview", { body: { url: linkUrl } })
          .then(() => getThread(id)).then((t) => { if (t.post?.link_preview) emitPostPatched({ id, patch: { link_preview: t.post.link_preview } }); })
          .catch(() => undefined);
      }
      media.forEach((m) => URL.revokeObjectURL(m.url));
      setText(""); setTitle(""); setExtras([]); setScope("everyone"); setFlair(null); setMedia([]); setPoll(null); setBurst(false); setAsk(null); setMore(false); setAltOpen(null); setRestored(false); setFocused(variant !== "inline");
      if (dKey) { latest.current = { dKey, text: "", extras: [], title: "" }; clearDraft(dKey); }
      emitPostCreated({ id, parentId: replyTo?.id ?? null });
      toast(replyTo ? "Your reply was sent" : burst ? "Story shared for 24 hours" : chain.length ? "Your thread was sent" : "Your post was sent");
      onDone?.(id);
    } catch (e) {
      toast.error("Couldn't send", (e as AppError).message);
    } finally {
      setBusy(false); setSent(null);
    }
  };

  if (!user) {
    if (variant === "reply") return (
      <div className="flex items-center justify-between gap-3 border-b border-ab-line px-4 py-3">
        <p className="text-[15px] text-ab-muted">Join the conversation.</p>
        <Link href={authHref("signup", pathname)} className="h-9 shrink-0 rounded-full bg-ab-accent px-4 py-2 text-[14px] font-bold leading-5 text-ab-onaccent">Sign up</Link>
      </div>
    );
    return null;
  }

  const expanded = focused || extras.length > 0 || text.length > 0 || media.length > 0 || !!poll;
  // The design keeps the toolbar and Post visible on the inline composer even before it is focused
  // (only the audience pill waits for focus). Replies keep their compact collapsed state.
  // In the dialog a floating menu would be cut off by its edge, so the menu takes its own space there.
  const menuPos = variant === "modal" ? "relative" : "absolute left-0 top-full";
  const showTools = expanded;
  const calm = variant === "inline" && !expanded;      // the first thing on Home: one question and three plain choices
  // Editor (/create) and Beam (/beams/create) start a new post elsewhere, so they are offered only
  // for a plain new post.
  const studioLinks = !replyTo && !quote && !communityId;
  const leaveForStudio = () => { if (variant === "modal") compose.close(); };
  const AudIcon = audience === "followers" ? Users : Globe;
  const counterCls = remaining < 0 ? "text-[13px] font-bold text-ab-danger" : remaining < 100 ? "text-[13px] font-semibold text-ab-danger" : "text-[13px] text-ab-muted";

  const modal = variant === "modal";
  const pct = sent?.length ? Math.round((sent.reduce((a, b) => a + b, 0) / sent.length) * 100) : null;
  const sendLabel = busy ? (pct !== null && pct < 100 ? `${pct}%` : "Sending…") : replyTo ? "Reply" : schedule && !quote && !poll && !burst ? "Schedule" : extras.length ? "Post all" : "Post";
  const sendButton = <button onClick={submit} disabled={!canPost} className={`${modal ? "h-10 px-5" : "h-9 px-4"} min-w-[72px] whitespace-nowrap rounded-full bg-ab-accent text-[15px] font-bold tabular-nums text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-50`}>{sendLabel}</button>;
  const counter = text.length > MAX * 0.8 || remaining < 0 ? <span className={counterCls} aria-live="polite">{remaining}</span> : null;
  const tool = "flex h-14 min-w-[52px] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[12px] font-semibold leading-none text-ab-text2 transition-colors hover:bg-ab-text/[0.06] disabled:opacity-35 sm:flex-none sm:px-3";
  const row = "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-semibold text-ab-text transition-colors hover:bg-ab-text/[0.06]";

  // Who sees it. In the dialog it sits under your name, elsewhere under the text.
  const audienceRow = expanded && !replyTo ? (
            <div className="relative mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <button onClick={() => setAudOpen((v) => !v)} aria-haspopup="menu" aria-expanded={audOpen} className="-ml-2 flex items-center gap-1.5 rounded-full px-2 py-1 text-[14px] font-bold text-ab-ink transition-colors hover:bg-ab-accent/10">
                {community ? <Orbit className="h-4 w-4" strokeWidth={2} /> : <AudIcon className="h-4 w-4" strokeWidth={2} />}<span className="max-w-[180px] truncate">{community ? myCommunities?.find((c) => c.id === community)?.name ?? "Community" : AUDIENCES.find((a) => a.key === audience)?.label}</span><ChevronDown className="h-3.5 w-3.5" />
              </button>
              {audOpen ? (
                <>
                  <div className="fixed inset-0 z-[55]" onClick={() => setAudOpen(false)} />
                  <div role="menu" ref={showMenu} className={`${menuPos} z-[60] mt-1 max-h-[340px] w-72 overflow-y-auto rounded-xl border border-ab-line bg-ab-bg py-1 shadow-[0_0_15px_rgba(255,255,255,0.2),0_0_3px_1px_rgba(255,255,255,0.15)]`}>
                    <p className="px-4 pb-1 pt-2 text-[15px] font-bold text-ab-text">Who can see this?</p>
                    {AUDIENCES.map((a) => (
                      <button key={a.key} role="menuitemradio" aria-checked={!community && audience === a.key} onClick={() => { setAudience(a.key); setCommunity(null); setFlair(null); setAudOpen(false); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-ab-text/[0.04]">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><a.icon className="h-5 w-5" strokeWidth={2} /></span>
                        <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold text-ab-text">{a.label}</span><span className="block text-[13px] text-ab-muted">{a.sub}</span></span>
                        {!community && audience === a.key ? <Check className="h-5 w-5 text-ab-ink" strokeWidth={2.25} /> : null}
                      </button>
                    ))}
                    {!burst && myCommunities?.length ? (
                      <>
                        <p className="border-t border-ab-line px-4 pb-1 pt-3 text-[13px] font-bold text-ab-muted">Your communities</p>
                        {myCommunities.map((c) => (
                          <button key={c.id} role="menuitemradio" aria-checked={community === c.id} onClick={() => { setCommunity(c.id); setAudience("public"); setFlair(null); setAudOpen(false); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-ab-text/[0.04]">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ab-onaccent" style={{ background: c.accent || "var(--ab-accent)" }}><Orbit className="h-5 w-5" strokeWidth={2} /></span>
                            <span className="min-w-0 flex-1"><span dir="auto" className="block truncate text-[15px] font-bold text-ab-text">{c.name}</span></span>
                            {community === c.id ? <Check className="h-5 w-5 text-ab-ink" strokeWidth={2.25} /> : null}
                          </button>
                        ))}
                      </>
                    ) : null}
                  </div>
                </>
              ) : null}
              {community && room?.flair.length && !schedule ? (
                <select aria-label="Flair" value={flair ?? ""} onChange={(e) => setFlair(e.target.value || null)} className="h-8 max-w-[170px] rounded-full border border-ab-line2 bg-ab-bg px-2 text-[13px] font-semibold text-ab-text">
                  <option value="">Add flair</option>{room.flair.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
              ) : null}
              {community && room?.rules.length ? <button onClick={() => setRulesOpen((v) => !v)} aria-expanded={rulesOpen} className="text-[13px] font-semibold text-ab-muted underline underline-offset-2 hover:text-ab-text">Community rules</button> : null}
              {community && rulesOpen && room?.rules.length ? (
                <ol className="w-full list-decimal space-y-1 rounded-xl border border-ab-line py-2 pl-8 pr-3 text-[13px] leading-5 text-ab-text">{room.rules.map((r) => <li key={r.id}><b>{r.title}</b>{r.body ? <span className="block text-ab-muted">{r.body}</span> : null}</li>)}</ol>
              ) : null}
            </div>
          ) : null;

  return (
    <div className={variant === "inline" ? "ab-card relative !pb-2" : variant === "reply" ? "relative border-b border-ab-line px-4 pb-2 pt-3" : "relative flex min-h-full flex-col px-4 pb-3"}
      onDragOver={(e) => { if (dragFrom.current === null && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={(e) => { setOver(false); if (e.dataTransfer.files.length) { e.preventDefault(); void addFiles(e.dataTransfer.files); } }}>
      {over ? <div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-ab-accent bg-ab-bg/85 text-[18px] font-bold text-ab-text">Drop to add</div> : null}
      {modal ? (
        <div className="sticky top-0 z-[5] -mx-4 mb-2 flex h-[57px] shrink-0 items-center gap-2 border-b border-ab-line bg-ab-bg px-3">
          <button onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.1]"><X className="h-5 w-5" strokeWidth={2} /></button>
          <p aria-hidden className="min-w-0 flex-1 truncate text-[18px] font-extrabold text-ab-text">{replyTo ? "Comment" : burst ? "New story" : quote ? "Quote" : ask ? "Your answer" : "New post"}</p>
          {counter}{sendButton}
          {pct !== null ? <span role="progressbar" aria-label="Uploading" aria-valuenow={pct} className="absolute inset-x-0 bottom-0 h-[3px] bg-ab-line"><span className="block h-full bg-ab-accent transition-[width] duration-200" style={{ width: `${pct}%` }} /></span> : null}
        </div>
      ) : null}
      {replyTo && variant !== "reply" ? (
        <p className="mb-2 text-[15px] text-ab-muted">Replying to <Link href={`/profile/${replyTo.author?.handle}`} className="text-ab-ink">@{replyTo.author?.handle}</Link></p>
      ) : null}
      <div className={modal ? "" : "flex gap-3"}>
        {modal ? (
          <div className="mb-1 flex items-center gap-3">
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={profile} /></div>
            <div className="min-w-0 flex-1"><p dir="auto" className="truncate text-[16px] font-bold leading-5 text-ab-text">{profile?.display_name}</p>{audienceRow}</div>
          </div>
        ) : <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={profile} /></div>}
        <div className="min-w-0 flex-1">
          {ask ? (
            <div className="mb-1 flex items-start gap-2 rounded-2xl bg-ab-surf2 py-2.5 pl-4 pr-2">
              <p className="min-w-0 flex-1 text-[16px] font-bold leading-[22px] text-ab-text">{ask.q}</p>
              <button onClick={() => setAsk(null)} aria-label="Remove the question" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ab-muted hover:text-ab-text"><X className="h-4 w-4" /></button>
            </div>
          ) : null}
          {titled && expanded ? (
            <>
              <input dir="auto" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoFocus={autoFocus} aria-label="Title" aria-invalid={!headOk} placeholder="Title: what do you want to talk about?"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); taRef.current?.focus(); } }}
                className="w-full border-b border-ab-line bg-transparent pb-2 pt-1 text-[21px] font-extrabold leading-7 text-ab-text !outline-none placeholder:font-bold placeholder:text-ab-muted" />
              {!headOk ? <p className="pt-1 text-[13px] text-ab-muted">A title has at least 5 characters.</p> : null}
            </>
          ) : null}
          <label className="sr-only" htmlFor={`composer-${variant}`}>{placeholder}</label>
          <textarea dir="auto" id={`composer-${variant}`} ref={taRef} autoFocus={autoFocus && !communityId} value={text} onFocus={() => setFocused(true)}
            onChange={(e) => { setText(e.target.value); mention.sync(e.target.value); }}
            onClick={() => mention.sync()} onKeyUp={(e) => { if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) mention.sync(); }}
            onBlur={() => setTimeout(mention.close, 150)}
            onKeyDown={(e) => { if (mention.onKeyDown(e)) return; if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void submit(); }}
            onPaste={(e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); void addFiles(f); } }}
            {...mention.aria}
            placeholder={calm && profile?.display_name ? `What's on your mind, ${profile.display_name.split(" ")[0]}?` : titled && expanded ? "Tell us more (optional)" : placeholder} rows={variant === "modal" ? 4 : expanded ? 3 : 1} maxLength={MAX + 200}
            className={`w-full resize-none text-ab-text !outline-none placeholder:text-ab-muted ${calm ? "block h-11 cursor-pointer overflow-hidden whitespace-nowrap rounded-full bg-ab-surf2 px-5 py-2.5 text-[17px] leading-6 transition-colors hover:bg-ab-line" : "bg-transparent py-2 text-[20px] leading-7"}`} />
          {mention.list}
          {restored && (text || title || extras.length > 0) ? (
            <p className="flex items-center gap-2 text-[13px] text-ab-muted">Draft restored.
              <button onClick={() => { setText(""); setTitle(""); setExtras([]); setRestored(false); if (dKey) { latest.current = { dKey, text: "", extras: [], title: "" }; clearDraft(dKey); } taRef.current?.focus(); }} className="font-bold text-ab-ink underline underline-offset-2">Discard</button>
            </p>
          ) : null}

          {media.length > 0 ? (
            <div className={`mt-2 grid gap-1.5 ${media.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
              {media.map((m, i) => (
                <div key={m.url} draggable={media.length > 1} onDragStart={(e) => { dragFrom.current = i; e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => { dragFrom.current = null; }}
                  onDragOver={(e) => { if (dragFrom.current !== null) e.preventDefault(); }} onDrop={(e) => { if (dragFrom.current !== null) { e.preventDefault(); e.stopPropagation(); move(dragFrom.current, i); dragFrom.current = null; } }}
                  className={`relative overflow-hidden rounded-2xl bg-ab-surf2 ${media.length === 1 ? "" : media.length === 3 && i === 0 ? "col-span-2 aspect-[2/1]" : "aspect-square"} ${media.length > 1 ? "sm:cursor-grab" : ""}`}>
                  {m.kind === "video" ? <video src={m.url} className="mx-auto max-h-[420px] w-full bg-black object-contain" muted playsInline controls />
                    : <img src={m.url} alt={m.alt} draggable={false} className={media.length === 1 ? "mx-auto max-h-[420px] w-auto max-w-full" : "h-full w-full object-cover"} />}
                  {busy && sent && (sent[i] ?? 1) < 1 ? <span aria-hidden className="absolute inset-0 flex items-end bg-black/45"><span className="block h-1 bg-ab-accent transition-[width] duration-200" style={{ width: `${Math.round((sent[i] ?? 0) * 100)}%` }} /></span> : null}
                  {!busy ? <button onClick={() => { URL.revokeObjectURL(m.url); setMedia(media.filter((_, j) => j !== i)); setAltOpen(null); }} aria-label={`Remove ${m.kind === "video" ? "video" : "photo"} ${i + 1}`} className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur"><X className="h-4 w-4" /></button> : null}
                  {m.kind === "image" ? (
                    <button onClick={() => setAltOpen(altOpen === i ? null : i)} aria-expanded={altOpen === i} aria-controls={`alt-${variant}-${i}`}
                      aria-label={m.alt.trim() ? `Edit description of photo ${i + 1}` : `Add description to photo ${i + 1}`}
                      className="absolute bottom-2 left-2 flex h-8 items-center gap-1 rounded-full bg-black/70 px-3 text-[13px] font-bold text-white backdrop-blur">
                      {m.alt.trim() ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <Plus className="h-3.5 w-3.5" strokeWidth={3} />}ALT
                    </button>
                  ) : null}
                  {media.length > 1 && !busy ? (
                    <span className="absolute bottom-2 right-2 flex gap-1">
                      {i > 0 ? <button onClick={() => move(i, i - 1)} aria-label={`Move photo ${i + 1} earlier`} className="flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur"><ChevronLeft className="h-4 w-4" strokeWidth={2.5} /></button> : null}
                      {i < media.length - 1 ? <button onClick={() => move(i, i + 1)} aria-label={`Move photo ${i + 1} later`} className="flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur"><ChevronRight className="h-4 w-4" strokeWidth={2.5} /></button> : null}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
          {altOpen !== null && media[altOpen]?.kind === "image" ? (
            <div id={`alt-${variant}-${altOpen}`} className="mt-2 rounded-2xl border border-ab-line p-3">
              <label htmlFor={`alt-input-${variant}`} className="block text-[13px] font-bold text-ab-text">Description of photo {altOpen + 1} (alt text)</label>
              <textarea dir="auto" id={`alt-input-${variant}`} autoFocus rows={2} maxLength={ALT_MAX} value={media[altOpen].alt}
                onChange={(e) => setMedia(media.map((x, j) => (j === altOpen ? { ...x, alt: e.target.value } : x)))}
                placeholder="Describe this photo for people who can't see it"
                className="mt-1 w-full resize-none rounded-md border border-ab-line2 bg-transparent px-3 py-2 text-[15px] leading-5 text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none" />
              <div className="mt-1 flex items-center justify-between text-[13px] text-ab-muted">
                <span>Read aloud by screen readers and shown if the photo can&apos;t load.</span>
                <span className="flex shrink-0 items-center gap-3"><span aria-live="polite">{media[altOpen].alt.length}/{ALT_MAX}</span><button onClick={() => setAltOpen(null)} className="font-bold text-ab-ink">Done</button></span>
              </div>
            </div>
          ) : null}

          {extras.map((x, i) => (
            <div key={x.id} className="mt-2 border-l-2 border-ab-line2 pl-3">
              <div className="flex items-start gap-2">
                <textarea dir="auto" autoFocus={!x.text} value={x.text} rows={2} maxLength={MAX + 200} aria-label={`Post ${i + 2} of the thread`} placeholder="Add another post"
                  onChange={(e) => setExtras(extras.map((y) => (y.id === x.id ? { ...y, text: e.target.value } : y)))}
                  className="w-full resize-none bg-transparent py-1 text-[18px] leading-6 text-ab-text placeholder:text-ab-muted focus:outline-none" />
                <button onClick={() => setExtras(extras.filter((y) => y.id !== x.id))} aria-label={`Remove post ${i + 2}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08] hover:text-ab-text"><X className="h-4 w-4" /></button>
              </div>
              {x.text.length > MAX - 100 ? <p className={x.text.length > MAX ? "text-[13px] font-bold text-ab-danger" : "text-[13px] text-ab-muted"}>{MAX - x.text.length}</p> : null}
            </div>
          ))}

          {quote ? <div className="mt-2"><QuotedPost post={quote} /></div> : null}

          {poll ? (
            <div className="mt-2 rounded-2xl border border-ab-line p-3">
              <div className="space-y-2">
                {poll.map((o, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input value={o} onChange={(e) => setPoll(poll.map((x, j) => (j === i ? e.target.value : x)))} maxLength={80} placeholder={`Choice ${i + 1}${i > 1 ? " (optional)" : ""}`}
                      aria-label={`Poll choice ${i + 1}`} className="h-11 flex-1 rounded-md border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none" />
                    {i > 1 ? <button onClick={() => setPoll(poll.filter((_, j) => j !== i))} aria-label="Remove choice" className="flex h-8 w-8 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08] hover:text-ab-text"><X className="h-4 w-4" /></button> : null}
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ab-line pt-3">
                {poll.length < 4 ? <button onClick={() => setPoll([...poll, ""])} className="flex items-center gap-1.5 text-[14px] font-medium text-ab-ink hover:opacity-80"><Plus className="h-4 w-4" />Add choice</button> : <span />}
                <div className="flex items-center gap-1">
                  <span className="mr-1 text-[13px] text-ab-muted">Length</span>
                  {[1, 3, 7].map((d) => (
                    <button key={d} onClick={() => setPollDays(d)} aria-pressed={pollDays === d} className={`h-7 rounded-full px-2.5 text-[13px] font-semibold ${pollDays === d ? "bg-ab-accent text-ab-onaccent" : "text-ab-muted hover:text-ab-text"}`}>{d}d</button>
                  ))}
                </div>
                <button onClick={() => setPoll(null)} className="text-[14px] font-medium text-ab-danger hover:opacity-80">Remove poll</button>
              </div>
            </div>
          ) : null}

          {modal ? null : audienceRow}

          {emojiOpen ? (
            <div className="mt-2 grid grid-cols-9 gap-1 rounded-2xl border border-ab-line p-2">
              {EMOJI.map((e) => <button key={e} onClick={() => { setText((t) => t + e); taRef.current?.focus(); }} className="flex h-9 items-center justify-center rounded-md text-[20px] hover:bg-ab-text/[0.06]" aria-label={`Insert ${e}`}>{e}</button>)}
            </div>
          ) : null}

        </div>
      </div>
      {showTools ? (
        <div className={modal ? "sticky bottom-0 -mx-4 -mb-3 mt-auto bg-ab-bg px-4 pb-[max(10px,env(safe-area-inset-bottom))] pt-3" : "pt-2"}>
          <input ref={fileRef} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
          {more && !replyTo ? (
            <div className="mb-2 grid gap-x-2 rounded-2xl border border-ab-line p-1.5 sm:grid-cols-2">
              {!burst && !schedule && extras.length < THREAD_MAX - 1 ? <button onClick={() => { setFocused(true); setExtras([...extras, { id: newId(), text: "" }]); }} disabled={!text.trim() && !media.length} aria-label="Add another post" className={`${row} disabled:opacity-40`}><ListPlus className="h-5 w-5 text-ab-muted" strokeWidth={1.9} />Add another post below</button> : null}
              {!quote && !poll && !burst && !extras.length && scope === "everyone" && !flair ? <button onClick={() => setSchedOpen((v) => !v)} aria-label="Schedule" aria-expanded={schedOpen} className={row}><CalendarClock className="h-5 w-5 text-ab-muted" strokeWidth={1.9} /><span className="flex-1">Post later</span>{schedule ? <span className="text-[13px] text-ab-ink">{new Date(schedule).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span> : null}</button> : null}
              {!schedule ? <button onClick={() => setScopeOpen((v) => !v)} aria-expanded={scopeOpen} className={row}><MessageCircle className="h-5 w-5 text-ab-muted" strokeWidth={1.9} /><span className="min-w-0 flex-1 truncate">{REPLY_SCOPES.find((s) => s.key === scope)?.short}</span><ChevronDown className="h-4 w-4 text-ab-muted" /></button> : null}
              {scopeOpen && !schedule ? (
                <div role="group" aria-label="Who can reply?" className="sm:col-span-2">
                  {REPLY_SCOPES.map((s) => <button key={s.key} role="menuitemradio" aria-checked={scope === s.key} onClick={() => { setScope(s.key); setScopeOpen(false); }} className={`${row} pl-11`}><s.icon className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden /><span className="flex-1">{s.label}</span>{scope === s.key ? <Check className="h-4 w-4 text-ab-ink" /> : null}</button>)}
                </div>
              ) : null}
              {schedOpen ? (
                <div className="px-3 pb-3 sm:col-span-2">
                  <input type="datetime-local" aria-label="Publish at" value={schedule ?? ""} min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + 120000).toISOString().slice(0, 16)} onChange={(e) => setSchedule(e.target.value || null)} className="h-11 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text" />
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <button type="button" onClick={() => { const d = nextMoon("full"); d.setHours(20, 0, 0, 0); setSchedule(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)); }} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ab-line2 px-3 text-[13px] font-bold text-ab-text"><Moon className="h-3.5 w-3.5" />Next full moon, 8 pm</button>
                    {schedule ? <button type="button" onClick={() => { setSchedule(null); setSchedOpen(false); }} className="text-[13px] font-semibold text-ab-muted">Post now instead</button> : null}
                  </div>
                </div>
              ) : null}
              {studioLinks ? (
                <>
                  <Link href="/create" onClick={leaveForStudio} aria-label="Edit photos and video" className={row}><WandSparkles className="h-5 w-5 text-ab-muted" strokeWidth={1.9} />Crop, filters and text</Link>
                  <Link href="/beams/create" onClick={leaveForStudio} aria-label="Make a reel" className={row}><Clapperboard className="h-5 w-5 text-ab-muted" strokeWidth={1.9} />Make a reel</Link>
                </>
              ) : null}
              <label className={`${row} relative cursor-pointer`}><Tag className="h-5 w-5 text-ab-muted" strokeWidth={1.9} /><span className="flex-1">Category</span>
                <select aria-label="Category" value={freq} onChange={(e) => setFreq(e.target.value as FrequencyTag)} className="h-9 max-w-[150px] cursor-pointer bg-ab-bg text-right text-[14px] font-semibold text-ab-muted focus:outline-none">{FREQUENCIES.map((f) => <option key={f.key} value={f.key}>{f.key === "StarMessage" ? "None" : f.label}</option>)}</select>
              </label>
            </div>
          ) : null}
          <div className="flex items-center gap-3 border-t border-ab-line pt-1.5">
            <div className="-mx-1 flex min-w-0 flex-1 items-center">
              <button onClick={() => fileRef.current?.click()} disabled={!!poll} aria-label="Add photo or video" title="Photo or video" className={tool}><ImageIcon className="h-[22px] w-[22px]" style={{ color: "#19c37d" }} strokeWidth={2} />Photo</button>
              {!replyTo && !quote && !community && !extras.length && !ask ? <button onClick={() => setBurst((v) => !v)} aria-pressed={burst} title="A story disappears after 24 hours" className={`${tool} ${burst ? "bg-ab-accent/15 !text-ab-text" : ""}`}><CircleDashed className="h-[22px] w-[22px]" style={{ color: "#ff4a97" }} strokeWidth={2} />Story</button> : null}
              {!replyTo ? <button onClick={() => { setPoll(poll ? null : ["", ""]); setSchedule(null); }} disabled={media.length > 0} aria-label="Add poll" aria-pressed={!!poll} className={tool}><ListTodo className="h-[22px] w-[22px]" style={{ color: "#ff8a3d" }} strokeWidth={2} />Poll</button> : null}
              <button onClick={() => setEmojiOpen((v) => !v)} aria-label="Emoji" aria-pressed={emojiOpen} className={tool}><Smile className="h-[22px] w-[22px]" style={{ color: "#f5b82e" }} strokeWidth={2} />Emoji</button>
              {!replyTo ? <button onClick={() => setMore((v) => !v)} aria-label="More options" aria-expanded={more} className={`${tool} ${more ? "bg-ab-text/[0.06]" : ""}`}><Ellipsis className="h-[22px] w-[22px]" strokeWidth={2} />More</button> : null}
            </div>
            {modal ? null : <div className="flex items-center gap-3">{counter}{sendButton}</div>}
          </div>
        </div>
      ) : null}
      {calm ? (
        <div className="mt-3 flex border-t border-ab-line pt-1.5">
          {([[ImageIcon, "Photo", "#19c37d", "Add a photo or video", { pickMedia: true }], [ListTodo, "Poll", "#ff8a3d", "Ask with a poll", { poll: true }], [CircleDashed, "Story", "#ff4a97", "Share for 24 hours", { burst: true, pickMedia: true }]] as const).map(([I, label, color, title, opts]) => (
            <button key={label} onClick={() => compose.open(opts)} aria-label={title} title={title} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-[15px] font-semibold text-ab-text2 transition-colors hover:bg-ab-text/[0.06]"><I aria-hidden className="h-[22px] w-[22px]" style={{ color }} strokeWidth={2.1} />{label}</button>
          ))}
        </div>
      ) : null}
      {media.some((m) => m.kind === "video") || media.length > 0 ? null : linkUrl && expanded ? (
        <p className="mt-1 pl-[52px] text-[13px] text-ab-muted">A preview of {isVideoUrl(linkUrl) ? "this video" : new URL(linkUrl).hostname} will be attached.</p>
      ) : null}
    </div>
  );
}
