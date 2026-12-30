"use client";
// Someone who has not chosen a name yet: they are brought to the setup once, and if they prefer to look around first they can,
// with a quiet reminder. Private and personal areas, and anything others would see, wait for the name.
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { Modal } from "@/components/ui/Modal";
import { setupGate, setupLater, useSetupAsking } from "@/lib/setup-gate";
import { useAuth } from "./AuthProvider";

const OPEN = ["/legal", "/safety", "/support", "/about", "/settings"];
const NAME_FIRST = ["/messages", "/dating", "/create", "/calls", "/business", "/creator", "/studio", "/avatar"];
const under = (list: string[], path: string) => list.some((p) => path === p || path.startsWith(p + "/"));
/** Where "look around first" leads: the page they came for, unless it needs a name. */
export const lookAroundHref = (next: string) => (under([...NAME_FIRST, "/onboarding"], next.split("?")[0]) ? "/feed" : next);
const setupHref = (path: string) => `/onboarding?start=1&next=${encodeURIComponent(path)}`;

export function OnboardingGate() {
  const { user, profile } = useAuth();
  const pathname = usePathname() || "/";
  const router = useRouter();
  const asking = useSetupAsking();
  const [looking, setLooking] = useState(false);
  const unfinished = !!user && !!profile && profile.id === user.id && profile.onboarding_complete === false;
  const uid = user?.id;
  useEffect(() => {
    const later = unfinished && !!uid && setupLater.chosen(uid);
    setLooking(later); setupGate.setLooking(later);
    if (!unfinished || under(OPEN, pathname)) return;
    if (!later || under(NAME_FIRST, pathname)) router.replace(`/onboarding?${later ? "start=1&" : ""}next=${encodeURIComponent(pathname + window.location.search)}`);
  }, [unfinished, uid, pathname, router]);
  useEffect(() => () => setupGate.setLooking(false), []);
  if (!looking) return null;
  return (
    <>
      <aside aria-label="Finish your profile" className="flex items-center gap-3 border-b border-ab-line px-4 py-2.5">
        <AliGlyph size={28} still />
        <p className="min-w-0 flex-1 text-[14px] leading-5 text-ab-text">You’re looking around. Pick a name to join in.</p>
        <Link href={setupHref(pathname)} className="flex h-11 shrink-0 items-center rounded-full bg-ab-accent px-4 text-[14px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Finish profile</Link>
      </aside>
      <Modal open={asking} onClose={setupGate.close} title="Choose your name first" width={440}>
        <div className="px-5 pb-6">
          <div className="flex items-start gap-3"><AliGlyph size={44} /><p className="text-[16px] leading-6 text-ab-text">Other people will see this, so they need something to call you. It takes a few seconds, and I&apos;ll help. Then you come right back here.</p></div>
          <Link href={setupHref(pathname)} className="mt-6 flex h-12 items-center justify-center rounded-full bg-ab-accent text-[16px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Choose my name</Link>
          <button type="button" onClick={setupGate.close} className="mt-2 h-11 w-full text-[14px] font-bold text-ab-muted hover:text-ab-text">Keep looking around</button>
        </div>
      </Modal>
    </>
  );
}
