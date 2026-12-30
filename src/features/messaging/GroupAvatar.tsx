import { Users } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import type { InboxMember } from "./types";

/** Two members' faces, one over the other; a plain icon while nobody else is in the group. Fills its square parent. */
export function GroupAvatar({ members }: { members: InboxMember[] }) {
  const [a, b] = members;
  if (!a) return <span className="flex h-full w-full items-center justify-center rounded-full bg-ab-surf2 text-ab-muted"><Users className="h-1/2 w-1/2" strokeWidth={1.75} /></span>;
  if (!b) return <span className="block h-full w-full overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={a} /></span>;
  return (
    <span className="relative block h-full w-full">
      <span className="absolute right-0 top-0 h-[68%] w-[68%] overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={b} /></span>
      <span className="absolute bottom-0 left-0 h-[68%] w-[68%] overflow-hidden rounded-full bg-ab-surf2 ring-2 ring-ab-bg"><BeingAvatar being={a} /></span>
    </span>
  );
}
