"use client";
import { Portal } from "./Portal";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CircleCheck, EyeOff, Link as LinkIcon, Lock, Pin, PinOff, Send, ShieldAlert, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { useSentinel } from "@/features/feed/useFeed";
import { usePaged } from "@/features/discovery/usePaged";
import { getCommunityFeed, type CommunitySort, type TopWindow } from "@/features/social/api";
import { getThread } from "@/lib/api";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { onPostCreated, onPostRemoved } from "@/features/posts/events";
import { compose } from "@/components/shell/compose-store";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { CenterSpinner, Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { compact, pluralize } from "@/lib/format";
import { siteUrl } from "@/lib/site";
import type { AppError } from "@/lib/errors";
import type { Post } from "@/lib/types";
import { deleteCommunity, getCommunity, getMembers, getModQueue, getPinned, manage, mergedIntoSlug } from "./api";
import { CommunityBadge, CommunityCover } from "./art";
import { MembersList } from "./MembersList";
import { ModTools } from "./ModTools";
import { subjectHref, subjectOf } from "@/features/subjects/subjects";
import { joinLabel, joinStateOf, useJoin, type JoinState } from "./useJoin";
import type { CommunityDetail, Member } from "./types";
import { NameMark } from "@/components/ui/VerifiedBadge";

type Tab = "posts" | "members" | "about" | "moderation";

export function CommunityPage({ slug }: { slug: string }) {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [c, setC] = useState<CommunityDetail | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [err, setErr] = useState<AppError | null>(null);
  const [tab, setTab] = useState<Tab>("posts");

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setState("loading");
    try {
      const r = await getCommunity(slug);
      if (!r) { setState("missing"); return; }
      // An old room that was merged: its address leads to the room that took it over.
      const moved = r.status === "archived" ? await mergedIntoSlug(r.id) : null;
      if (moved) { router.replace(`/communities/${moved}`); return; }
      setC(r); setState("ok");
    } catch (e) { setErr(e as AppError); setState("error"); }
  }, [slug, router]);
  useEffect(() => { if (!authLoading) void load(); }, [load, authLoading, user?.id]);
  useEffect(() => {
    try { const raw = new URLSearchParams(location.search).get("tab"), t = raw === "mod" ? "moderation" : raw; if (t === "members" || t === "moderation" || t === "about") setTab(t); } catch { /* ignore */ }
  }, []);

  if (state === "loading") return <main className="min-h-screen border-ab-line md:border-x"><HeroSkeleton /><CenterSpinner /></main>;
  if (state === "missing") return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackBar />
      <EmptyState title="Community not found" body="It may have been deleted, or the link is mistyped." action="Browse communities" href="/communities" />
    </main>
  );
  if (state === "error" || !c) return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackBar />
      <EmptyState tone="error" title="The signal dropped" body={err?.message ?? "We couldn't load this community."} action="Try again" onAction={() => load()} />
    </main>
  );
  return <CommunityView key={c.id} c={c} tab={tab} setTab={setTab} reload={() => load(true)} />;
}

function BackBar() {
  return (
    <div className="sticky top-[53px] z-20 flex h-[53px] items-center gap-4 bg-ab-bg/75 px-4 backdrop-blur-xl md:top-0">
      <Link href="/communities" aria-label="Back to communities" className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.1]"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></Link>
      <p className="text-[20px] font-bold text-ab-text">Communities</p>
    </div>
  );
}

function HeroSkeleton() {
  return <div aria-hidden className="border-b border-ab-line"><div className="ab-skeleton h-[260px]" /></div>;
}

