"use client";
import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";
import { CenterSpinner } from "@/components/ui/Spinner";

export default function MyProfile() {
  const { user, profile, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (profile) router.replace(`/profile/${profile.handle}`); }, [profile, router]);
  if (loading || (user && !profile)) return <main className="min-h-screen border-ab-line md:border-x"><CenterSpinner /></main>;
  if (!user) return (
    <main className="min-h-screen border-ab-line md:border-x">
      <div className="mx-auto max-w-[380px] px-6 py-20">
        <p className="text-[31px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">Your profile lives here</p>
        <p className="mt-2 text-[15px] leading-5 text-ab-muted">Sign in to set up your being, follow others and keep your posts in one place.</p>
        <Link href="/auth?next=/profile" className="mt-7 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover">Sign in</Link>
      </div>
    </main>
  );
  return <main className="min-h-screen border-ab-line md:border-x"><CenterSpinner /></main>;
}
