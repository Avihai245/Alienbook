"use client";
// A short, friendly "what is this place" strip shown the first time a being opens each main area. One line of
// what it is, one of what to do first, with a lineage portrait. Dismissed per area on this device.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import type { SpeciesKey } from "@/features/species/species";

type Guide = { title: string; what: string; first: string; href?: string; cta?: string; face: SpeciesKey };
const GUIDES: Record<string, Guide> = {
  "/feed": { title: "Home", what: "Transmissions from beings you follow and what is resonating across Alienbook.", first: "Answer today’s Daily Signal to post your first transmission.", face: "pleiadian" },
  "/communities": { title: "Communities", what: "Circles for each lineage and topic, with their own feed and rules.", first: "Join your lineage’s circle first, then one topic you love.", face: "lyran" },
  "/channels": { title: "Academy", what: "Courses on the sky, the lineages, the mind, dreams and our origins, with narration.", first: "Start with a five-minute lesson. Your progress is saved.", face: "arcturian" },
  "/atlas": { title: "The Atlas", what: "Every lineage, the full disclosure record and the road to 2027, with each claim labelled.", first: "Not sure who you are? Take the Lineage Reading.", href: "/reading", cta: "Take the reading", face: "anunnaki" },
  "/gatherings": { title: "Gatherings", what: "Meditations, sky-watches and circles, online or near you.", first: "Tap Going on one this week, or host your own on the next full moon.", href: "/gatherings/new", cta: "Host a gathering", face: "hathor" },
  "/sound": { title: "Breath & Sound", what: "Live-generated tones for calm, sleep, focus and energy. Headphones make the beat work.", first: "Pick how you want to feel, press play, and open the player to breathe with the mandala.", face: "sirian" },
  "/games": { title: "Games", what: "Short brain games for memory, focus and reflexes, with a leaderboard.", first: "Play one round of anything. Two minutes a day is enough.", face: "grey" },
  "/avatar": { title: "Avatar studio", what: "Turn your photo into your lineage, then shoot photo kits of your character to post.", first: "Step 1: confirm your lineage. Step 2: upload one clear photo of your face.", face: "andromedan" },
  "/messages": { title: "Messages", what: "Private, end-to-end encrypted chats. Only you and the other being can read them.", first: "Tap the pencil to start a chat with someone you follow.", face: "nordic" },
  "/bookmarks": { title: "Bookmarks", what: "Everything you saved to your Codex, only visible to you.", first: "Tap the bookmark on any transmission to keep it here.", face: "blue_avian" },
  "/ali": { title: "Ali", what: "Alienbook’s assistant: ask about lineages, lessons, practices or how anything here works.", first: "Try: “Help me write my first transmission.”", face: "essassani" },
  "/creator": { title: "Creator Studio", what: "Your posts, reach and tools in one place.", first: "Post three times this week to see your first insights.", face: "orion" },
};
const KEY = "alienbook_guides_seen";
const read = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } };

export function PageGuide() {
  const pathname = usePathname();
  const route = pathname === "/" ? "/feed" : pathname;
  const g = GUIDES[route];
  const [show, setShow] = useState(false);
  useEffect(() => { setShow(!!g && !read().includes(route)); }, [route, g]);
  if (!g || !show) return null;
  const dismiss = () => { setShow(false); try { localStorage.setItem(KEY, JSON.stringify([...new Set([...read(), route])])); } catch { /* ignore */ } };
  return (
    <aside aria-label={`About ${g.title}`} className="flex items-center gap-3 border-b border-ab-line bg-gradient-to-r from-ab-accent/[0.10] to-transparent px-4 py-3 md:border-x">
      <span className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl ring-1 ring-ab-accent/50"><LineagePhoto species={g.face} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] leading-5 text-ab-text"><b>{g.title}.</b> {g.what}</p>
        <p className="mt-0.5 text-[13px] leading-5 text-ab-muted"><b className="text-ab-ink">Start here:</b> {g.first}{g.href ? <> <Link href={g.href} onClick={dismiss} className="font-bold text-ab-ink underline underline-offset-2">{g.cta}</Link></> : null}</p>
      </div>
      <button onClick={dismiss} aria-label={`Dismiss the ${g.title} guide`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08]"><X className="h-4 w-4" /></button>
    </aside>
  );
}
