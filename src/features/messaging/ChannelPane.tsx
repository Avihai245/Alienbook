"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Bell, BellOff, Flag, Globe, ImagePlus, Link2, LogOut, MoreVertical, Send, Trash2, X, type LucideIcon } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { ReportDialog } from "@/features/safety/ReportDialog";
import { uploadMedia } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import { segments } from "@/lib/text";
import { subscribeUserTopic } from "@/lib/userTopic";
import { channelPosts, channelSeen, closeChannel, deleteChannelPost, followChannel, getChannel, muteChannel, postToChannel } from "./api";
import { ChannelAvatar, OfficialMark, channelLink, welcomeText } from "./ChannelBits";
import { clockTime, dayLabel } from "./format";
import { Lightbox } from "./Lightbox";
import { shareLink } from "./share";
import type { Channel, ChannelPost } from "./types";
import type { NewView } from "./NewChatDialog";

const PAGE = 50;

function Words({ text }: { text: string }) {
  return (
    <span dir="auto" className="block whitespace-pre-wrap break-words">
      {segments(text).map((s, i) => s.kind === "text" ? <span key={i}>{s.text}</span>
        : <a key={i} href={s.kind === "mention" ? `/profile/${s.handle}` : s.kind === "hashtag" ? `/explore?q=${encodeURIComponent("#" + s.tag)}` : s.href} {...(s.kind === "url" ? { target: "_blank", rel: "noopener noreferrer nofollow ugc" } : {})} className="text-ab-ink hover:underline">{s.text}</a>)}
    </span>
  );
}

