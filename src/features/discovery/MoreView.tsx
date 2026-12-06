"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AudioLines, Rocket, UserPlus, Phone, ShieldCheck, Users, Heart, ShoppingBag, Sparkles, Gamepad2, Activity, Bookmark,
  History, Megaphone, ScanFace, Settings, ChevronRight, LogOut, LogIn, FileText, BarChart3, type LucideIcon,
} from "lucide-react";
import { NAV_V2 } from "@/components/shell/nav";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { useAuth } from "@/features/auth/AuthProvider";
import { ScreenHeader } from "./ui";
import { LEGAL_DOCS } from "@/features/legal/docs";

// moreLinks from the design (S:4662), same order, labels and icons.
const LINKS: [string, string, LucideIcon][] = [
  ["Spaces", "/spaces", AudioLines], ["Creator Studio", "/creator", Rocket], ["Follow people", "/follow", UserPlus], ["Calls", "/calls", Phone],
  ["Safety", "/safety", ShieldCheck], ["Communities", "/communities", Users], ["Soul Match", "/dating", Heart], ["Shop", "/shop", ShoppingBag],
  ["Creators", "/creators", Sparkles], ["Invite", "/invite", UserPlus], ["Games", "/games", Gamepad2], ["Frequency", "/karma", Activity],
  ["Bookmarks", "/bookmarks", Bookmark], ["History", "/history", History], ["Ads Studio", "/ads", Megaphone], ["Avatar studio", "/avatar", ScanFace],
  ["Settings", "/settings", Settings],
];
// Everything in the navigation rail is also listed here: on short screens the rail keeps only its most-used
// entries (see AppShell), so this page is where every destination can always be reached.
const HERE = new Set(LINKS.map(([, href]) => href));
const FROM_RAIL = NAV_V2.filter((n) => !HERE.has(n.to) && n.to !== "/more");
const row = "flex items-center gap-4 border-b border-ab-line px-4 py-4 text-[17px] font-semibold text-ab-text transition-colors hover:bg-ab-text/[0.03]";

export function MoreView() {
  const router = useRouter();
  const { user, profile, signOut, isStaff } = useAuth();
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="More" />
      <nav aria-label="More">
        {FROM_RAIL.filter((n) => !n.staff || isStaff).map((n) => (
          <Link key={n.to} href={n.to === "/profile" && profile ? `/profile/${profile.handle}` : n.to} className={row}>
            {n.icon === "ali" ? <AliGlyph size={24} /> : <n.icon className="h-6 w-6 shrink-0" strokeWidth={1.75} />}{n.label}<ChevronRight className="ml-auto h-5 w-5 text-ab-muted" strokeWidth={2} />
          </Link>
        ))}
        <Link href="/insights" className={row}><BarChart3 className="h-6 w-6 shrink-0" strokeWidth={1.75} />Insights<ChevronRight className="ml-auto h-5 w-5 text-ab-muted" strokeWidth={2} /></Link>
        {LINKS.map(([label, href, I]) => (
          <Link key={href} href={href} className={row}><I className="h-6 w-6 shrink-0" strokeWidth={1.75} />{label}<ChevronRight className="ml-auto h-5 w-5 text-ab-muted" strokeWidth={2} /></Link>
        ))}
      </nav>
      {user ? (
        <button onClick={async () => { await signOut(); router.push("/"); }} className="flex w-full items-center gap-4 border-b border-ab-line px-4 py-4 text-[17px] font-semibold text-ab-danger transition-colors hover:bg-ab-text/[0.03]">
          <LogOut className="h-6 w-6" strokeWidth={1.75} />Sign out
        </button>
      ) : (
        <Link href="/auth" className={row}><LogIn className="h-6 w-6 text-ab-ink" strokeWidth={1.75} />Sign in or create an account</Link>
      )}
      <section id="about" aria-labelledby="about-h" className="px-4 py-6">
        <h2 id="about-h" className="text-[20px] font-extrabold text-ab-text">About Alienbook</h2>
        <p className="mt-1.5 max-w-[560px] text-[15px] leading-[22px] text-ab-muted">
          Alienbook is a social network for every being: post transmissions, follow beings across lineages, join communities and talk in end-to-end encrypted direct messages.
          Profiles marked <b className="font-semibold text-ab-text">Guide</b> are automated and are not real people.
        </p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {LEGAL_DOCS.map((d) => (
            <li key={d.slug}><Link href={`/legal/${d.slug}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ab-line px-3.5 text-[14px] font-semibold text-ab-text transition-colors hover:border-ab-accent"><FileText className="h-4 w-4 text-ab-muted" />{d.short}</Link></li>
          ))}
        </ul>
        <p className="mt-4 text-[13px] text-ab-muted">© {new Date().getFullYear()} Alienbook</p>
      </section>
    </main>
  );
}
