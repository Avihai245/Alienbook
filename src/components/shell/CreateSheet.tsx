"use client";
import { useRouter } from "next/navigation";
import { ScanFace, X, Image as ImageIcon, Clapperboard, ListTodo, Wand2, PenLine } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose, createSheet, useCreateSheet } from "./compose-store";

export function CreateSheet() {
  const open = useCreateSheet();
  const { profile } = useAuth();
  const router = useRouter();
  if (!open) return null;
  const go = (fn: () => void) => () => { createSheet.close(); fn(); };
  const tile = "flex flex-col items-center gap-2 rounded-2xl border border-ab-line bg-ab-surf py-4 transition-all hover:-translate-y-0.5 hover:border-ab-accent active:scale-95";
  const tiles = [
    { label: "Avatar", sub: "Become a being", icon: ScanFace, on: () => router.push("/avatar") },
    { label: "Photo / Video", sub: "To your feed", icon: ImageIcon, on: () => compose.open({ pickMedia: true }) },
    { label: "Beam", sub: "Short video", icon: Clapperboard, on: () => router.push("/beams/create") },
    { label: "Poll", sub: "Ask the field", icon: ListTodo, on: () => compose.open({ poll: true }) },
    { label: "Editor", sub: "Filters, text, music", icon: Wand2, on: () => router.push("/create") },
    { label: "Text", sub: "Quick thought", icon: PenLine, on: () => compose.open() },
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm md:items-center" onClick={() => createSheet.close()}>
      <div role="dialog" aria-modal="true" aria-label="Create" onClick={(e) => e.stopPropagation()} className="w-full max-w-[520px] rounded-t-3xl border border-ab-line bg-ab-bg p-5 pb-8 shadow-2xl md:rounded-3xl md:pb-5">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-ab-line2 md:hidden" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[20px] font-extrabold text-ab-text">Create</h2>
          <button onClick={() => createSheet.close()} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><X className="h-5 w-5" /></button>
        </div>
        <button onClick={go(() => compose.open())} className="mb-3 flex w-full items-center gap-3 rounded-2xl border border-ab-line bg-ab-surf px-4 py-3 text-left transition-colors hover:border-ab-accent">
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={profile} /></div>
          <span className="flex-1 text-[16px] text-ab-muted">What&apos;s happening?</span>
          <span className="rounded-full bg-ab-accent px-4 py-1.5 text-[14px] font-bold text-ab-onaccent">Post</span>
        </button>
        <div className="grid grid-cols-3 gap-2.5">
          {tiles.map((t) => (
            <button key={t.label} onClick={go(t.on)} className={tile}>
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ab-accent/15 text-ab-accent"><t.icon className="h-5 w-5" strokeWidth={2} /></span>
              <span className="text-[14px] font-bold text-ab-text">{t.label}</span>
              <span className="text-[12px] text-ab-muted">{t.sub}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