function CommunityView({ c, tab, setTab, reload }: { c: CommunityDetail; tab: Tab; setTab: (t: Tab) => void; reload: () => void }) {
  const { user, profile } = useAuth();
  const router = useRouter();
  const [memberCount, setMemberCount] = useState(c.member_count);
  useEffect(() => setMemberCount(c.member_count), [c.member_count]);
  const prevJoin = useRef<JoinState>(joinStateOf(c.viewer));
  const join = useJoin(c, prevJoin.current, (s) => {
    const was = prevJoin.current; prevJoin.current = s;
    const wasMember = was === "member" || was === "mod";
    setMemberCount((n) => Math.max(0, n + (s === "member" ? 1 : 0) - (wasMember && s === "none" ? 1 : 0)));
    if (s === "member" || (s === "none" && c.visibility === "private")) reload();
  });
  const isMember = join.state === "member" || join.state === "mod" || join.state === "owner";
  const canRead = c.viewer.readable || isMember;
  const isMod = c.viewer.is_mod;
  const link = `${siteUrl()}/communities/${c.slug}`;
  const [pendingCount, setPendingCount] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const tabs: [Tab, string][] = [["posts", "Posts"], ["members", "Members"], ["about", "About"], ...(isMod ? [["moderation", "Moderation"] as [Tab, string]] : [])];
  const tabCls = (on: boolean) => `relative flex h-[53px] flex-1 items-center justify-center whitespace-nowrap px-3 text-[15px] transition-colors hover:bg-ab-text/[0.06] ${on ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`;

  const copy = async () => { try { await navigator.clipboard.writeText(link); toast("Invite link copied"); } catch { toast.error("Couldn't copy the link"); } };
  const invite = async () => {
    if (navigator.share) { try { await navigator.share({ title: c.name, text: c.description ?? c.name, url: link }); } catch { /* dismissed */ } }
    else void copy();
  };
  const shareToFeed = () => {
    if (!user) { router.push("/auth?next=" + encodeURIComponent(location.pathname)); return; }
    compose.open({ text: `Join me in ${c.name} on Alienbook.${c.description ? " " + c.description.slice(0, 160) : ""}\n\n${link}` });
  };
  const post = async () => {
    if (!user) { router.push("/auth?next=" + encodeURIComponent(location.pathname)); return; }
    if (!isMember) { join.act(); return; }
    compose.open({ communityId: c.id });
  };

  const suspended = c.status === "suspended", archived = c.status === "archived";

  return (
    <main className="ab-page @container min-h-screen border-ab-line md:border-x">
      <div className="bg-[var(--ab-card)]">
      <CommunityCover slug={c.slug} name={c.name} topic={c.topic} accent={c.accent} preset={c.cover_preset} coverUrl={c.cover_url} className="h-44 @xl:h-64">
        <Link href="/communities" aria-label="Back to communities" className="absolute left-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/80"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></Link>
      </CommunityCover>
      <div className="px-4 pb-5 pt-4 @xl:px-6">
          {c.avatar_url ? <CommunityBadge name={c.name} accent={c.accent} avatarUrl={c.avatar_url} size={84} className="relative -mt-14 mb-3 !rounded-2xl ring-4 ring-[var(--ab-card)]" /> : null}
          <h1 className="text-[28px] font-extrabold leading-8 tracking-[-0.025em] text-ab-text @xl:text-[34px] @xl:leading-10">{c.name}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[15px] text-ab-muted">
            <span className="font-semibold text-ab-text">{compact(memberCount) || "0"} {memberCount === 1 ? "member" : "members"}</span>
            {c.post_count != null ? <span>· {pluralize(c.post_count, "post")}</span> : null}
            {subjectOf(c.subject) ? <span>· <Link href={subjectHref(c.subject as string)} className="hover:underline">{subjectOf(c.subject)?.name}</Link></span> : c.topic ? <span>· {c.topic}</span> : null}
            {c.visibility !== "public" ? <span className="flex items-center gap-1">· <Lock className="h-3.5 w-3.5" />{c.visibility === "private" ? "Private" : "Approval to join"}</span> : null}
            <span>{c.owner ? <>· by <Link href={`/profile/${c.owner.handle}`} className="hover:underline">@{c.owner.handle}</Link><NameMark being={c.owner} className="ml-1 align-[-3px]" size={14} /></> : null}</span>
          </p>
          {c.description ? <p dir="auto" className="mt-3 max-w-[560px] whitespace-pre-line text-[16px] leading-6 text-ab-text">{c.description}</p> : null}
          <div className="mt-4 flex gap-2">
            {join.state === "owner" ? <button onClick={() => setTab("moderation")} className="h-11 flex-1 rounded-full bg-ab-surf2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-line @xl:flex-none">Manage</button>
              : join.state === "banned" ? <span className="flex h-11 items-center rounded-full border border-ab-line2 px-4 text-[14px] font-semibold text-ab-muted">You can&apos;t join this community</span>
              : !suspended && !archived ? (
                <button onClick={join.act} disabled={join.busy}
                  className={isMember || join.state === "requested" ? "h-11 flex-1 rounded-full bg-ab-surf2 px-6 text-[15px] font-bold text-ab-text hover:bg-ab-line @xl:flex-none" : "h-11 flex-1 rounded-full bg-ab-accent px-8 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover @xl:flex-none"}>
                  {join.busy ? "…" : joinLabel(join.state, c.visibility, true)}
                </button>
              ) : null}
            {!suspended ? <button onClick={invite} className="flex h-11 items-center gap-2 rounded-full bg-ab-surf2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-line"><UserPlus className="h-[18px] w-[18px]" strokeWidth={2} />Invite</button> : null}
          </div>
      </div>
      </div>

      {suspended ? <Notice icon={ShieldAlert} title="This community is suspended" body="Alienbook's moderators suspended it for breaking the community guidelines. Its posts are hidden while it is suspended." /> : null}
      {archived ? <Notice icon={ShieldCheck} title="This community is archived" body="It no longer accepts new members or settings changes." /> : null}

      {!suspended && !canRead ? (
        <div className="border-b border-ab-line px-6 py-12 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ab-surf2 text-ab-text"><Lock className="h-6 w-6" strokeWidth={1.75} /></span>
          <p className="mt-4 text-[24px] font-extrabold leading-7 text-ab-text">This community is private</p>
          <p className="mx-auto mt-2 max-w-[380px] text-[15px] leading-5 text-ab-muted">
            {join.state === "requested" ? "Your request is waiting for a moderator. You'll get a notification when it's approved." : join.state === "banned" ? "You can't join this community." : "Only approved members can see its posts and members. Request to join and a moderator will review it."}
          </p>
          {join.state === "none" ? <button onClick={join.act} className="mt-5 h-11 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">{user ? "Request to join" : "Sign in to request"}</button> : null}
        </div>
      ) : null}

      {!suspended && canRead ? (
        <>
          <div role="tablist" aria-label={`${c.name} sections`} className="ab-noscroll sticky top-[53px] z-20 flex overflow-x-auto border-b border-ab-line bg-ab-bg/75 backdrop-blur-xl md:top-0">
            {tabs.map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`${tabCls(tab === k)} ${k === "about" ? "@3xl:hidden" : ""}`}>
                {l}{k === "moderation" && pendingCount > 0 ? <span className="ml-1.5 rounded-full bg-ab-accent px-1.5 text-[11px] font-bold text-ab-onaccent">{pendingCount}</span> : null}
                {tab === k ? <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-ab-accent" /> : null}
              </button>
            ))}
          </div>
          <div className="grid gap-0 @3xl:grid-cols-[minmax(0,1fr)_280px]">
            <div className="min-w-0 @3xl:border-r @3xl:border-ab-line">
              {tab === "posts" ? (
                <>
                  {!archived ? (
                    <div className="ab-card">
                      <button onClick={post} disabled={join.state === "requested" || join.state === "banned"} className="flex w-full items-center gap-3 text-left disabled:opacity-60">
                        {profile ? <span className="h-11 w-11 shrink-0 overflow-hidden rounded-full"><BeingAvatar being={profile} /></span> : null}
                        <span className="flex h-11 min-w-0 flex-1 items-center truncate rounded-full bg-ab-surf2 px-5 text-[16px] text-ab-muted transition-colors hover:bg-ab-line">
                          {isMember ? "Start a discussion" : user ? (c.visibility === "public" ? "Join to post in this community" : join.state === "requested" ? "Your request to join is pending" : "Request to join to post here") : "Sign in to post in this community"}
                        </span>
                      </button>
                      <p className="mt-2.5 text-[13px] text-ab-muted">{c.visibility === "private" ? "Only members can see posts here." : "Anyone can read posts here; they also appear on your profile."}</p>
                    </div>
                  ) : null}
                  <CommunityFeed c={c} isMod={isMod} onChanged={reload} />
                </>
              ) : null}
              {tab === "members" ? <MembersList c={c} onChanged={reload} /> : null}
              {tab === "about" ? <div className="space-y-4 p-4"><AboutCards c={c} members={null} /></div> : null}
              {tab === "moderation" && isMod ? <ModTools c={c} onChanged={reload} onPending={setPendingCount} /> : null}
            </div>
            <aside className="hidden space-y-4 p-4 @3xl:block" aria-label={`About ${c.name}`}>
              <div className="rounded-2xl border border-ab-line bg-[var(--ab-card)] p-4">
                <p className="text-[16px] font-extrabold text-ab-text">Grow this community</p>
                <p className="mt-1 text-[13px] leading-5 text-ab-muted">Share the link. Every new member lifts the community in Trending.</p>
                <div className="mt-3 grid gap-2">
                  <button onClick={invite} className="flex h-10 items-center justify-center gap-2 rounded-full bg-ab-accent text-[14px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><UserPlus className="h-4 w-4" strokeWidth={2} />Invite people</button>
                  <button onClick={copy} className="flex h-10 items-center justify-center gap-2 rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><LinkIcon className="h-4 w-4" strokeWidth={2} />Copy invite link</button>
                  <button onClick={shareToFeed} className="flex h-10 items-center justify-center gap-2 rounded-full bg-ab-text text-[14px] font-bold text-ab-bg hover:opacity-90"><Send className="h-4 w-4" strokeWidth={2} />Share to my feed</button>
                </div>
              </div>
              <MembersPreview c={c} onAll={tab === "members" ? null : () => setTab("members")} />
              {join.state === "owner" ? <GrowthPlan c={{ ...c, member_count: memberCount }} /> : null}
              <AboutCards c={c} members={null} hideMembers />
              {join.state === "owner" ? <button onClick={() => setConfirmDelete(true)} className="flex items-center gap-1.5 text-[14px] font-semibold text-ab-danger hover:underline"><Trash2 className="h-4 w-4" />Delete community</button> : null}
            </aside>
          </div>
          {isMod ? <PendingCounter id={c.id} onCount={setPendingCount} /> : null}
        </>
      ) : null}
      {join.dialogs}
      <Portal><ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title={`Delete ${c.name}?`} danger confirmLabel="Delete" body="This can't be undone."
        onConfirm={async () => { try { await deleteCommunity(c.id); toast("Community deleted"); router.push("/communities"); } catch (e) { toast.error("Couldn't delete", (e as AppError).message); } }} /></Portal>
    </main>
  );
}