export function ChannelPane({ slug, uid, onBack, onChanged, onSeen, onNew }: {
  slug: string; uid: string; onBack: () => void; onChanged: () => void; onSeen: (id: string) => void; onNew: (v: NewView) => void;
}) {
  const { profile } = useAuth();
  const [c, setC] = useState<Channel | null | undefined>(undefined);
  const [posts, setPosts] = useState<ChannelPost[]>([]); // oldest first
  const [more, setMore] = useState(false);
  const [older, setOlder] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState(false);
  const [closing, setClosing] = useState(false);
  const [removing, setRemoving] = useState<ChannelPost | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const seen = useRef(onSeen);
  seen.current = onSeen;

  const load = useCallback(async () => {
    try {
      const ch = await getChannel(slug);
      if (!ch) { setC(null); return; }
      const list = await channelPosts(ch.id);
      setErr(null); setC(ch); setPosts((cur) => { const ids = new Set(list.map((p) => p.id)), from = list.at(-1)?.created_at; return [...(from && list.length === PAGE ? cur.filter((p) => !ids.has(p.id) && p.created_at < from) : []), ...list.slice().reverse()]; });
      setMore((m) => (list.length < PAGE ? false : m || true));
      if (ch.following && document.visibilityState === "visible") { await channelSeen(ch.id).catch(() => undefined); seen.current(ch.id); }
    } catch (e) { setErr((e as AppError).message); }
  }, [slug]);
  useEffect(() => {
    setC(undefined); setPosts([]); stick.current = true;
    void load();
    return subscribeUserTopic(uid, { onRefresh: () => void load(), onSubscribed: () => void load() });
  }, [load, uid]);
  useLayoutEffect(() => { const el = scroller.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }, [posts.length, c]);
  useEffect(() => {
    if (!menu) return;
    const k = (e: Event) => { if (!(e.target as HTMLElement).closest?.("[data-channel-menu]")) setMenu(false); };
    document.addEventListener("mousedown", k);
    return () => document.removeEventListener("mousedown", k);
  }, [menu]);

  const loadOlder = async () => {
    if (!c || !posts[0]) return;
    setOlder(true);
    const el = scroller.current, from = el ? el.scrollHeight - el.scrollTop : 0;
    stick.current = false;
    try {
      const list = await channelPosts(c.id, posts[0].created_at);
      setPosts((cur) => [...list.slice().reverse(), ...cur]); setMore(list.length === PAGE);
      requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - from; });
    } catch (e) { toast.error("Couldn't load earlier posts", (e as AppError).message); }
    finally { setOlder(false); }
  };
  const act = (fn: () => Promise<unknown>, done?: string) => async () => {
    setMenu(false);
    try { await fn(); if (done) toast(done); await load(); onChanged(); } catch (e) { toast.error("That didn't work", (e as AppError).message); }
  };

  const back = <button type="button" onClick={onBack} aria-label="Back to chats" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08] md:hidden"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></button>;
  if (err && !c) return <><div className="flex h-[53px] items-center border-b border-ab-line px-3">{back}</div><EmptyState tone="error" title="Couldn't open the channel" body={err} action="Try again" onAction={() => void load()} /></>;
  if (c === null) return <EmptyState title="Channel not found" body="It may have been closed, or the link is wrong." action="Back to chats" href="/messages" />;
  if (!c) return <div className="flex flex-1 items-center justify-center"><Spinner size={7} /></div>;

  const mine = c.owner?.id === uid;
  const hello: (ChannelPost & { welcome?: boolean })[] = c.welcome && c.joined_at && !more ? [{ id: "welcome", body: welcomeText(c, profile?.display_name), image_url: null, created_at: c.joined_at, welcome: true }] : [];
  const rows = [...posts, ...hello].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)) as (ChannelPost & { welcome?: boolean })[];
  const Item = ({ icon: Icon, label, onClick, danger }: { icon: LucideIcon; label: string; onClick: () => void; danger?: boolean }) => (
    <button type="button" role="menuitem" onClick={onClick} className={`flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-semibold hover:bg-ab-text/[0.06] ${danger ? "text-ab-danger" : "text-ab-text"}`}><Icon className="h-4 w-4" strokeWidth={2} />{label}</button>
  );

  return (
    <>
      <div className="flex h-[64px] shrink-0 items-center gap-2.5 border-b border-ab-line px-3">
        {back}
        <span className="h-11 w-11 shrink-0"><ChannelAvatar c={c} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[17px] font-bold text-ab-text">{c.name}{c.official ? <OfficialMark /> : null}</h2>
          <p className="flex items-center gap-1 truncate text-[12px] text-ab-muted"><Globe className="h-3 w-3 shrink-0" strokeWidth={2} />Public channel · {c.followers.toLocaleString("en-US")} {c.followers === 1 ? "follower" : "followers"}</p>
        </div>
        {!c.following ? <button type="button" onClick={act(() => followChannel(c.id, true), `You follow ${c.name}`)} className="h-9 rounded-full bg-ab-accent px-4 text-[14px] font-bold text-ab-onaccent">Follow</button> : null}
        <div className="relative" data-channel-menu>
          <button type="button" onClick={() => setMenu((v) => !v)} aria-label="Channel options" aria-haspopup="menu" aria-expanded={menu} className="flex h-9 w-9 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><MoreVertical className="h-5 w-5" strokeWidth={2} /></button>
          {menu ? (
            <div role="menu" className="absolute right-0 top-11 z-30 w-60 overflow-hidden rounded-2xl border border-ab-line bg-ab-bg shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
              <Item icon={Link2} label="Share the link" onClick={() => { setMenu(false); void shareLink(channelLink(c.slug), c.name); }} />
              {c.following ? <Item icon={c.muted ? Bell : BellOff} label={c.muted ? "Unmute" : "Mute"} onClick={act(() => muteChannel(c.id, !c.muted), c.muted ? "Unmuted" : "Muted")} /> : null}
              {c.following && !mine ? <Item icon={LogOut} label="Unfollow" onClick={act(() => followChannel(c.id, false), `You left ${c.name}`)} /> : null}
              {!mine && !c.official ? <Item icon={Flag} label="Report channel" danger onClick={() => { setMenu(false); setReport(true); }} /> : null}
              {!c.official && (mine || c.staff) ? <Item icon={Trash2} label="Close channel" danger onClick={() => { setMenu(false); setClosing(true); }} /> : null}
            </div>
          ) : null}
        </div>
      </div>

      <div ref={scroller} role="log" aria-label="Posts" onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {more ? <div className="flex justify-center pb-3"><button type="button" onClick={() => void loadOlder()} disabled={older} className="h-9 rounded-full border border-ab-line2 px-4 text-[13px] font-bold text-ab-text">{older ? "Loading…" : "Earlier posts"}</button></div> : (
          <div className="mx-auto flex max-w-[420px] flex-col items-center pb-4 pt-3 text-center">
            <span className="h-20 w-20"><ChannelAvatar c={c} /></span>
            <p className="mt-3 text-[20px] font-extrabold leading-6 text-ab-text">{c.name}{c.official ? <OfficialMark size={18} /> : null}</p>
            {c.about ? <p dir="auto" className="mt-1 text-[14px] text-ab-muted">{c.about}</p> : null}
            <p className="mt-2 text-[12px] text-ab-muted">Channels are public, so they are not end-to-end encrypted. Your chats and groups are.</p>
          </div>
        )}
        <div className="space-y-2">
          {rows.map((p, i) => {
            const newDay = i === 0 || new Date(rows[i - 1].created_at).toDateString() !== new Date(p.created_at).toDateString();
            return (
              <div key={p.id}>
                {newDay ? <p className="my-2 flex justify-center"><span className="rounded-full bg-ab-surf px-3 py-1 text-[12px] font-semibold text-ab-muted">{dayLabel(p.created_at)}</span></p> : null}
                <article className="group max-w-[min(88%,520px)] rounded-[20px] rounded-bl-md bg-ab-surf2 px-4 py-2.5 text-[16px] leading-[22px] text-ab-text" data-testid={p.welcome ? "welcome" : "channel-post"}>
                  <p className="mb-1 text-[13px] font-bold leading-[18px] text-ab-ink">{c.name}{c.official ? <OfficialMark size={13} /> : null}</p>
                  {p.image_url ? <button type="button" onClick={() => setZoom(p.image_url)} aria-label="Open photo" className="mb-1.5 block w-full"><img src={p.image_url} alt="" loading="lazy" className="max-h-[420px] w-full rounded-xl object-cover" /></button> : null}
                  {p.body ? <Words text={p.body} /> : null}
                  <p className="mt-1 flex items-center justify-end gap-2 text-[11px] leading-none opacity-70">
                    {!p.welcome && (c.can_post || c.staff) ? <button type="button" onClick={() => setRemoving(p)} aria-label="Delete post" className="flex h-6 w-6 items-center justify-center rounded-full hover:text-ab-danger"><Trash2 className="h-3.5 w-3.5" strokeWidth={2} /></button> : null}{clockTime(p.created_at)}
                  </p>
                </article>
                {p.welcome && c.official ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {([["chat", "Message someone"], ["group", "Make a group"], ["channel", "Open a channel"], ["discover", "Find channels"]] as [NewView, string][]).map(([v, label]) => (
                      <button key={v} type="button" onClick={() => onNew(v)} className="h-9 rounded-full border border-ab-line2 px-3.5 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]">{label}</button>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
          {!rows.length ? <p className="py-6 text-center text-[14px] text-ab-muted">{c.can_post ? "Write your first post below." : "No posts yet."}</p> : null}
        </div>
      </div>

      {c.can_post ? <PostBox channel={c} uid={uid} onPosted={(p) => { stick.current = true; setPosts((cur) => [...cur.filter((x) => x.id !== p.id), p]); onChanged(); }} /> : (
        <p className="shrink-0 border-t border-ab-line px-4 py-3.5 text-center text-[13px] text-ab-muted">Only {c.official ? "Alienbook" : `@${c.owner?.handle ?? "the owner"}`} can post here.</p>
      )}
      {zoom ? <Lightbox url={zoom} name="photo" onClose={() => setZoom(null)} /> : null}
      <ReportDialog open={report} onClose={() => setReport(false)} targetType="broadcast" targetId={c.id} />
      <ConfirmDialog open={closing} onClose={() => setClosing(false)} danger title={`Close ${c.name}?`} body="It disappears for every follower. This can't be undone." confirmLabel="Close channel"
        onConfirm={async () => { try { await closeChannel(c.id); onChanged(); onBack(); } catch (e) { toast.error("Couldn't close it", (e as AppError).message); } }} />
      <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} danger title="Delete this post?" body="It disappears for every follower." confirmLabel="Delete"
        onConfirm={async () => { if (!removing) return; try { await deleteChannelPost(removing.id); setPosts((cur) => cur.filter((x) => x.id !== removing.id)); onChanged(); } catch (e) { toast.error("Couldn't delete it", (e as AppError).message); } }} />
    </>
  );
}

function PostBox({ channel, uid, onPosted }: { channel: Channel; uid: string; onPosted: (p: ChannelPost) => void }) {
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null), file = useRef<HTMLInputElement>(null);
  useEffect(() => { const el = ta.current; if (el) { el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 160)}px`; } }, [text]);
  const clear = () => { if (photo) URL.revokeObjectURL(photo.url); setPhoto(null); };
  const post = async () => {
    if (busy || (!text.trim() && !photo)) return;
    setBusy(true);
    try {
      const url = photo ? await uploadMedia(uid, photo.file) : null;
      onPosted(await postToChannel(channel.id, text, url));
      setText(""); clear();
    } catch (e) { toast.error("Couldn't post", (e as AppError).message); }
    finally { setBusy(false); ta.current?.focus(); }
  };
  return (
    <div className="shrink-0 border-t border-ab-line px-3 py-3">
      {photo ? <div className="relative mb-2 w-fit"><img src={photo.url} alt="Photo to post" className="h-20 w-20 rounded-xl object-cover" />
        <button type="button" onClick={clear} aria-label="Remove photo" className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-ab-line bg-ab-bg text-ab-text"><X className="h-3.5 w-3.5" strokeWidth={2.5} /></button></div> : null}
      <div className="flex items-end gap-1.5">
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { clear(); setPhoto({ file: f, url: URL.createObjectURL(f) }); } }} />
        <button type="button" onClick={() => file.current?.click()} disabled={busy} aria-label="Add a photo" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ab-ink hover:bg-ab-accent/10"><ImagePlus className="h-5 w-5" strokeWidth={1.75} /></button>
        <textarea ref={ta} dir="auto" rows={1} value={text} onChange={(e) => setText(e.target.value.slice(0, 4000))} placeholder={`Post to ${channel.name}`} aria-label={`Post to ${channel.name}`}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(hover: hover)").matches) { e.preventDefault(); void post(); } }}
          className="min-h-[40px] min-w-0 flex-1 resize-none rounded-2xl border border-ab-line2 bg-ab-surf px-4 py-2 text-[16px] leading-[22px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none" />
        <button type="button" onClick={() => void post()} disabled={busy || (!text.trim() && !photo)} aria-label="Post" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent disabled:opacity-50">{busy ? <Spinner size={5} /> : <Send className="h-[18px] w-[18px]" strokeWidth={2} />}</button>
      </div>
    </div>
  );
}
