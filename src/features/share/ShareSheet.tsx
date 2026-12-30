"use client";
// One place to share anything: send it to people you know with a tap, turn a post into a picture for stories, copy the
// link, or open another app with it. On a phone it rises from the bottom; on a computer it is a small window.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Check, Download, Ellipsis, ImageDown, Link2, Mail, Search, Send, X } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { listConversations, search, startConversation, suggestBeings } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { useInviteUrl } from "./invite";
import { postPicture, type PictureOf } from "./postPicture";

type Person = Pick<Profile, "id" | "handle" | "display_name" | "species" | "avatar_url" | "aura_color" | "is_demo">;
const enc = encodeURIComponent;

export function ShareSheet({ url: page, title, text = "", picture, note, onClose }: {
  url: string; title: string; text?: string;
  /** What the story picture shows. Left out when the thing is not public. */
  picture?: PictureOf | null;
  /** A line about who can open the link, when not everyone can. */
  note?: string; onClose: () => void;
}) {
  const { user } = useAuth();
  const { url, prepare } = useInviteUrl(page);      // the link carries your invite code
  useEffect(() => prepare(), [prepare]);
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null), closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [people, setPeople] = useState<Person[] | null>(null);
  const [found, setFound] = useState<Person[] | null>(null);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Person[]>([]);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [native, setNative] = useState(false);
  const [pic, setPic] = useState<null | "making" | { blob: Blob; url: string }>(null);

  useEffect(() => {
    setNative(typeof navigator.share === "function");
    const before = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); closeRef.current(); }
      if (e.key !== "Tab") return;
      e.stopPropagation();      // a full-screen game under the sheet keeps Tab to itself
      const f = [...(box.current?.querySelectorAll<HTMLElement>("button:not(:disabled),a[href],input") ?? [])]; if (!f.length) return;
      const at = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? at <= 0 : at === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    };
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("keydown", key, true); document.body.style.overflow = overflow; before?.focus?.({ preventScroll: true }); };
  }, []);
  useEffect(() => () => { if (pic && pic !== "making") URL.revokeObjectURL(pic.url); }, [pic]);

  // The people you talk to come first, then people you may know.
  const uid = user?.id;
  useEffect(() => {
    if (!uid) return;
    let on = true;
    void Promise.all([listConversations().catch(() => []), suggestBeings(12).catch(() => [])]).then(([chats, more]) => {
      const seen = new Set([uid]), list: Person[] = [];
      for (const p of [...chats.filter((c) => c.type === "dm" && c.request_state === "accepted").flatMap((c) => c.members), ...more]) if (!p.is_demo && !seen.has(p.id)) { seen.add(p.id); list.push(p); }
      if (on) setPeople(list.slice(0, 16));
    });
    return () => { on = false; };
  }, [uid]);
  useEffect(() => {
    if (!q.trim()) { setFound(null); return; }
    let on = true;
    const t = setTimeout(() => search(q, "beings", 12).then((r) => on && setFound(r.beings.filter((b) => !b.is_demo && b.id !== uid))).catch(() => on && setFound([])), 220);
    return () => { on = false; clearTimeout(t); };
  }, [q, uid]);

  const row = useMemo(() => { const base = found ?? people ?? []; return [...picked.filter((p) => !base.some((b) => b.id === p.id)), ...base]; }, [found, people, picked]);
  const toggle = (p: Person) => setPicked((l) => (l.some((x) => x.id === p.id) ? l.filter((x) => x.id !== p.id) : l.length < 10 ? [...l, p] : l));

  const send = async () => {
    if (!uid || !picked.length || sending) return;
    setSending(true);
    const body = message.trim() ? `${message.trim()}\n${url}` : url;
    const { quickSend } = await import("@/features/messaging/quickSend");
    const left: { p: Person; chat?: string }[] = []; let ok = 0, why = "";
    for (const p of picked) {
      try { const r = await quickSend(uid, p.id, body); if (r.sent) ok++; else left.push({ p, chat: r.conversationId }); }
      catch (e) { why = (e as AppError).message ?? ""; left.push({ p }); }
    }
    setSending(false);
    if (ok) toast(ok === 1 && picked.length === 1 ? `Sent to ${picked[0].display_name}` : `Sent to ${ok} ${ok === 1 ? "person" : "people"}`);
    if (!left.length) { onClose(); return; }
    // One person whose chat needs a step first (for example your first ever message): open it with the text ready.
    if (left.length === 1) {
      try { const chat = left[0].chat ?? await startConversation(left[0].p.id); onClose(); router.push(`/messages/${chat}?draft=${enc(body)}`); return; } catch { /* told below */ }
    }
    setPicked(left.map((l) => l.p));
    toast.error(`Not sent to ${left.map((l) => l.p.display_name).join(", ")}`, why || "Open the chat with them once, then try again.");
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); toast("Copied to clipboard"); setTimeout(() => closeRef.current(), 500); } catch { toast.error("Couldn't copy the link"); }
  };
  const make = async () => {
    if (!picture) return;
    setPic("making");
    const blob = await postPicture(picture).catch(() => null);
    if (!blob) { setPic(null); toast.error("Couldn't make the picture"); return; }
    setPic({ blob, url: URL.createObjectURL(blob) });
  };
  const file = pic && pic !== "making" ? new File([pic.blob], "alienbook.jpg", { type: "image/jpeg" }) : null;
  const canFile = !!file && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [file] });

  const line = text || title;
  const apps: { label: string; href: string; bg: string; icon: ReactNode }[] = [
    { label: "WhatsApp", href: `https://wa.me/?text=${enc(`${line}\n${url}`)}`, bg: "#25d366", icon: <path d="M12 3.2a8.7 8.7 0 0 0-7.5 13.1L3.3 20.7l4.5-1.2A8.7 8.7 0 1 0 12 3.2Zm-3.3 4.6c.2 0 .4 0 .5.4l.7 1.7c.1.2 0 .4-.1.6l-.5.6c-.2.2-.2.3 0 .6.7 1.1 1.6 2 2.9 2.5.3.1.4.1.6-.1l.7-.9c.2-.2.3-.2.6-.1l1.7.8c.3.1.4.2.4.4 0 1.200-1 2-2.100 2-1.700 0-3.500-1-4.800-2.300-1.200-1.200-2.200-2.900-2.200-4.200 0-1.100.8-2 1.600-2Z" /> },
    { label: "Telegram", href: `https://t.me/share/url?url=${enc(url)}&text=${enc(line)}`, bg: "#2aabee", icon: <path d="M20.700 4.300 3.500 11c-.8.300-.8 1.400 0 1.600l4.200 1.300 1.700 5.100c.2.600 1 .8 1.400.300l2.300-2.300 4.300 3.200c.5.400 1.200.1 1.300-.5L21.900 5.300c.2-.7-.5-1.300-1.200-1ZM9.900 14.700l-.4 2.600-1.100-3.800 8.400-5.600-6.900 6.800Z" /> },
    { label: "X", href: `https://x.com/intent/post?text=${enc(line)}&url=${enc(url)}`, bg: "#000", icon: <path d="M4 4h4.600l3.700 5.100L16.700 4H19l-5.600 6.500L20 20h-4.600l-4.100-5.600L6.400 20H4l6.100-7.200L4 4Zm3.200 1.700 9 12.600h1.100L8.300 5.700H7.200Z" /> },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`, bg: "#1877f2", icon: <path d="M13.500 21v-7.500h2.600l.4-3h-3V8.600c0-.9.300-1.500 1.500-1.500h1.600V4.400c-.3 0-1.200-.1-2.300-.1-2.300 0-3.800 1.400-3.800 3.900v2.300H8v3h2.500V21h3Z" /> },
    { label: "Email", href: `mailto:?subject=${enc(title)}&body=${enc(`${line}\n\n${url}`)}`, bg: "#6b7280", icon: null },
  ];
  const tile = "group flex w-[72px] shrink-0 flex-col items-center gap-1.5 text-[12px] font-medium leading-4 text-ab-text2";
  const disc = "flex h-14 w-14 items-center justify-center rounded-full transition-transform group-hover:scale-105 group-active:scale-95";

  return createPortal(
    <div className="ab-fade fixed inset-0 z-[90] flex items-end justify-center bg-black/60 md:items-center" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onClick={(e) => e.stopPropagation()}>
      <div ref={box} role="dialog" aria-modal="true" aria-label="Share" tabIndex={-1} className="ab-sheet relative flex max-h-[92dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-t-[28px] bg-ab-surf pb-[max(16px,env(safe-area-inset-bottom))] outline-none md:rounded-[28px]">
        <div className="flex items-center gap-2 px-5 pb-2 pt-4">
          {pic ? null : <span className="min-w-0 flex-1"><span className="block text-[20px] font-extrabold leading-6 text-ab-text">Share</span><span dir="auto" className="block truncate text-[14px] leading-5 text-ab-muted">{title}</span></span>}
          {pic ? <span className="flex-1 text-[20px] font-extrabold leading-6 text-ab-text">Picture for stories</span> : null}
          <button onClick={() => (pic ? setPic(null) : onClose())} aria-label={pic ? "Back" : "Close"} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-text/[0.07] text-ab-text hover:bg-ab-text/[0.12]"><X className="h-5 w-5" /></button>
        </div>

        {pic ? (
          <div className="flex min-h-0 flex-1 flex-col items-center px-5 pb-2">
            <div className="flex min-h-0 flex-1 items-center justify-center py-2" style={{ aspectRatio: "9 / 16", maxHeight: "60dvh" }}>
              {pic === "making" ? <Spinner size={7} /> : <img src={pic.url} alt="Your post as a picture" className="max-h-full rounded-2xl shadow-[0_8px_40px_rgba(0,0,0,.45)]" />}
            </div>
            {file ? (
              <div className="mt-3 flex w-full gap-2">
                <a href={(pic as { url: string }).url} download="alienbook.jpg" className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-full text-[16px] font-bold ${canFile ? "border border-ab-line2 text-ab-text" : "bg-ab-accent text-ab-onaccent!"}`}><Download className="h-5 w-5" />Save</a>
                {canFile ? <button onClick={() => { void navigator.share({ files: [file] }).catch(() => undefined); }} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-ab-accent text-[16px] font-bold text-ab-onaccent"><Send className="h-5 w-5" />Share picture</button> : null}
              </div>
            ) : null}
            <p className="mt-2 text-center text-[13px] leading-[18px] text-ab-muted">Made for Instagram stories and WhatsApp status.</p>
          </div>
        ) : (
          <div className="min-h-0 overflow-y-auto">
            {note ? <p className="mx-5 mb-2 rounded-xl bg-ab-surf2 px-3 py-2 text-[14px] leading-5 text-ab-text2">{note}</p> : null}
            {user ? (
              <>
                <div className="relative mx-5 mt-1">
                  <Search className="absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ab-muted" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Send to someone on Alienbook" aria-label="Search people" className="h-11 w-full rounded-full bg-ab-surf2 pl-11 pr-4 text-[16px] text-ab-text placeholder:text-ab-muted focus:outline-none focus:ring-2 focus:ring-ab-accent" />
                </div>
                <div role="group" aria-label="People" className="ab-noscroll mt-1.5 flex min-h-[100px] gap-1 overflow-x-auto px-4 pt-1.5">
                  {people === null && !found ? Array.from({ length: 5 }).map((_, i) => <span key={i} aria-hidden className="ab-skeleton mx-2 h-14 w-14 shrink-0 rounded-full" />) : null}
                  {row.map((p) => { const on = picked.some((x) => x.id === p.id); return (
                    <button key={p.id} onClick={() => toggle(p)} aria-pressed={on} aria-label={`Send to ${p.display_name}`} className={tile}>
                      <span className={`relative ${disc} ${on ? "ring-[3px] ring-ab-accent ring-offset-2 ring-offset-ab-surf" : ""}`}><span className="h-full w-full overflow-hidden rounded-full"><BeingAvatar being={p} /></span>{on ? <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><Check className="h-4 w-4" strokeWidth={3} /></span> : null}</span>
                      <span dir="auto" className={`w-full truncate text-center ${on ? "font-bold text-ab-text" : ""}`}>{p.display_name.split(" ")[0]}</span>
                    </button>); })}
                  {(found ?? people)?.length === 0 && !picked.length ? <p className="px-2 py-4 text-[15px] text-ab-muted">{found ? "No one by that name." : "People you follow and chat with will be here."}</p> : null}
                </div>
              </>
            ) : null}
            {picked.length ? (
              <div className="mx-5 mb-1 mt-2 flex gap-2">
                <input value={message} onChange={(e) => setMessage(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void send(); }} dir="auto" maxLength={500} placeholder="Add a message…" aria-label="Message" className="h-12 min-w-0 flex-1 rounded-full bg-ab-surf2 px-4 text-[16px] text-ab-text placeholder:text-ab-muted focus:outline-none focus:ring-2 focus:ring-ab-accent" />
                <button onClick={send} disabled={sending} className="flex h-12 min-w-[96px] items-center justify-center gap-2 rounded-full bg-ab-accent px-5 text-[16px] font-bold text-ab-onaccent disabled:opacity-60">{sending ? <Spinner size={5} /> : <><Send className="h-[18px] w-[18px]" />Send</>}</button>
              </div>
            ) : (
              <div className={`ab-noscroll flex gap-1 overflow-x-auto px-4 pb-2 pt-4 ${user ? "mt-2 border-t border-ab-line" : ""}`}>
                {picture ? <button onClick={make} className={tile}><span className={`${disc} bg-ab-accent text-ab-onaccent`}><ImageDown className="h-6 w-6" /></span><span>Picture</span></button> : null}
                <button onClick={copy} aria-label="Copy link" className={tile}><span className={`${disc} bg-ab-surf2 text-ab-text`}>{copied ? <Check className="h-6 w-6" /> : <Link2 className="h-6 w-6" />}</span><span>{copied ? "Copied" : "Copy link"}</span></button>
                {native ? <button onClick={() => { void navigator.share({ url, title, text: line }).then(() => closeRef.current()).catch(() => undefined); }} className={tile}><span className={`${disc} bg-ab-surf2 text-ab-text`}><Ellipsis className="h-6 w-6" /></span><span>More apps</span></button> : null}
                {apps.map((a) => <a key={a.label} href={a.href} target="_blank" rel="noopener noreferrer" onClick={onClose} className={tile}><span className={`${disc} text-white ${a.label === "X" ? "ring-1 ring-inset ring-white/20" : ""}`} style={{ background: a.bg }}>{a.icon ? <svg aria-hidden viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor">{a.icon}</svg> : <Mail className="h-6 w-6" />}</span><span>{a.label}</span></a>)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>, document.body);
}