function Notice({ icon: Icon, title, body }: { icon: typeof Lock; title: string; body: string }) {
  return (
    <div role="status" className="flex items-start gap-3 border-b border-ab-line bg-ab-danger/[0.06] px-4 py-4">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-ab-danger" strokeWidth={1.75} />
      <div><p className="text-[15px] font-bold text-ab-text">{title}</p><p className="mt-0.5 text-[14px] leading-5 text-ab-muted">{body}</p></div>
    </div>
  );
}

function PendingCounter({ id, onCount }: { id: string; onCount: (n: number) => void }) {
  useEffect(() => { let on = true; getModQueue(id).then((q) => on && onCount(q.requests.length)).catch(() => undefined); return () => { on = false; }; }, [id, onCount]);
  return null;
}

function GrowthPlan({ c }: { c: CommunityDetail }) {
  // Derived from real counts only (the design's local "shared to feed" flag is not tracked).
  const items: [string, boolean][] = [
    ["Post a welcome message", (c.post_count ?? 0) > 0],
    ["Invite three people", c.member_count >= 4],
    ["Post once a week", (c.posts_7d ?? 0) > 0],
  ];
  const done = items.filter((i) => i[1]).length;
  return (
    <div className="rounded-2xl border border-ab-line bg-[var(--ab-card)] p-4">
      <div className="flex items-baseline justify-between"><p className="text-[16px] font-extrabold text-ab-text">Growth plan</p><span className="text-[12px] text-ab-muted">{done} of {items.length}</span></div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ab-surf2" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done}><div className="h-full rounded-full bg-ab-accent" style={{ width: `${Math.round((done / items.length) * 100)}%` }} /></div>
      <ul className="mt-3 space-y-2">
        {items.map(([l, d]) => <li key={l} className="flex items-center gap-2 text-[14px] text-ab-text2">{d ? <CircleCheck className="h-4 w-4 text-ab-ink" strokeWidth={2} /> : <span className="h-4 w-4 rounded-full border border-ab-line2" />}{l}</li>)}
      </ul>
    </div>
  );
}

