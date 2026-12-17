"use client";
import { AtlasPromo } from "@/features/atlas/AtlasPromo";
import { Wire } from "@/features/wire/Wire";
import { SkyNow } from "@/features/sky/SkyNow";
import { UpcomingGatherings } from "@/features/gatherings/UpcomingGatherings";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search, Bell, X, Feather } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { followUser, getFeed, getTrending, suggestBeings } from "@/lib/api";
import { getFrequency, type Frequency } from "@/lib/api-extra";
import { levelFor } from "@/features/karma/levels";
import { usePresenceCount } from "@/features/presence/presence";
import { emitFollowChanged } from "@/features/posts/events";
import { onNewPublicPost } from "./publicFeed";
import { reasonFor } from "./BeingsCarousel";
import { NotificationsDropdown } from "@/components/shell/NotificationsDropdown";
import { toast } from "@/components/ui/toast";
import { compact, formatRelative } from "@/lib/format";
import type { AppError } from "@/lib/errors";
import type { Post, Profile } from "@/lib/types";

const box = "rounded-2xl border border-ab-line";
const title = "text-[20px] font-extrabold leading-6 text-ab-text";

export function RightRail() {
  const router = useRouter();
  const { user, profile, unread } = useAuth();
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
  const live = useRef<{ ids: string[]; last: number; timer: ReturnType<typeof setTimeout> | null }>({ ids: [], last: 0, timer: null });

  useEffect(() => { try { setNewsHidden(localStorage.getItem("ab_news_hidden") === new Date().toDateString()); } catch { /* ignore */ } }, []);
  useEffect(() => {
    getFeed("hot", null, { limit: 3 }).then((r) => setToday(r.items.filter((p) => Date.now() - new Date(p.created_at).getTime() < 86400_000 * 2).slice(0, 3))).catch(() => undefined);
    getTrending(72).then((t) => { setTrends(t.hashtags.slice(0, 6)); setFreqs(t.frequencies); }).catch(() => undefined);
  }, []);
  useEffect(() => {
    suggestBeings(3).then(setWho).catch(() => setWho([]));
    if (user) getFrequency().then(setFreq).catch(() => undefined); else setFreq(null);
  }, [user]);
  // Live now: new public posts arrive as broadcasts ({ id, author_id }) on "feed:public". The rail never
  // queries per event: it re-reads the newest posts at most once a minute while events keep arriving
  // (first refresh after a short batching delay), and lists those that landed while it was open.
  useEffect(() => {
    const L = live.current;
    const refresh = () => {
      L.timer = null;
      L.last = Date.now();
      const want = new Set(L.ids);
      getFeed("latest", null, { limit: 10 })
        .then((r) => setEvents(r.items.filter((p) => want.has(p.id) && !p.reposted_by).slice(0, 5)
          .map((p) => ({ id: p.id, handle: p.author?.handle ?? "a being", at: p.created_at }))))
        .catch(() => undefined);
    };
    const off = onNewPublicPost(({ id }) => {
      if (L.ids.includes(id)) return;
      L.ids = [id, ...L.ids].slice(0, 20);
      if (L.timer) return;
      L.timer = setTimeout(refresh, Math.max(2_000, L.last + 60_000 - Date.now()));
    });
    return () => { off(); if (L.timer) { clearTimeout(L.timer); L.timer = null; } };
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
        <Wire compact />
        <AtlasPromo compact />
        <SkyNow compact />
        <UpcomingGatherings compact />
        <NotificationsDropdown open={notif} onClose={() => setNotif(false)} />

        {!user ? (
          <section className={`${box} p-4`}>
            <h2 className={`${title} tracking-[-0.01em]`}>New to Alienbook?</h2>
            <p className="mt-1 text-[13px] leading-4 text-ab-muted">Sign up to get your own personalized timeline.</p>
            <Link href="/auth?mode=signup" className="mt-4 flex h-10 items-center justify-center rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover">Create account</Link>
            <Link href="/auth" className="mt-2 flex h-10 items-center justify-center rounded-full border border-ab-line2 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06]">Sign in</Link>
          </section>
        ) : null}

        <section className="border border-ab-line p-4" aria-labelledby="rail-live">
          <div className="flex items-center justify-between">
            <h2 id="rail-live" className="flex items-center gap-2 text-[15px] font-extrabold text-ab-text">
              <span aria-hidden className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ab-accent opacity-60 motion-reduce:animate-none" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-ab-accent" /></span>Live now
            </h2>
            {/* Real presence: beings with Alienbook open right now. */}
            <p className="text-[13px] text-ab-muted"><span className="font-bold tabular-nums text-ab-text">{online.toLocaleString("en-US")}</span> online</p>
          </div>
          {events.length === 0 ? <p className="mt-2 text-[13px] leading-[18px] text-ab-muted">New transmissions appear here as they land.</p> : (
            <ul className="mt-2 space-y-2.5">
              {events.map((e) => (
                <li key={e.id}><Link href={`/post/${e.id}`} className="animate-rise flex items-start gap-2.5">
                  <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ab-surf2 text-ab-ink"><Feather className="h-3.5 w-3.5" strokeWidth={2} /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[13px] text-ab-text"><span className="font-bold">@{e.handle}</span> sent a transmission</span><span className="block text-[12px] text-ab-muted">{formatRelative(e.at)}</span></span>
                </Link></li>
              ))}
            </ul>
          )}
        </section>

        {lvl && freq ? (
          <Link href="/karma" className={`${box} group block p-4 transition-colors hover:bg-ab-text/[0.02]`}>
            <div className="flex items-center gap-3">
              <span aria-hidden className="relative h-12 w-12 shrink-0 rounded-full p-[2px]" style={{ background: `conic-gradient(${lvl.level.color} ${lvl.pct * 3.6}deg, var(--ab-line) 0)` }}>
                <span className="flex h-full w-full items-center justify-center rounded-full bg-ab-bg text-[13px] font-extrabold text-ab-text">{lvl.level.dim}</span>
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[13px] font-normal text-ab-muted">Your frequency</h2>
                <p className="truncate text-[17px] font-extrabold leading-5 text-ab-text">{lvl.level.name} <span className="text-[13px] font-medium text-ab-muted">· {lvl.level.hz} Hz</span></p>
              </div>
              <div className="text-right"><p className="text-[17px] font-extrabold tabular-nums text-ab-text">{freq.karma.toLocaleString("en-US")}</p><p className="text-[11px] text-ab-muted">karma</p></div>
            </div>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-ab-line"><div className="h-full rounded-full" style={{ width: `${lvl.pct}%`, background: lvl.level.color }} /></div>
            <p className="mt-2 text-[12px] text-ab-muted">{lvl.next ? `${lvl.toNext.toLocaleString("en-US")} karma to ${lvl.next.dim}` : "Highest frequency reached"}</p>
          </Link>
        ) : null}

        {user ? (
          <section className={`${box} px-4 py-3`}>
            <h2 className={title}>Today’s learning</h2>
            <p className="mt-1 text-[15px] leading-5 text-ab-text">One brief, one record, one lesson. Each takes a few minutes, cites its sources and ends with a short question.</p>
            <Link href="/learn" className="mt-3 inline-flex h-9 items-center rounded-full bg-ab-accent px-4 text-[15px] font-bold text-ab-onaccent transition-opacity hover:opacity-90">Open Learn</Link>
          </section>
        ) : null}

        {!newsHidden && today.length > 0 ? (
          <section className={`${box} overflow-hidden`}>
            <div className="flex items-center justify-between px-4 pb-1 pt-3">
              <h2 className={title}>Today on Alienbook</h2>
              <button onClick={() => { setNewsHidden(true); try { localStorage.setItem("ab_news_hidden", new Date().toDateString()); } catch { /* ignore */ } }} aria-label="Dismiss Today on Alienbook" className="flex h-8 w-8 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><X className="h-4 w-4" strokeWidth={2} /></button>
            </div>
            <ul>
              {today.map((p) => (
                <li key={p.id}><Link href={`/post/${p.id}`} className="block px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
                  <p className="line-clamp-2 text-[15px] font-bold leading-5 text-ab-text">{p.content}</p>
                  <div className="mt-1 flex min-w-0 items-center gap-2 text-[13px] text-ab-muted">
                    <span aria-hidden className="h-5 w-5 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p.author} /></span>
                    <span className="truncate">@{p.author?.handle}{p.author?.is_demo ? " · Guide" : ""} · {formatRelative(p.created_at)} · {compact(p.counts.resonate)} resonance</span>
                  </div>
                </Link></li>
              ))}
            </ul>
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
                <span className="mt-0.5 block text-[13px] leading-4 text-ab-muted">{t.n.toLocaleString("en-US")} {t.n === 1 ? "transmission" : "transmissions"} · last 3 days</span>
              </Link></li>
            ))}
            {trends.length === 0 && freqs.length === 0 ? <li className="px-4 pb-4 pt-2 text-[15px] text-ab-muted">No trending topics yet. Tag a transmission with #topics and it will surface here.</li> : null}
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
          <Link href="/karma" className="hover:underline">Frequency Guide</Link>
          <Link href="/legal/community-guidelines" className="hover:underline">Community rules</Link>
          <Link href="/legal/privacy" className="hover:underline">Privacy</Link>
          <Link href="/legal/terms" className="hover:underline">Terms</Link>
          <span>© {new Date().getFullYear()} Alienbook</span>
        </nav>
      </div>
    </aside>
  );
}
