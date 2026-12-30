"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** Accessible dialog in the design language: full-screen on mobile, 600px card on desktop. */
export function Modal({ open, onClose, title, children, width = 600, footer, labelledBy }: {
  open: boolean; onClose: () => void; title?: string; children: ReactNode; width?: number; footer?: ReactNode; labelledBy?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Callers pass inline onClose functions. The open/close effect below must run once per opening, not on every parent
  // render: re-running it restored focus to the element focused before the dialog opened and then moved it to the Close
  // button 30 ms later — after every keystroke in a field whose state lives in the parent (only the first character
  // was typed; Enter in a field could then "click" Close and discard the dialog).
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", onKey);
    // Initial focus: an explicit autofocus, else the first field, else the first button (the Close button comes first in
    // document order, so a plain "textarea,input,button" query would always land on Close).
    const t = setTimeout(() => {
      const root = ref.current; if (!root) return;
      const first = (sel: string) => [...root.querySelectorAll<HTMLElement>(sel)].find((el) => el.getClientRects().length > 0) ?? null;   // visible only (hidden file inputs can't take focus)
      const pick = first("[autofocus]") ?? first("textarea:not([disabled]),input:not([type=hidden]):not([disabled]),select:not([disabled])") ?? first("button:not([disabled])");
      pick?.focus();
    }, 30);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); clearTimeout(t); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open]);
  if (!open) return null;
  return (
    <div className="ab-fade fixed inset-0 z-50 flex items-start justify-center bg-ab-muted/40 md:pt-[5vh]" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={labelledBy ? undefined : title} aria-labelledby={labelledBy}
        className="ab-dialog flex h-full w-full flex-col overflow-hidden bg-ab-bg md:h-auto md:max-h-[90vh] md:rounded-2xl" style={{ maxWidth: width }}>
        <div className="flex h-[53px] shrink-0 items-center gap-6 px-4">
          <button onClick={onClose} aria-label="Close" className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.1]"><X className="h-5 w-5" strokeWidth={2} /></button>
          {title ? <h2 className="truncate text-[20px] font-bold leading-6 text-ab-text">{title}</h2> : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer ? <div className="shrink-0 border-t border-ab-line px-4 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}
