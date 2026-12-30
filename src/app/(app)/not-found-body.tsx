import Link from "next/link";
import { Lost, lostMain } from "@/components/ui/Lost";

/** The 404 page, rendered in the shell's centre column. */
export function NotFoundBody() {
  return (
    <Lost who="grey" title="This page doesn't exist." body="Not on this planet, and we checked the others.">
      <Link href="/feed" className={lostMain}>Back to Home</Link>
      <Link href="/explore" className="inline-flex h-12 items-center rounded-full border border-white/40 px-6 text-[16px] font-bold text-white hover:bg-white/10 hover:text-white">Search</Link>
    </Lost>
  );
}
