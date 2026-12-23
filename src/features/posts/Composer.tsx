"use client";
import { uuid } from "@/lib/uuid";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Image as ImageIcon, ListTodo, Smile, X, Plus, Globe, Users, ChevronDown, Check, Sparkles, Timer, WandSparkles, Clapperboard, CalendarClock, Moon } from "lucide-react";
import { nextMoon } from "@/features/sky/sky";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { useAuth } from "@/features/auth/AuthProvider";
import { getThread, isVideoUrl, uploadMedia } from "@/lib/api";
import { supabase } from "@/lib/supabase/client";
import { toast } from "@/components/ui/toast";
import { compose } from "@/components/shell/compose-store";
import { firstUrl } from "@/lib/text";
import { toAppError, type AppError } from "@/lib/errors";
import type { FrequencyTag, Post, Visibility } from "@/lib/types";
import { emitPostCreated, emitPostPatched } from "./events";
import { QuotedPost } from "./QuotedPost";
import { createPost } from "./api";
import { clearDraft, draftKey, loadDraft, onDraftCleared, saveDraft } from "./drafts";
import { useMentionSuggest } from "./useMentionSuggest";

const MAX = 2200;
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
  { key: "followers", label: "Followers only", sub: "Only beings who follow you", icon: Users },
];

type Media = { file: File; url: string; kind: "image" | "video"; alt: string; uploaded?: string };
const ALT_MAX = 1000;
const VIDEO_MAX_MB = 50, IMAGE_MAX_MB = 10;      // same limits as the post-media bucket
const newId = () => uuid();

