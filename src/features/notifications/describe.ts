import type { Notification } from "@/lib/types";

export type NotificationIcon = "follow" | "like" | "reply" | "repost" | "mention" | "message" | "community" | "system" | "activate" | "support" | "post";
export type Described = {
  /** Sentence after the subject, starting with a space (" followed you"). */
  text: string;
  href: string;
  icon: NotificationIcon;
  /** Who it is from, as text: "Ari", "Ari and Bo", "Ari and 4 others", or "Alienbook" for system notices. */
  subject: string;
  /** True when the subject is the platform, not a being. */
  system: boolean;
};

/** Only same-site paths are followed from a payload: "/support/tickets/…", never "//host" or "https://…". */
export function safeHref(v: unknown): string | null {
  return typeof v === "string" && /^\/(?!\/)[\w\-./?=&%#~+:@]*$/.test(v) && !v.includes("\\") ? v : null;
}

function subjectOf(n: Notification, handle: string): string {
  const first = n.actor?.display_name ?? `@${handle}`;
  const g = n.group;
  if (!g || g.count < 2) return first;
  if (g.count === 2) {
    const second = g.actors.find((a) => a.id !== n.actor?.id);
    return second ? `${first} and ${second.display_name}` : `${first} and 1 other`;
  }
  return `${first} and ${(g.count - 1).toLocaleString("en-US")} others`;
}

/** Human sentence + destination for a notification item (single or grouped). */
export function describeNotification(n: Notification, myHandle?: string | null): Described {
  const p = n.payload as Record<string, string | undefined>;
  const handle = n.actor?.handle ?? p.handle ?? "someone";
  const many = (n.group?.count ?? 1) > 1;
  const subject = subjectOf(n, handle);
  const post = p.root_id ? `/post/${p.root_id}` : p.transmission_id ? `/post/${p.transmission_id}` : n.entity_id ? `/post/${n.entity_id}` : "/notifications";
  const own = n.entity_id ? `/post/${n.entity_id}` : post;
  const by = (text: string, href: string, icon: NotificationIcon): Described => ({ text, href, icon, subject, system: false });
  switch (n.type) {
    case "follow": // legacy type written by the previous site
    case "new_follower": return by(" followed you", many ? (myHandle ? `/profile/${myHandle}/followers` : "/profile") : `/profile/${handle}`, "follow");
    case "follow_request": return by(" requested to follow you", "/follow?tab=requests", "follow");
    case "follow_accept": return by(" accepted your follow request", `/profile/${handle}`, "follow");
    case "resonate": // legacy type written by the previous site
    case "reaction": {
      if (many) return by(" liked your post", own, "like");
      const g = ({ ignite: "🔥", awe: "🌌", laugh: "😆" } as Record<string, string>)[p.variant ?? ""] ?? "✦";
      return by(` reacted ${g} to your post`, own, "like");
    }
    case "activate": return by(" reacted to your post", own, "activate");
    case "repost": return by(" reposted your post", own, "repost");
    case "quote": return by(" quoted your post", `/post/${p.transmission_id ?? n.entity_id}`, "repost");
    case "comment": return by(p.thread ? " replied in your thread" : " replied to your post", `/post/${p.transmission_id ?? n.entity_id}`, "reply");
    case "reply": return by(" replied to your reply", `/post/${p.transmission_id ?? n.entity_id}`, "reply");
    case "mention": return by(" mentioned you", `/post/${p.transmission_id ?? n.entity_id}`, "mention");
    case "new_post": return by(" posted", `/post/${p.transmission_id ?? n.entity_id}`, "post");
    case "message": return by(" sent you a message", `/messages/${p.conversation_id ?? n.entity_id}`, "message");
    case "message_request": return by(" wants to send you a message", `/messages/${p.conversation_id ?? n.entity_id}`, "message");
    case "dating_match": return by(" is a Soul Match — say hello", p.conversation_id ? `/messages/${p.conversation_id}` : "/dating", "message");
    case "gathering": return p.event === "cancelled" ? by(` cancelled “${p.title ?? "a gathering"}”`, `/gatherings/${n.entity_id}`, "community") : by(` is going to “${p.title ?? "your gathering"}”`, `/gatherings/${n.entity_id}`, "community");
    case "community": {
      const href = p.slug ? `/communities/${p.slug}` : "/communities";
      if (p.event === "join_approved") return by(" approved your request to join a community", href, "community");
      if (p.event === "join_request") return by(` asked to join ${p.name ?? "your community"}`, p.slug ? `/communities/${p.slug}?tab=moderation` : href, "community");
      return by(" — community update", href, "community");
    }
    case "business": {
      // Business Manager notices (team invitations, campaign review, billing): the sentence is in payload.text.
      const raw = typeof p.text === "string" ? p.text : "There's an update in Alienbook Business.";
      return { text: ": " + raw, href: safeHref(p.href) ?? "/business", icon: "system", subject: "Alienbook Business", system: true };
    }
    default: {
      // System notices (support replies, reach limits, moderation outcomes, report reviews). The sender may
      // give an in-app link in payload.href; otherwise link to the affected item.
      const href = safeHref(p.href)
        ?? (p.transmission_id ? `/post/${p.transmission_id}`
          : n.entity_type === "transmission" && n.entity_id ? `/post/${n.entity_id}`
          : p.appeal_id || p.report_id ? "/safety"
          : n.entity_type === "community" ? "/communities"
          : p.event?.startsWith("account_") ? "/safety/appeal"
          : p.event === "profile_edited" ? "/profile"
          : "/notifications");
      const raw = typeof p.text === "string" ? p.text : typeof p.message === "string" ? p.message : "sent you a notice";
      const support = n.entity_type === "support_ticket";
      // Sentences written as a continuation ("reviewed your report.") read after the subject; full
      // sentences ("Your posts are…") stand alone.
      const continues = /^[a-z]/.test(raw);
      return { text: (continues ? " " : ": ") + raw, href, icon: support ? "support" : "system", subject: support ? "Alienbook Support" : "Alienbook", system: true };
    }
  }
}
