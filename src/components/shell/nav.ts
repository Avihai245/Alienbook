import {
  Home, Search, Bell, Mail, GraduationCap, Users, Clapperboard, Newspaper, Landmark,
  User, AudioLines, Gamepad2, BadgeCheck, CircleEllipsis, Bookmark, CalendarDays, ShieldCheck, RadioTower, type LucideIcon,
} from "lucide-react";

export type NavGroup = "main" | "practice" | "discover" | "create" | "grow";
export type NavItem = {
  to: string; label: string; icon: LucideIcon | "ali"; exact?: boolean; badge?: "notifications" | "messages"; staff?: boolean;
  /** Only for signed-in members (guests would only meet a sign-in wall). */
  member?: boolean;
  /** Never in the desktop rail: reached from the drawer, More and Explore. */
  offRail?: boolean;
  /** Also active on these path prefixes. */
  also?: string[];
  /** One line under the label, on the tiles at the top of the mobile drawer (group "practice"). */
  say?: string;
  /** Drawer section (mobile). */
  group?: NavGroup;
};

export const NAV_GROUP_LABEL: Record<NavGroup, string> = { main: "", practice: "Practice", discover: "Discover", create: "Create", grow: "Yours" };

// Primary navigation: a social network first, as on X. Home, Explore, the inbox, Ali, Communities; then what is ours
// to learn from and practise with (Learn, the Record, Sound, Games). News (the Wire) is also a tab on Home and in Explore. The rail shows
// the first entries always and the rest by screen height (AppShell); the mobile drawer shows them grouped; /more lists
// every destination.
export const NAV_V2: NavItem[] = [
  { to: "/feed", label: "Home", icon: Home, exact: true, group: "main" },
  { to: "/explore", label: "Explore", icon: Search, group: "main" },
  { to: "/notifications", label: "Notifications", icon: Bell, badge: "notifications", member: true, group: "main" },
  { to: "/messages", label: "Messages", icon: Mail, badge: "messages", member: true, group: "main" },
  { to: "/ali", label: "Ali", icon: "ali", group: "main" },
  { to: "/communities", label: "Communities", icon: Users, group: "main" },
  { to: "/wire", label: "News", icon: Newspaper, group: "main" },
  { to: "/learn", label: "Learn", icon: GraduationCap, also: ["/channels"], group: "discover" },
  { to: "/atlas", label: "The Record", icon: Landmark, group: "discover" },
  { to: "/sound", label: "Sound healing", say: "Meditate, rest, focus", icon: AudioLines, group: "practice" },
  { to: "/signal", label: "Daily Signal", say: "Five events, one order", icon: RadioTower, offRail: true, group: "practice" },
  { to: "/games", label: "Games", say: "Train your mind", icon: Gamepad2, group: "practice" },
  { to: "/membership", label: "Membership", icon: BadgeCheck, group: "grow" },
    { to: "/bookmarks", label: "Saved", icon: Bookmark, member: true, also: ["/history"], group: "grow" },
  { to: "/channels", label: "Courses", icon: GraduationCap, offRail: true, group: "discover" },
  { to: "/beams", label: "Beams", icon: Clapperboard, offRail: true, group: "discover" },
  { to: "/gatherings", label: "Gatherings", icon: CalendarDays, offRail: true, group: "discover" },
  { to: "/profile", label: "Profile", icon: User, member: true, group: "main" },
  { to: "/more", label: "More", icon: CircleEllipsis, group: "grow" },
  // Only rendered for staff roles.
  { to: "/admin", label: "Admin", icon: ShieldCheck, staff: true, group: "grow" },
];

/** Features that exist in code but are not ready for the public (no payments, no real-time rooms yet). They are
 * kept out of every menu and out of search engines until they work end to end; the pages stay reachable by URL
 * for staff testing. Remove a route from here the day it is ready. */
export const NOT_LAUNCHED = ["/creator", "/creators", "/business", "/ads", "/shop", "/dating", "/spaces", "/calls", "/avatar", "/reading"] as const;
export const isLaunched = (href: string) => !NOT_LAUNCHED.some((r) => href === r || href.startsWith(r + "/"));

// Mobile bottom bar: the five tabs of X. Home, Explore, Communities, Notifications, Messages. The profile lives behind
// the picture at the top left (opens the drawer), Ali at the top right, and creating is a floating button. Guests see the
// same bar; the inbox tabs take them to sign in.
export const TABS_MEMBER: NavItem[] = [
  { to: "/feed", label: "Home", icon: Home, exact: true },
  { to: "/explore", label: "Explore", icon: Search },
  { to: "/communities", label: "Communities", icon: Users },
  { to: "/notifications", label: "Notifications", icon: Bell, badge: "notifications", member: true },
  { to: "/messages", label: "Messages", icon: Mail, badge: "messages", member: true },
];
export const TABS_GUEST: NavItem[] = TABS_MEMBER;

/** Where a tab leads: a member-only tab takes a guest to sign in, and back to that tab after. */
export const tabHref = (t: NavItem, signedIn: boolean) => (!signedIn && t.member ? `/auth?next=${encodeURIComponent(t.to)}` : t.to);

export function isActive(pathname: string, item: NavItem) {
  if (item.to === "/feed") return pathname === "/" || pathname === "/feed";
  const on = (to: string) => pathname === to || pathname.startsWith(to + "/");
  return item.exact ? pathname === item.to : on(item.to) || (item.also ?? []).some(on);
}

// One frame for the whole site: the menu, then 1010 px of content, always in the same place, so nothing jumps when you
// move between sections. Inside it every page is a centre column with the right rail beside it; only these tools, which
// need the room, use the full 1010 px (chat has its own two panes).
export const WIDE_PAGES = ["/messages", "/beams", "/create", "/studio", "/avatar", "/calls", "/admin", "/ads", "/business", "/creator"];
export const isWide = (pathname: string) => WIDE_PAGES.some((p) => pathname === p || pathname.startsWith(p + "/"));

/** A section of the menu itself. Its header has no back arrow, so every section's title starts at the same place. */
export const isSection = (pathname: string) => NAV_V2.some((n) => !n.offRail && n.to === pathname);
