"use client";
import { Wire } from "@/features/wire/Wire";
import { SkyNow } from "@/features/sky/SkyNow";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Search, Bell } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { followUser, getTrending, suggestBeings } from "@/lib/api";
import { emitFollowChanged } from "@/features/posts/events";
import { reasonFor } from "./BeingsCarousel";
import { NotificationsDropdown } from "@/components/shell/NotificationsDropdown";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";

const box = "rounded-2xl border border-ab-line";
const title = "text-[20px] font-extrabold leading-6 text-ab-text";

export function RightRail() {
  const router = useRouter();
  const { user, profile, unread } = useAuth();
  const [q, setQ] = useState("");
  const [notif, setNotif] = useState(false);
  const [trends, setTrends] = useState<{ tag: string; count: number }[]>([]);
  const [freqs, setFreqs] = useState<{ tag: string; count: number }[]>([]);
  const [who, setWho] = useState<Profile[]>([]);

  useEffect(() => {
    getTrending(72).then((t) => { setTrends(t.hashtags.slice(0, 6)); setFreqs(t.frequencies); }).catch(() => undefined);
  }, []);
  useEffect(() => {
    suggestBeings(3).then(setWho).catch(() => setWho([]));
  }, [user]);
  const follow = async (p: Profile) => {
    if (!user) { router.push("/auth"); return; }
    try { const r = await followUser(p.id); emitFollowChanged(p.id, r.state); setWho((w) => w.filter((x) => x.id !== p.id)); toast(r.state === "requested" ? `Request sent to @${p.handle}` : `Following @${p.handle}`); }
    catch (e) { toast.error("Couldn't follow", (e as AppError).message); }
  };

  return (
    <aside aria-label="Discover" className="hidden w-[340px] shrink-0 lg:block 2xl:w-[380px] lg:pr-5">
      <div className="sticky top-0 flex flex-col gap-4 pb-6">
        <div className="sticky top-0 z-10 flex items-center gap-2 bg-ab-bg pb-1 pt-1.5">
          <form role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/explore?q=${encodeURIComponent(q.trim())}`); }} className="group flex h-[42px] flex-1 items-center gap-3 rounded-full border border-transparent bg-ab-line px-4 focus-within:border-ab-accent focus-within:bg-ab-bg">
            <Search className="h-[18px] w-[18px] shrink-0 text-ab-muted group-focus-within:text-ab-ink" strokeWidth={2} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Alienbook" aria-label="Search Alienbook" className="w-full bg-transparent text-[15px] text-ab-text placeholder:text-ab-muted focus:outline-none" />
          </form>
          <button aria-label="Notifications" onClick={() => setNotif((v) => !v)} className="relative flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.08]">
            <Bell className="h-[22px] w-[22px]" strokeWidth={1.75} />
            {user && unread.notifications > 0 ? <span className="absolute right-1 top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-ab-accent px-1 text-[11px] font-bold text-ab-onaccent">{unread.notifications}</span> : null}
          </button>
        </div>
        <Wire compact />
        <SkyNow compact />
        <NotificationsDropdown open={notif} onClose={() => setNotif(false)} />

        {!user ? (
          <section className={`${box} p-4`}>
            <h2 className={`${title} tracking-[-0.01em]`}>New to Alienbook?</h2>
            <p className="mt-1 text-[13px] leading-4 text-ab-muted">Sign up to get your own personalized timeline.</p>
            <Link href="/auth?mode=signup" className="mt-4 flex h-10 items-center justify-center rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover">Create account</Link>
            <Link href="/auth" className="mt-2 flex h-10 items-center justify-center rounded-full border border-ab-line2 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06]">Sign in</Link>
          </section>
        ) : null}


        <section className={`${box} overflow-hidden`}>
          <h2 className={`${title} px-4 pb-1 pt-3 tracking-[-0.01em]`}>What&apos;s happening</h2>
          <ul>
            {(trends.length ? trends.map((t) => ({ k: "#" + t.tag, href: `/explore?q=${encodeURIComponent("#" + t.tag)}`, n: t.count, sub: "Trending" }))
              : freqs.map((t) => ({ k: t.tag.replace(/([a-z])([A-Z])/g, "$1 $2"), href: `/explore?frequency=${t.tag}`, n: t.count, sub: "Frequency" }))).map((t, i) => (
              <li key={t.k}><Link href={t.href} className="block px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
                <span className="block text-[13px] leading-4 text-ab-muted">{i + 1} · {t.sub}</span>
                <span className="mt-0.5 block truncate text-[15px] font-bold leading-5 text-ab-text">{t.k}</span>
                <span className="mt-0.5 block text-[13px] leading-4 text-ab-muted">{t.n.toLocaleString("en-US")} {t.n === 1 ? "post" : "posts"} · last 3 days</span>
              </Link></li>
            ))}
            {trends.length === 0 && freqs.length === 0 ? <li className="px-4 pb-4 pt-2 text-[15px] text-ab-muted">No trending topics yet. Tag a post with #topics and it will surface here.</li> : null}
          </ul>
          <Link href="/explore" className="block px-4 py-3 text-[15px] text-ab-ink transition-colors hover:bg-ab-text/[0.03]">Show more</Link>
        </section>

        {who.length > 0 ? (
          <section className={`${box} overflow-hidden`}>
            <h2 className={`${title} px-4 pb-1 pt-3 tracking-[-0.01em]`}>Who to follow</h2>
            <ul>
              {who.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
                  <Link href={`/profile/${p.handle}`} tabIndex={-1} aria-hidden className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p} /></Link>
                  <Link href={`/profile/${p.handle}`} className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-1 text-[15px] font-bold leading-5 text-ab-text hover:underline"><span className="truncate">{p.display_name}</span>{p.is_demo ? <span title="Guide profile run by Alienbook, not a real person" className="shrink-0 rounded bg-ab-text/[0.08] px-1 text-[11px] font-bold text-ab-muted">Guide</span> : null}</span>
                    <span className="block truncate text-[15px] leading-5 text-ab-muted">@{p.handle}</span>
                    <span className="block truncate text-[13px] leading-4 text-ab-ink">{reasonFor(p, profile?.species)}</span>
                  </Link>
                  <button onClick={() => follow(p)} aria-label={`Follow @${p.handle}`} className="h-8 shrink-0 rounded-full bg-ab-text px-4 text-[14px] font-bold text-ab-bg transition-colors hover:bg-ab-text/85">Follow</button>
                </li>
              ))}
            </ul>
            <Link href="/explore?tab=beings" className="block px-4 py-3 text-[15px] text-ab-ink transition-colors hover:bg-ab-text/[0.03]">Show more</Link>
          </section>
        ) : null}

        <nav aria-label="Footer" className="flex flex-wrap gap-x-3 px-4 text-[13px] text-ab-muted [&_a]:inline-block [&_a]:py-1">
          <Link href="/about" className="hover:underline">About</Link>
          <Link href="/about/editorial" className="hover:underline">How we write</Link>
          <Link href="/karma" className="hover:underline">How karma works</Link>
          <Link href="/legal/community-guidelines" className="hover:underline">Community rules</Link>
          <Link href="/legal/privacy" className="hover:underline">Privacy</Link>
          <Link href="/legal/terms" className="hover:underline">Terms</Link>
          <span>© {new Date().getFullYear()} Alienbook</span>
        </nav>
      </div>
    </aside>
  );
}
