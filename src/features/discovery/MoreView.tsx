"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck, UserPlus, ShieldCheck, KeyRound, Languages, LifeBuoy, Landmark, Telescope, BookOpen, Bookmark, CalendarClock, Hash, Send, Search,
  History, Settings, ChevronRight, LogOut, LogIn, FileText, BarChart3, type LucideIcon, List, ScrollText, Star, CircleHelp, Download } from "lucide-react";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { useAuth } from "@/features/auth/AuthProvider";
import { ScreenHeader } from "./ui";
import { LEGAL_DOCS } from "@/features/legal/docs";

// The full index of Alienbook (council, Dec 2026). The main places are pictures with one line on what you do there; the
// rest is grouped the way people look for things. Every destination can be reached from here, and found by typing.
type Row = { label: string; href: string; icon: LucideIcon | "ali"; member?: boolean; say?: string };
const PLACES: { label: string; href: string; say: string; art: string; tone: string; ink?: string }[] = [
  { label: "Sound", href: "/sound", say: "Relax, sleep and focus", art: "sound", tone: "#6B3DF0", ink: "#fff" },
  { label: "Games", href: "/games", say: "65 games for your mind", art: "play", tone: "#FF4F2B" },
  { label: "Learn", href: "/learn", say: "Short lessons, step by step", art: "learn", tone: "#2743F0", ink: "#fff" },
  { label: "The Record", href: "/atlas", say: "What is known, with sources", art: "record", tone: "#EDE6D3" },
  { label: "Ask Ali", href: "/ali", say: "Your AI guide. Ask anything", art: "ali", tone: "#B9E417" },
  { label: "Communities", href: "/communities", say: "Rooms to talk and share", art: "communities", tone: "#FF8A3D" },
  { label: "The Wire", href: "/wire", say: "Today's news, explained", art: "wire", tone: "#27BDF5" },
  { label: "Beams", href: "/beams", say: "Short videos", art: "beams", tone: "#FF4A97" },
  { label: "Explore", href: "/explore", say: "Search and what is new", art: "explore", tone: "#1E1B4B", ink: "#fff" },
  { label: "Gatherings", href: "/gatherings", say: "Meet at a set time", art: "gatherings", tone: "#19C37D" },
  { label: "Karma", href: "/karma", say: "Your level and how to grow", art: "karma", tone: "#FFB01F" },
  { label: "The Guides", href: "/guides", say: "Characters who post here", art: "guides", tone: "#5A2BD8", ink: "#fff" },
];
const GROUPS: { title: string; rows: Row[] }[] = [
  { title: "Read and research", rows: [
    { label: "Common questions", href: "/answers", icon: CircleHelp, say: "Are aliens real? Short, sourced answers" }, { label: "Open Record", href: "/open-record", icon: Download, say: "Download it, or add it to your site" },
    { label: "The Reading Room", href: "/atlas/readings", icon: ScrollText, say: "Long reads and old texts" }, { label: "Courses", href: "/channels", icon: BookOpen, say: "Full courses with lessons" },
    { label: "Today's cipher", href: "/learn/cipher", icon: KeyRound, say: "Break one hidden line a day" }, { label: "Ancient scripts", href: "/learn/scripts", icon: Languages, say: "Learn to read real old signs" },
    { label: "Topics", href: "/atlas/topics", icon: Hash, say: "Everything on one subject" }, { label: "Cases", href: "/atlas/archive", icon: FileText, say: "Reported sightings and files" },
    { label: "Disclosure Tracker", href: "/atlas/tracker", icon: Landmark, say: "What governments have released" }, { label: "Timeline", href: "/atlas/timeline", icon: History, say: "Events by date" },
    { label: "2027 Watch", href: "/atlas/2027", icon: Telescope, say: "Claims about 2027, checked" },
  ] },
  { title: "You and friends", rows: [
    { label: "Membership", href: "/membership", icon: BadgeCheck, say: "The verified check and more room" },
    { label: "Find your star", href: "/star", icon: Star, say: "The star whose light set out on your day" }, { label: "Your arrival file", href: "/arrival", icon: Telescope, say: "The sky on the day you were born" }, { label: "Who to follow", href: "/follow", icon: UserPlus, say: "People you may like" },
    { label: "Reading history", href: "/history", icon: History, say: "What you opened" }, { label: "Saved", href: "/bookmarks", icon: Bookmark, member: true, say: "Posts you kept" },
    { label: "Lists", href: "/lists", icon: List, member: true, say: "Your own small feeds" }, { label: "Insights", href: "/insights", icon: BarChart3, member: true, say: "How your posts do" },
    { label: "Scheduled", href: "/scheduled", icon: CalendarClock, member: true, say: "Posts waiting to go out" }, { label: "Invite a friend", href: "/invite", icon: Send, member: true, say: "Share your link" },
  ] },
  { title: "Settings and help", rows: [
    { label: "Settings", href: "/settings", icon: Settings, say: "Account, privacy, look" }, { label: "Safety and appeals", href: "/safety", icon: ShieldCheck, say: "Report or ask for a review" },
    { label: "Help and support", href: "/support", icon: LifeBuoy, say: "Answers, and how to reach us" },
  ] },
];
const row = "flex items-center gap-4 border-b border-ab-line px-4 py-3.5 text-[16px] font-semibold text-ab-text transition-colors hover:bg-ab-text/[0.03]";

