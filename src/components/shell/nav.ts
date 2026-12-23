import {
  Home, Search, Bell, MessageCircle, GraduationCap, Users, Clapperboard,
  User, CircleEllipsis, Bookmark, CalendarDays, Orbit, ShieldCheck, BookOpenCheck, type LucideIcon,
} from "lucide-react";

export type NavGroup = "main" | "discover" | "create" | "grow";
export type NavItem = {
  to: string; label: string; icon: LucideIcon | "ali"; exact?: boolean; badge?: "notifications" | "messages"; staff?: boolean;
  /** Drawer section (mobile). */
  group?: NavGroup;
};

export const NAV_GROUP_LABEL: Record<NavGroup, string> = { main: "", discover: "Discover", create: "Create", grow: "Yours" };

// Primary navigation, in order of everyday use. The rail shows the first entries always and the rest by screen
// height (AppShell); the mobile drawer shows them grouped; /more lists every destination.
// Same order people know from X: Home, Explore, Notifications, Messages, the assistant, then what is ours.
export const NAV_V2: NavItem[] = [
  { to: "/feed", label: "Home", icon: Home, exact: true, group: "main" },
  { to: "/explore", label: "Explore", icon: Search, group: "main" },
  { to: "/learn", label: "Learn", icon: BookOpenCheck, group: "main" },
  { to: "/notifications", label: "Notifications", icon: Bell, badge: "notifications", group: "main" },
  { to: "/messages", label: "Messages", icon: MessageCircle, badge: "messages", group: "main" },
  { to: "/ali", label: "Ali", icon: "ali", group: "main" },
  { to: "/communities", label: "Communities", icon: Users, group: "discover" },
  { to: "/beams", label: "Beams", icon: Clapperboard, group: "discover" },
  { to: "/atlas", label: "Atlas", icon: Orbit, group: "discover" },
  { to: "/channels", label: "Academy", icon: GraduationCap, group: "discover" },
  { to: "/gatherings", label: "Gatherings", icon: CalendarDays, group: "discover" },
  { to: "/bookmarks", label: "Bookmarks", icon: Bookmark, group: "grow" },
  { to: "/profile", label: "Profile", icon: User, group: "main" },
  { to: "/more", label: "More", icon: CircleEllipsis, group: "grow" },
  // Only rendered for staff roles.
  { to: "/admin", label: "Admin", icon: ShieldCheck, staff: true, group: "grow" },
];

/** Features that exist in code but are not ready for the public (no payments, no real-time rooms yet). They are
 * kept out of every menu and out of search engines until they work end to end; the pages stay reachable by URL
 * for staff testing. Remove a route from here the day it is ready. */
export const NOT_LAUNCHED = ["/membership", "/creator", "/creators", "/business", "/ads", "/shop", "/dating", "/spaces", "/calls", "/avatar", "/reading"] as const;
export const isLaunched = (href: string) => !NOT_LAUNCHED.some((r) => href === r || href.startsWith(r + "/"));

// Mobile bottom bar, icon tabs like X and Instagram. The profile lives behind the picture at the top left
// (opens the drawer), notifications at the top right, and creating is a floating button.
export const TABS: NavItem[] = [
  { to: "/feed", label: "Home", icon: Home, exact: true },
  { to: "/explore", label: "Explore", icon: Search },
  { to: "/learn", label: "Learn", icon: BookOpenCheck },
  { to: "/beams", label: "Beams", icon: Clapperboard },
  { to: "/ali", label: "Ali", icon: "ali" },
  { to: "/messages", label: "Messages", icon: MessageCircle, badge: "messages" },
];

export function isActive(pathname: string, item: NavItem) {
  if (item.to === "/feed") return pathname === "/" || pathname === "/feed";
  return item.exact ? pathname === item.to : pathname === item.to || pathname.startsWith(item.to + "/");
}
