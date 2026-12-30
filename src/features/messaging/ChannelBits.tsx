import { Megaphone } from "lucide-react";
import { AlienbookLogo } from "@/components/brand/AlienbookLogo";
import { CheckMark } from "@/components/ui/VerifiedBadge";
import type { Channel } from "./types";

export function ChannelAvatar({ c }: { c: Pick<Channel, "official" | "name"> }) {
  return c.official
    ? <span className="flex h-full w-full items-center justify-center rounded-full bg-[#0a0a0a]"><AlienbookLogo className="h-[66%] w-[66%]" /></span>
    : <span className="flex h-full w-full items-center justify-center rounded-full bg-ab-accent/20 text-ab-ink"><Megaphone className="h-[44%] w-[44%]" strokeWidth={1.75} /></span>;
}
/** Only Alienbook's own channel carries it: names like it are refused by the database. */
export function OfficialMark({ size = 16 }: { size?: number }) {
  return <span role="img" aria-label="Official Alienbook channel" title="Official Alienbook channel" className="ml-1 inline-flex align-[-2px]"><CheckMark size={size} /></span>;
}
export const channelLink = (slug: string) => `${window.location.origin}/messages/channel/${slug}`;
export const welcomeText = (c: Channel, name: string | null | undefined) => (c.welcome ?? "").replaceAll("{name}", name?.trim() || "friend");
