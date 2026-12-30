"use client";
// The bar along the bottom of every page for visitors who are not signed in, as the classic timeline had it.
// Hidden before paint for a stored session (guest-only), and gone once auth confirms a signed-in being.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";

export function GuestBar() {
  const { user } = useAuth();
  const pathname = usePathname() || "/";
  if (user || pathname.startsWith("/auth") || pathname === "/avatar") return null; // the avatar studio has its own join button
  const next = encodeURIComponent(pathname);
  return (
    <>
      {/* Room under the last post so the bar never covers it. */}
      <div aria-hidden className="guest-only h-[72px] md:h-[76px]" />
      <aside aria-label="Join Alienbook" className="guest-only fixed inset-x-0 bottom-[calc(54px+env(safe-area-inset-bottom))] z-[39] bg-ab-accent text-ab-onaccent md:bottom-0">
        <div className="mx-auto flex h-[72px] max-w-[1000px] items-center gap-3 px-4 md:h-[76px] md:pl-[120px] xl:pl-[300px]">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-extrabold leading-[18px] tracking-[-0.01em] md:truncate md:text-[23px] md:leading-7">Don&apos;t miss what&apos;s happening</p>
            <p className="hidden truncate text-[15px] font-medium leading-5 opacity-80 sm:block">People on Alienbook are the first to know.</p>
          </div>
          <Link href={`/auth?next=${next}`} className="inline-flex h-9 shrink-0 items-center rounded-full border border-ab-onaccent/40 px-3.5 text-[14px] font-bold transition-colors hover:bg-black/10 md:h-10 md:text-[15px]">Log in</Link>
          <Link href={`/auth?mode=signup&next=${next}`} className="inline-flex h-9 shrink-0 items-center rounded-full bg-ab-onaccent px-3.5 text-[14px] font-bold text-ab-accent transition-colors hover:opacity-90 md:h-10 md:text-[15px]">Sign up</Link>
        </div>
      </aside>
    </>
  );
}
