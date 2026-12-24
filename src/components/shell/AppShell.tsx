"use client";
import { CreditsBadge } from "@/features/credits/CreditsBadge";
import { CreationDock } from "@/features/avatar/CreationDock";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Feather, Plus, CalendarClock, Moon, Sun, MoreHorizontal, Settings, X, Bell, LogOut, MessageCircle, User, PenLine, Bookmark, BarChart3, ShieldCheck, LifeBuoy, WifiOff, Timer, type LucideIcon } from "lucide-react";
import { AlienbookLogo } from "@/components/brand/AlienbookLogo";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { SpaceBackground } from "./SpaceBackground";
import { DeviceKeyProvider } from "@/features/messaging/useDeviceKey";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { useAuth } from "@/features/auth/AuthProvider";
import { useTheme } from "@/features/auth/theme";
import { RightRail } from "@/features/feed/RightRail";
import { GuestBar } from "@/features/feed/GuestBar";
import { NAV_GROUP_LABEL, NAV_V2, TABS_GUEST, TABS_MEMBER, isActive, type NavGroup, type NavItem } from "./nav";
import { createSheet } from "./compose-store";
import { NotificationsDropdown } from "./NotificationsDropdown";
import { ComposeModal } from "@/features/posts/ComposeModal";
import { CreateSheet } from "./CreateSheet";

function badgeFor(item: NavItem, unread: { notifications: number; messages: number; message_requests: number }) {
  if (item.badge === "notifications") return unread.notifications;
  if (item.badge === "messages") return unread.messages + unread.message_requests;
  return 0;
}

function NavIcon({ item, active, size = 26 }: { item: NavItem; active: boolean; size?: number }) {
  if (item.icon === "ali") return <AliGlyph size={size} still />;
  const I = item.icon;
  return <I style={{ width: size, height: size }} strokeWidth={active ? 2.5 : 1.75} />;
}

// The desktop rail must fit the screen without a hidden scroll area (1440×900, 1280×720 …). Frequently used
// destinations are always in the rail; the others appear, in this order, only when the screen is tall enough
// and are otherwise reached from "More" (MoreView lists every rail destination, so nothing is ever lost).
const RAIL_ALWAYS = new Set(["/feed", "/explore", "/wire", "/atlas", "/learn", "/notifications", "/messages", "/communities", "/profile", "/more", "/admin"]);
const RAIL_BY_PRIORITY = ["/ali", "/bookmarks"];
// Rail height = 270 px of logo, Post button, theme switch and account chip + 52 px per entry. Entry number n
// (1-based) is shown from a viewport height of 270 + 52 × n. Static strings so Tailwind generates them.
const SHOW_FROM: Record<number, string> = {
  10: "hidden [@media(min-height:790px)]:list-item", 11: "hidden [@media(min-height:842px)]:list-item",
  12: "hidden [@media(min-height:894px)]:list-item", 13: "hidden [@media(min-height:946px)]:list-item",
  14: "hidden [@media(min-height:998px)]:list-item", 15: "hidden [@media(min-height:1050px)]:list-item",
  16: "hidden [@media(min-height:1102px)]:list-item", 17: "hidden [@media(min-height:1154px)]:list-item",
  18: "hidden [@media(min-height:1206px)]:list-item", 19: "hidden [@media(min-height:1258px)]:list-item",
};
/** Class for a rail entry: always shown, shown from a given height, or (beyond the table) only via "More". */
function railClass(item: NavItem, nav: NavItem[]): string {
  if (item.offRail) return "hidden";
  if (RAIL_ALWAYS.has(item.to)) return "";
  const always = nav.filter((n) => RAIL_ALWAYS.has(n.to)).length;
  const rest = nav.filter((n) => !RAIL_ALWAYS.has(n.to) && !n.offRail)
    .sort((x, y) => (RAIL_BY_PRIORITY.indexOf(x.to) + 1 || 99) - (RAIL_BY_PRIORITY.indexOf(y.to) + 1 || 99));
  return SHOW_FROM[always + rest.indexOf(item) + 1] ?? "hidden";
}