function MembersPreview({ c, onAll }: { c: CommunityDetail; onAll: (() => void) | null }) {   // no "See all" while the Members tab is open
  const [m, setM] = useState<Member[] | null>(null);
  useEffect(() => { let on = true; getMembers(c.id, 0, 12).then((r) => on && setM(r.items)).catch(() => on && setM([])); return () => { on = false; }; }, [c.id, c.member_count]);
  return (
    <div className="rounded-2xl border border-ab-line bg-[var(--ab-card)] p-4">
      <div className="flex items-baseline justify-between"><p className="text-[16px] font-extrabold text-ab-text">Members</p>{onAll ? <button onClick={onAll} className="text-[13px] font-bold text-ab-ink hover:underline">See all</button> : null}</div>
      <div className="mt-3 flex flex-wrap gap-2">
        {m === null ? <Spinner size={5} /> : m.length === 0 ? <p className="text-[13px] text-ab-muted">No members yet.</p> : m.map((p) => (
          <Link key={p.id} href={`/profile/${p.handle}`} title={`@${p.handle}${p.is_demo ? " · Alienbook Guide" : ""}`} aria-label={`@${p.handle}`} className="h-10 w-10 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p} /></Link>
        ))}
      </div>
    </div>
  );
}

function AboutCards({ c, hideMembers }: { c: CommunityDetail; members: Member[] | null; hideMembers?: boolean }) {
  return (
    <>
      {!hideMembers ? (
        <div className="rounded-2xl border border-ab-line bg-[var(--ab-card)] p-4">
          <p className="text-[16px] font-extrabold text-ab-text">About</p>
          {c.description ? <p dir="auto" className="mt-2 whitespace-pre-line text-[14px] leading-5 text-ab-text2">{c.description}</p> : null}
          <p className="mt-2 text-[13px] text-ab-muted">Created {new Date(c.created_at).toLocaleDateString("en-US", { month: "long", year: "numeric" })} · {pluralize(c.member_count, "member")} · {pluralize(c.mod_count, "moderator")}</p>
        </div>
      ) : null}
      {c.rules.length ? (
        <div className="rounded-2xl border border-ab-line bg-[var(--ab-card)] p-4">
          <p className="text-[16px] font-extrabold text-ab-text">Rules</p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[13px] leading-5 text-ab-text2">
            {c.rules.map((r) => <li key={r.id}><span className="font-semibold text-ab-text">{r.title}</span>{r.body ? <span className="block text-ab-text2">{r.body}</span> : null}</li>)}
          </ol>
        </div>
      ) : null}
      {c.flair.length ? (
        <div className="rounded-2xl border border-ab-line bg-[var(--ab-card)] p-4">
          <p className="text-[16px] font-extrabold text-ab-text">Flair</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{c.flair.map((f) => <span key={f.id} className="rounded-full border px-2.5 py-0.5 text-[12px] font-semibold" style={{ borderColor: f.color + "66", background: f.color + "1f", color: f.color }}>{f.label}</span>)}</div>
        </div>
      ) : null}
    </>
  );
}

