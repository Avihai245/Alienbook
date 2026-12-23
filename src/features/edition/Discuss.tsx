"use client";
import { useRouter } from "next/navigation";
import { MessageSquarePlus } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose } from "@/components/shell/compose-store";

/** Opens the composer with the question of the day (or sends a guest to sign in first). */
export function DiscussButton({ text, next }: { text: string; next: string }) {
  const { user } = useAuth();
  const router = useRouter();
  return (
    <button type="button" onClick={() => (user ? compose.open({ text }) : router.push(`/auth?next=${encodeURIComponent(next)}`))}
      className="inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">
      <MessageSquarePlus className="h-5 w-5" />Answer on Alienbook
    </button>
  );
}