/** The personal area, reachable from the account chip (desktop) and the drawer (mobile). */
function personalLinks(handle: string): { href: string; label: string; icon: LucideIcon }[] {
  return [
    { href: `/profile/${handle}`, label: "Profile", icon: User },
    { href: `/profile/${handle}?edit=1`, label: "Edit profile", icon: PenLine },
    { href: "/bookmarks", label: "Saved", icon: Bookmark },
    { href: "/stories/archive", label: "Your bursts", icon: Timer },
    { href: "/scheduled", label: "Scheduled", icon: CalendarClock },
    { href: "/notifications", label: "Notifications", icon: Bell },
    { href: "/messages", label: "Messages", icon: MessageCircle },
    { href: "/insights", label: "Insights", icon: BarChart3 },
    { href: "/settings", label: "Settings and privacy", icon: Settings },
    { href: "/safety", label: "Safety and appeals", icon: ShieldCheck },
    { href: "/support", label: "Support", icon: LifeBuoy },
  ];
}

const RAIL_PAGES = ["/feed", "/explore", "/post", "/profile", "/notifications", "/bookmarks", "/history", "/follow", "/communities", "/wire", "/more", "/karma", "/atlas/t", "/atlas/topics"];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { user, profile, unread, isStaff, signOut, offline } = useAuth();
  const [theme, setTheme] = useTheme();
  const [drawer, setDrawer] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [chipMenu, setChipMenu] = useState(false);
  const nav = NAV_V2.filter((n) => (!n.staff || isStaff) && (!n.member || !!user));
  const tabs = user ? TABS_MEMBER : TABS_GUEST;

  useEffect(() => { setDrawer(false); setNotifOpen(false); setChipMenu(false); }, [pathname]);
  useEffect(() => {
    if (!chipMenu && !drawer) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setChipMenu(false); setDrawer(false); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [chipMenu, drawer]);
  const mine = profile ? personalLinks(profile.handle) : [];

  const openCompose = () => { if (!user) router.push("/auth?next=" + encodeURIComponent(pathname)); else createSheet.open(); };
  const segCls = (on: boolean) =>
    `flex h-9 w-9 items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors xl:w-auto xl:flex-1 ${on ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:text-ab-text"}`;
  // Full-screen creation surfaces and chat have their own primary actions.
  const hideFab = ["/messages", "/beams", "/create", "/studio"].some((p) => pathname === p || pathname.startsWith(p + "/"));
  // Reading surfaces have their own "Discuss" actions; the floating Create button would sit on the text (mobile).
  const readingPage = ["/wire", "/atlas", "/learn", "/channels", "/post", "/explore", "/ali", "/messages"].some((p) => pathname === p || pathname.startsWith(p + "/"));
  // Desktop FAB stack (M:2745-2748, fabCls S:5823): Ali + Chat circles at md+. Where the right rail shows (from lg)
  // it has Ask, so the stack shows only between md and lg there.
  const isFeed = pathname === "/" || pathname === "/feed";
  // Timeline pages get the classic three columns: navigation, a centre column about 600 px wide, and the right rail.
  const withRail = isFeed || RAIL_PAGES.some((p) => pathname === p || pathname.startsWith(p + "/"));
  const fabCircle = "flex h-12 w-12 items-center justify-center rounded-full border border-ab-line bg-ab-bg text-ab-text shadow-[0_6px_24px_rgba(0,0,0,0.35)] transition-colors hover:bg-ab-surf2";

  return (
    <>
    <SpaceBackground />
    <div className="relative z-10 min-h-screen pb-[calc(54px+env(safe-area-inset-bottom))] md:pb-0">
      <a href="#main" className="sr-only-focusable fixed left-2 top-2 z-[200] rounded-full bg-ab-accent px-4 py-2 font-bold text-ab-onaccent">Skip to content</a>
      <div className="mx-auto flex w-full max-w-none justify-center">
        {/* NavRail v2 */}
        <aside className="hidden shrink-0 md:block md:w-[88px] xl:w-[275px]">
          <nav aria-label="Primary" className="sticky top-0 z-40 flex h-screen flex-col px-2 py-1 xl:pr-6">
            <Link href="/feed" aria-label="Alienbook home feed" className="my-1 flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full transition-colors hover:bg-ab-text/[0.08] xl:w-fit xl:gap-2.5 xl:px-3">
              <AlienbookLogo size={30} className="shrink-0" />
              <span className="hidden text-[22px] font-extrabold tracking-[-0.03em] text-ab-text xl:inline"><span className="text-ab-ink">A</span>lienbook</span>
            </Link>
            {/* Only the list could ever scroll (screens under ~680 px tall); the account menu below is outside it, so it is never clipped. */}
            <ul className="flex min-h-0 flex-col gap-0.5 overflow-y-auto overflow-x-hidden [scrollbar-width:thin]">
              {nav.map((n) => {
                const active = isActive(pathname, n);
                const b = user ? badgeFor(n, unread) : 0;
                const href = n.to === "/profile" && profile ? `/profile/${profile.handle}` : n.to;
                return (
                  <li key={n.to} className={railClass(n, nav)}>
                    <Link href={href} title={n.label} aria-label={b > 0 ? `${n.label}, ${b} unread` : n.label} aria-current={active ? "page" : undefined}
                      className="group flex w-fit items-center gap-5 rounded-full p-3 text-[19px] [@media(max-height:789px)]:py-2 leading-6 tracking-[-0.01em] text-ab-text transition-colors hover:bg-ab-text/[0.08] xl:pr-6">
                      <span className="relative flex shrink-0">
                        <NavIcon item={n} active={active} />
                        {b > 0 ? <span aria-hidden className="absolute -right-2 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ab-accent px-1 text-[11px] font-bold leading-none text-ab-onaccent">{b > 99 ? "99+" : b}</span> : null}
                      </span>
                      <span className={`hidden xl:inline ${active ? "font-bold" : ""}`}>{n.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <button onClick={openCompose} className="mt-4 flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full ab-grad text-[17px] font-bold text-white transition-colors hover:bg-ab-accent-hover active:bg-ab-accent-press xl:w-[90%]">
              <Feather className="h-6 w-6 xl:hidden" strokeWidth={2} /><span className="hidden xl:inline">{user ? "Post" : "Join Alienbook"}</span>
            </button>
            <div className="mt-auto shrink-0 pb-3 pt-3">
              <div role="group" aria-label="Feed theme" className="mb-2 flex w-fit items-center border border-ab-line xl:w-full">
                <button onClick={() => setTheme("dark")} aria-pressed={theme === "dark"} title="Black feed" className={segCls(theme === "dark")}><Moon className="h-4 w-4" strokeWidth={1.75} /><span className="hidden xl:inline">Black</span></button>
                <button onClick={() => setTheme("light")} aria-pressed={theme === "light"} title="White feed" className={segCls(theme === "light")}><Sun className="h-4 w-4" strokeWidth={1.75} /><span className="hidden xl:inline">White</span></button>
              </div>
              {user && profile ? (
                <div className="relative">
                  <button onClick={() => setChipMenu((v) => !v)} aria-haspopup="menu" aria-expanded={chipMenu} aria-label={`Account menu for @${profile.handle}`} className="flex w-full items-center gap-3 rounded-full p-3 text-left transition-colors hover:bg-ab-text/[0.08]">
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={profile} /></div>
                    <div className="hidden min-w-0 flex-1 xl:block">
                      <p className="truncate text-[15px] font-bold leading-5 text-ab-text">{profile.display_name}</p>
                      <p className="truncate text-[15px] leading-5 text-ab-muted">@{profile.handle}</p>
                    </div>
                    <MoreHorizontal className="hidden h-[18px] w-[18px] shrink-0 text-ab-text xl:block" />
                  </button>
                  {chipMenu ? (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setChipMenu(false)} />
                      <div role="menu" aria-label="Your account" className="absolute bottom-full left-0 z-50 mb-2 max-h-[calc(100vh-96px)] w-[260px] overflow-y-auto rounded-xl border border-ab-line bg-ab-bg py-1 shadow-[0_0_15px_rgba(255,255,255,0.2),0_0_3px_1px_rgba(255,255,255,0.15)]">
                        {mine.map((m) => (
                          <Link key={m.href} role="menuitem" href={m.href} className="flex w-full items-center gap-3 px-4 py-2.5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]"><m.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden />{m.label}</Link>
                        ))}
                        <div className="my-1 border-t border-ab-line" role="separator" />
                        <button role="menuitem" onClick={async () => { await signOut(); router.push("/feed"); }} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]"><LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />Log out @{profile.handle}</button>
                      </div>
                    </>
                  ) : null}
                </div>
              ) : user ? (
                // Signed in, profile still loading (or the network dropped at start): never the signed-out chip.
                <div role="status" aria-label="Loading your account" className="flex items-center gap-3 rounded-full p-3">
                  <div className="ab-skeleton h-10 w-10 shrink-0 rounded-full bg-ab-surf2" />
                  <div className="hidden min-w-0 flex-1 xl:block"><p className="truncate text-[15px] leading-5 text-ab-muted">{offline ? "Reconnecting…" : "Loading…"}</p></div>
                </div>
              ) : (
                <Link href="/auth" aria-label="Sign in to join" className="flex items-center gap-3 rounded-full p-3 transition-colors hover:bg-ab-text/[0.08]">
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={null} /></div>
                  <div className="hidden min-w-0 flex-1 xl:block">
                    <p className="truncate text-[15px] font-bold leading-5 text-ab-text">Guest</p>
                    <p className="truncate text-[15px] leading-5 text-ab-muted">Sign in to join</p>
                  </div>
                </Link>
              )}
            </div>
          </nav>
        </aside>

        <div className={`flex w-full min-w-0 flex-1 flex-col ${withRail ? "lg:max-w-[1010px]" : ""}`}>
          {/* Mobile top bar */}
          <header className={`sticky top-0 z-30 h-[53px] items-center border-b border-ab-line bg-ab-bg/80 px-4 backdrop-blur-xl md:hidden ${pathname === "/beams" ? "hidden" : "flex"}`}>
            <button onClick={() => setDrawer(true)} aria-label={profile ? `Open menu for @${profile.handle}` : "Open menu"} className="-ml-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
              <span className="h-8 w-8 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={profile} /></span>
            </button>
            <Link href="/feed" aria-label="Alienbook home" className="mx-auto flex shrink-0 items-center pl-11"><AlienbookLogo size={28} className="shrink-0" /></Link>
            <Link href="/ali" aria-label="Ali, the AI assistant" className="flex h-11 w-11 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.08]"><AliGlyph size={22} still /></Link>
            <button aria-label="Notifications" onClick={() => setNotifOpen((v) => !v)} className="relative -mr-1.5 flex h-11 w-11 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.08]">
              <Bell className="h-[22px] w-[22px]" strokeWidth={1.75} />
              {user && unread.notifications > 0 ? <span className="absolute right-0.5 top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-ab-accent px-1 text-[11px] font-bold text-ab-onaccent">{unread.notifications > 99 ? "99+" : unread.notifications}</span> : null}
            </button>
          </header>

          {drawer ? (
            <>
              <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-[2px] md:hidden" onClick={() => setDrawer(false)} />
              <aside aria-label="Menu" className="fixed inset-y-0 left-0 z-[61] flex w-[300px] max-w-[85vw] flex-col overflow-y-auto border-r border-ab-line bg-ab-bg pb-[env(safe-area-inset-bottom)] md:hidden">
                <div className="flex items-center justify-between px-4 pb-2 pt-4">
                  <Link href={profile ? `/profile/${profile.handle}` : "/auth"} className="h-10 w-10 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={profile} /></Link>
                  <button onClick={() => setDrawer(false)} aria-label="Close menu" className="flex h-11 w-11 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><X className="h-5 w-5" strokeWidth={2} /></button>
                </div>
                {profile ? <div className="px-5 pb-2"><p className="truncate text-[17px] font-bold text-ab-text">{profile.display_name}</p><p className="truncate text-[15px] text-ab-muted">@{profile.handle}</p><CreditsBadge className="mt-2" /></div> : null}
                {(["main", "discover", "create", "grow"] as NavGroup[]).map((g) => {
                  const items = nav.filter((n) => (n.group ?? "grow") === g);
                  if (!items.length) return null;
                  return (
                    <nav key={g} aria-label={NAV_GROUP_LABEL[g] || "Main"} className={`flex flex-col py-1 ${g !== "main" ? "border-t border-ab-line" : ""}`}>
                      {NAV_GROUP_LABEL[g] ? <p className="px-5 pb-1 pt-3 text-[12px] font-bold uppercase tracking-[0.16em] text-ab-muted">{NAV_GROUP_LABEL[g]}</p> : null}
                      {items.map((n) => {
                        const b = user ? badgeFor(n, unread) : 0;
                        const href = n.to === "/profile" && profile ? `/profile/${profile.handle}` : n.to;
                        const active = isActive(pathname, n);
                        return (
                          <Link key={n.to} href={href} aria-current={active ? "page" : undefined} aria-label={b > 0 ? `${n.label}, ${b} unread` : undefined}
                            className={`mx-2 flex min-h-[46px] items-center gap-4 rounded-xl px-3 text-[16px] tracking-[-0.005em] text-ab-text transition-colors active:bg-ab-text/[0.08] ${active ? "bg-ab-text/[0.06] font-bold" : "font-semibold"}`}>
                            <span className="relative flex shrink-0">
                              <NavIcon item={n} active={active} size={22} />
                              {b > 0 ? <span aria-hidden className="absolute -right-2 -top-1.5 flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-ab-accent px-1 text-[10px] font-bold leading-none text-ab-onaccent">{b}</span> : null}
                            </span>
                            <span>{n.label}</span>
                          </Link>
                        );
                      })}
                    </nav>
                  );
                })}
                {profile ? (
                  <nav aria-label="Your account" className="flex flex-col border-t border-ab-line py-1">
                    <p className="px-5 pb-1 pt-3 text-[13px] font-bold uppercase tracking-[0.14em] text-ab-muted">Your account</p>
                    {mine.filter((m) => !["Profile", "Notifications", "Messages", "Support"].includes(m.label)).map((m) => (
                      <Link key={m.href} href={m.href} className="flex min-h-[46px] items-center gap-4 px-5 text-[16px] font-semibold text-ab-text transition-colors active:bg-ab-text/[0.08]"><m.icon className="h-[22px] w-[22px] shrink-0" strokeWidth={1.75} aria-hidden />{m.label}</Link>
                    ))}
                  </nav>
                ) : null}
                <div className="mt-auto border-t border-ab-line px-5 py-3">
                  <div role="group" aria-label="Feed theme" className="mb-3 flex w-full items-center border border-ab-line">
                    <button onClick={() => setTheme("dark")} aria-pressed={theme === "dark"} className={`flex h-9 flex-1 items-center justify-center gap-1.5 text-[13px] font-semibold ${theme === "dark" ? "bg-ab-text text-ab-bg" : "text-ab-muted"}`}><Moon className="h-4 w-4" />Black</button>
                    <button onClick={() => setTheme("light")} aria-pressed={theme === "light"} className={`flex h-9 flex-1 items-center justify-center gap-1.5 text-[13px] font-semibold ${theme === "light" ? "bg-ab-text text-ab-bg" : "text-ab-muted"}`}><Sun className="h-4 w-4" />White</button>
                  </div>
                  {!profile ? <Link href="/settings" className="flex min-h-[44px] items-center gap-3 text-[15px] font-semibold text-ab-text"><Settings className="h-5 w-5" strokeWidth={1.75} />Settings</Link> : null}
                  {user ? <button onClick={async () => { await signOut(); router.push("/feed"); }} className="flex min-h-[44px] items-center gap-3 text-[15px] font-semibold text-ab-text"><LogOut className="h-5 w-5" strokeWidth={1.75} />Log out</button> : null}
                </div>
              </aside>
            </>
          ) : null}

          <NotificationsDropdown open={notifOpen} onClose={() => setNotifOpen(false)} />

          {offline ? (
            <div role="status" aria-live="polite" className="sticky top-[53px] z-20 flex items-center justify-center gap-2 border-b border-ab-line bg-ab-surf2 px-4 py-2 text-center text-[14px] font-semibold text-ab-text md:top-0">
              <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
              <span>You&apos;re offline or the connection dropped. {user ? "You're still signed in — we'll reconnect automatically." : "We'll reconnect automatically."}</span>
            </div>
          ) : null}
          
          <div id="main" className="min-w-0 flex-1 animate-rise">
            {withRail ? <div className="flex w-full gap-6"><div className="min-w-0 flex-1">{children}</div><RightRail explore={pathname.startsWith("/explore")} /></div> : children}
          </div>
        </div>
      </div>

      {/* Bottom nav (mobile): Home · Explore · The Wire · Learn · Messages (guests: The Record), icons only */}
      <nav aria-label="Tabs" className="fixed inset-x-0 bottom-0 z-40 border-t border-ab-line bg-ab-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <div className="mx-auto grid h-[54px] max-w-md grid-cols-5 items-stretch">
          {tabs.map((t) => {
            const active = isActive(pathname, t);
            const b = user ? badgeFor(t, unread) : 0;
            return (
              <Link key={t.to} href={t.to} aria-label={b > 0 ? `${t.label}, ${b} unread` : t.label} aria-current={active ? "page" : undefined}
                className={`relative flex items-center justify-center transition-colors active:scale-95 ${active ? "text-ab-text" : "text-ab-muted"}`}>
                <NavIcon item={t} active={active} size={26} />
                {active ? <span aria-hidden className="absolute bottom-1.5 h-1 w-1 rounded-full bg-ab-accent" /> : null}
                {b > 0 ? <span aria-hidden className="absolute left-1/2 top-2 ml-2 flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-ab-accent px-1 text-[10px] font-bold text-ab-onaccent">{b > 99 ? "99+" : b}</span> : null}
              </Link>
            );
          })}
        </div>
      </nav>
      {/* Create (mobile): floating button above the tabs, as on X */}
      <GuestBar />
      {!hideFab && !readingPage && user ? (
        <button onClick={openCompose} aria-label="Create" className="fixed bottom-[calc(70px+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent shadow-[0_6px_24px_rgba(211,248,43,0.4)] transition-transform active:scale-95 md:hidden">
          <Plus className="h-7 w-7" strokeWidth={2.5} />
        </button>
      ) : null}
      {!hideFab ? (
        <div className={`fixed bottom-24 right-4 z-40 hidden flex-col gap-2 md:flex ${user ? "md:bottom-6" : "md:bottom-[100px]"} ${withRail ? "lg:hidden" : ""}`}>
          <Link href="/ali" aria-label="Ali" title="Ali" aria-current={pathname === "/ali" ? "page" : undefined} className={fabCircle}><AliGlyph size={24} still /></Link>
          <Link href="/messages" aria-label="Chat" title="Chat" className={fabCircle}><MessageCircle className="h-6 w-6" strokeWidth={1.75} aria-hidden /></Link>
        </div>
      ) : null}
      <CreateSheet />
      <ComposeModal />
      <CreationDock />
      {/* Publishes an encryption key for a being's first device so others can message them right away.
          It never replaces an existing key (other devices set up from Chat). */}
      {user ? <DeviceKeyProvider userId={user.id}>{null}</DeviceKeyProvider> : null}
    </div>
    </>
  );
}
