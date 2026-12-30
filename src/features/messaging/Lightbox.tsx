"use client";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Download, X } from "lucide-react";

/** A photo from the chat, full screen, without leaving the conversation. */
export function Lightbox({ url, name, onClose }: { url: string; name: string; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    close.current?.focus();
    return () => { document.removeEventListener("keydown", k); prev?.focus?.(); };
  }, [onClose]);
  const btn = "flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70";
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Photo" className="ab-fade fixed inset-0 z-[80] flex items-center justify-center bg-black/95" onClick={onClose}>
      <img src={url} alt={name ? `Photo: ${name}` : "Photo"} onClick={(e) => e.stopPropagation()} className="max-h-full max-w-full object-contain" />
      <div className="absolute inset-x-3 top-[max(12px,env(safe-area-inset-top))] flex justify-between" onClick={(e) => e.stopPropagation()}>
        <button ref={close} type="button" onClick={onClose} aria-label="Close photo" className={btn}><X className="h-5 w-5" strokeWidth={2} /></button>
        <a href={url} download={name || "photo"} aria-label="Save photo" className={btn}><Download className="h-5 w-5" strokeWidth={2} /></a>
      </div>
    </div>, document.body);
}
