"use client";
// The bar on top of the pages outside the app (landing, arrival), and the Join link. An invite code on the address
// (?ref=…) is carried through to sign-up, so the member who shared the link is credited.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { AlienbookLogo } from "@/components/brand/AlienbookLogo";
import { useAuth } from "@/features/auth/AuthProvider";

export function JoinLink({ children, className = "h-14 px-8 text-[17px]" }: { children: ReactNode; className?: string }) {
  const [ref, setRef] = useState("");
  const { user } = useAuth();
  useEffect(() => { setRef((new URLSearchParams(location.search).get("ref") ?? "").trim().slice(0, 40)); }, []);
  return <Link href={user ? "/feed" : `/auth?mode=signup${ref ? `&ref=${encodeURIComponent(ref)}` : ""}`} className={`inline-flex items-center justify-center rounded-full bg-[#d3f82b] font-bold text-black transition-colors hover:bg-[#c2e620] ${className}`}>{user ? "Open Alienbook" : children}</Link>;
}

export function GuestTop() {
  const { user } = useAuth();
  return (
    <header className="relative z-20 mx-auto flex h-[76px] w-full max-w-[1240px] items-center gap-3 px-5 sm:px-8">
      <Link href="/" aria-label="Alienbook" className="flex items-center gap-2.5 text-white hover:text-white"><AlienbookLogo size={34} /><span className="text-[23px] font-extrabold tracking-[-0.03em]"><span className="text-[#d3f82b]">A</span>lienbook</span></Link>
      <span className="flex-1" />
      {user ? null : <Link href="/auth" className="flex h-11 items-center whitespace-nowrap px-3 text-[16px] font-bold text-white hover:underline">Sign in</Link>}
      <span className="hidden sm:block"><JoinLink className="h-11 whitespace-nowrap px-5 text-[15px]">Join free</JoinLink></span>
    </header>
  );
}
