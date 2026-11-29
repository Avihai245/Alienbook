import {
  Home, Search, Bell, MessageCircle, GraduationCap, Users, Clapperboard, ScanFace, Headphones, Rocket,
  BadgeCheck, User, CircleEllipsis, RadioTower, ShieldCheck, LifeBuoy, BriefcaseBusiness, type LucideIcon,
} from "lucide-react";

export type NavItem = { to: string; label: string; icon: LucideIcon | "ali"; exact?: boolean; badge?: "notifications" | "messages"; staff?: boolean };

// NAV_V2 from Alienbook v2.dc.html (S:2934-2949), same order, labels and icons.
export const NAV_V2: NavItem[] = [
  { to: "/feed", label: "Feed", icon: Home, exact: true },
  { to: "/explore", label: "Explore", icon: Search },
  { to: "/notifications", label: "Notifications", icon: Bell, badge: "notifications" },
  { to: "/messages", label: "Chat", icon: MessageCircle, badge: "messages" },
  { to: "/ali", label: "Ali", icon: "ali" },
  { to: "/channels", label: "Alienbook", icon: GraduationCap },
  { to: "/communities", label: "Communities", icon: Users },
  { to: "/beams", label: "Beams", icon: Clapperboard },
  { to: "/avatar", label: "Avatar", icon: ScanFace },
  { to: "/sound", label: "Sound Healing", icon: Headphones },
  { to: "/creator", label: "Creator Studio", icon: Rocket },
  { to: "/membership", label: "Premium", icon: BadgeCheck },
  { to: "/profile", label: "Profile", icon: User },
  { to: "/support", label: "Support", icon: LifeBuoy },
  { to: "/business", label: "Business", icon: BriefcaseBusiness },
  { to: "/more", label: "More", icon: CircleEllipsis },
  // Production addition: only rendered for staff roles.
  { to: "/admin", label: "Admin", icon: ShieldCheck, staff: true },
];

// TABS (S:2962-2968): mobile bottom navigation.
export const TABS: NavItem[] = [
  { to: "/feed", label: "Feed", icon: Home, exact: true },
  { to: "/explore", label: "Search", icon: Search },
  { to: "/ali", label: "Ask Ali", icon: "ali" },
  { to: "/channels", label: "Alienbook", icon: RadioTower },
  { to: "/messages", label: "Messages", icon: MessageCircle, badge: "messages" },
];

export function isActive(pathname: string, item: NavItem) {
  if (item.to === "/feed") return pathname === "/" || pathname === "/feed";
  return item.exact ? pathname === item.to : pathname === item.to || pathname.startsWith(item.to + "/");
}
