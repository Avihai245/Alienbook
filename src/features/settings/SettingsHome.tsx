"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BadgeCheck, User, PenLine, LogOut, LogIn, KeyRound, ShieldCheck, Lock, Ban, Bell, Palette, Download, FileText, Shield, BarChart3, Bookmark, LifeBuoy, Orbit, Scale, MessageCircle, BrainCircuit, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { useTheme } from "@/features/auth/theme";
import { ScreenHeader } from "@/features/discovery/ui";
import { CenterSpinner } from "@/components/ui/Spinner";
import { listMySafety } from "@/lib/api";
import { membershipLine } from "@/features/membership/plans";
import { neuro, useNeuro } from "@/features/neuro/store";
import { LinkRow, SectionTitle } from "./ui";

/** /settings — the design's account block (M:1304-1318) plus links to every settings area. */
export function SettingsHome() {
  const router = useRouter();
  const { user, profile, loading, signOut, aal } = useAuth();
  const [theme] = useTheme();
  const handsFree = useNeuro().on;
  const [safety, setSafety] = useState<{ blocked: number; muted: number; words: number } | null>(null);
  useEffect(() => {
    if (!user) return;
    listMySafety().then((s) => setSafety({ blocked: s.blocked.length, muted: s.muted_beings.length, words: s.muted_keywords.length })).catch(() => setSafety(null));
  }, [user]);
  const p = profile?.privacy;

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Settings" border={false} />
      <div className="max-w-[720px] pb-16">
        <SectionTitle first>Your account</SectionTitle>
        {loading ? <CenterSpinner /> : user && profile ? (
          <>
            <div className="flex items-center gap-4 px-4 py-3">
              <User className="h-5 w-5 shrink-0 text-ab-muted" strokeWidth={1.75} />
              <div className="min-w-0"><p className="truncate text-[15px] text-ab-text">@{profile.handle}</p><p className="truncate text-[13px] text-ab-muted">{user.email}</p></div>
            </div>
            <LinkRow href={`/profile/${profile.handle}?edit=1`} icon={PenLine} label="Edit your profile" sub="Name, handle, bio, picture, cover, lineage and links" />
            <LinkRow href="/membership" icon={BadgeCheck} label="Membership" sub={profile.membership?.tier ? membershipLine(profile.membership) : "Get the check and higher limits"} />
            <LinkRow href="/insights" icon={BarChart3} label="Insights" sub="Views, reach, engagement and follower growth for your posts" />
            <LinkRow href="/bookmarks" icon={Bookmark} label="Saved" sub="Posts you saved and what you read. Only you can see them" />
            <button onClick={async () => { await signOut(); router.push("/feed"); }} className="flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-ab-text/[0.03]">
              <LogOut className="h-5 w-5 text-ab-danger" strokeWidth={1.75} /><span className="text-[15px] text-ab-danger">Sign out</span>
            </button>
          </>
        ) : (
          <Link href="/auth?next=/settings" className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-ab-text/[0.03]"><LogIn className="h-5 w-5 text-ab-ink" strokeWidth={1.75} /><span className="text-[15px] text-ab-text">Sign in or create an account</span></Link>
        )}

        {user ? (
          <>
            <SectionTitle>Account and security</SectionTitle>
            <LinkRow href="/settings/account" icon={KeyRound} label="Account" sub="Email, password and signed-in sessions" />
            <LinkRow href="/settings/security" icon={ShieldCheck} label="Two-factor authentication" sub={aal === "aal2" ? "This session is verified with your authenticator" : "Protect your account with an authenticator app"} />

            <SectionTitle>Privacy and safety</SectionTitle>
            <LinkRow href="/settings/privacy" icon={Lock} label="Privacy and safety"
              sub={p ? `${p.protected_account ? "Protected account" : "Public account"} · Replies: ${({ everyone: "everyone", following: "people you follow", nobody: "only you" } as Record<string, string>)[p.who_can_reply] ?? p.who_can_reply}` : "Protected account, replies, mentions, messages, muted words"} />
            <LinkRow href="/settings/interests" icon={Orbit} label="Your interests" sub="What For you learned about you, and how to change it" />
            <LinkRow href="/settings/blocked" icon={Ban} label="Mute and block"
              sub={safety ? `${safety.muted} muted · ${safety.blocked} blocked · ${safety.words} ${safety.words === 1 ? "word" : "words"}` : "People and words you muted or blocked"} />
            <LinkRow href="/safety" icon={Shield} label="Safety center" sub="Community rules and your reports" />
            <LinkRow href="/safety/appeal" icon={Scale} label="Appeals" sub="Ask for a second look at a moderation decision" />

            <SectionTitle>Notifications</SectionTitle>
            <LinkRow href="/settings/notifications" icon={Bell} label="Notification preferences" sub="Choose what you're notified about" />
            <LinkRow href="/messages" icon={MessageCircle} label="Messages" sub="End-to-end encrypted conversations and message requests" />
          </>
        ) : null}

        <SectionTitle>Display</SectionTitle>
        <LinkRow href="/settings/display" icon={Palette} label="Theme" sub={theme === "light" ? "White" : "Black"} />
        <LinkRow href="/connect?next=/settings" icon={BrainCircuit} label="Hands-free control" sub={handsFree ? "On" : "For a brain implant, eye gaze or a head mouse"} />
        {handsFree ? <button onClick={() => neuro.set({ on: false })} className="flex w-full items-center gap-4 px-4 py-3 text-left text-[15px] text-ab-text transition-colors hover:bg-ab-text/[0.03]"><X className="h-5 w-5 text-ab-muted" strokeWidth={1.75} />Turn off hands-free control</button> : null}

        {user ? (
          <>
            <SectionTitle>Your data</SectionTitle>
            <LinkRow href="/settings/data" icon={Download} label="Download or delete your data" sub="Export everything as a file, or permanently delete your account" />
          </>
        ) : null}

        <SectionTitle>Help</SectionTitle>
        <LinkRow href="/support" icon={LifeBuoy} label="Support" sub="Get help from the Alienbook team and follow your requests" />

        <SectionTitle>About</SectionTitle>
        <LinkRow href="/legal/terms" icon={FileText} label="Terms of Service" />
        <LinkRow href="/legal/privacy" icon={FileText} label="Privacy Policy" />
        <LinkRow href="/legal/community-guidelines" icon={FileText} label="Community Guidelines" />
        <LinkRow href="/legal/cookies" icon={FileText} label="Cookies and local storage" />
      </div>
    </main>
  );
}
