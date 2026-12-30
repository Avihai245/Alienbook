"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { safeNext } from "@/lib/safe-next";
import { NeuroSetup } from "./NeuroSetup";

export function ConnectPage() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  // safeNext never returns to /auth, which is right after signing in; here the sign-in page is where people come from.
  return <NeuroSetup onDone={() => router.push(next === "/auth" ? next : safeNext(next))} />;
}
