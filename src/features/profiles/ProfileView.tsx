"use client";
import { authHref } from "@/features/auth/links";
import { SeekerBadge } from "@/features/learn/SeekerBadge";
import { CreationsGallery } from "@/features/avatar/CreationsGallery";
import Link from "next/link";
import { PageIntro } from "@/features/pages/PageParts";
import { pageOf } from "@/features/pages/pages";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Mail, CalendarDays, MapPin, Link as LinkIcon, Lock, MoreHorizontal, Ban, VolumeX, Volume2, Flag, Copy, BarChart3, Sparkles, Bell, BellRing, ListPlus } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { CenterSpinner, Spinner } from "@/components/ui/Spinner";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { useFeed, useSentinel } from "@/features/feed/useFeed";
import { emitFollowChanged } from "@/features/posts/events";
import { ReportDialog } from "@/features/safety/ReportDialog";
import { ReadingLinks } from "@/features/readings/parts";
import { readingsKeptBy } from "@/features/readings/readings";
import { GuideIntro } from "@/features/guides/GuideParts";
import { callingOf, isPlaceholderBio } from "@/features/guides/guides";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import { levelFor } from "@/features/karma/levels";
import { getFrequency } from "@/lib/api-extra";
import { followUser, getProfile, setBlock, setMute, startConversation, unfollowUser } from "@/lib/api";
import { joinedLabel } from "@/lib/format";
import { toAppError, type AppError } from "@/lib/errors";
import { supabase } from "@/lib/supabase/client";
import type { FeedKind, ProfileView as PV } from "@/lib/types";
import { EditProfileDialog } from "./EditProfileDialog";
import { CheckMark, NameMark } from "@/components/ui/VerifiedBadge";
import { ShareButton } from "@/features/share/ShareButton";
import { siteUrl } from "@/lib/site";
import { isFounding, memberLabel, shareLine } from "./founding";
import { useMemberNo } from "./useMemberNo";
import { followersYouKnow, getPostAlerts, setPostAlerts } from "@/features/social/api";
import { AddToListDialog } from "@/features/lists/AddToListDialog";

// Comes after the profile itself: it reads the lists of the game.
const ProfileWorld = dynamic(() => import("@/features/worlds/ProfileWorld").then((m) => m.ProfileWorld), { ssr: false });

const TABS: { key: FeedKind | "creations"; label: string }[] = [
  { key: "profile_posts", label: "Posts" },
  { key: "profile_replies", label: "Replies" },
  { key: "profile_media", label: "Media" },
  { key: "profile_likes", label: "Likes" },
];

/** "Ari", "Ari and Bo", "Ari, Bo and 3 others you follow". */
function knownLabel({ count, items }: { count: number; items: { display_name: string }[] }): string {
  const names = items.slice(0, 2).map((i) => i.display_name);
  const rest = count - names.length;
  if (rest <= 0) return names.join(" and ");
  return `${names.join(", ")} and ${rest === 1 ? "1 other" : `${rest.toLocaleString("en-US")} others`} you follow`;
}

