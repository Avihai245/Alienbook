"use client";
import { Portal } from "@/features/communities/Portal";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, ChevronRight, Download, Lock } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { useFeed, useSentinel } from "@/features/feed/useFeed";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { getCommunity } from "@/features/communities/api";
import type { CommunityDetail } from "@/features/communities/types";
import { compose } from "@/components/shell/compose-store";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { CenterSpinner, Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { joinCommunity } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import { readMinutes } from "./content";
import { downloadCodex } from "./codex";
import { ShareButton } from "@/features/share/ShareButton";
import { siteUrl } from "@/lib/site";
import { leaveCourse, startCourse } from "./api";
import { useAcademy, type Course } from "./useAcademy";
import { CourseArt } from "./ui";
import { NameMark } from "@/components/ui/VerifiedBadge";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Shared by the course page and the lesson reader: start (free) or unlock (paid, existing Starseeds price). */
export function useStart(c: Course | null, onStarted: () => void) {
  const { user, profile, refreshProfile } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const run = async () => {
    if (!c) return;
    setBusy(true);
    try { await startCourse(c.id); onStarted(); if (c.price > 0) void refreshProfile(); toast(c.price > 0 ? `Unlocked ${c.title}` : "You're enrolled", "Your progress is saved to your account."); }
    catch (e) { toast.error("Couldn't start the course", (e as AppError).message); }
    finally { setBusy(false); setConfirm(false); }
  };
  const start = () => {
    if (!c) return;
    if (!user) { router.push("/auth?next=" + encodeURIComponent(location.pathname)); return; }
    if (c.price > 0) setConfirm(true); else void run();
  };
  const balance = profile?.starseeds_balance ?? 0;
  const dialog = c && c.price > 0 ? (
    <Portal><Modal open={confirm} onClose={() => setConfirm(false)} title="Unlock this course" width={440}
      footer={<div className="flex justify-end gap-2"><button onClick={() => setConfirm(false)} className="h-10 rounded-full px-5 text-[15px] font-bold text-ab-muted hover:text-ab-text">Cancel</button>
        <button onClick={run} disabled={busy || balance < c.price} className="h-10 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-40">{busy ? "Unlocking…" : `Unlock ✦ ${c.price}`}</button></div>}>
      <div className="px-4 pb-4 text-[15px]">
        <p className="font-bold text-ab-text">{c.title}</p>
        <p className="mt-1 text-ab-muted">Your access never expires.</p>
        <dl className="mt-4 space-y-1.5">
          <div className="flex justify-between"><dt className="text-ab-muted">Price</dt><dd className="font-bold text-ab-text">✦ {c.price.toLocaleString("en-US")}</dd></div>
          <div className="flex justify-between"><dt className="text-ab-muted">Your balance</dt><dd className="font-bold text-ab-text">✦ {balance.toLocaleString("en-US")}</dd></div>
          <div className="flex justify-between border-t border-ab-line pt-1.5"><dt className="text-ab-muted">After</dt><dd className="font-bold text-ab-text">✦ {Math.max(0, balance - c.price).toLocaleString("en-US")}</dd></div>
        </dl>
        {balance < c.price ? <p className="mt-3 text-[14px] text-ab-danger">You don&apos;t have enough Starseeds for this course yet.</p> : null}
      </div>
    </Modal></Portal>
  ) : null;
  const label = !user ? (c && c.price > 0 ? "Sign in to unlock" : "Sign in to enroll") : c && c.price > 0 ? `Unlock ✦ ${c.price}` : "Enroll";
  return { start, busy, dialog, label };
}

export function CoursePage({ id, first }: { id: string; first?: ReactNode }) {
  const { courses, error, reload, patch } = useAcademy();
  if (!UUID.test(id)) return <CourseMissing />;
  if (error && !courses) return <Shell><EmptyState tone="error" title="The signal dropped" body={error.message} action="Try again" onAction={reload} /></Shell>;
  if (!courses) return <Shell>{first ?? <><div className="ab-skeleton h-[300px]" aria-hidden /><CenterSpinner /></>}</Shell>;
  const c = courses.find((x) => x.id === id);
  if (!c) return <CourseMissing />;
  if (!c.lessons.length) return <Shell back><EmptyState title="Lessons are on their way" body={`“${c.title}” has no published lessons yet. Check back soon.`} action="Browse courses" href="/channels" /></Shell>;
  return <CourseView c={c} onPatch={patch} />;
}

export function Shell({ children, back }: { children: ReactNode; back?: boolean }) {
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      {back !== false ? <div className="sticky top-[53px] z-20 flex h-[53px] items-center gap-4 bg-ab-bg/75 px-4 backdrop-blur-xl md:top-0">
        <Link href="/channels" aria-label="Back to courses" className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.1]"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></Link>
        <p className="text-[20px] font-bold text-ab-text">Alienbook</p>
      </div> : null}
      {children}
    </main>
  );
}

function CourseMissing() {
  return <Shell><EmptyState title="This course doesn't exist" body="The link may be mistyped, or the course was removed." action="Browse courses" href="/channels" /></Shell>;
}

