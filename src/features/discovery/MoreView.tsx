"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AudioLines, BadgeCheck, UserPlus, ShieldCheck, Gamepad2, Activity, LifeBuoy, Newspaper, Landmark, Telescope, GraduationCap, BookOpen,
  Users, CalendarDays, Clapperboard, Send, Bookmark, CalendarClock, Hash,
  History, Settings, ChevronRight, LogOut, LogIn, FileText, BarChart3, type LucideIcon, List, ScrollText, Sparkles } from "lucide-react";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { useAuth } from "@/features/auth/AuthProvider";
import { ScreenHeader } from "./ui";
import { LEGAL_DOCS } from "@/features/legal/docs";

// The full index of Alienbook, grouped the way people look for things (council, Dec 2026). Short screens keep only
// the most-used rail entries, so every destination can always be reached from here.
type Row = { label: string; href: string; icon: LucideIcon | "ali"; member?: boolean };
const GROUPS: { title: string; rows: Row[] }[] = [
  { title: "Practice", rows: [
    { label: "Sound", href: "/sound", icon: AudioLines }, { label: "Games", href: "/games", icon: Gamepad2 },
    { label: "Your arrival file", href: "/arrival", icon: Telescope },
  ] },
  { title: "Knowledge", rows: [
    { label: "The Wire", href: "/wire", icon: Newspaper }, { label: "The Record", href: "/atlas", icon: Landmark }, { label: "The Reading Room", href: "/atlas/readings", icon: ScrollText }, { label: "Topics", href: "/atlas/topics", icon: Hash }, { label: "Disclosure Tracker", href: "/atlas/tracker", icon: Landmark },
    { label: "Timeline", href: "/atlas/timeline", icon: History }, { label: "Cases", href: "/atlas/archive", icon: FileText },
    { label: "2027 Watch", href: "/atlas/2027", icon: Telescope }, { label: "Learn", href: "/learn", icon: GraduationCap },
    { label: "Courses", href: "/channels", icon: BookOpen }, { label: "Ask Ali", href: "/ali", icon: "ali" },
  ] },
  { title: "Community", rows: [
    { label: "Communities", href: "/communities", icon: Users }, { label: "Gatherings", href: "/gatherings", icon: CalendarDays },
    { label: "Beams", href: "/beams", icon: Clapperboard }, { label: "Who to follow", href: "/follow", icon: UserPlus }, { label: "The Guides", href: "/guides", icon: Sparkles },
    { label: "Invite a friend", href: "/invite", icon: Send, member: true },
  ] },
  { title: "You", rows: [
    { label: "Membership", href: "/membership", icon: BadgeCheck },
    { label: "Saved", href: "/bookmarks", icon: Bookmark, member: true }, { label: "Reading history", href: "/history", icon: History },
    { label: "Karma", href: "/karma", icon: Activity }, { label: "Insights", href: "/insights", icon: BarChart3, member: true },
    { label: "Lists", href: "/lists", icon: List, member: true }, { label: "Scheduled", href: "/scheduled", icon: CalendarClock, member: true },
  ] },
  { title: "Settings and help", rows: [
    { label: "Settings", href: "/settings", icon: Settings }, { label: "Safety and appeals", href: "/safety", icon: ShieldCheck },
    { label: "Help and support", href: "/support", icon: LifeBuoy },
  ] },
];
const row = "flex items-center gap-4 border-b border-ab-line px-4 py-3.5 text-[16px] font-semibold text-ab-text transition-colors hover:bg-ab-text/[0.03]";

export function MoreView() {
  const router = useRouter();
  const { user, signOut, isStaff } = useAuth();
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="More" />
      <nav aria-label="More">
        {GROUPS.map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h2 className="px-4 pb-1 pt-5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-ab-muted">{g.title}</h2>
            {g.rows.filter((r) => !r.member || user).map((r) => (
              <Link key={r.href} href={r.href} className={row}>
                {r.icon === "ali" ? <AliGlyph size={22} /> : <r.icon className="h-[22px] w-[22px] shrink-0" strokeWidth={1.75} />}{r.label}<ChevronRight className="ml-auto h-5 w-5 text-ab-muted" strokeWidth={2} />
              </Link>
            ))}
          </section>
        ))}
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
