"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Search, Bell, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { followUser, getFeed, getTrending, suggestBeings } from "@/lib/api";
import { getFrequency, type Frequency } from "@/lib/api-extra";
import { levelFor } from "@/features/karma/levels";
import { supabase } from "@/lib/supabase/client";
import { usePresenceCount } from "@/features/presence/presence";
import { emitFollowChanged } from "@/features/posts/events";
import { NotificationsDropdown } from "@/components/shell/NotificationsDropdown";
import { toast } from "@/components/ui/toast";
import { compact, formatRelative } from "@/lib/format";
import type { AppError } from "@/lib/errors";
import type { Post, Profile } from "@/lib/types";

const box = "rounded-2xl border border-ab-line";
const title = "text-[20px] font-extrabold leading-6 text-ab-text";

export function RightRail() {
  const router = useRouter();
  const { user, unread } = useAuth();
  const online = usePresenceCount();
  const [q, setQ] = useState("");
  const [notif, setNotif] = useState(false);
  const [freq, setFreq] = useState<Frequency | null>(null);
  const [today, setToday] = useState<Post[]>([]);
  const [newsHidden, setNewsHidden] = useState(false);
  const [trends, setTrends] = useState<{ tag: string; count: number }[]>([]);
  const [freqs, setFreqs] = useState<{ tag: string; count: number }[]>([]);
  const [who, setWho] = useState<Profile[]>([]);
  const [events, setEvents] = useState<{ id: string; handle: string; at: string }[]>([]);

  useEffect(() => { try { setNewsHidden(localStorage.getItem("ab_news_hidden") === new Date().toDateString()); } catch { /* ignore */ } }, []);
  useEffect(() => {
    getFeed("hot", null, { limit: 3 }).then((r) => setToday(r.items.filter((p) => Date.now() - new Date(p.created_at).getTime() < 86400_000 * 2).slice(0, 3))).catch(() => undefined);
    getTrending(72).then((t) => { setTrends(t.hashtags.slice(0, 6)); setFreqs(t.frequencies); }).catch(() => undefined);
  }, []);
  useEffect(() => {
    suggestBeings(3).then(setWho).catch(() => setWho([]));
    if (user) getFrequency().then(setFreq).catch(() => undefined); else setFreq(null);
  }, [user]);
  useEffect(() => {
    const ch = supabase().channel("rail:live").on("postgres_changes", { event: "INSERT", schema: "public", table: "transmissions" }, async (p) => {
      const row = p.new as { id: string; author_id: string; parent_id: string | null; created_at: string };
      if (row.parent_id) return;
      const { data } = await supabase().from("profiles").select("handle").eq("id", row.author_id).maybeSingle();
      setEvents((e) => [{ id: row.id, handle: data?.handle ?? "a being", at: row.created_at }, ...e].slice(0, 5));
    }).subscribe();
    return () => { void supabase().removeChannel(ch); };
  }, []);

  const lvl = freq ? levelFor(freq.karma) : null;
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
        <NotificationsDropdown open={notif} onClose={() => setNotif(false)} />

        {!user ? (
          <section className={`${box} p-4`}>
            <h2 className={title}>New to Alienbook?</h2>
            <p className="mt-1 text-[13px] text-ab-muted">Sign up now to get your own personalized timeline.</p>
            <Link href="/auth?mode=signup" className="mt-4 flex h-10 items-center justify-center rounded-full bg-ab-text text-[15px] font-bold text-ab-bg">Create account</Link>
            <Link href="/auth" className="mt-2 flex h-10 items-center justify-center rounded-full border border-ab-line2 text-[15px] font-bold text-ab-text">Sign in</Link>
          </section>
        ) : null}

        <section className={`${box} px-4 py-3`}>
          <div className="flex items-center justify-between">
            <h2 className={title}>Live now</h2>
            <span className="flex items-center gap-1.5 text-[13px] text-ab-muted"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ab-accent opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-ab-accent" /></span>{online.toLocaleString()} here now</span>
          </div>
          {events.length === 0 ? <p className="mt-2 text-[13px] text-ab-muted">New transmissions appear here the moment they land.</p> : (
            <ul className="mt-2 space-y-1.5">
              {events.map((e) => <li key={e.id} className="text-[13px] text-ab-text"><Link href={`/post/${e.id}`} className="hover:underline"><span className="font-bold">@{e.handle}</span> sent a transmission · <span className="text-ab-muted">{formatRelative(e.at)}</span></Link></li>)}
            </ul>
          )}
        </section>

        {lvl && freq ? (
          <Link href="/karma" className={`${box} block px-4 py-3 transition-colors hover:bg-ab-text/[0.03]`}>
            <h2 className={title}>Your frequency</h2>
            <div className="mt-3 flex items-center gap-3">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full" style={{ background: `conic-gradient(${lvl.level.color} ${lvl.pct * 3.6}deg, var(--ab-line) 0)` }}>
                <span className="flex h-11 w-11 flex-col items-center justify-center rounded-full bg-ab-bg"><span className="text-[13px] font-extrabold" style={{ color: lvl.level.color }}>{lvl.level.dim}</span></span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold text-ab-text">{lvl.level.name} · {lvl.level.hz} Hz</p>
                <p className="text-[13px] text-ab-muted">{freq.karma.toLocaleString()} karma{lvl.next ? ` · ${lvl.toNext.toLocaleString()} to ${lvl.next.dim}` : ""}</p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ab-line"><div className="h-full rounded-full" style={{ width: `${lvl.pct}%`, background: lvl.level.color }} /></div>
              </div>
            </div>
          </Link>
        ) : null}

        {user ? (
          <section className={`${box} px-4 py-3`}>
            <h2 className={title}>Get verified</h2>
            <p className="mt-1 text-[15px] leading-5 text-ab-text">Verification and Premium are coming soon. See the plans and join the waitlist.</p>
            <Link href="/membership" className="mt-3 inline-flex h-9 items-center rounded-full bg-[#1d9bf0] px-4 text-[15px] font-bold text-white transition-opacity hover:opacity-90">Get verified</Link>
          </section>
        ) : null}

        {!newsHidden && today.length > 0 ? (
          <section className={`${box} px-4 py-3`}>
            <div className="flex items-center justify-between">
              <h2 className={title}>Today on Alienbook</h2>
              <button onClick={() => { setNewsHidden(true); try { localStorage.setItem("ab_news_hidden", new Date().toDateString()); } catch { /* ignore */ } }} aria-label="Dismiss" className="flex h-8 w-8 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08]"><X className="h-4 w-4" /></button>
            </div>
            <ul className="mt-2 space-y-3">
              {today.map((p) => (
                <li key={p.id}><Link href={`/post/${p.id}`} className="block">
                  <p className="line-clamp-2 text-[15px] font-bold leading-5 text-ab-text">{p.content}</p>
                  <p className="mt-0.5 text-[13px] text-ab-muted">@{p.author?.handle}{p.author?.is_demo ? " · Demo" : ""} · {formatRelative(p.created_at)} · {compact(p.counts.resonate)} resonance</p>
                </Link></li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className={`${box} py-3`}>
          <h2 className={`${title} px-4`}>What&apos;s happening</h2>
          <ul className="mt-1">
            {(trends.length ? trends.map((t) => ({ k: "#" + t.tag, href: `/explore?q=${encodeURIComponent("#" + t.tag)}`, n: t.count, sub: "Trending" }))
              : freqs.map((t) => ({ k: t.tag.replace(/([a-z])([A-Z])/g, "$1 $2"), href: `/explore?frequency=${t.tag}`, n: t.count, sub: "Frequency" }))).map((t) => (
              <li key={t.k}><Link href={t.href} className="block px-4 py-2.5 transition-colors hover:bg-ab-text/[0.03]">
                <p className="text-[13px] text-ab-muted">{t.sub}</p>
                <p className="text-[15px] font-bold text-ab-text">{t.k}</p>
                <p className="text-[13px] text-ab-muted">{t.n.toLocaleString()} {t.n === 1 ? "transmission" : "transmissions"} · last 3 days</p>
              </Link></li>
            ))}
            {trends.length === 0 && freqs.length === 0 ? <li className="px-4 py-3 text-[13px] text-ab-muted">Nothing trending yet.</li> : null}
          </ul>
          <Link href="/explore" className="block px-4 pt-2 text-[15px] text-ab-ink hover:underline">Show more</Link>
        </section>

        {who.length > 0 ? (
          <section className={`${box} py-3`}>
            <h2 className={`${title} px-4`}>Who to follow</h2>
            <ul className="mt-1">
              {who.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                  <Link href={`/profile/${p.handle}`} aria-label={`@${p.handle}`} className="h-10 w-10 shrink-0 overflow-hidden rounded-full"><BeingAvatar being={p} /></Link>
                  <Link href={`/profile/${p.handle}`} className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold text-ab-text">{p.display_name}{p.is_demo ? <span className="ml-1 rounded bg-ab-text/[0.08] px-1 text-[11px] font-bold text-ab-muted">Demo</span> : null}</p>
                    <p className="truncate text-[13px] text-ab-muted">@{p.handle}</p>
                  </Link>
                  <button onClick={() => follow(p)} className="h-8 rounded-full bg-ab-text px-4 text-[14px] font-bold text-ab-bg transition-colors hover:bg-ab-text/85">Follow</button>
                </li>
              ))}
            </ul>
            <Link href="/explore?tab=beings" className="block px-4 pt-2 text-[15px] text-ab-ink hover:underline">Show more</Link>
          </section>
        ) : null}

        <nav aria-label="Footer" className="flex flex-wrap gap-x-3 px-4 text-[13px] text-ab-muted [&_a]:inline-block [&_a]:py-1">
          <Link href="/more" className="hover:underline">About</Link>
          <Link href="/karma" className="hover:underline">Frequency Guide</Link>
          <Link href="/legal/community-guidelines" className="hover:underline">Community rules</Link>
          <Link href="/legal/privacy" className="hover:underline">Privacy</Link>
          <Link href="/legal/terms" className="hover:underline">Terms</Link>
          <Link href="/ads" className="hover:underline">Advertise</Link>
          <span>© {new Date().getFullYear()} Alienbook</span>
        </nav>
      </div>
    </aside>
  );
}