export function Composer({ variant, replyTo, quote, communityId, startPoll, startMedia, startBurst, initialText = "", initialMedia, onDone, autoFocus }: {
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
  onDone?: (id: string) => void;
  autoFocus?: boolean;
}) {
  const { user, profile } = useAuth();
  const [text, setText] = useState(initialText);
  const [focused, setFocused] = useState(variant !== "inline");
  const [media, setMedia] = useState<Media[]>(() => (initialMedia ?? []).slice(0, 4).map((u) => ({ file: new File([], "image.jpg", { type: "image/jpeg" }), url: u, kind: "image" as const, alt: "", uploaded: u })));
  const [poll, setPoll] = useState<string[] | null>(startPoll ? ["", ""] : null);
  const [pollDays, setPollDays] = useState(1);
  const [audience, setAudience] = useState<Visibility>(() => (profile?.privacy?.default_post_audience === "followers" ? "followers" : "public"));
  const [audOpen, setAudOpen] = useState(false);
  const [freq, setFreq] = useState<FrequencyTag>("StarMessage");
  const [freqOpen, setFreqOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [burst, setBurst] = useState(!!startBurst);
  // Scheduling (top-level posts only): a local date-time, or null to post now.
  const [schedule, setSchedule] = useState<string | null>(null);
  const [schedOpen, setSchedOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  // One id per composed post: a retry after a dropped connection can never publish it twice (QA-07).
  const postId = useRef(newId());
  const [altOpen, setAltOpen] = useState<number | null>(null);
  const [restored, setRestored] = useState(false);
  const dKey = user ? draftKey(user.id, { replyTo: replyTo?.id, quote: quote?.id, communityId }) : null;
  const mention = useMentionSuggest({ taRef, text, setText, listId: `mention-${variant}`, excludeId: user?.id });

  // Drafts: text survives closing the composer, navigation and reloads (this browser, this being).
  useEffect(() => {
    if (!dKey || initialText) return;
    const d = loadDraft(dKey);
    if (d) { setText(d); setRestored(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dKey]);
  useEffect(() => {
    if (!dKey) return;
    const t = setTimeout(() => saveDraft(dKey, text), 400);
    return () => clearTimeout(t);
  }, [dKey, text]);
  // Flush on unmount/tab close so the last keystrokes are not lost to the debounce.
  const latest = useRef({ dKey, text });
  latest.current = { dKey, text };
  useEffect(() => {
    const flush = () => { const l = latest.current; if (l.dKey) saveDraft(l.dKey, l.text); };
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, []);
  // Another composer for the same context (inline + modal) published or discarded this draft.
  useEffect(() => onDraftCleared((k) => { if (k === latest.current.dKey && latest.current.text) { latest.current = { dKey: k, text: "" }; setText(""); setRestored(false); } }), []);

  useEffect(() => { if (startMedia) setTimeout(() => fileRef.current?.click(), 80); }, [startMedia]);
  const mediaRef = useRef<Media[]>([]);
  mediaRef.current = media;
  useEffect(() => () => mediaRef.current.forEach((m) => URL.revokeObjectURL(m.url)), []);

  const remaining = MAX - text.length;
  const pollValid = !poll || (poll.filter((o) => o.trim()).length >= 2 && poll.every((o) => o.trim().length <= 80));
  const canPost = !!user && !busy && remaining >= 0 && pollValid && (text.trim().length > 0 || media.length > 0 || !!quote);
  const placeholder = replyTo ? "Post your reply" : user ? (variant === "inline" ? "Share something you learned today" : "What's happening?") : "Share something with the community…";
  const linkUrl = useMemo(() => firstUrl(text), [text]);

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files);
    const next = [...media];
    for (const f of list) {
      const kind = f.type.startsWith("video/") ? "video" : f.type.startsWith("image/") ? "image" : null;
      if (!kind) { toast.error("Unsupported file", "Use a photo (JPG, PNG, WebP, GIF) or a video (MP4, WebM)."); continue; }
      if (kind === "video" && (next.length > 0)) { toast.error("One video per transmission", "Remove other media to attach a video."); continue; }
      if (next.some((m) => m.kind === "video")) { toast.error("One video per transmission"); continue; }
      if (next.length >= 4) { toast.error("Up to 4 photos"); break; }
      if (kind === "video" && !["video/mp4", "video/webm", "video/quicktime"].includes(f.type)) { toast.error("Unsupported video", "Use MP4, WebM or MOV."); continue; }
      if (kind === "image" && !["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"].includes(f.type)) { toast.error("Unsupported photo", "Use JPG, PNG, WebP or GIF."); continue; }
      if (f.size > (kind === "video" ? VIDEO_MAX_MB : IMAGE_MAX_MB) * 1024 * 1024) { toast.error("File too large", kind === "video" ? `Videos up to ${VIDEO_MAX_MB} MB.` : `Photos up to ${IMAGE_MAX_MB} MB.`); continue; }
      next.push({ file: f, url: URL.createObjectURL(f), kind, alt: "" });
    }
    setMedia(next);
    setPoll(null);
  };

  const submit = async () => {
    if (!user || !canPost) return;
    setBusy(true);
    try {
      // Uploads are remembered per attachment, so a retry after a failed publish does not upload them again.
      const urls: string[] = [];
      for (const m of media) { m.uploaded ??= await uploadMedia(user.id, m.file); urls.push(m.uploaded); }
      const alts = media.map((m) => (m.kind === "image" ? m.alt.trim() : ""));
      if (schedule && !replyTo && !quote && !poll && !burst) {
        const at = new Date(schedule);
        const { error } = await supabase().rpc("schedule_transmission", { _content: text.trim(), _media_urls: urls, _media_alt: alts.some(Boolean) ? alts : [], _frequency_tag: freq, _visibility: audience, _community_id: communityId ?? null, _publish_at: at.toISOString() });
        if (error) throw toAppError(error);
        media.forEach((m) => URL.revokeObjectURL(m.url));
        setText(""); setMedia([]); setSchedule(null); setAltOpen(null); setRestored(false); setFocused(variant !== "inline");
        if (dKey) { latest.current = { dKey, text: "" }; clearDraft(dKey); }
        toast("Scheduled", `It goes out ${at.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}. See it under Scheduled.`);
        onDone?.("");
        return;
      }
      const { id } = await createPost({
        id: postId.current,
        content: text.trim(),
        frequency_tag: freq,
        visibility: replyTo ? undefined : audience,
        parent_id: replyTo?.id ?? null,
        quote_of: quote?.id ?? null,
        community_id: communityId ?? null,
        media_urls: urls,
        media_alt: alts.some(Boolean) ? alts : [],
        link_url: urls.length === 0 ? linkUrl : null,
        is_burst: burst && !replyTo,
        // The poll is created in the same transaction as the post: both exist or neither does.
        poll: poll && !replyTo ? { options: poll.map((o) => o.trim()).filter(Boolean), closes_at: new Date(Date.now() + pollDays * 86400_000).toISOString() } : null,
      });
      postId.current = newId();
      if (urls.length === 0 && linkUrl) {
        // Fetch the Open Graph preview server-side (SSRF-guarded Edge Function), then refresh the card.
        void supabase().functions.invoke("link-preview", { body: { url: linkUrl } })
          .then(() => getThread(id)).then((t) => { if (t.post?.link_preview) emitPostPatched({ id, patch: { link_preview: t.post.link_preview } }); })
          .catch(() => undefined);
      }
      media.forEach((m) => URL.revokeObjectURL(m.url));
      setText(""); setMedia([]); setPoll(null); setBurst(false); setAltOpen(null); setRestored(false); setFocused(variant !== "inline");
      if (dKey) { latest.current = { dKey, text: "" }; clearDraft(dKey); }
      emitPostCreated({ id, parentId: replyTo?.id ?? null });
      toast(replyTo ? "Your reply was sent" : burst ? "Burst shared for 24 hours" : "Your transmission was sent");
      onDone?.(id);
    } catch (e) {
      toast.error("Couldn't send", (e as AppError).message);
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    if (variant === "reply") return (
      <div className="flex items-center justify-between gap-3 border-b border-ab-line px-4 py-3">
        <p className="text-[15px] text-ab-muted">Sign in to join the conversation.</p>
        <Link href="/auth" className="h-9 rounded-full bg-ab-accent px-4 py-2 text-[14px] font-bold leading-5 text-ab-onaccent">Sign in</Link>
      </div>
    );
    return null;
  }

  const expanded = focused || text.length > 0 || media.length > 0 || !!poll;
  // The design keeps the toolbar and Post visible on the inline composer even before it is focused
  // (only the audience pill waits for focus). Replies keep their compact collapsed state.
  const showTools = expanded || variant === "inline";
  // Editor (/create) and Beam (/beams/create) start a new post elsewhere, so they are offered only
  // for a plain new transmission.
  const studioLinks = !replyTo && !quote && !communityId;
  const leaveForStudio = () => { if (variant === "modal") compose.close(); };
  const AudIcon = audience === "followers" ? Users : Globe;
  const counterCls = remaining < 0 ? "text-[13px] font-bold text-ab-danger" : remaining < 100 ? "text-[13px] font-semibold text-ab-danger" : "text-[13px] text-ab-muted";

  return (
    <div className={variant === "inline" ? "hidden border-b border-ab-line px-4 pb-2 pt-3 md:block" : variant === "reply" ? "border-b border-ab-line px-4 pb-2 pt-3" : "px-4 pb-3"}>
      {replyTo && variant !== "reply" ? (
        <p className="mb-2 pl-[52px] text-[15px] text-ab-muted">Replying to <Link href={`/profile/${replyTo.author?.handle}`} className="text-ab-ink">@{replyTo.author?.handle}</Link></p>
      ) : null}
      <div className="flex gap-3">
        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={profile} /></div>
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor={`composer-${variant}`}>{placeholder}</label>
          <textarea dir="auto" id={`composer-${variant}`} ref={taRef} autoFocus={autoFocus} value={text} onFocus={() => setFocused(true)}
            onChange={(e) => { setText(e.target.value); mention.sync(e.target.value); }}
            onClick={() => mention.sync()} onKeyUp={(e) => { if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) mention.sync(); }}
            onBlur={() => setTimeout(mention.close, 150)}
            onKeyDown={(e) => { if (mention.onKeyDown(e)) return; if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void submit(); }}
            {...mention.aria}
            placeholder={placeholder} rows={variant === "modal" ? 4 : expanded ? 3 : 1} maxLength={MAX + 200}
            className="w-full resize-none bg-transparent py-2 text-[20px] leading-7 text-ab-text placeholder:text-ab-muted focus:outline-none" />
          {mention.list}
          {restored && text ? (
            <p className="flex items-center gap-2 text-[13px] text-ab-muted">Draft restored.
              <button onClick={() => { setText(""); setRestored(false); if (dKey) { latest.current = { dKey, text: "" }; clearDraft(dKey); } taRef.current?.focus(); }} className="font-bold text-ab-ink underline underline-offset-2">Discard</button>
            </p>
          ) : null}

          {media.length > 0 ? (
            <div className={`mt-2 grid gap-2 ${media.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
              {media.map((m, i) => (
                <div key={m.url} className={`relative overflow-hidden rounded-2xl border border-ab-line bg-black ${media.length === 1 ? "h-72" : "h-40"}`}>
                  {m.kind === "video" ? <video src={m.url} className="h-full w-full object-cover" muted playsInline controls /> : <img src={m.url} alt={m.alt} className="h-full w-full object-cover" />}
                  <button onClick={() => { URL.revokeObjectURL(m.url); setMedia(media.filter((_, j) => j !== i)); setAltOpen(null); }} aria-label={`Remove ${m.kind === "video" ? "video" : "photo"} ${i + 1}`} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur"><X className="h-4 w-4" /></button>
                  {m.kind === "image" ? (
                    <button onClick={() => setAltOpen(altOpen === i ? null : i)} aria-expanded={altOpen === i} aria-controls={`alt-${variant}-${i}`}
                      aria-label={m.alt.trim() ? `Edit description of photo ${i + 1}` : `Add description to photo ${i + 1}`}
                      className="absolute bottom-2 left-2 flex h-8 items-center gap-1 rounded-full bg-black/70 px-3 text-[13px] font-bold text-white backdrop-blur">
                      {m.alt.trim() ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <Plus className="h-3.5 w-3.5" strokeWidth={3} />}ALT
                    </button>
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
                placeholder="Describe this photo for beings who can't see it"
                className="mt-1 w-full resize-none rounded-md border border-ab-line2 bg-transparent px-3 py-2 text-[15px] leading-5 text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none" />
              <div className="mt-1 flex items-center justify-between text-[13px] text-ab-muted">
                <span>Read aloud by screen readers and shown if the photo can&apos;t load.</span>
                <span className="flex shrink-0 items-center gap-3"><span aria-live="polite">{media[altOpen].alt.length}/{ALT_MAX}</span><button onClick={() => setAltOpen(null)} className="font-bold text-ab-ink">Done</button></span>
              </div>
            </div>
          ) : null}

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

          {/* Audience (design M:981-999): after the text and attachments, once the composer is in use. */}
          {expanded && !replyTo ? (
            <div className="relative mt-1 border-b border-ab-line pb-3">
              <button onClick={() => setAudOpen((v) => !v)} aria-haspopup="menu" aria-expanded={audOpen} className="-ml-2 flex items-center gap-1.5 rounded-full px-2 py-1 text-[14px] font-bold text-ab-ink transition-colors hover:bg-ab-accent/10">
                <AudIcon className="h-4 w-4" strokeWidth={2} />{AUDIENCES.find((a) => a.key === audience)?.label}<ChevronDown className="h-3.5 w-3.5" />
              </button>
              {audOpen ? (
                <>
                  <div className="fixed inset-0 z-[55]" onClick={() => setAudOpen(false)} />
                  <div role="menu" className="absolute left-0 top-full z-[60] mt-1 w-72 overflow-hidden rounded-xl border border-ab-line bg-ab-bg py-1 shadow-[0_0_15px_rgba(255,255,255,0.2),0_0_3px_1px_rgba(255,255,255,0.15)]">
                    <p className="px-4 pb-1 pt-2 text-[15px] font-bold text-ab-text">Who can see this?</p>
                    {AUDIENCES.map((a) => (
                      <button key={a.key} role="menuitemradio" aria-checked={audience === a.key} onClick={() => { setAudience(a.key); setAudOpen(false); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-ab-text/[0.04]">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><a.icon className="h-5 w-5" strokeWidth={2} /></span>
                        <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold text-ab-text">{a.label}</span><span className="block text-[13px] text-ab-muted">{a.sub}</span></span>
                        {audience === a.key ? <Check className="h-5 w-5 text-ab-ink" strokeWidth={2.25} /> : null}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          ) : null}

          {emojiOpen ? (
            <div className="mt-2 grid grid-cols-9 gap-1 rounded-2xl border border-ab-line p-2">
              {EMOJI.map((e) => <button key={e} onClick={() => { setText((t) => t + e); taRef.current?.focus(); }} className="flex h-9 items-center justify-center rounded-md text-[20px] hover:bg-ab-text/[0.06]" aria-label={`Insert ${e}`}>{e}</button>)}
            </div>
          ) : null}

          {showTools ? (
            <div className={`flex items-center justify-between gap-2 ${(expanded && !replyTo) || variant === "inline" ? "pt-2" : "mt-1 border-t border-ab-line pt-3"}`}>
              <div className="-ml-2 flex min-w-0 flex-wrap items-center text-ab-ink">
                <input ref={fileRef} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
                <button onClick={() => fileRef.current?.click()} disabled={!!poll} aria-label="Add photo or video" title="Media" className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-ab-accent/10 disabled:opacity-40"><ImageIcon className="h-5 w-5" strokeWidth={1.75} /></button>
                {studioLinks ? (
                  <>
                    <Link href="/create" onClick={leaveForStudio} aria-label="Edit photos and video" title="Edit: crop, filters, multiple photos" className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-ab-accent/10"><WandSparkles className="h-5 w-5" strokeWidth={1.75} /></Link>
                    <Link href="/beams/create" onClick={leaveForStudio} aria-label="Make a beam" title="Make a beam" className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-ab-accent/10"><Clapperboard className="h-5 w-5" strokeWidth={1.75} /></Link>
                  </>
                ) : null}
                {!replyTo ? <button onClick={() => setPoll(poll ? null : ["", ""])} disabled={media.length > 0} aria-label="Add poll" aria-pressed={!!poll} className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-ab-accent/10 disabled:opacity-40"><ListTodo className="h-5 w-5" strokeWidth={1.75} /></button> : null}
                <button onClick={() => setEmojiOpen((v) => !v)} aria-label="Emoji" aria-pressed={emojiOpen} className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-ab-accent/10"><Smile className="h-5 w-5" strokeWidth={1.75} /></button>
                {!replyTo ? (
                  <div className="relative">
                    <button onClick={() => setFreqOpen((v) => !v)} aria-label="Frequency category" aria-haspopup="menu" className="flex h-9 items-center gap-1 rounded-full px-2 text-[13px] font-bold transition-colors hover:bg-ab-accent/10"><Sparkles className="h-4 w-4" strokeWidth={1.75} />{FREQUENCIES.find((f) => f.key === freq)?.label}</button>
                    {freqOpen ? (
                      <>
                        <div className="fixed inset-0 z-[55]" onClick={() => setFreqOpen(false)} />
                        <div role="menu" className="absolute left-0 top-10 z-[60] w-56 overflow-hidden rounded-xl border border-ab-line bg-ab-bg py-1 shadow-[0_0_15px_rgba(255,255,255,0.2),0_0_3px_1px_rgba(255,255,255,0.15)]">
                          {FREQUENCIES.map((f) => (
                            <button key={f.key} role="menuitemradio" aria-checked={freq === f.key} onClick={() => { setFreq(f.key); setFreqOpen(false); }} className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]">{f.label}{freq === f.key ? <Check className="h-4 w-4 text-ab-ink" /> : null}</button>
                          ))}
                        </div>
                      </>
                    ) : null}
                  </div>
                ) : null}
                {!replyTo && !quote && !poll && !burst ? (
                  <div className="relative">
                    <button onClick={() => setSchedOpen((v) => !v)} aria-label="Schedule" aria-pressed={!!schedule} title="Schedule for later" className={`flex h-9 items-center gap-1 rounded-full px-2 text-[13px] font-bold transition-colors hover:bg-ab-accent/10 ${schedule ? "bg-ab-accent/15" : ""}`}><CalendarClock className="h-4 w-4" strokeWidth={1.75} />{schedule ? new Date(schedule).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : null}</button>
                    {schedOpen ? (
                      <>
                        <div className="fixed inset-0 z-[55]" onClick={() => setSchedOpen(false)} />
                        <div className="absolute left-0 top-10 z-[60] w-72 rounded-xl border border-ab-line bg-ab-bg p-3 shadow-[0_0_15px_rgba(255,255,255,0.2)]">
                          <p className="text-[14px] font-bold text-ab-text">Schedule this transmission</p>
                          <input type="datetime-local" aria-label="Publish at" value={schedule ?? ""} min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + 120000).toISOString().slice(0, 16)} onChange={(e) => setSchedule(e.target.value || null)} className="mt-2 h-10 w-full rounded-lg border border-ab-line2 bg-transparent px-2 text-[14px] text-ab-text" />
                          <button type="button" onClick={() => { const d = nextMoon("full"); d.setHours(20, 0, 0, 0); setSchedule(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)); }} className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-full border border-ab-line2 px-3 text-[12px] font-bold text-ab-text"><Moon className="h-3.5 w-3.5" />Next full moon, 8 pm</button>
                          <div className="mt-3 flex justify-between">
                            <button type="button" onClick={() => { setSchedule(null); setSchedOpen(false); }} className="text-[13px] font-semibold text-ab-muted">Post now instead</button>
                            <button type="button" onClick={() => setSchedOpen(false)} className="h-8 rounded-full bg-ab-text px-3 text-[13px] font-bold text-ab-bg">Done</button>
                          </div>
                        </div>
                      </>
                    ) : null}
                  </div>
                ) : null}
                {!replyTo && !quote ? <button onClick={() => setBurst((v) => !v)} aria-pressed={burst} title="Burst: disappears after 24 hours" className={`flex h-9 items-center gap-1 rounded-full px-2 text-[13px] font-bold transition-colors hover:bg-ab-accent/10 ${burst ? "bg-ab-accent/15" : ""}`}><Timer className="h-4 w-4" strokeWidth={1.75} />Burst</button> : null}
              </div>
              <div className="flex items-center gap-3">
                {text.length > 0 ? <span className={counterCls} aria-live="polite">{remaining}</span> : null}
                <button onClick={submit} disabled={!canPost} className="h-9 rounded-full bg-ab-accent px-4 text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-50">
                  {busy ? "Sending…" : replyTo ? "Reply" : schedule && !quote && !poll && !burst ? "Schedule" : "Post"}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
      {media.some((m) => m.kind === "video") || media.length > 0 ? null : linkUrl && expanded ? (
        <p className="mt-1 pl-[52px] text-[13px] text-ab-muted">A preview of {isVideoUrl(linkUrl) ? "this video" : new URL(linkUrl).hostname} will be attached.</p>
      ) : null}
    </div>
  );
}