export function ProfileScreen({ handle }: { handle: string }) {
  const router = useRouter();
  const { user, refreshProfile } = useAuth();
  const [p, setP] = useState<PV | null | undefined>(undefined);
  const [tab, setTab] = useState<FeedKind | "creations">("profile_posts");
  const [menu, setMenu] = useState(false);
  const [dialog, setDialog] = useState<null | "edit" | "block" | "report" | "list">(null);
  const [karma, setKarma] = useState<number | null>(null);

  const [failed, setFailed] = useState<AppError | null>(null);
  const memberNo = useMemberNo(p?.id, p?.is_demo);

  // `null` only when the database says there is no such being; a failed request is its own state (QA-11).
  const load = () => getProfile(handle).then((r) => { setFailed(null); setP(r); }).catch((e) => { setFailed(toAppError(e)); });
  // Reload when the profile or the viewer changes (load is recreated every render).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setP(undefined); setFailed(null); void load(); }, [handle, user?.id]);
  // Retry by itself when the connection comes back.
  useEffect(() => {
    if (!failed) return;
    const again = () => void load();
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [failed]); // eslint-disable-line react-hooks/exhaustive-deps
  // Deep link from the account menu: /profile/<me>?edit=1 opens the editor.
  useEffect(() => {
    if (p?.viewer.is_me && new URLSearchParams(window.location.search).get("edit") === "1") {
      setDialog("edit");
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [p?.id, p?.viewer.is_me]);
  // Privacy-safe visit counter for the owner's Insights: the server counts one visit per signed-in visitor
  // per day and never stores who it was.
  useEffect(() => {
    if (!user || !p || p.viewer.is_me || p.viewer.limited || p.viewer.blocked) return;
    void supabase().rpc("record_profile_visit", { _handle: p.handle }).then(() => undefined, () => undefined);
  }, [user?.id, p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (p) getFrequency(p.handle).then((f) => setKarma(f?.karma ?? null)).catch(() => undefined); }, [p?.handle]); // eslint-disable-line react-hooks/exhaustive-deps

  // New-post alerts (the bell) and the followers the viewer already follows. Both are extras: the page works without them.
  const [alerts, setAlerts] = useState<boolean | null>(null);
  const [known, setKnown] = useState<Awaited<ReturnType<typeof followersYouKnow>> | null>(null);
  useEffect(() => {
    setAlerts(null);
    if (!user || !p?.viewer.following) return;
    let on = true;
    getPostAlerts(p.id).then((v) => on && setAlerts(v)).catch(() => undefined);
    return () => { on = false; };
  }, [user?.id, p?.id, p?.viewer.following]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setKnown(null);
    if (!user || !p || p.viewer.is_me || p.viewer.limited) return;
    let on = true;
    followersYouKnow(p.handle).then((k) => on && setKnown(k)).catch(() => undefined);
    return () => { on = false; };
  }, [user?.id, p?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const canView = !!p && p.viewer.can_view_posts && !p.viewer.blocked;
  const feed = useFeed(tab === "creations" ? "profile_posts" : tab, { target: p?.handle, enabled: !!p && canView && tab !== "creations" });
  const sentinel = useSentinel(feed.loadMore, !feed.done && !feed.loading && feed.items.length > 0);

  if (failed && !p) {
    return (
      <main className="min-h-screen border-ab-line md:border-x">
        <BackHeader title="Profile" />
        <EmptyState tone="error" title={failed.code === "network" ? "Can't reach Alienbook" : "This profile didn't load"}
          body={failed.code === "network" ? `We couldn't load @${handle} because the connection dropped. The account may well exist — check your connection and try again.` : failed.message}
          action="Try again" onAction={() => { setFailed(null); setP(undefined); void load(); }} />
      </main>
    );
  }
  if (p === undefined) return <main className="min-h-screen border-ab-line md:border-x"><BackHeader title="Profile" /><CenterSpinner /></main>;
  if (p === null) {
    return (
      <main className="min-h-screen border-ab-line md:border-x">
        <BackHeader title="Profile" />
        <div className="h-[200px] w-full bg-ab-line2" />
        <div className="px-4 pb-10">
          <div className="-mt-[67px] h-[134px] w-[134px] rounded-full border-4 border-black bg-ab-surf2" />
          <p className="mt-3 text-[20px] font-extrabold text-ab-text">@{handle}</p>
          <p className="mt-10 text-[31px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">This account doesn&apos;t exist</p>
          <p className="mt-2 text-[15px] text-ab-muted">Try searching for another.</p>
        </div>
      </main>
    );
  }

  const me = p.viewer.is_me;
  const blockedBy = !!p.viewer.blocked_by;
  const limited = !!p.viewer.limited;
  const restricted = p.account_status !== "active";
  // Signed-out visitors keep the buttons (they lead to sign-in); for signed-in viewers the database decides.
  const canFollow = !user || p.viewer.can_follow !== false;
  const canMessage = !p.is_demo && !p.viewer.blocked && (!user || p.viewer.can_message !== false);
  const page = pageOf(p);
  const sp = SPECIES[speciesKeyFromName(p.species)];
  const lvl = karma != null ? levelFor(karma) : null;
  const banner = page ? { backgroundImage: `url("/guides/photos/${page.banner}.jpg")`, backgroundSize: "cover", backgroundPosition: "center" } : p.banner_url ? { backgroundImage: `url("${encodeURI(p.banner_url)}")`, backgroundSize: "cover", backgroundPosition: "center" }
    : { background: `radial-gradient(60% 120% at 82% 8%, ${sp.badgeColor}, transparent 70%), radial-gradient(70% 130% at 12% 100%, ${p.aura_color || "#7a4dff"}, transparent 72%), linear-gradient(120deg, #1b1440, #0d2b3a)` };

  const toggleFollow = async () => {
    if (!user) { router.push("/auth?next=/profile/" + p.handle); return; }
    try {
      if (p.viewer.following || p.viewer.requested) {
        await unfollowUser(p.id); emitFollowChanged(p.id, "none");
        setP({ ...p, followers_count: p.viewer.following ? p.followers_count - 1 : p.followers_count, viewer: { ...p.viewer, following: false, requested: false } });
      } else {
        const r = await followUser(p.id); emitFollowChanged(p.id, r.state);
        if (r.state === "requested") { setP({ ...p, viewer: { ...p.viewer, requested: true } }); toast("Follow request sent"); }
        else setP({ ...p, followers_count: p.followers_count + 1, viewer: { ...p.viewer, following: true, can_view_posts: true } });
      }
    } catch (e) { toast.error("Couldn't update follow", (e as AppError).message); }
  };
  const message = async () => {
    if (!user) { router.push(authHref()); return; }
    try { const id = await startConversation(p.id); router.push(`/messages/${id}`); } catch (e) { toast.error("Can't message", (e as AppError).message); }
  };
  const toggleAlerts = async () => {
    const next = !alerts;
    setAlerts(next);
    try { await setPostAlerts(p.id, next); toast(next ? `You'll get a notification when @${p.handle} posts` : `Alerts for @${p.handle} are off`); }
    catch (e) { setAlerts(!next); toast.error("Couldn't update alerts", (e as AppError).message); }
  };
  const followCls = p.viewer.following || p.viewer.requested
    ? "group/f h-10 min-w-[104px] rounded-full border border-ab-line2 px-4 text-[15px] font-bold text-ab-text transition-colors hover:border-ab-danger/25 hover:bg-ab-danger/10 hover:text-ab-danger"
    : "h-10 rounded-full bg-ab-text px-4 text-[15px] font-bold text-ab-bg transition-colors hover:bg-ab-text/85";

  return (
    <main className="ab-page min-h-screen border-ab-line md:border-x">
      <BackHeader title={p.display_name} sub={limited ? `@${p.handle}` : `${p.posts_count.toLocaleString()} ${p.posts_count === 1 ? "post" : "posts"}`} />
      <div className="bg-[var(--ab-card)] pb-1">
      <div className="h-[160px] w-full sm:h-[230px]" style={banner} />
      <div className="px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-y-3">
          <div className="relative z-[1] -mt-[52px] h-[104px] w-[104px] shrink-0 overflow-hidden rounded-full border-[5px] border-[var(--ab-card)] bg-ab-surf2 sm:-mt-[84px] sm:h-[168px] sm:w-[168px]"><BeingAvatar being={p} size="lg" /></div>
          <div className="ml-auto flex items-center gap-2 pt-3 max-[400px]:gap-1.5">
            {me ? (
              <>
                <Link href="/insights" className="flex h-10 items-center gap-1.5 rounded-full border border-ab-line2 px-3.5 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.08]"><BarChart3 className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden /><span className="max-[420px]:sr-only">Insights</span></Link>
                <ShareButton compact label="Share your profile" url={`${siteUrl()}/profile/${p.handle}`} text={shareLine(memberNo)} />
                <button onClick={() => setDialog("edit")} className="h-10 rounded-full border border-ab-line2 px-4 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.08]">Edit profile</button>
              </>
            ) : (
              <>
                <div className="relative">
                  <button onClick={() => setMenu((v) => !v)} aria-label="More" aria-haspopup="menu" className="flex h-10 w-10 items-center justify-center rounded-full border border-ab-line2 text-ab-text hover:bg-ab-text/[0.08]"><MoreHorizontal className="h-[18px] w-[18px]" /></button>
                  {menu ? (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
                      <div role="menu" className="absolute right-0 top-11 z-50 w-64 overflow-hidden rounded-xl border border-ab-line bg-ab-bg py-1 shadow-[0_0_15px_rgba(255,255,255,0.2),0_0_3px_1px_rgba(255,255,255,0.15)]">
                        <button role="menuitem" onClick={async () => { setMenu(false); await navigator.clipboard?.writeText(`${location.origin}/profile/${p.handle}`); toast("Link copied"); }} className="flex w-full items-center gap-3 px-4 py-3 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]"><Copy className="h-[18px] w-[18px]" />Copy link to profile</button>
                        {user && !limited && !p.viewer.blocked ? <button role="menuitem" onClick={() => { setMenu(false); setDialog("list"); }} className="flex w-full items-center gap-3 px-4 py-3 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]"><ListPlus className="h-[18px] w-[18px]" />Add to a list</button> : null}
                        {user && !limited ? <button role="menuitem" onClick={async () => { setMenu(false); try { await setMute("being", p.id, !p.viewer.muted); setP({ ...p, viewer: { ...p.viewer, muted: !p.viewer.muted } }); toast(p.viewer.muted ? `@${p.handle} unmuted` : `@${p.handle} muted`); } catch (e) { toast.error("Couldn't mute", (e as AppError).message); } }} className="flex w-full items-center gap-3 px-4 py-3 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]">{p.viewer.muted ? <Volume2 className="h-[18px] w-[18px]" /> : <VolumeX className="h-[18px] w-[18px]" />}{p.viewer.muted ? "Unmute" : "Mute"} @{p.handle}</button> : null}
                        {user ? <button role="menuitem" onClick={() => { setMenu(false); if (p.viewer.blocked) void setBlock(p.id, false).then(load).then(() => toast(`@${p.handle} unblocked`)); else setDialog("block"); }} className="flex w-full items-center gap-3 px-4 py-3 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]"><Ban className="h-[18px] w-[18px]" />{p.viewer.blocked ? "Unblock" : "Block"} @{p.handle}</button> : null}
                        {user ? <button role="menuitem" onClick={() => { setMenu(false); setDialog("report"); }} className="flex w-full items-center gap-3 px-4 py-3 text-[15px] font-bold text-ab-danger hover:bg-ab-text/[0.04]"><Flag className="h-[18px] w-[18px]" />Report @{p.handle}</button> : null}
                      </div>
                    </>
                  ) : null}
                </div>
                {canMessage ? <button onClick={message} aria-label={`Message @${p.handle}`} className="flex h-10 w-10 items-center justify-center rounded-full border border-ab-line2 text-ab-text transition-colors hover:bg-ab-text/[0.08]"><Mail className="h-[18px] w-[18px]" strokeWidth={1.75} /></button> : null}
                {alerts !== null && p.viewer.following ? <button onClick={toggleAlerts} aria-pressed={alerts} aria-label={`Notify me when @${p.handle} posts`} title="New post alerts" className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors hover:bg-ab-text/[0.08] ${alerts ? "border-ab-accent text-ab-ink" : "border-ab-line2 text-ab-text"}`}>{alerts ? <BellRing className="h-[18px] w-[18px]" strokeWidth={2} /> : <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />}</button> : null}
                {p.viewer.blocked ? <button onClick={() => void setBlock(p.id, false).then(load)} className="h-10 rounded-full bg-ab-danger px-4 text-[15px] font-bold text-white">Blocked</button>
                : !canFollow ? null : (
                  // The visible word changes on hover (Following → Unfollow); the accessible name stays stable and says what a click does.
                  <button onClick={toggleFollow} className={followCls}
                    aria-label={p.viewer.following ? `Following @${p.handle}. Activate to unfollow` : p.viewer.requested ? `Requested. Activate to cancel your follow request to @${p.handle}` : undefined}>
                    {p.viewer.following ? <><span className="group-hover/f:hidden">Following</span><span className="hidden group-hover/f:inline">Unfollow</span></> : p.viewer.requested ? <><span className="group-hover/f:hidden">Requested</span><span className="hidden group-hover/f:inline">Cancel</span></> : "Follow"}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-1">
            <h2 className="text-[28px] font-extrabold leading-8 tracking-[-0.02em] text-ab-text">{p.display_name}</h2>
            {p.is_protected ? <Lock className="h-[18px] w-[18px] text-ab-text" aria-label="Protected account" /> : null}
            <NameMark being={p} size={20} />
            {me && !p.verified && !p.is_demo && !restricted ? <Link href="/membership" className="ml-1.5 inline-flex h-7 items-center gap-1 rounded-full border border-ab-line2 pl-1.5 pr-2.5 text-[13px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.08]"><CheckMark size={16} />Get verified</Link> : null}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[16px] leading-6 text-ab-muted">@{p.handle}{limited ? null : page ? <span className="max-sm:w-full"><span aria-hidden className="max-sm:hidden">· </span>{page.subject}</span> : <span className="inline-flex items-center gap-1.5"><span aria-hidden className="max-sm:hidden">·</span><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: sp.badgeColor }} />{sp.name}</span>}{p.viewer.followed_by ? <span className="ml-2 rounded bg-ab-text/[0.08] px-1 text-[12px] text-ab-muted">Follows you</span> : null}{p.viewer.muted ? <span className="ml-2 inline-flex items-center gap-1 rounded bg-ab-text/[0.08] px-1 text-[12px] text-ab-muted"><VolumeX className="h-3 w-3" aria-hidden />Muted by you</span> : null}</p>
        </div>
        {memberLabel(memberNo) && !restricted ? (
          <span title="Member numbers are given once, in the order people joined" className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[13px] font-bold ${isFounding(memberNo) ? "border-ab-accent/50 bg-ab-accent/10 text-ab-ink" : "border-ab-line2 text-ab-muted"}`}>
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />{memberLabel(memberNo)}
          </span>
        ) : null}
        {restricted ? <p className="mt-3 rounded-md bg-ab-danger/10 px-3 py-2 text-[14px] font-semibold text-ab-danger">{p.account_status === "deactivated" ? "This account is deactivated." : `This account is ${p.account_status} for violating the Community Guidelines.`}{me ? <> <Link href="/safety/appeal" className="underline">Appeal this decision</Link></> : null}</p> : null}
        {page ? <PageIntro page={page} /> : p.is_demo ? <><GuideIntro being={p} /><ReadingLinks list={readingsKeptBy(p.handle)} title="Documents this Guide keeps" className="mt-5" /></> : null}
        {p.bio && !page && !(p.is_demo && (isPlaceholderBio(p.bio) || callingOf(p) === p.bio.trim())) ? <p dir="auto" className="mt-3 whitespace-pre-wrap text-[17px] leading-6 text-ab-text">{p.bio}</p> : null}
        {limited ? null : <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] leading-5 text-ab-muted">
          <SeekerBadge handle={p.handle} />
          {p.location ? <span className="flex items-center gap-1"><MapPin className="h-[18px] w-[18px]" strokeWidth={1.75} />{p.location}</span> : null}
          {p.profile_link ? <a href={p.profile_link} target="_blank" rel="noopener noreferrer nofollow ugc" className="flex items-center gap-1 text-ab-ink hover:underline"><LinkIcon className="h-[18px] w-[18px]" strokeWidth={1.75} />{p.profile_link.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40)}</a> : null}
          {p.links?.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="flex items-center gap-1 text-ab-ink hover:underline"><LinkIcon className="h-[18px] w-[18px]" strokeWidth={1.75} />{l.label}</a>)}
          <span className="flex items-center gap-1"><CalendarDays className="h-[18px] w-[18px]" strokeWidth={1.75} />{joinedLabel(p.created_at)}</span>
        </div>}
        {p.mission ? <p className="mt-2 text-[15px] text-ab-text"><span className="text-ab-muted">Mission · </span>{p.mission}</p> : null}
        {limited ? null : <div className="mt-3 flex gap-5 text-[16px] leading-6">
          <Link href={`/profile/${p.handle}/following`} className="hover:underline"><span className="font-bold text-ab-text">{p.following_count.toLocaleString()}</span> <span className="text-ab-muted">Following</span></Link>
          <Link href={`/profile/${p.handle}/followers`} className="hover:underline"><span className="font-bold text-ab-text">{p.followers_count.toLocaleString()}</span> <span className="text-ab-muted">Followers</span></Link>
        </div>}
      </div>
      {lvl && !limited && !page ? (
        <Link href="/karma" aria-label={`Karma: ${(karma ?? 0).toLocaleString("en-US")}, level ${lvl.level.name}`} className="mx-4 mt-4 flex items-center gap-3.5 rounded-2xl bg-ab-surf2 p-3.5 transition-colors hover:bg-ab-line sm:mx-6">
          <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[15px] font-extrabold text-[#0a0a0a]" style={{ background: lvl.level.color }}>{lvl.level.dim}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2"><span className="truncate text-[16px] font-bold text-ab-text">{lvl.level.name}</span><span className="shrink-0 text-[15px] font-bold text-ab-text">{(karma ?? 0).toLocaleString("en-US")} karma</span></span>
            <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-ab-line2"><span className="ab-grow block h-full rounded-full" style={{ width: `${Math.max(3, lvl.pct)}%`, background: lvl.level.color }} /></span>
            <span className="mt-1.5 block text-[13px] text-ab-muted">{lvl.next ? `${lvl.toNext.toLocaleString("en-US")} more to reach ${lvl.next.name}` : "The highest level there is"}</span>
          </span>
        </Link>
      ) : null}
      {!limited && !page && !p.is_demo && !p.viewer.blocked ? <ProfileWorld handle={p.handle} me={me} /> : null}
      {known && known.count > 0 ? (
        <Link href={`/profile/${p.handle}/followers`} className="mt-3 flex items-center gap-2 px-4 text-[13px] leading-4 text-ab-muted hover:underline">
          <span className="flex shrink-0 -space-x-1.5" aria-hidden>{known.items.map((k) => <span key={k.id} className="h-5 w-5 overflow-hidden rounded-full border border-ab-bg bg-ab-surf2"><BeingAvatar being={k} /></span>)}</span>
          <span>Followed by {knownLabel(known)}</span>
        </Link>
      ) : null}
      {limited ? <div className="mt-4" /> : <div role="tablist" className="mt-3 flex">
        {TABS.filter((t) => (t.key !== "profile_likes" && t.key !== "creations") || me).map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={`relative flex h-[53px] flex-1 items-center justify-center text-[15px] transition-colors hover:bg-ab-text/[0.06] ${tab === t.key ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`}>
            {t.label}{tab === t.key ? <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-ab-accent" /> : null}
          </button>
        ))}
      </div>}
      </div>
      {blockedBy ? <EmptyState title="You're blocked" body={`@${p.handle} has blocked you. You can't follow or message them, or see their posts.`} />
        : restricted && !me ? <EmptyState title={p.account_status === "deactivated" ? "Account deactivated" : `Account ${p.account_status}`} body="Posts from this account aren't available." />
        : p.viewer.blocked ? <EmptyState title={`You blocked @${p.handle}`} body="Unblock to see their posts." />
        : !canView ? <EmptyState title="These posts are protected" body={p.viewer.requested ? `Your follow request is waiting for @${p.handle}'s approval.` : `Only approved followers can see @${p.handle}'s posts. Send a follow request to ask.`} />
        : tab === "creations" && me ? <CreationsGallery />
        : (
          <>
            {feed.items.map((x) => <TransmissionCard key={x.id} post={x} />)}
            {feed.loading && feed.items.length === 0 ? <CenterSpinner /> : null}
            {!feed.loading && feed.items.length === 0 && !feed.error ? (
              <EmptyState title={tab === "profile_posts" ? (me ? "You haven't posted yet" : `@${p.handle} hasn't posted`) : tab === "profile_replies" ? "No replies yet" : tab === "profile_media" ? "No photos or videos yet" : "No likes yet"}
                body={tab === "profile_likes" ? "Only you can see what you've resonated with." : me ? "When you send a post, it'll show up here." : "When they do, their posts will show up here."} />
            ) : null}
            {feed.error && feed.items.length === 0 ? <EmptyState tone="error" title="The signal dropped" body={feed.error.message} action="Retry" onAction={feed.reload} /> : null}
            {feed.items.length > 0 && !feed.done ? <div ref={sentinel} className="flex justify-center py-8">{feed.loading ? <Spinner size={5} /> : null}</div> : null}
          </>
        )}
      <ReportDialog open={dialog === "report"} onClose={() => setDialog(null)} targetType="profile" targetId={p.id} />
      <ConfirmDialog open={dialog === "block"} onClose={() => setDialog(null)} title={`Block @${p.handle}?`} confirmLabel="Block" danger
        body="They won't be able to follow you, message you or see your posts, and you won't see theirs."
        onConfirm={async () => { try { await setBlock(p.id, true); toast(`@${p.handle} blocked`); await load(); } catch (e) { toast.error("Couldn't block", (e as AppError).message); } }} />
      {dialog === "list" ? <AddToListDialog member={p} onClose={() => setDialog(null)} /> : null}
      {dialog === "edit" ? <EditProfileDialog profile={p} onClose={() => setDialog(null)} onSaved={async (h) => { await refreshProfile(); if (h !== p.handle) router.replace(`/profile/${h}`); else await load(); }} /> : null}
    </main>
  );
}
