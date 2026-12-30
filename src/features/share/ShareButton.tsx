"use client";
// Share a page: copy the link, post it on X, send it on WhatsApp or Telegram, or use the phone's own share sheet.
// The links open those services with the text filled in; nothing is sent until the person sends it there.
import { useEffect, useRef, useState } from "react";
import { Check, Link2, Share } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { useInviteUrl } from "./invite";

const enc = encodeURIComponent;

/** `up` opens the menu above the button; `direct` goes straight to the phone's own share sheet where there is one. */
export function ShareButton({ url: page, text, className = "", compact = false, up = false, direct = false, label = "Share" }: { url: string; text: string; className?: string; compact?: boolean; up?: boolean; direct?: boolean; label?: string }) {
  const { url, prepare } = useInviteUrl(page);
  const [open, setOpen] = useState(false), [right, setRight] = useState(compact);
  const [copied, setCopied] = useState(false);
  const [native, setNative] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { setNative(typeof navigator !== "undefined" && typeof navigator.share === "function"); }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);

  const press = () => {
    if (direct && native && matchMedia("(pointer: coarse)").matches) { void navigator.share({ text, url }).catch(() => undefined); return; }
    const b = box.current?.getBoundingClientRect(); if (b) setRight(compact || b.left + 240 > document.documentElement.clientWidth);
    setOpen((v) => !v);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); toast("Link copied"); setTimeout(() => setCopied(false), 1600); } catch { toast.error("Couldn't copy the link"); }
    setOpen(false);
  };
  const links = [
    { label: "Post on X", href: `https://x.com/intent/post?text=${enc(text)}&url=${enc(url)}` },
    { label: "Send on WhatsApp", href: `https://wa.me/?text=${enc(`${text} ${url}`)}` },
    { label: "Send on Telegram", href: `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}` },
  ];
  const item = "flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.05]";

  return (
    <div ref={box} className={`relative inline-flex ${className}`}>
      <button type="button" onPointerDown={prepare} onFocus={prepare} onClick={press} aria-haspopup="menu" aria-expanded={open} aria-label={compact ? label : undefined} title={compact ? label : undefined}
        className={compact ? "flex h-9 w-9 items-center justify-center rounded-full border border-ab-line2 text-ab-text transition-colors hover:bg-ab-text/[0.08]" : "inline-flex h-11 items-center gap-2 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06]"}>
        {copied ? <Check className="h-[18px] w-[18px] text-ab-ink" /> : <Share className="h-[18px] w-[18px]" strokeWidth={2} />}{compact ? null : label}
      </button>
      {open ? (
        <div role="menu" aria-label="Share" className={`absolute ${right ? "right-0" : "left-0"} ${up ? "bottom-full mb-2" : "top-full mt-2"} z-50 w-[230px] overflow-hidden rounded-xl border border-ab-line bg-ab-bg py-1 shadow-[0_0_15px_rgba(255,255,255,0.2),0_0_3px_1px_rgba(255,255,255,0.15)]`}>
          <button role="menuitem" onClick={copy} className={item}><Link2 className="h-[18px] w-[18px]" strokeWidth={2} />Copy link</button>
          {links.map((l) => <a key={l.label} role="menuitem" href={l.href} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)} className={item}>{l.label}</a>)}
          {native ? <button role="menuitem" onClick={async () => { setOpen(false); try { await navigator.share({ title: text, url }); } catch { /* dismissed */ } }} className={item}>More options…</button> : null}
        </div>
      ) : null}
    </div>
  );
}
