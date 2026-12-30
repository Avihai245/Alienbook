"use client";
import Link from "next/link";
import { memo, useEffect, useRef, useState } from "react";
import { Copy, Download, FileText, Flag, RotateCcw, ShieldAlert, SmilePlus, Trash2, X } from "lucide-react";
import { segments } from "@/lib/text";
import { toast } from "@/components/ui/toast";
import { attachmentUrl, formatBytes } from "./media";
import { BIG_EMOJI, QUICK_REACTIONS, clockTime } from "./format";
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
      <a href={url} target="_blank" rel="noopener" aria-label={`Open photo ${media.name}`} className="mb-1 block">
        <img src={url} alt={media.name ? `Photo: ${media.name}` : "Photo"} className="block max-w-full rounded-xl object-cover" style={{ width: w, height: h }} />
      </a>
    ) : <div role="img" aria-label="Decrypting photo" className="ab-skeleton mb-1 max-w-full rounded-xl" style={{ width: w, height: h }} />;
  }
  if (media.kind === "video") {
    return url ? <video src={url} controls playsInline preload="metadata" className="mb-1 block h-56 w-64 max-w-full rounded-xl bg-black" />
      : <div aria-label="Decrypting video" className="ab-skeleton mb-1 h-56 w-64 max-w-full rounded-xl" />;
  }
  if (media.kind === "audio") {
    return url ? <audio src={url} controls preload="metadata" aria-label="Voice message" className="mb-1 block h-10 w-60 max-w-full" />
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

export const MessageBubble = memo(function MessageBubble({
  m, conversationId, receipt, seen, reactions, myId, peerName, canReact, onReact, onDeleteForMe, onReport, onRetry, onDiscard,
}: {
  m: ChatMessage; conversationId: string; receipt: string | null; seen: boolean; canReact: boolean; reactions: MessageReaction[]; myId: string; peerName: string;
  onReact: (emoji: string) => void; onDeleteForMe: () => void; onReport: () => void; onRetry: () => void; onDiscard: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const text = m.text;
  const big = !m.media && !m.locked && !!text && BIG_EMOJI.test(text.trim());

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [menu]);

  const cls = `relative max-w-[78%] rounded-[20px] px-4 py-2.5 text-[16px] leading-[22px] ${big ? "bg-transparent !px-0 text-ab-text" : ""} ${
    m.locked ? "border border-ab-line italic text-ab-muted" : big ? "" : m.mine ? "rounded-br-md bg-ab-accent text-ab-onaccent" : "rounded-bl-md bg-ab-surf2 text-ab-text"
  } ${m.status === "sending" ? "opacity-70" : ""}`;
  const linkCls = m.mine && !big ? "underline decoration-current/50 underline-offset-2" : "text-ab-ink hover:underline";

  const grouped = Object.entries(reactions.reduce<Record<string, { n: number; mine: boolean }>>((acc, r) => {
    const g = (acc[r.emoji] ??= { n: 0, mine: false });
    g.n += 1; if (r.user_id === myId) g.mine = true;
    return acc;
  }, {}));

  const actions = !m.locked && m.status === "sent" ? (
    <div ref={menuRef} className="relative flex shrink-0 items-center self-center">
      <button type="button" onClick={() => setMenu((v) => !v)} aria-label="Message actions" aria-haspopup="menu" aria-expanded={menu}
        className={`flex h-8 w-8 items-center justify-center rounded-full text-ab-muted transition-opacity hover:bg-ab-text/[0.08] hover:text-ab-text focus-visible:opacity-100 ${menu ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-60"}`}>
        <SmilePlus className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </button>
      {menu ? (
        <div role="menu" className={`absolute bottom-10 z-30 w-[268px] overflow-hidden rounded-2xl border border-ab-line bg-ab-bg shadow-[0_12px_40px_rgba(0,0,0,0.45)] ${m.mine ? "right-0" : "left-0"}`}>
          {canReact ? <div className="flex justify-between gap-0.5 border-b border-ab-line p-1.5">
            {QUICK_REACTIONS.map((e) => (
              <button key={e} type="button" role="menuitem" aria-label={`React ${e}`} onClick={() => { setMenu(false); onReact(e); }}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[20px] transition-transform hover:scale-110 hover:bg-ab-text/[0.08]">{e}</button>
            ))}
          </div> : null}
          {text ? <button type="button" role="menuitem" onClick={() => { setMenu(false); void navigator.clipboard?.writeText(text).then(() => toast("Copied")).catch(() => undefined); }}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] font-semibold text-ab-text hover:bg-ab-text/[0.06]"><Copy className="h-4 w-4" strokeWidth={2} />Copy text</button> : null}
          <button type="button" role="menuitem" onClick={() => { setMenu(false); onDeleteForMe(); }}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] font-semibold text-ab-text hover:bg-ab-text/[0.06]"><Trash2 className="h-4 w-4" strokeWidth={2} />Delete for me</button>
          {!m.mine ? <button type="button" role="menuitem" onClick={() => { setMenu(false); onReport(); }}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] font-semibold text-ab-danger hover:bg-ab-danger/10"><Flag className="h-4 w-4" strokeWidth={2} />Report message</button> : null}
        </div>
      ) : null}
    </div>
  ) : null;

  return (
    <div data-message-id={m.id}>
      <div className={`group flex items-end gap-1 ${m.mine ? "justify-end" : "justify-start"}`}>
        {m.mine ? actions : null}
        <div className={cls}>
          {m.locked ? (
            <span title={LOCK_COPY[m.locked]}>Can&apos;t decrypt this message on this device.<span className="mt-0.5 block text-[12px] not-italic opacity-80">{LOCK_COPY[m.locked]}</span></span>
          ) : (
            <>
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
            </>
          )}
          {m.keyWarning ? (
            <span className="ml-2 inline-flex items-center align-middle" title={`Sent with a key this device hasn't seen published for ${peerName}. Compare safety numbers to be sure.`}>
              <ShieldAlert className="h-3.5 w-3.5" strokeWidth={2} aria-label="Unverified sender key" />
            </span>
          ) : null}
          <span className="float-right ml-3 mt-1.5 whitespace-nowrap text-[11px] leading-none opacity-60">
            {m.status === "sending" ? "Sending…" : m.status === "failed" ? "Not sent" : clockTime(m.createdAt)}
            {m.mine && m.status === "sent" ? <span aria-label={seen ? "Seen" : "Delivered"}>{seen ? " ✓✓" : " ✓"}</span> : null}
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
