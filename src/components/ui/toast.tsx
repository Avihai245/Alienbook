"use client";
import { useSyncExternalStore } from "react";

// Toasts exactly as the design: lime pill bottom-center, newest last, max 3, 3.5s.
type Toast = { id: number; title: string; description?: string; tone: "info" | "error" };
let toasts: Toast[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(title: string, description?: string, tone: "info" | "error" = "info") {
  const t = { id: ++seq, title, description, tone };
  toasts = [...toasts, t].slice(-3);
  emit();
  setTimeout(() => { toasts = toasts.filter((x) => x.id !== t.id); emit(); }, tone === "error" ? 5000 : 3500);
}
toast.error = (title: string, description?: string) => toast(title, description, "error");

export function Toaster() {
  const list = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => toasts, () => toasts);
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-[100] flex flex-col items-center gap-2 px-4 md:bottom-6">
      {list.map((t) => (
        <div key={t.id} className={`animate-rise max-w-[420px] rounded-md px-4 py-3 shadow-[0_8px_24px_rgba(0,0,0,0.5)] ${t.tone === "error" ? "bg-ab-danger text-white" : "bg-ab-accent text-ab-onaccent"}`}>
          <p className="text-[15px] font-semibold leading-5">{t.title}</p>
          {t.description ? <p className={`mt-0.5 text-[13px] leading-4 ${t.tone === "error" ? "text-white/80" : "text-ab-onaccent/70"}`}>{t.description}</p> : null}
        </div>
      ))}
    </div>
  );
}