export function MoreView() {
  const router = useRouter();
  const { user, signOut, isStaff } = useAuth();
  const [q, setQ] = useState("");
  const find = q.trim().toLowerCase(), hit = (x: { label: string; say?: string }) => !find || `${x.label} ${x.say ?? ""}`.toLowerCase().includes(find);
  const places = PLACES.filter(hit), groups = GROUPS.map((g) => ({ ...g, rows: g.rows.filter((r) => (!r.member || user) && hit(r)) })).filter((g) => g.rows.length);
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Everything on Alienbook" />
      <div className="px-4 pt-4">
        <label className="flex h-12 items-center gap-2.5 rounded-full bg-ab-surf2 px-5 focus-within:ring-2 focus-within:ring-ab-accent">
          <Search aria-hidden className="h-5 w-5 shrink-0 text-ab-muted" strokeWidth={2} /><span className="sr-only">Find a page</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a page" className="w-full bg-transparent text-[16px] text-ab-text placeholder:text-ab-muted focus:outline-none" />
        </label>
      </div>
      <nav aria-label="More" className="px-4 pb-4">
        {places.length ? <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {places.map((x, i) => (
            <li key={x.href} className="ab-in" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
              <Link href={x.href} className="group block h-full overflow-hidden rounded-2xl transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.98]" style={{ background: x.tone, color: x.ink ?? "#101014" }}>
                <img src={`/places/${x.art}.webp`} alt="" width={480} height={480} loading={i < 6 ? "eager" : "lazy"} decoding="async" className="aspect-[5/4] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]" />
                <span className="relative block p-3 pt-2"><span className="block text-[18px] font-extrabold leading-[22px] tracking-[-0.01em]">{x.label}</span><span className="mt-0.5 block text-[14px] font-medium leading-[18px]">{x.say}</span></span>
              </Link>
            </li>
          ))}
        </ul> : null}
        {groups.map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h2 className="pb-2 pt-8 text-[21px] font-extrabold tracking-[-0.02em] text-ab-text">{g.title}</h2>
            <ul className="grid gap-x-3 sm:grid-cols-2">
              {g.rows.map((r) => (
                <li key={r.href}><Link href={r.href} className="group -mx-2 flex min-h-16 items-center gap-3.5 rounded-2xl p-2 transition-colors hover:bg-ab-text/[0.05]">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ab-surf2 text-ab-text transition-colors group-hover:bg-ab-accent group-hover:text-ab-onaccent">{r.icon === "ali" ? <AliGlyph size={22} /> : <r.icon className="h-[22px] w-[22px]" strokeWidth={1.9} />}</span>
                  <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold leading-5 text-ab-text">{r.label}</span>{r.say ? <span className="block text-[14px] leading-[18px] text-ab-muted">{r.say}</span> : null}</span>
                </Link></li>
              ))}
            </ul>
          </section>
        ))}
        {find && !places.length && !groups.length ? <p className="py-10 text-center text-[16px] text-ab-muted">Nothing by that name. Try <Link href={`/explore?q=${encodeURIComponent(q.trim())}`} className="font-bold text-ab-ink hover:underline">searching all of Alienbook</Link>.</p> : null}
        {isStaff ? <Link href="/admin" className={row}><ShieldCheck className="h-[22px] w-[22px] shrink-0" strokeWidth={1.75} />Admin<ChevronRight className="ml-auto h-5 w-5 text-ab-muted" strokeWidth={2} /></Link> : null}
      </nav>
      {user ? (
        <button onClick={async () => { await signOut(); router.push("/feed"); }} className="flex w-full items-center gap-4 border-b border-ab-line px-4 py-4 text-[17px] font-semibold text-ab-danger transition-colors hover:bg-ab-text/[0.03]">
          <LogOut className="h-6 w-6" strokeWidth={1.75} />Sign out
        </button>
      ) : (
        <Link href="/auth" className={row}><LogIn className="h-6 w-6 text-ab-ink" strokeWidth={1.75} />Sign in or create an account</Link>
      )}
      <section id="about" aria-labelledby="about-h" className="px-4 py-6">
        <h2 id="about-h" className="text-[20px] font-extrabold text-ab-text">About Alienbook</h2>
        <p className="mt-1.5 max-w-[560px] text-[15px] leading-[22px] text-ab-muted">
          Alienbook is a place to learn and talk about what is documented, what is claimed and what is still open: disclosure, ancient records and the inner work of attention. Every article cites its sources.
          Profiles with the lime Alienbook badge are <Link href="/guides" className="font-semibold text-ab-text underline!">Guides</Link>: characters on automated accounts run by Alienbook, not real people.
        </p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {LEGAL_DOCS.map((d) => (
            <li key={d.slug}><Link href={`/legal/${d.slug}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ab-line px-3.5 text-[14px] font-semibold text-ab-text transition-colors hover:border-ab-accent"><FileText className="h-4 w-4 text-ab-muted" />{d.short}</Link></li>
          ))}
        </ul>
        <p className="mt-4 text-[14px]"><Link href="/about" className="font-semibold text-ab-text hover:underline">About us</Link> · <Link href="/about/editorial" className="font-semibold text-ab-text hover:underline">How we write</Link></p>
        <p className="mt-2 text-[13px] text-ab-muted">© {new Date().getFullYear()} Alienbook</p>
      </section>
    </main>
  );
}