type Patch = ReturnType<typeof useAcademy>["patch"];

function CourseView({ c, onPatch }: { c: Course; onPatch: Patch }) {
  const { user } = useAuth();
  const [tab, setTab] = useState<"path" | "community">("path");
  const [leaving, setLeaving] = useState(false);
  const setUnlocked = (on: boolean) => onPatch((d) => ({ ...d, channels: d.channels.map((x) => (x.id === c.id ? { ...x, unlocked: on, learners: Math.max(0, x.learners + (on ? 1 : -1)) } : x)) }));
  const s = useStart(c, () => setUnlocked(true));
  // Only paid courses are locked. Free courses are open to read right away (design: "Begin path /
  // Enroll / Codex"); enrolling just saves progress to the account.
  const locked = !c.unlocked && c.price > 0;
  const enrolled = c.unlocked;
  const next = c.nextLesson;
  const tabCls = (on: boolean) => `relative flex h-[53px] flex-1 items-center justify-center text-[15px] transition-colors hover:bg-ab-text/[0.06] ${on ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`;

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <CourseArt c={c} className="h-[300px]">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
        <Link href="/channels" aria-label="Back to courses" className="absolute left-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition-colors hover:bg-black/80"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></Link>
        <div className="absolute inset-x-0 bottom-0 p-5">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em]" style={{ color: c.color }}>{c.tag}</p>
          <h1 className="mt-1 text-[34px] font-extrabold leading-[38px] tracking-[-0.03em] text-white">{c.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[14px] text-white/70">
            {c.holder ? <>Guided by <Link href={`/profile/${c.holder.handle}`} className="inline-flex items-center gap-1.5 font-semibold text-white hover:underline"><span className="inline-block h-5 w-5 overflow-hidden rounded-full"><BeingAvatar being={c.holder} /></span>@{c.holder.handle}</Link>
              <NameMark being={c.holder} className="ml-1 align-[-3px]" size={14} /></> : null}
            {c.learners > 0 ? <span>· {c.learners.toLocaleString("en-US")} {c.learners === 1 ? "learner" : "learners"}</span> : null}
          </div>
        </div>
      </CourseArt>
      <div className="border-b border-ab-line px-5 py-4">
        <p className="text-[15px] leading-5 text-ab-text">{c.teaser}</p>
        {locked ? (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-ab-line p-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-ab-muted" strokeWidth={1.75} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] text-ab-text">{`This course is unlocked with ✦ ${c.price.toLocaleString("en-US")} Starseeds. Access never expires.`}</p>
              <button onClick={s.start} disabled={s.busy} className="mt-3 h-10 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-50">{s.busy ? "Starting…" : s.label}</button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {next ? <Link href={`/channels/${c.id}/${next.id}`} className="flex h-10 items-center rounded-full bg-ab-text px-5 text-[15px] font-bold text-ab-bg transition-colors hover:bg-ab-text/85">{c.doneCount === 0 ? "Begin path" : c.doneCount === c.lessons.length ? "Review path" : "Continue"}</Link> : null}
              {enrolled ? (
                <button onClick={() => (c.price === 0 ? setLeaving(true) : undefined)} aria-disabled={c.price > 0} title={c.price > 0 ? "Unlocked courses stay in your library" : "Leave this course"}
                  className="group/en flex h-10 items-center gap-1.5 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06]"><Check className="h-4 w-4 text-ab-ink" strokeWidth={2.5} />Enrolled</button>
              ) : (
                <button onClick={s.start} disabled={s.busy} title="Save your progress to your account"
                  className="flex h-10 items-center rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06] disabled:opacity-50">{s.busy ? "Enrolling…" : s.label}</button>
              )}
              <button onClick={() => { downloadCodex(c); toast("Codex downloaded"); }} className="flex h-10 items-center gap-1.5 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Download className="h-4 w-4" strokeWidth={2} />Codex</button>
              <ShareButton compact label={enrolled ? "Invite someone to take it with you" : "Share this course"} url={`${siteUrl()}/channels/${c.id}`}
                text={enrolled ? `I'm taking "${c.title}" on Alienbook: free, short lessons, every source linked. Take it with me.` : `"${c.title}": a free course on Alienbook.`} />
              <span className="ml-auto text-[13px] text-ab-muted">{c.doneCount} of {c.lessons.length} complete</span>
            </div>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-ab-line" role="progressbar" aria-label="Course progress" aria-valuemin={0} aria-valuemax={c.lessons.length} aria-valuenow={c.doneCount}>
              <div className="h-full rounded-full transition-all" style={{ width: `${c.pct}%`, background: c.color }} />
            </div>
          </>
        )}
      </div>
      <div role="tablist" aria-label="Course" className="sticky top-[53px] z-20 flex border-b border-ab-line bg-ab-bg/75 backdrop-blur-xl md:top-0">
        {(["path", "community"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={tabCls(tab === k)}>
            {k === "path" ? "Path" : "Community"}{tab === k ? <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-ab-accent" /> : null}
          </button>
        ))}
      </div>
      {tab === "path" ? (
        <ol>
          {c.lessons.map((l, i) => {
            const done = c.done.has(l.id);
            const row = (
              <>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-[13px] font-bold tabular-nums ${done ? "border-transparent text-ab-onaccent" : "border-ab-line text-ab-muted"}`} style={done ? { background: c.color } : undefined}>
                  {done ? <Check className="h-4 w-4" strokeWidth={3} aria-label="Completed" /> : String(i + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1"><p className="text-[15px] font-semibold leading-5 text-ab-text">{l.title}</p><p className="mt-0.5 text-[13px] text-ab-muted">{readMinutes(l.body)} min</p></div>
                {locked ? <Lock className="h-4 w-4 text-ab-muted" aria-label="Locked" /> : <ChevronRight className="h-5 w-5 text-ab-muted" strokeWidth={2} />}
              </>
            );
            return (
              <li key={l.id}>
                {locked ? <button onClick={s.start} className="flex w-full items-center gap-4 border-b border-ab-line px-5 py-4 text-left transition-colors hover:bg-ab-text/[0.03]">{row}</button>
                  : <Link href={`/channels/${c.id}/${l.id}`} className="flex items-center gap-4 border-b border-ab-line px-5 py-4 transition-colors hover:bg-ab-text/[0.03]">{row}</Link>}
              </li>
            );
          })}
        </ol>
      ) : <CourseCommunity c={c} />}
      {s.dialog}
      <Portal><ConfirmDialog open={leaving} onClose={() => setLeaving(false)} title="Leave this course?" confirmLabel="Leave course" danger
        body="It's free to start again any time. Your completed lessons stay saved." onConfirm={async () => {
          if (!user) return;
          try { await leaveCourse(user.id, c.id); setUnlocked(false); toast("You left the course"); } catch (e) { toast.error("Couldn't leave", (e as AppError).message); }
        }} /></Portal>
    </main>
  );
}

/** The course's Community tab: posts from the community of the same name and steward. */
export function useLinkedCommunity(slug: string | null) {
  const [cm, setCm] = useState<CommunityDetail | null | undefined>(undefined);
  useEffect(() => { let on = true; if (!slug) { setCm(null); return; } getCommunity(slug).then((r) => on && setCm(r)).catch(() => on && setCm(null)); return () => { on = false; }; }, [slug]);
  return [cm, setCm] as const;
}

function CourseCommunity({ c }: { c: Course }) {
  const { user } = useAuth();
  const router = useRouter();
  const [cm, setCm] = useLinkedCommunity(c.community);
  const feed = useFeed("community", { target: c.community ?? "", enabled: !!c.community && !!cm?.viewer.readable });
  const sentinel = useSentinel(feed.loadMore, !feed.done && !feed.loading && feed.items.length > 0);
  if (cm === undefined) return <CenterSpinner />;
  if (!cm) return <div className="px-6 py-10"><p className="text-[20px] font-extrabold text-ab-text">No community for this course yet</p><p className="mt-1 text-[15px] text-ab-muted">Insights shared from lessons in this path will gather here once it opens.</p></div>;
  const member = !!cm.viewer.role;
  const share = async () => {
    if (!user) { router.push("/auth?next=" + encodeURIComponent(location.pathname)); return; }
    if (member) { compose.open({ communityId: cm.id }); return; }
    if (cm.visibility !== "public") { router.push(`/communities/${cm.slug}`); return; }
    try { await joinCommunity(cm.id); setCm({ ...cm, viewer: { ...cm.viewer, role: "member" }, member_count: cm.member_count + 1 }); toast(`Joined ${cm.name}`); compose.open({ communityId: cm.id }); }
    catch (e) { toast.error("Couldn't join", (e as AppError).message); }
  };
  return (
    <div>
      <div className="flex items-center gap-3 border-b border-ab-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] text-ab-text">Insights from this path gather in <Link href={`/communities/${cm.slug}`} className="font-bold hover:underline">{cm.name}</Link>.</p>
          <p className="text-[13px] text-ab-muted">{cm.member_count.toLocaleString("en-US")} {cm.member_count === 1 ? "member" : "members"}{member ? " · you're a member" : ""}</p>
        </div>
        <button onClick={share} className="h-9 shrink-0 rounded-full bg-ab-accent px-4 text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover">{member ? "Share an insight" : cm.visibility === "public" ? "Join and share" : "View community"}</button>
      </div>
      {feed.items.map((p) => <TransmissionCard key={p.id} post={p} />)}
      {feed.loading && feed.items.length === 0 ? <CenterSpinner /> : null}
      {!feed.loading && feed.items.length === 0 ? <div className="px-6 py-10"><p className="text-[20px] font-extrabold text-ab-text">Be the first voice here</p><p className="mt-1 text-[15px] text-ab-muted">Insights shared from lessons in this path gather in this space.</p></div> : null}
      {feed.items.length > 0 && !feed.done ? <div ref={sentinel} className="flex justify-center py-8">{feed.loading ? <Spinner size={5} /> : null}</div> : null}
    </div>
  );
}
