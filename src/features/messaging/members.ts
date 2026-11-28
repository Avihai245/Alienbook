// Conversation membership checks shared by the thread, the chat header and the list (security review C-1).
// The database only lets start_conversation() create a DM, with exactly two members; this is the client's
// second line of defence: a "dm" whose member list is anything but one other being is never encrypted to.
import type { InboxConversation, InboxMember } from "./types";

export const DM_MEMBERS_CHANGED = "This conversation's members changed — start a new message";

/** True when a one-to-one chat does not have exactly one other member (members excludes me). */
export function dmMembersChanged(c: Pick<InboxConversation, "type" | "members">): boolean {
  return c.type === "dm" && c.members.length !== 1;
}

/** Every member, for headers and lists: "Ana, Bo and 2 more" style is avoided so no one is hidden. */
export function memberNames(members: Pick<InboxMember, "display_name">[]): string {
  return members.map((m) => m.display_name).join(", ");
}
export function memberHandles(members: Pick<InboxMember, "handle">[]): string {
  return members.map((m) => `@${m.handle}`).join(", ");
}
