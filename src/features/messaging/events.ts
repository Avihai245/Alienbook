import type { ChatEvent } from "./types";

export const TIMERS: { seconds: number; label: string }[] = [{ seconds: 0, label: "Off" }, { seconds: 86400, label: "24 hours" }, { seconds: 604800, label: "7 days" }, { seconds: 7776000, label: "90 days" }];

/** One line between messages: "Ana added Bo", "You turned on disappearing messages: 24 hours". */
export function eventLine(e: ChatEvent, me: string): string {
  const who = e.actor_id === me ? "You" : e.actor ?? "Someone";
  const whom = e.target_id === me ? "you" : e.target ?? "someone";
  switch (e.kind) {
    case "created": return `${who} created the group "${e.value ?? ""}"`;
    case "added": return `${who} added ${whom}`;
    case "joined": return `${who} joined the group`;
    case "left": return `${who} left the group`;
    case "removed": return `${who} removed ${whom}`;
    case "renamed": return `${who} named the group "${e.value ?? ""}"`;
    case "admin": return e.value === "on" ? `${who} made ${whom} an admin` : `${who} took admin rights from ${whom}`;
    case "timer": {
      const t = TIMERS.find((x) => x.seconds === Number(e.value));
      return !t || !t.seconds ? `${who} turned off disappearing messages` : `${who} turned on disappearing messages. New messages disappear after ${t.label}`;
    }
  }
}
