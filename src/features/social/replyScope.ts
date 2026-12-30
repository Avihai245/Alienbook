import { AtSign, Globe, Lock, UserCheck, type LucideIcon } from "lucide-react";
import type { ReplyScope } from "@/lib/types";

export const REPLY_SCOPES: { key: ReplyScope; label: string; short: string; icon: LucideIcon }[] = [
  { key: "everyone", label: "Everyone", short: "Everyone can reply", icon: Globe },
  { key: "following", label: "People you follow", short: "People you follow can reply", icon: UserCheck },
  { key: "mentioned", label: "Only people you mention", short: "Only people you mention can reply", icon: AtSign },
  { key: "nobody", label: "No one", short: "No one can reply", icon: Lock },
];

/** What a reader is told on a post whose replies are limited. */
export function replyLimit(scope: ReplyScope | undefined, handle: string | undefined): string | null {
  const who = handle ? `@${handle}` : "the author";
  switch (scope) {
    case "following": return `People ${who} follows or mentions can reply`;
    case "mentioned": return `People ${who} mentions can reply`;
    case "nobody": return "Replies are turned off";
    default: return null;
  }
}
