"use client";
import Link from "next/link";
import { Coins } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { useCredits } from "./credits";

/** Small balance pill that links to the credits page. */
export function CreditsBadge({ className = "" }: { className?: string }) {
  const { user } = useAuth();
  const c = useCredits(!!user);
  if (!user || !c) return null;
  return (
    <Link href="/credits" aria-label={`${c.balance} credits`} className={`inline-flex h-8 items-center gap-1.5 rounded-full border border-ab-accent/50 bg-ab-accent/10 px-3 text-[13px] font-bold tabular-nums text-ab-text hover:bg-ab-accent/20 ${className}`}>
      <Coins className="h-4 w-4 text-ab-ink" />{c.balance.toLocaleString()}
      {!c.daily_claimed ? <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ab-accent" /> : null}
    </Link>
  );
}
