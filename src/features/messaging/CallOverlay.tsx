"use client";
import { useEffect, useRef } from "react";
import { PhoneOff } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import type { Profile } from "@/lib/types";

/**
 * Design call overlay (M:2728-2742) in an honest state: calling needs TURN relay servers that don't
 * exist yet (app_settings features.calls = false), so nobody is rung and nothing is simulated.
 */
export function CallOverlay({ peer, kind, onClose }: { peer: Pick<Profile, "display_name" | "handle" | "avatar_url" | "species" | "aura_color">; kind: "audio" | "video"; onClose: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => { document.removeEventListener("keydown", k); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={`${kind === "video" ? "Video" : "Voice"} call`} className="fixed inset-0 z-[90] flex flex-col bg-black text-white">
      <div className="relative flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
        <span className="h-24 w-24 overflow-hidden rounded-full bg-white/10"><BeingAvatar being={peer} size="lg" /></span>
        <p className="text-[28px] font-extrabold">{peer.display_name}</p>
        <p className="text-[15px] text-white/70">{kind === "video" ? "Video" : "Voice"} calls are coming soon</p>
        <p className="max-w-[360px] text-[13px] text-white/50">Calls need relay servers that aren&apos;t live yet, so @{peer.handle} is not being called. Send an encrypted message or a voice note instead.</p>
      </div>
      <div className="relative flex justify-center gap-5 pb-12">
        <button ref={ref} type="button" onClick={onClose} aria-label="Close" className="flex h-16 w-16 items-center justify-center rounded-full bg-[#ff4d5e]"><PhoneOff className="h-7 w-7" strokeWidth={2} /></button>
      </div>
    </div>
  );
}
