"use client";
// The door to today's Signal, on Home and in Games. On Home it leaves once the day is done.
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { finished, numberOf, signalOf } from "./signal";
import { useSignal } from "./useSignal";

export function SignalCard({ home = false, className = "" }: { home?: boolean; className?: string }) {
  const { day, rows, ready } = useSignal(), done = finished(rows);
  if (day == null || (home && (!ready || done))) return null;
  const first = signalOf(day)[0];
  return (
    <Link href="/signal" className={`group block rounded-3xl border border-white/15 bg-black p-5 text-white ${className}`}>
      <span className="block text-[14px] font-semibold text-white/75">The Daily Signal No. {numberOf(day)}</span>
      <span className="mt-1 block font-display text-[24px] font-extrabold leading-[28px] tracking-[-0.02em]">{done ? "See today's result" : "Which came first?"}</span>
      {done ? null : <span className="mt-1.5 block text-[16px] leading-[22px] text-white/85">{first.text}. That and four more: put them in order.</span>}
      <span className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent group-hover:bg-ab-accent-hover">{done ? "Open" : rows ? "Continue" : "Play today's"}<ArrowRight className="h-4 w-4" /></span>
    </Link>
  );
}
