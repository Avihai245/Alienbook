"use client";
// The Alienbook phone you carry in Every World: a picture of the place to post, and what is new for you on Alienbook.
// Links open in a new tab, so the world waits where you left it.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Camera, RotateCcw, Clapperboard, Download, Share2, Video, Mail, Newspaper, UserRound, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { AlienbookLogo } from "@/components/brand/AlienbookLogo";
import { Spinner } from "@/components/ui/Spinner";
import { playUrl } from "@/features/guides/guides";
import { createPost } from "@/features/posts/api";
import { describeNotification } from "@/features/notifications/describe";
import { getNotifications, getUnreadCounts, uploadMedia } from "@/lib/api";
import { toAppError } from "@/lib/errors";
import { uuid } from "@/lib/uuid";
import type { Notification, UnreadCounts } from "@/lib/types";
import { headlines, type Headline } from "./news";

const ring = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70", btn = `flex items-center justify-center rounded-full transition-transform active:scale-95 ${ring}`;
const Out = ({ href, className, children }: { href: string; className: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener" className={`${className} ${ring}`}>{children}</a>;

/** A picture and a line under it, posted to your Alienbook. Nothing is sent before you press Post. */
export function PostIt({ shot, alt, first = "", path, soft = false }: { shot: Blob | null; alt: string; first?: string; path: string; soft?: boolean }) {
  const { user, profile } = useAuth(), [text, setText] = useState(first), [state, setState] = useState<"idle" | "busy" | "done">("idle"), [error, setError] = useState<string | null>(null), id = useRef(uuid()), sent = useRef<{ blob: Blob; url: string } | null>(null), busy = useRef(false);
  const followers = profile?.privacy?.default_post_audience === "followers", next = `/auth?next=${encodeURIComponent(path)}`;
  const go = async () => {
    if (!user || !shot || busy.current) return; busy.current = true; setState("busy"); setError(null);
    try { if (sent.current?.blob !== shot) sent.current = { blob: shot, url: await uploadMedia(user.id, shot) }; await createPost({ id: id.current, content: text.trim(), media_urls: [sent.current!.url], media_alt: [alt], link_url: playUrl(path), visibility: followers ? "followers" : "public" }); setState("done"); }
    catch (e) { setError(toAppError(e).message); setState("idle"); } finally { busy.current = false; }
  };
  if (!user) return <p className="text-[15px] leading-6 text-white/80"><Link replace href={next} className="font-bold text-[#d3f82b] underline">Join Alienbook</Link> to post this.</p>;
  if (state === "done") return <div role="status" className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 py-2.5 pl-4 pr-2.5"><p className="text-[16px] font-bold">It is on Alienbook.</p><Out href={`/post/${id.current}`} className="flex h-11 items-center rounded-full bg-white px-5 text-[15px] font-extrabold text-[#0b0e0a]">See the post</Out></div>;
  return <form onSubmit={(e) => { e.preventDefault(); void go(); }}>
    <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={2} dir="auto" aria-label="What to say with the picture" placeholder="Say something about it" className={`block w-full select-text resize-none rounded-2xl bg-white/10 px-4 py-3 text-[16px] leading-6 text-white placeholder:text-white/60 ${ring}`} />
    {error ? <p role="alert" className="mt-2 text-[15px] font-semibold text-[#ff8a94]">{error}</p> : null}
    <button disabled={!shot || state === "busy"} className={`${btn} mt-2.5 h-12 w-full gap-2 text-[17px] font-extrabold disabled:opacity-60 ${soft ? "bg-white text-[#0b0e0a]" : "bg-[#d3f82b] text-[#0b0e0a]"}`}>{state === "busy" ? "Posting" : followers ? "Post to my followers" : "Post to Alienbook"}</button>
  </form>;
}

export type Shots = { world: Blob | null; self: Blob | null; /** Made in the studio: shown whole. */ made?: File };
export function Phone({ shots, place, onClose, clip = null, onFilm, path = "/every-world", onStudio, canReplay = false }: { shots: Shots; place: string; onClose: () => void; /** A film you just made, shown instead of the picture. */ clip?: File | null; /** Puts the phone away and films. */ onFilm?: (movie: boolean) => void; /** The link under the post: where this was made. */ path?: string; onStudio?: (kind: "photo" | "replay") => void; canReplay?: boolean }) {
  const { user, profile } = useAuth(), [me, setMe] = useState(false), [n, setN] = useState<Notification[] | null | "off">(null), [count, setCount] = useState<UnreadCounts | null>(null), [news, setNews] = useState<Headline[]>([]), [src, setSrc] = useState<string | null>(null);
  const [old, setOld] = useState(false), film = clip && !old ? clip : null, shot: Blob | null = film ?? (me ? shots.self : shots.world), name = film ? film.name : "every-world.jpg", file = film ?? shots.made ?? null, whole = !film && !!shots.made, canShare = !!file && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [file] });
  useEffect(() => { if (!shot) { setSrc(null); return; } const u = URL.createObjectURL(shot); setSrc(u); return () => URL.revokeObjectURL(u); }, [shot]);
  useEffect(() => { let on = true; void headlines().then((l) => { if (on) setNews(l.slice(0, 3)); }); if (user) { getNotifications("unread").then((p) => { if (on) setN(p.items.slice(0, 3)); }, () => { if (on) setN("off"); }); getUnreadCounts().then((c) => { if (on) setCount(c); }, () => {}); } return () => { on = false; }; }, [user]);
  const save = () => { if (!shot) return; const a = document.createElement("a"); a.href = URL.createObjectURL(shot); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const row = "flex min-h-[52px] items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-white/10", mail = count ? count.messages + count.message_requests : 0;
  return <div role="dialog" aria-modal="true" aria-label="Alienbook phone" className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-black/40 p-3 sm:justify-end sm:pr-[6vw]" style={{ touchAction: "pan-y" }}>
    <div className="ab-in my-auto w-full max-w-[400px] rounded-[40px] bg-[#05060a] p-2.5 shadow-[0_30px_90px_rgba(0,0,0,.7)] ring-1 ring-white/30">
      <div className="ew-phone max-h-[calc(100dvh-44px)] overflow-y-auto overscroll-contain rounded-[31px] bg-[#101018] p-4">
        <div className="flex items-center gap-3">{user && profile ? <Out href={`/profile/${profile.handle}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-full"><span className="h-11 w-11 shrink-0"><BeingAvatar being={profile} /></span><span className="min-w-0"><b className="block truncate text-[17px] leading-5">{profile.display_name}</b><span className="block truncate text-[14px] text-white/75">@{profile.handle}</span></span></Out> : <span className="flex min-w-0 flex-1 items-center gap-2.5"><AlienbookLogo size={36} /><b className="text-[19px]">Alienbook</b></span>}<button autoFocus onClick={onClose} aria-label="Put the phone away" className={`${btn} h-11 w-11 shrink-0 bg-white/10 hover:bg-white/20`}><X className="h-5 w-5" /></button></div>
        <div className={`relative mt-3.5 overflow-hidden rounded-2xl bg-black ${film ? "mx-auto aspect-[9/16] max-h-[52dvh]" : whole ? "mx-auto w-fit" : "aspect-[4/3]"}`}>{src && film ? <video key={src} src={src} autoPlay loop playsInline controls controlsList="nodownload nofullscreen" aria-label="The film you made" className="h-full w-full object-cover" /> : src ? <img src={src} alt={me ? "You, in the picture you took" : "The place you are in"} className={whole ? "max-h-[50dvh] w-auto max-w-full" : "h-full w-full object-cover"} /> : <div className="flex h-full items-center justify-center"><Spinner label="Taking the picture" /></div>}{film ? null : <button onClick={save} disabled={!shot} aria-label="Save the picture" className={`${btn} absolute right-2.5 top-2.5 h-11 w-11 bg-black/60 hover:bg-black/80`}><Download className="h-5 w-5" /></button>}</div>
        {film || whole ? <div className="mt-2.5 flex gap-2">{canShare ? <button onClick={() => void navigator.share({ files: [file!], title: "Every World" }).catch(() => {})} className={`${btn} h-11 flex-1 gap-2 bg-white/12 text-[15px] font-extrabold hover:bg-white/20`}><Share2 aria-hidden className="h-4 w-4" />Share</button> : <button onClick={save} className={`${btn} h-11 flex-1 gap-2 bg-white/12 text-[15px] font-extrabold hover:bg-white/20`}><Download aria-hidden className="h-4 w-4" />Save</button>}{film && shots.world ? <button onClick={() => setOld(true)} className={`${btn} h-11 flex-1 bg-white/12 text-[15px] font-extrabold hover:bg-white/20`}>Take a picture</button> : null}</div> : shots.self ? <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-full bg-white/10 p-1 text-[15px] font-extrabold">{([[false, "The view"], [true, "Selfie"]] as const).map(([v, t]) => <button key={t} aria-pressed={me === v} onClick={() => setMe(v)} className={`${btn} h-10 ${me === v ? "bg-white text-[#0b0e0a]" : "hover:bg-white/15"}`}>{t}</button>)}</div> : null}
        <div className="mt-3"><PostIt key={film ? "film" : me ? "self" : "view"} shot={shot} alt={film ? `A film from Every World: ${place}` : `${me ? "A selfie" : "A picture"} from Every World: ${place}`} path={path} /></div>
        {onStudio ? <div className="mt-2.5 grid grid-cols-2 gap-2"><button onClick={() => onStudio("photo")} className={`${btn} h-12 gap-2 bg-white/12 text-[15px] font-extrabold hover:bg-white/20 ${canReplay ? "" : "col-span-2"}`}><Camera aria-hidden className="h-5 w-5" />Photo studio</button>{canReplay ? <button onClick={() => onStudio("replay")} className={`${btn} h-12 gap-2 bg-white/12 text-[15px] font-extrabold hover:bg-white/20`}><RotateCcw aria-hidden className="h-5 w-5" />What I just did</button> : null}</div> : null}
        {onFilm ? <div className="mt-4 border-t border-white/12 pt-3.5"><p className="text-[15px] font-semibold text-white/80">{film ? "Film it again, 15 seconds" : "Film the next 15 seconds"}</p><div className="mt-2 grid grid-cols-2 gap-2"><button onClick={() => onFilm(false)} className={`${btn} h-12 gap-2 bg-white/12 text-[15px] font-extrabold hover:bg-white/20`}><Video aria-hidden className="h-5 w-5" />As I see it</button><button onClick={() => onFilm(true)} className={`${btn} h-12 gap-2 bg-white/12 text-[15px] font-extrabold hover:bg-white/20`}><Clapperboard aria-hidden className="h-5 w-5" />Like a movie</button></div></div> : null}
        {user ? <div className="mt-4 border-t border-white/12 pt-3 text-[15px]">
          {n === null ? <div className="flex justify-center py-3"><Spinner label="Loading what is new" /></div> : n === "off" ? null : n.length ? <ul>{n.map((x) => { const d = describeNotification(x, profile?.handle); return <li key={x.id}><Out href={d.href} className={row}><span className="h-9 w-9 shrink-0">{x.actor && !d.system ? <BeingAvatar being={x.actor} /> : <AlienbookLogo size={36} />}</span><span dir="auto" className="line-clamp-2 min-w-0 flex-1 leading-5"><b>{d.subject}</b>{d.text}</span></Out></li>; })}</ul> : <p className="px-2 py-2 text-white/75">Nothing new since you were last here.</p>}
          <div className="mt-2 grid grid-cols-3 gap-2 text-[14px] font-bold">{([["/notifications", "Alerts", Bell, count?.notifications ?? 0], ["/messages", "Messages", Mail, mail], [profile ? `/profile/${profile.handle}` : "/feed", "Profile", UserRound, 0]] as const).map(([to, t, I, c]) => <Out key={t} href={to} className="relative flex h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white/10 hover:bg-white/20"><I aria-hidden className="h-5 w-5" />{t}{c ? <span className="absolute right-2 top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#d3f82b] px-1.5 text-[12px] font-extrabold tabular-nums text-[#0b0e0a]">{c > 99 ? "99+" : c}<span className="sr-only"> new</span></span> : null}</Out>)}</div>
        </div> : null}
        {news.length ? <div className="mt-4 border-t border-white/12 pt-3"><h3 className="flex items-center gap-2 px-2 text-[15px] font-extrabold"><Newspaper aria-hidden className="h-4 w-4 text-[#d3f82b]" />On the Wire now</h3><ul className="mt-1 text-[15px]">{news.map((s) => <li key={s.id}><Out href={`/wire/${s.id}`} className={row}><span className="line-clamp-2 min-w-0 flex-1 font-semibold leading-5">{s.title}</span><ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-white/60" /></Out></li>)}</ul></div> : null}
      </div>
    </div>
  </div>;
}
