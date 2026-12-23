import {
  Home, Search, Bell, Mail, GraduationCap, Users, Clapperboard, Newspaper, Landmark,
  User, CircleEllipsis, Bookmark, CalendarDays, ShieldCheck, type LucideIcon,
} from "lucide-react";

export type NavGroup = "main" | "discover" | "create" | "grow";
export type NavItem = {
  to: string; label: string; icon: LucideIcon | "ali"; exact?: boolean; badge?: "notifications" | "messages"; staff?: boolean;
  /** Only for signed-in members (guests would only meet a sign-in wall). */
  member?: boolean;
  /** Never in the desktop rail: reached from the drawer, More and Explore. */
  offRail?: boolean;
  /** Also active on these path prefixes. */
  also?: string[];
  /** Drawer section (mobile). */
  group?: NavGroup;
};

export const NAV_GROUP_LABEL: Record<NavGroup, string> = { main: "", discover: "Discover", create: "Create", grow: "Yours" };

// Primary navigation (council, Dec 2026). Home and Explore as on X; then what is ours and new every day: the Wire,
// the Record and Learn; then the social inbox; then the rest. The rail shows the first entries always and the rest
// by screen height (AppShell); the mobile drawer shows them grouped; /more lists every destination.
export const NAV_V2: NavItem[] = [
  { to: "/feed", label: "Home", icon: Home, exact: true, group: "main" },
  { to: "/explore", label: "Explore", icon: Search, group: "main" },
  { to: "/wire", label: "The Wire", icon: Newspaper, group: "main" },
  { to: "/atlas", label: "The Record", icon: Landmark, group: "main" },
  { to: "/learn", label: "Learn", icon: GraduationCap, also: ["/channels"], group: "main" },
  { to: "/notifications", label: "Notifications", icon: Bell, badge: "notifications", member: true, group: "main" },
  { to: "/messages", label: "Messages", icon: Mail, badge: "messages", member: true, group: "main" },
  { to: "/communities", label: "Communities", icon: Users, group: "discover" },
  { to: "/ali", label: "Ali", icon: "ali", group: "discover" },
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
export const NOT_LAUNCHED = ["/membership", "/creator", "/creators", "/business", "/ads", "/shop", "/dating", "/spaces", "/calls", "/avatar", "/reading"] as const;
export const isLaunched = (href: string) => !NOT_LAUNCHED.some((r) => href === r || href.startsWith(r + "/"));

// Mobile bottom bar: exactly five icon tabs, as on Threads and Instagram. The profile lives behind the picture at the
// top left (opens the drawer); Ali and notifications sit at the top right; creating is a floating button.
export const TABS_MEMBER: NavItem[] = [
  { to: "/feed", label: "Home", icon: Home, exact: true },
  { to: "/explore", label: "Explore", icon: Search },
  { to: "/wire", label: "The Wire", icon: Newspaper },
  { to: "/learn", label: "Learn", icon: GraduationCap, also: ["/channels"] },
  { to: "/messages", label: "Messages", icon: Mail, badge: "messages" },
];
// Guests have no inbox yet: the Record takes the last tab.
export const TABS_GUEST: NavItem[] = [...TABS_MEMBER.slice(0, 4), { to: "/atlas", label: "The Record", icon: Landmark }];

export function isActive(pathname: string, item: NavItem) {
  if (item.to === "/feed") return pathname === "/" || pathname === "/feed";
  const on = (to: string) => pathname === to || pathname.startsWith(to + "/");
  return item.exact ? pathname === item.to : on(item.to) || (item.also ?? []).some(on);
}
