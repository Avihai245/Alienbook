import type { Notification } from "@/lib/types";

/** Human sentence + destination for a notification row. */
export function describeNotification(n: Notification): { text: string; href: string; icon: "follow" | "like" | "reply" | "repost" | "mention" | "message" | "community" | "system" | "activate" } {
  const p = n.payload as Record<string, string | undefined>;
  const handle = n.actor?.handle ?? p.handle ?? "someone";
  const post = p.root_id ? `/post/${p.root_id}` : p.transmission_id ? `/post/${p.transmission_id}` : n.entity_id ? `/post/${n.entity_id}` : "/notifications";
  switch (n.type) {
    case "follow": // legacy type written by the previous site
    case "new_follower": return { text: " followed you", href: `/profile/${handle}`, icon: "follow" };
    case "follow_request": return { text: " requested to follow you", href: "/follow?tab=requests", icon: "follow" };
    case "follow_accept": return { text: " accepted your follow request", href: `/profile/${handle}`, icon: "follow" };
    case "resonate": // legacy type written by the previous site
    case "reaction": {
      const g = ({ ignite: "🔥", awe: "🌌", laugh: "😆" } as Record<string, string>)[p.variant ?? ""] ?? "✦";
      return { text: ` resonated ${g} with your transmission`, href: post, icon: "like" };
    }
    case "activate": return { text: " activated your transmission", href: post, icon: "activate" };
    case "repost": return { text: " reposted your transmission", href: post, icon: "repost" };
    case "quote": return { text: " quoted your transmission", href: `/post/${p.transmission_id ?? n.entity_id}`, icon: "repost" };
    case "comment": return { text: " replied to your transmission", href: `/post/${p.transmission_id ?? n.entity_id}`, icon: "reply" };
    case "reply": return { text: " replied to your reply", href: `/post/${p.transmission_id ?? n.entity_id}`, icon: "reply" };
    case "mention": return { text: " mentioned you", href: `/post/${p.transmission_id ?? n.entity_id}`, icon: "mention" };
    case "message": return { text: " sent you a message", href: `/messages/${p.conversation_id ?? n.entity_id}`, icon: "message" };
    case "message_request": return { text: " wants to send you a message", href: `/messages/${p.conversation_id ?? n.entity_id}`, icon: "message" };
    case "dating_match": return { text: " is a Soul Match — say hello", href: "/dating", icon: "message" };
    case "community": {
      const href = p.slug ? `/communities/${p.slug}` : "/communities";
      if (p.event === "join_approved") return { text: " approved your request to join a community", href, icon: "community" };
      if (p.event === "join_request") return { text: " asked to join your community", href: p.slug ? `/communities/${p.slug}?tab=mod` : href, icon: "community" };
      return { text: " — community update", href, icon: "community" };
    }
    default: {
      // System notices (moderation outcomes, report reviews) link to the affected item when there is one.
      const target = p.transmission_id ? `/post/${p.transmission_id}` : n.entity_type === "transmission" && n.entity_id ? `/post/${n.entity_id}` : p.appeal_id || p.report_id ? "/safety" : "/notifications";
      return { text: typeof p.text === "string" ? " " + p.text : typeof p.message === "string" ? " " + p.message : " — system notice", href: target, icon: "system" };
    }
  }
}
