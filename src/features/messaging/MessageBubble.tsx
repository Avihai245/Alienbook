"use client";
import Link from "next/link";
import { memo, useEffect, useRef, useState } from "react";
import { Ban, Copy, Download, FileText, Flag, Languages, Reply, RotateCcw, ShieldAlert, SmilePlus, Trash2, X, type LucideIcon } from "lucide-react";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { segments } from "@/lib/text";
import { toast } from "@/components/ui/toast";
import { attachmentUrl, formatBytes } from "./media";
import { BIG_EMOJI, QUICK_REACTIONS, clockTime } from "./format";
import { Lightbox } from "./Lightbox";
import { VoicePlayer } from "./VoicePlayer";
import type { ChatMessage, LockReason, MessageReaction } from "./types";

const LOCK_COPY: Record<LockReason, string> = {
  legacy: "It was sent with an earlier version of Alienbook encryption.",
  "not-for-device": "It was encrypted for an earlier key that this device doesn't have, from before your encryption key was reset.",
  corrupt: "The encrypted data didn't check out, so it isn't shown.",
  "no-key": "This device has no encryption key yet.",
};

function Attachment({ conversationId, m }: { conversationId: string; m: ChatMessage }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(false);
  const media = m.media!;
  const auto = media.kind !== "file";
  useEffect(() => {
    if (!auto) return;
    let alive = true;
    attachmentUrl(conversationId, m).then((u) => { if (alive) setUrl(u); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.id, m.mediaPath, auto, conversationId]);

  const download = async () => {
    try {
      const u = url ?? (await attachmentUrl(conversationId, m));
      setUrl(u);
      const a = document.createElement("a");
      a.href = u; a.download = media.name || "attachment"; a.rel = "noopener";
      document.body.appendChild(a); a.click(); a.remove();
    } catch { toast.error("Couldn't open the attachment", "Try again in a moment."); }
  };

  if (failed) return <p className="mb-1 text-[13px] italic opacity-70">Attachment unavailable on this device.</p>;
  if (media.kind === "image") {
    const ratio = media.w && media.h ? media.w / media.h : 1;
    const w = 256, h = Math.round(Math.min(320, Math.max(120, w / ratio)));
    return url ? (
      <>
        <button type="button" onClick={() => setZoom(true)} aria-label={`Open photo ${media.name}`} className="mb-1 block max-w-full cursor-zoom-in">
          <img src={url} alt={media.name ? `Photo: ${media.name}` : "Photo"} className="block max-w-full rounded-xl object-cover" style={{ width: w, height: h }} />
        </button>
        {zoom ? <Lightbox url={url} name={media.name} onClose={() => setZoom(false)} /> : null}
      </>
    ) : <div role="img" aria-label="Decrypting photo" className="ab-skeleton mb-1 max-w-full rounded-xl" style={{ width: w, height: h }} />;
  }
  if (media.kind === "video") {
    return url ? <video src={url} controls playsInline preload="metadata" className="mb-1 block h-56 w-64 max-w-full rounded-xl bg-black" />
      : <div aria-label="Decrypting video" className="ab-skeleton mb-1 h-56 w-64 max-w-full rounded-xl" />;
  }
  if (media.kind === "audio") {
    return url ? <VoicePlayer url={url} dur={media.dur} />
      : <div aria-label="Decrypting voice message" className="ab-skeleton mb-1 h-10 w-60 max-w-full rounded-full" />;
  }
  return (
    <button type="button" onClick={download} className="mb-1 flex w-60 max-w-full items-center gap-2.5 rounded-xl border border-current/20 bg-black/5 px-3 py-2 text-left">
      <FileText className="h-5 w-5 shrink-0" strokeWidth={1.75} />
      <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{media.name}</span><span className="block text-[12px] opacity-70">{formatBytes(media.size)}</span></span>
      <Download className="h-4 w-4 shrink-0" strokeWidth={2} />
    </button>
  );
}

export type Translation = { state: "busy" } | { state: "done"; text: string } | { state: "error"; message: string };
const item = "flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] font-semibold hover:bg-ab-text/[0.06] max-md:py-3.5";

export const MessageBubble = memo(function MessageBubble({
  m, conversationId, receipt, seen, reactions, myId, peerName, sender, quote, translation, canReact, canReply, canDeleteForAll,
  onReact, onReply, onJump, onTranslate, onAskAli, onDeleteForMe, onDeleteForAll, onReport, onRetry, onDiscard,
}: {
  m: ChatMessage; conversationId: string; receipt: string | null; seen: boolean; canReact: boolean; canReply: boolean; canDeleteForAll: boolean;
  reactions: MessageReaction[]; myId: string; peerName: string;
  /** Groups: who wrote it, above the first of their messages in a row. */
  sender?: { name: string; color: string } | null;
  /** The message this one answers, in the words of the original when it is loaded. */
  quote?: { name: string; text: string } | null;
  translation?: Translation | null;
  onReact: (emoji: string) => void; onReply: () => void; onJump: () => void; onTranslate: (() => void) | null; onAskAli: (() => void) | null;
  onDeleteForMe: () => void; onDeleteForAll: () => void; onReport: () => void; onRetry: () => void; onDiscard: () => void;
}) {
  const [menu, setMenu] = useState<{ down: boolean; right: boolean } | null>(null);
  const [drag, setDrag] = useState(0);
  const touch = useRef<{ x: number; y: number; side: boolean | null; hold: ReturnType<typeof setTimeout> } | null>(null);
  const held = useRef(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const text = m.text;
  const big = !m.media && !m.locked && !m.deleted && !m.reply && !!text && BIG_EMOJI.test(text.trim());

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menuRef.current?.contains(e.target as Node)) setMenu(null);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [menu]);

  const cls = `relative max-w-[78%] rounded-[20px] px-4 py-2.5 text-[16px] leading-[22px] ${big ? "bg-transparent !px-0 text-ab-text" : ""} ${
    m.locked || m.deleted ? "border border-ab-line italic text-ab-muted" : big ? "" : m.mine ? "rounded-br-md bg-ab-accent text-ab-onaccent" : "rounded-bl-md bg-ab-surf2 text-ab-text"
  } ${m.status === "sending" ? "opacity-70" : ""}`;
  const linkCls = m.mine && !big ? "underline decoration-current/50 underline-offset-2" : "text-ab-ink hover:underline";

  const grouped = Object.entries(reactions.reduce<Record<string, { n: number; mine: boolean }>>((acc, r) => {
    const g = (acc[r.emoji] ??= { n: 0, mine: false });
    g.n += 1; if (r.user_id === myId) g.mine = true;
    return acc;
  }, {}));

  const usable = !m.locked && !m.deleted && m.status === "sent";
  const openMenu = () => {
    const at = menuRef.current?.getBoundingClientRect(), pane = menuRef.current?.closest("[role=log]")?.getBoundingClientRect();
    setMenu(at && pane ? { down: at.top - pane.top < 400 && pane.bottom - at.bottom > at.top - pane.top, right: at.left + 272 > pane.right } : { down: false, right: m.mine });
  };
  const run = (fn: () => void) => () => { setMenu(null); fn(); };
  const entry = (Icon: LucideIcon, label: string, fn: () => void, danger = false) => (
    <button type="button" role="menuitem" onClick={run(fn)} className={`${item} ${danger ? "text-ab-danger" : "text-ab-text"}`}><Icon className="h-4 w-4 shrink-0" strokeWidth={2} />{label}</button>
  );

  const actions = (usable || (m.deleted && m.status === "sent")) ? (
    <div ref={menuRef} className="relative flex shrink-0 items-center self-center">
      <button type="button" onClick={() => (menu ? setMenu(null) : openMenu())} aria-label="Message actions" aria-haspopup="menu" aria-expanded={!!menu}
        className={`flex h-8 w-8 items-center justify-center rounded-full text-ab-muted transition-opacity hover:bg-ab-text/[0.08] hover:text-ab-text focus-visible:opacity-100 ${menu ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-60"}`}>
        <SmilePlus className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </button>
      {menu ? (
        <>
          <span aria-hidden className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setMenu(null)} />
          <div role="menu" className={`z-40 overflow-hidden rounded-2xl border border-ab-line bg-ab-bg shadow-[0_12px_40px_rgba(0,0,0,0.45)] max-md:fixed max-md:inset-x-2 max-md:bottom-[max(8px,env(safe-area-inset-bottom))] md:absolute md:w-[268px] ${menu.down ? "md:top-10" : "md:bottom-10"} ${menu.right ? "md:right-0" : "md:left-0"}`}>
            {usable && canReact ? <div className="flex justify-between gap-0.5 border-b border-ab-line p-1.5">
              {QUICK_REACTIONS.map((e) => (
                <button key={e} type="button" role="menuitem" aria-label={`React ${e}`} onClick={run(() => onReact(e))}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[20px] transition-transform hover:scale-110 hover:bg-ab-text/[0.08] max-md:h-12 max-md:w-12 max-md:text-[26px]">{e}</button>
              ))}
            </div> : null}
            {usable ? <>
              {canReply ? entry(Reply, "Reply", onReply) : null}
              {text ? entry(Copy, "Copy text", () => { void navigator.clipboard?.writeText(text).then(() => toast("Copied")).catch(() => undefined); }) : null}
              {text && !m.mine && onTranslate ? entry(Languages, "Translate", onTranslate) : null}
              {text && onAskAli ? <button type="button" role="menuitem" onClick={run(onAskAli)} className={`${item} text-ab-text`}><AliGlyph size={16} />Ask Ali about this</button> : null}
            </> : null}
            {entry(Trash2, "Delete for me", onDeleteForMe)}
            {usable && canDeleteForAll ? entry(Trash2, "Delete for everyone", onDeleteForAll, true) : null}
            {usable && !m.mine ? entry(Flag, "Report message", onReport, true) : null}
          </div>
        </>
      ) : null}
    </div>
  ) : null;

  // Touch: slide a message to the right to answer it, hold it for the menu (as in the chat apps people know).
  const endTouch = (e: React.TouchEvent) => { if (held.current) { held.current = false; if (e.cancelable) e.preventDefault(); } const t = touch.current; touch.current = null; if (t) clearTimeout(t.hold); if (t?.side && drag > 52 && canReply) { navigator.vibrate?.(8); onReply(); } setDrag(0); };
  const touchable = usable ? {
    onTouchStart: (e: React.TouchEvent) => {
      if ((e.target as HTMLElement).closest("input,a,[role=menu]")) return;
      const t = e.touches[0];
      touch.current = { x: t.clientX, y: t.clientY, side: null, hold: setTimeout(() => { if (touch.current?.side == null) { touch.current = null; held.current = true; navigator.vibrate?.(10); openMenu(); } }, 480) };
    },
    onTouchMove: (e: React.TouchEvent) => {
      const s0 = touch.current; if (!s0) return;
      const dx = e.touches[0].clientX - s0.x, dy = e.touches[0].clientY - s0.y;
      if (s0.side === null && Math.hypot(dx, dy) > 8) { s0.side = dx > Math.abs(dy) * 1.5; clearTimeout(s0.hold); }
      if (s0.side && canReply) setDrag(Math.max(0, Math.min(72, dx)));
    },
    onTouchEnd: endTouch, onTouchCancel: endTouch,
  } : {};

  return (
    <div data-message-id={m.id} className="scroll-mt-16 rounded-2xl">
      {sender ? <p className="mb-0.5 truncate pl-1 text-[13px] font-bold" style={{ color: sender.color }}>{sender.name}</p> : null}
      <div {...touchable} style={drag ? { transform: `translateX(${drag}px)` } : undefined} className={`group flex items-end gap-1 ${m.mine ? "justify-end" : "justify-start"}`}>
        {m.mine ? actions : null}
        <div className={`${cls} [@media(hover:none)]:select-none`} style={{ WebkitTouchCallout: "none" }}>
          {m.deleted ? (
            <span className="inline-flex items-center gap-1.5"><Ban className="h-4 w-4 shrink-0" strokeWidth={2} />{m.mine ? "You deleted this message" : "This message was deleted"}</span>
          ) : m.locked ? (
            <span title={LOCK_COPY[m.locked]}>Can&apos;t decrypt this message on this device.<span className="mt-0.5 block text-[12px] not-italic opacity-80">{LOCK_COPY[m.locked]}</span></span>
          ) : (
            <>
              {quote ? (
                <button type="button" onClick={onJump} aria-label={`In reply to ${quote.name}: ${quote.text}`} data-testid="quote"
                  className="mb-1.5 block w-full min-w-0 rounded-lg border-l-[3px] border-current bg-current/10 px-2.5 py-1.5 text-left">
                  <span className="block truncate text-[13px] font-bold">{quote.name}</span>
                  <span dir="auto" className="line-clamp-2 break-words text-[13px] leading-[17px] opacity-80">{quote.text}</span>
                </button>
              ) : null}
              {m.media ? <Attachment conversationId={conversationId} m={m} /> : null}
              {text ? (
                <span dir="auto" className={`whitespace-pre-wrap break-words ${big ? "text-[52px] leading-[58px]" : ""}`}>
                  {segments(text).map((s, i) =>
                    s.kind === "text" ? <span key={i}>{s.text}</span>
                    : s.kind === "hashtag" ? <Link key={i} href={`/explore?q=${encodeURIComponent("#" + s.tag)}`} className={linkCls}>{s.text}</Link>
                    : s.kind === "mention" ? <Link key={i} href={`/profile/${s.handle}`} className={linkCls}>{s.text}</Link>
                    : <a key={i} href={s.href} target="_blank" rel="noopener noreferrer nofollow ugc" className={linkCls}>{s.text}</a>)}
                </span>
              ) : null}
              {translation ? (
                <span role="status" className="mt-1.5 block border-t border-current/20 pt-1.5 text-[15px] leading-[20px]" data-testid="translation">
                  {translation.state === "busy" ? <span className="opacity-70">Translating…</span> : translation.state === "error" ? <span className="opacity-80">{translation.message}</span>
                    : <span dir="auto" className="whitespace-pre-wrap break-words">{translation.text}</span>}
                </span>
              ) : null}
            </>
          )}
          {m.keyWarning ? (
            <span className="ml-2 inline-flex items-center align-middle" title={`Sent with a key this device hasn't seen published for ${peerName}. Compare safety numbers to be sure.`}>
              <ShieldAlert className="h-3.5 w-3.5" strokeWidth={2} aria-label="Unverified sender key" />
            </span>
          ) : null}
          <span className="float-right ml-3 mt-1.5 whitespace-nowrap text-[11px] leading-none opacity-60">
            {m.status === "sending" ? "Sending…" : m.status === "failed" ? "Not sent" : clockTime(m.createdAt)}
            {m.expiresAt ? <span aria-label="Disappearing message" title="This message disappears by itself"> ⏱</span> : null}
            {m.mine && m.status === "sent" && !m.deleted ? <span aria-label={seen ? "Seen" : "Delivered"}>{seen ? " ✓✓" : " ✓"}</span> : null}
          </span>
        </div>
        {!m.mine ? actions : null}
      </div>
      {grouped.length ? (
        <div className={`mt-0.5 flex flex-wrap gap-1 ${m.mine ? "justify-end pr-1" : "pl-1"}`}>
          {grouped.map(([emoji, g]) => (
            <button key={emoji} type="button" onClick={() => onReact(emoji)} disabled={!canReact} aria-pressed={g.mine} aria-label={`${emoji} ${g.n}${g.mine ? ", including you" : ""}`}
              className={`flex h-6 items-center gap-1 rounded-full border px-2 text-[13px] ${g.mine ? "border-ab-accent/60 bg-ab-accent/15 text-ab-text" : "border-ab-line bg-ab-surf text-ab-text"}`}>
              <span>{emoji}</span>{g.n > 1 ? <span className="text-[12px] font-semibold">{g.n}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      {m.status === "failed" ? (
        <p className="mt-0.5 flex items-center justify-end gap-3 pr-1 text-[12px] text-ab-danger">
          <span>Not sent.</span>
          <button type="button" onClick={onRetry} className="flex items-center gap-1 font-bold hover:underline"><RotateCcw className="h-3 w-3" strokeWidth={2.5} />Retry</button>
          <button type="button" onClick={onDiscard} className="flex items-center gap-1 font-bold text-ab-muted hover:underline"><X className="h-3 w-3" strokeWidth={2.5} />Discard</button>
        </p>
      ) : receipt ? <p className="mt-0.5 pr-1 text-right text-[12px] text-ab-muted">{receipt}</p> : null}
    </div>
  );
});
