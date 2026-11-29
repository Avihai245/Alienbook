"use client";
import { useEffect, useState } from "react";

export function ConfirmDialog({ open, onClose, title, body, confirmLabel, danger, onConfirm }: {
  open: boolean; onClose: () => void; title: string; body?: string; confirmLabel: string; danger?: boolean; onConfirm: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-ab-muted/40 px-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="alertdialog" aria-modal="true" aria-label={title} className="w-full max-w-[320px] rounded-2xl bg-ab-bg p-8">
        <h2 className="text-[20px] font-bold leading-6 text-ab-text">{title}</h2>
        {body ? <p className="mt-2 text-[15px] leading-5 text-ab-muted">{body}</p> : null}
        <button autoFocus disabled={busy} onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); onClose(); } }}
          className={`mt-6 h-11 w-full rounded-full text-[15px] font-bold transition-colors disabled:opacity-60 ${danger ? "bg-ab-danger text-white hover:opacity-90" : "bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover"}`}>{busy ? "Working…" : confirmLabel}</button>
        <button onClick={onClose} className="mt-3 h-11 w-full rounded-full border border-ab-line2 text-[15px] font-bold text-ab-text">Cancel</button>
      </div>
    </div>
  );
}
