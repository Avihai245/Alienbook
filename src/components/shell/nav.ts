import {
  Home, Search, Bell, MessageCircle, GraduationCap, Users, Clapperboard, ScanFace, Headphones, Rocket,
  BadgeCheck, User, CircleEllipsis, CalendarDays, Orbit, ShieldCheck, LifeBuoy, BriefcaseBusiness, type LucideIcon,
} from "lucide-react";

export type NavGroup = "main" | "discover" | "create" | "grow";
export type NavItem = {
  to: string; label: string; icon: LucideIcon | "ali"; exact?: boolean; badge?: "notifications" | "messages"; staff?: boolean;
  /** Drawer section (mobile). */
  group?: NavGroup;
};

export const NAV_GROUP_LABEL: Record<NavGroup, string> = { main: "", discover: "Discover", create: "Create", grow: "Grow" };

// Primary navigation, in order of everyday use. The rail shows the first entries always and the rest by screen
// height (AppShell); the mobile drawer shows them grouped; /more lists every destination.
export const NAV_V2: NavItem[] = [
  { to: "/feed", label: "Feed", icon: Home, exact: true, group: "main" },
  { to: "/explore", label: "Explore", icon: Search, group: "main" },
  { to: "/notifications", label: "Notifications", icon: Bell, badge: "notifications", group: "main" },
  { to: "/messages", label: "Messages", icon: MessageCircle, badge: "messages", group: "main" },
  { to: "/ali", label: "Ali", icon: "ali", group: "main" },
  { to: "/atlas", label: "Atlas", icon: Orbit, group: "discover" },
  { to: "/channels", label: "Academy", icon: GraduationCap, group: "discover" },
  { to: "/communities", label: "Communities", icon: Users, group: "discover" },
  { to: "/gatherings", label: "Gatherings", icon: CalendarDays, group: "discover" },
  { to: "/beams", label: "Beams", icon: Clapperboard, group: "discover" },
  { to: "/sound", label: "Sound Healing", icon: Headphones, group: "discover" },
  { to: "/avatar", label: "My Species", icon: ScanFace, group: "create" },
  { to: "/creator", label: "Creator Studio", icon: Rocket, group: "create" },

  { to: "/profile", label: "Profile", icon: User, group: "main" },
  { to: "/membership", label: "Premium", icon: BadgeCheck, group: "grow" },
  { to: "/business", label: "Business", icon: BriefcaseBusiness, group: "grow" },
  { to: "/support", label: "Support", icon: LifeBuoy, group: "grow" },
  { to: "/more", label: "More", icon: CircleEllipsis, group: "grow" },
  // Only rendered for staff roles.
  { to: "/admin", label: "Admin", icon: ShieldCheck, staff: true, group: "grow" },
];

// Mobile bottom navigation: four destinations around a centre "create" button (rendered by AppShell). Messages live
// in the top bar next to notifications, like Instagram.
export const TABS: NavItem[] = [
  { to: "/feed", label: "Home", icon: Home, exact: true },
  { to: "/explore", label: "Explore", icon: Search },
  { to: "/ali", label: "Ali", icon: "ali" },
  { to: "/profile", label: "Me", icon: User },
];

export function isActive(pathname: string, item: NavItem) {
  if (item.to === "/feed") return pathname === "/" || pathname === "/feed";
  return item.exact ? pathname === item.to : pathname === item.to || pathname.startsWith(item.to + "/");
}