function CommunityFeed({ c, isMod, onChanged }: { c: CommunityDetail; isMod: boolean; onChanged: () => void }) {
  const { user } = useAuth();
  const [sort, setSort] = useState<CommunitySort>("new");
  const [range, setRange] = useState<TopWindow>("week");
  const [flair, setFlair] = useState<string | null>(null);
  const feed = usePaged<Post>((cur) => getCommunityFeed(c, sort, range, flair, cur), `${c.id}:${sort}:${sort === "top" ? range : ""}:${flair ?? ""}:${user?.id ?? ""}`);
  const setItems = feed.setItems;
  const sentinel = useSentinel(feed.loadMore, !feed.done && !feed.loading && feed.items.length > 0);
  const [pinned, setPinned] = useState<Post[]>([]);
  const [removing, setRemoving] = useState<Post | null>(null);
  const [reason, setReason] = useState("");
  const loadPinned = useCallback(() => getPinned(c.id).then(setPinned).catch(() => setPinned([])), [c.id]);
  useEffect(() => { void loadPinned(); }, [loadPinned]);
  useEffect(() => onPostCreated(async ({ id, parentId }) => {
    void loadPinned();
    if (parentId) return;
    const t = await getThread(id).catch(() => null);      // a post made here goes to the top right away
    if (t?.post?.community?.id === c.id) setItems((xs) => [t.post as Post, ...xs.filter((x) => x.id !== id)]);
  }), [loadPinned, c.id, setItems]);
  useEffect(() => onPostRemoved((id) => setItems((xs) => xs.filter((x) => x.id !== id))), [setItems]);
  const pinnedIds = useMemo(() => new Set(pinned.map((p) => p.id)), [pinned]);
  const items = sort !== "new" || flair ? feed.items : feed.items.filter((p) => !pinnedIds.has(p.id));

  const act = async (p: Post, action: "pin_post" | "unpin_post") => {
    try { await manage(c.id, action, { transmission: p.id }); toast(action === "pin_post" ? "Pinned to the top of the community" : "Unpinned"); await loadPinned(); feed.setItems((xs) => xs.map((x) => (x.id === p.id ? { ...x, pinned: action === "pin_post" } : x))); }
    catch (e) { toast.error("Couldn't update", (e as AppError).message); }
  };
  const remove = async () => {
    if (!removing) return;
    try {
      await manage(c.id, "remove_post", { transmission: removing.id, reason: reason.trim() || undefined });
      toast("Post removed", "It's hidden from everyone but its author. Restore it from Moderation.");
      const id = removing.id;
      feed.setItems((xs) => xs.filter((x) => x.id !== id)); setPinned((xs) => xs.filter((x) => x.id !== id)); onChanged();
    } catch (e) { toast.error("Couldn't remove", (e as AppError).message); }
    finally { setRemoving(null); setReason(""); }
  };

  const modBar = (p: Post) => isMod && !p.deleted && p.moderation_state === "visible" ? (
    <div className="-mt-1 mb-2 flex items-center justify-end gap-1 px-4 py-0.5 text-[13px] md:mx-3">
      <span className="mr-auto text-[12px] font-semibold uppercase tracking-wider text-ab-muted">Moderator</span>
      <button onClick={() => act(p, pinnedIds.has(p.id) ? "unpin_post" : "pin_post")} className="flex h-8 items-center gap-1.5 rounded-full px-3 font-bold text-ab-text hover:bg-ab-text/[0.06]">
        {pinnedIds.has(p.id) ? <><PinOff className="h-4 w-4" />Unpin</> : <><Pin className="h-4 w-4" />Pin</>}
      </button>
      <button onClick={() => setRemoving(p)} className="flex h-8 items-center gap-1.5 rounded-full px-3 font-bold text-ab-danger hover:bg-ab-danger/10"><EyeOff className="h-4 w-4" />Remove</button>
    </div>
  ) : null;
  const authorNote = (p: Post) => p.author_id === user?.id && p.moderation_state === "removed" ? (
    <p className="flex items-center gap-1.5 bg-ab-danger/10 px-4 py-2 text-[13px] font-semibold text-ab-danger"><EyeOff className="h-3.5 w-3.5" />Removed by the moderators of {c.name}. Only you can see it.</p>
  ) : null;

  const chip = (on: boolean) => `h-8 shrink-0 rounded-full px-3 text-[14px] font-bold ${on ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:bg-ab-text/[0.06] hover:text-ab-text"}`;
  const filtered = sort !== "new" || !!flair;

  return (
    <div>
      <div className="ab-noscroll flex items-center gap-1 overflow-x-auto px-4 pt-1">
        <div role="group" aria-label="Sort posts" className="flex gap-1">
          {([["hot", "Hot"], ["new", "New"], ["top", "Top"]] as [CommunitySort, string][]).map(([k, l]) => <button key={k} onClick={() => setSort(k)} aria-pressed={sort === k} className={chip(sort === k)}>{l}</button>)}
        </div>
        {sort === "top" ? (
          <select aria-label="Top posts from" value={range} onChange={(e) => setRange(e.target.value as TopWindow)} className="h-8 shrink-0 rounded-full border border-ab-line2 bg-ab-bg px-2 text-[13px] font-semibold text-ab-text">
            <option value="day">Today</option><option value="week">This week</option><option value="month">This month</option><option value="year">This year</option><option value="all">All time</option>
          </select>
        ) : null}
      </div>
      {c.flair.length ? (
        <div role="group" aria-label="Filter by flair" className="ab-noscroll flex gap-1.5 overflow-x-auto border-b border-ab-line px-4 py-2">
          {c.flair.map((f) => <button key={f.id} onClick={() => setFlair(flair === f.id ? null : f.id)} aria-pressed={flair === f.id} className={`h-8 shrink-0 rounded-full border px-3 text-[13px] font-semibold ${flair === f.id ? "bg-ab-text text-ab-bg" : "text-ab-text hover:bg-ab-text/[0.06]"}`} style={{ borderColor: f.color }}>{f.label}</button>)}
        </div>
      ) : null}
      {(filtered ? [] : pinned).map((p) => (
        <div key={"pin" + p.id} >
          <p className="flex items-center gap-1.5 px-4 pt-2 text-[13px] font-bold text-ab-ink md:px-5"><Pin className="h-3.5 w-3.5" strokeWidth={2} />Pinned</p>
          <TransmissionCard post={p} />
          {modBar(p)}
        </div>
      ))}
      {items.map((p) => <div key={p.id}>{authorNote(p)}<TransmissionCard post={p} />{modBar(p)}</div>)}
      {feed.loading && feed.items.length === 0 ? <CenterSpinner /> : null}
      {feed.error && feed.items.length === 0 ? <EmptyState tone="error" title="The signal dropped" body={feed.error.message} action="Try again" onAction={() => feed.reload()} /> : null}
      {feed.done && !feed.loading && !feed.error && feed.items.length === 0 && filtered ? <EmptyState title="Nothing here" body="No posts match this filter yet." action="Show all posts" onAction={() => { setSort("new"); setFlair(null); }} /> : null}
      {feed.done && !feed.loading && !feed.error && feed.items.length === 0 && !filtered && pinned.length === 0 ? (
        <div className="px-6 py-12 text-center"><p className="text-[22px] font-extrabold text-ab-text">Be the first to post</p><p className="mt-1 text-[14px] text-ab-muted">Start the conversation and invite others to follow.</p></div>
      ) : null}
      {feed.items.length > 0 && !feed.done ? <div ref={sentinel} className="flex justify-center py-8">{feed.loading ? <Spinner size={5} /> : null}</div> : null}
      {feed.done && feed.items.length > 0 ? <p className="py-10 text-center text-[13px] text-ab-muted">You&apos;re all caught up ✦</p> : null}
      <Portal><Modal open={!!removing} onClose={() => { setRemoving(null); setReason(""); }} title="Remove this post?" width={480}
        footer={<div className="flex justify-end gap-2"><button onClick={() => { setRemoving(null); setReason(""); }} className="h-10 rounded-full px-5 text-[15px] font-bold text-ab-muted hover:text-ab-text">Cancel</button><button onClick={remove} className="h-10 rounded-full bg-ab-danger px-5 text-[15px] font-bold text-white hover:opacity-90">Remove</button></div>}>
        <div className="px-4 pb-4">
          <p className="text-[15px] leading-5 text-ab-muted">It will be hidden from everyone in {c.name} except its author. You can restore it later from Moderation.</p>
          <label htmlFor="rm-reason" className="mt-4 block text-[13px] font-semibold text-ab-text">Reason (optional, shown to moderators)</label>
          <input id="rm-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="e.g. Breaks rule 1"
            className="mt-1.5 h-10 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent" />
        </div>
      </Modal></Portal>
    </div>
  );
}
