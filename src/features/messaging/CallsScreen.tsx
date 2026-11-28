"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PhoneOff } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { CenterSpinner } from "@/components/ui/Spinner";
import { featureEnabled } from "./api";

/**
 * /calls (design M:1334-1351). WebRTC calling needs TURN infrastructure that doesn't exist, so the
 * screen shows an honest state driven by app_settings features.calls. No ringing, no fake history.
 */
export function CallsScreen() {
  const { user, loading } = useAuth();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => { featureEnabled("features.calls").then(setEnabled).catch(() => setEnabled(false)); }, []);

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 flex min-h-[53px] items-center justify-between border-b border-ab-line bg-ab-bg/80 px-4 py-2 backdrop-blur-xl md:top-0">
        <div><h1 className="text-[20px] font-bold leading-6 text-ab-text">Calls</h1><p className="text-[13px] text-ab-muted">Voice and video, identity by account — no phone number</p></div>
      </div>
      {loading || enabled === null ? <CenterSpinner /> : !user ? (
        <div className="px-6 py-12">
          <p className="text-[26px] font-extrabold text-ab-text">Sign in to make calls</p>
          <Link href="/auth?next=%2Fcalls" className="mt-5 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent">Sign in</Link>
        </div>
      ) : (
        <div className="mx-auto max-w-[420px] px-6 py-16">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ab-surf2 text-ab-ink"><PhoneOff className="h-6 w-6" strokeWidth={1.75} /></span>
          <p className="mt-5 text-[31px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">Voice and video calls are coming soon</p>
          <p className="mt-2 text-[15px] leading-5 text-ab-muted">
            {enabled
              ? "Calling is switched on for Alienbook, but this version of the app can't place calls yet."
              : "Calls need relay servers that aren't live yet. Until then, nobody can be called from Alienbook — send an encrypted message or a voice note instead."}
          </p>
          <Link href="/messages" className="mt-7 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover">Open Chat</Link>
        </div>
      )}
    </main>
  );
}
