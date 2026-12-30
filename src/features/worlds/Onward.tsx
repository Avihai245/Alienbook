"use client";
// Where to go after the game: back to Alienbook, on to another game, or to the people you know. Shown when you leave
// the game and under its first screen, so there is always one clear way out.
import Link from "next/link";
import { ArrowRight, Gamepad2, Mail, Search, Users, type LucideIcon } from "lucide-react";
import { AlienbookLogo } from "@/components/brand/AlienbookLogo";

const NEXT: [string, string][] = [["runner", "Void Runner"], ["breaker", "Orbit Breaker"], ["snake", "Serpent Grid"], ["merge", "Merge"]];
const PLACES: [string, string, LucideIcon][] = [["/explore", "Explore", Search], ["/communities", "Communities", Users], ["/messages", "Messages", Mail]];
const ring = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70";

/** `replace`: the running game added a step of its own to the browser's history, so leaving takes its place. */
export function Onward({ replace = false, short = false }: { replace?: boolean; short?: boolean }) {
  return (
    <div>
      <Link replace={replace} href="/feed" className={`group flex min-h-[68px] items-center gap-3.5 rounded-2xl bg-white px-4 py-3 text-[#0b0e0a] transition-transform active:scale-[0.98] ${ring}`}>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0b0e0a]"><AlienbookLogo size={30} /></span>
        <span className="min-w-0 flex-1"><span className="block text-[18px] font-extrabold leading-6">Back to Alienbook</span><span className="block text-[14px] font-semibold leading-5 text-black/65">Your home feed</span></span>
        <ArrowRight aria-hidden className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" />
      </Link>
      <Link replace={replace} href="/games" className={`group mt-2.5 flex min-h-[60px] items-center gap-3.5 rounded-2xl bg-white/12 px-4 py-2.5 transition-transform hover:bg-white/20 active:scale-[0.98] ${ring}`}>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center"><Gamepad2 className="h-7 w-7 text-[#d3f82b]" /></span><span className="min-w-0 flex-1 text-[18px] font-extrabold">All games</span><ArrowRight aria-hidden className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" />
      </Link>
      {short ? null : <>
        <ul className="mt-2.5 grid grid-cols-4 gap-2.5" aria-label="Quick games">{NEXT.map(([k, n]) => <li key={k}><Link replace={replace} href={`/games?game=${k}`} className={`group block rounded-2xl ${ring}`}><span className="block aspect-square overflow-hidden rounded-2xl bg-white/10"><img src={`/games/${k}.webp`} alt="" width={640} height={640} loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" /></span><span className="mt-1.5 block text-[13px] font-bold leading-4">{n}</span></Link></li>)}</ul>
        <ul className="mt-3.5 grid grid-cols-3 gap-2.5">{PLACES.map(([to, n, I]) => <li key={to}><Link replace={replace} href={to} className={`flex h-12 items-center justify-center gap-1.5 rounded-full bg-white/12 px-2 text-[14px] font-bold hover:bg-white/20 ${ring}`}><I aria-hidden className="h-4 w-4 shrink-0 max-[400px]:hidden" />{n}</Link></li>)}</ul>
      </>}
    </div>
  );
}
