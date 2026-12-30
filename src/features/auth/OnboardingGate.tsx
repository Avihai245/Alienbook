"use client";
// Someone who left halfway through setting up their profile comes back to finish it, instead of using Alienbook under a
// placeholder name. Legal, safety and support pages stay open to everyone.
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "./AuthProvider";

const OPEN = ["/legal", "/safety", "/support", "/about", "/settings"];
export function OnboardingGate() {
  const { user, profile } = useAuth();
  const pathname = usePathname() || "/";
  const router = useRouter();
  const unfinished = !!user && !!profile && profile.id === user.id && profile.onboarding_complete === false;
  useEffect(() => {
    if (!unfinished || OPEN.some((p) => pathname === p || pathname.startsWith(p + "/"))) return;
    router.replace(`/onboarding?next=${encodeURIComponent(pathname + window.location.search)}`);
  }, [unfinished, pathname, router]);
  return null;
}
