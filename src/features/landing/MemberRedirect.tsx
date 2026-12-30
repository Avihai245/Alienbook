"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/features/auth/AuthProvider";

/** Members never stay on the landing page: "/" is their feed. (A stored session is sent on before paint by the page.) */
export function MemberRedirect() {
  const { user } = useAuth(), router = useRouter();
  useEffect(() => { if (user) router.replace("/feed"); }, [user, router]);
  return null;
}
