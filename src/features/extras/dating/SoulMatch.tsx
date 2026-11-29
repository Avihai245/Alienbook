"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Ellipsis, Flag, Heart, HeartCrack, Lock, MapPin, MessageCircleHeart, ShieldCheck, Sparkles, Undo2, UserRound, X, Ban } from "lucide-react";
import { reportContent, setBlock, startConversation } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthProvider";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { CenterSpinner } from "@/components/ui/Spinner";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import { errMessage, useAsync } from "@/features/extras/shared/api";
import { ScreenHeader, Skeleton, TabBar } from "@/features/extras/shared/ui";
import {
  IDENTITIES, INTENTS, INTERESTS, PROMPTS, SHOW_ME, datingDeck, datingLike, datingMatches, datingPass, datingSummary, datingUndo, datingUnmatch,
  leaveSoulMatch, saveDatingProfile, setDatingVisible, type DatingCard, type DatingDraft, type DatingProfile, type Intent,
} from "./api";

type TabKey = "discover" | "likes" | "matches" | "profile";
const pill = (on: boolean) => `h-9 rounded-full border px-4 text-[14px] font-semibold transition-colors ${on ? "border-ab-accent bg-ab-accent/15 text-ab-ink" : "border-ab-line2 text-ab-text2 hover:bg-ab-text/[0.06]"}`;
const intentLabel = (k: string) => INTENTS.find(([x]) => x === k)?.[1] ?? k;
const sp = (s: string | null | undefined) => SPECIES[speciesKeyFromName(s)];

export function SoulMatch() {
  const { user, loading } = useAuth();
  const sum = useAsync(() => (user ? datingSummary() : Promise.resolve(null)), [user?.id]);
  const [tab, setTab] = useState<TabKey>("discover");
  const [match, setMatch] = useState<{ card: DatingCard; cid: string | null } | null>(null);
  const s = sum.data;
  const head = (children?: React.ReactNode) => (
    <ScreenHeader title="Soul Match" sub="Find love by frequency, lineage and place." right={s?.profile ? <span title="Only opted-in adults see you. Messages are end-to-end encrypted." className="flex h-8 w-8 items-center justify-center rounded-full border border-ab-line2 text-ab-text"><Lock className="h-4 w-4" strokeWidth={2} /></span> : undefined}>{children}</ScreenHeader>
  );
  const shell = (body: React.ReactNode, tabs = false) => (
    <main className="@container min-h-screen border-ab-line md:border-x">
      {head(tabs ? <TabBar<TabKey> label="Soul Match sections" active={tab} onPick={setTab} tabs={[
        { key: "discover", label: "Discover", icon: <Heart className="h-[18px] w-[18px]" strokeWidth={1.75} /> },
        { key: "likes", label: "Likes you", icon: <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.75} />, badge: s?.likes_me || undefined },
        { key: "matches", label: "Matches", icon: <MessageCircleHeart className="h-[18px] w-[18px]" strokeWidth={1.75} />, badge: s?.matches || undefined },
        { key: "profile", label: "Profile", icon: <UserRound className="h-[18px] w-[18px]" strokeWidth={1.75} /> },
      ]} /> : undefined)}
      {body}
      {match ? <MatchModal m={match} onClose={() => setMatch(null)} /> : null}
    </main>
  );

  if (loading || (user && sum.loading && !s)) return shell(<CenterSpinner />);
  if (!user) return shell(
    <div className="mx-auto max-w-[420px] px-6 py-14 text-center">
      <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><Heart className="h-9 w-9" strokeWidth={1.75} /></span>
      <p className="mt-5 text-[28px] font-extrabold leading-8 text-ab-text">Meet your match</p>
      <p className="mt-2 text-[15px] leading-6 text-ab-muted">Sign in to create your Soul Match profile and meet beings who resonate with you.</p>
      <Link href="/auth?next=/dating" className="mt-5 inline-flex h-11 items-center rounded-full bg-ab-accent px-7 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Sign in</Link>
    </div>);
  if (sum.error) return shell(<EmptyState tone="error" title="Soul Match didn't load" body={sum.error} action="Try again" onAction={sum.reload} />);
  if (s && !s.enabled) return shell(<EmptyState title="Soul Match is switched off" body="The team has paused Soul Match for now. Your profile and matches are kept." />);
  if (!s?.profile) return shell(<Setup onSaved={sum.reload} />);
  return shell(
    tab === "discover" ? <Discover me={s.profile} likesLeft={Math.max(0, s.likes_per_day - s.likes_today)} onChanged={sum.reload} onMatch={(card, cid) => setMatch({ card, cid })} onEdit={() => setTab("profile")} />
      : tab === "likes" ? <LikesYou n={s.likes_me} onDiscover={() => setTab("discover")} />
      : tab === "matches" ? <Matches onChanged={sum.reload} />
      : <MyProfile me={s.profile} onChanged={sum.reload} />, true);
}

// ── Setup / edit form ────────────────────────────────────────────────────
function ProfileForm({ initial, onSave, saveLabel }: { initial: DatingDraft; onSave: (d: DatingDraft) => Promise<void>; saveLabel: string }) {
  const [d, setD] = useState<DatingDraft>(initial);
  const [ageText, setAgeText] = useState(initial.age ? String(initial.age) : "");
  const [busy, setBusy] = useState(false);
  const age = Number(ageText);
  const ok = Number.isInteger(age) && age >= 18 && age <= 120 && d.age_confirmed_18 && d.bio.length <= 160 && (!d.prompt_q || (d.prompt_a ?? "").trim().length > 0);
  const set = (p: Partial<DatingDraft>) => setD((x) => ({ ...x, ...p }));
  return (
    <form className="mt-6 space-y-6" onSubmit={async (e) => { e.preventDefault(); if (!ok) return; setBusy(true); try { await onSave({ ...d, age }); } finally { setBusy(false); } }}>
      <div className="grid grid-cols-[110px_1fr] gap-4">
        <div><label htmlFor="sm-age" className="mb-1.5 block text-[13px] font-semibold text-ab-text">Age</label>
          <input id="sm-age" value={ageText} onChange={(e) => setAgeText(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" placeholder="18+" aria-invalid={!!ageText && !(age >= 18)} className="h-11 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[16px] text-ab-text outline-none focus:border-ab-accent" />
          {ageText && age < 18 ? <p className="mt-1 text-[12px] text-ab-danger">Soul Match is 18+ only.</p> : null}</div>
        <fieldset><legend className="mb-1.5 text-[13px] font-semibold text-ab-text">I am</legend><div className="flex flex-wrap gap-2">{IDENTITIES.map(([k, l]) => <button type="button" key={k} aria-pressed={d.identity === k} onClick={() => set({ identity: k })} className={pill(d.identity === k)}>{l}</button>)}</div></fieldset>
      </div>
      <fieldset><legend className="mb-1.5 text-[13px] font-semibold text-ab-text">Show me</legend><div className="flex flex-wrap gap-2">{SHOW_ME.map(([k, l]) => <button type="button" key={k} aria-pressed={d.show_me === k} onClick={() => set({ show_me: k })} className={pill(d.show_me === k)}>{l}</button>)}</div></fieldset>
      <div><label htmlFor="sm-city" className="mb-1.5 block text-[13px] font-semibold text-ab-text">City <span className="font-normal text-ab-muted">· optional, shown on your card</span></label>
        <input id="sm-city" value={d.city ?? ""} onChange={(e) => set({ city: e.target.value.slice(0, 60) })} placeholder="e.g. Lisbon" className="h-11 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text outline-none focus:border-ab-accent" /></div>
      <fieldset><legend className="mb-1.5 text-[13px] font-semibold text-ab-text">What are you looking for?</legend><div className="flex flex-wrap gap-2">{INTENTS.map(([k, l]) => <button type="button" key={k} aria-pressed={d.intent === k} onClick={() => set({ intent: k })} className={pill(d.intent === k)}>{l}</button>)}</div></fieldset>
      <fieldset><legend className="mb-1.5 text-[13px] font-semibold text-ab-text">Interests <span className="font-normal text-ab-muted">· up to 6</span></legend><div className="flex flex-wrap gap-2">{INTERESTS.map((k) => { const on = d.interests.includes(k); return <button type="button" key={k} aria-pressed={on} onClick={() => set({ interests: on ? d.interests.filter((x) => x !== k) : d.interests.length < 6 ? [...d.interests, k] : d.interests })} className={pill(on)}>{k}</button>; })}</div></fieldset>
      <fieldset><legend className="mb-1.5 text-[13px] font-semibold text-ab-text">Add a prompt <span className="font-normal text-ab-muted">· optional</span></legend><div className="flex flex-wrap gap-2">{PROMPTS.map((k) => <button type="button" key={k} aria-pressed={d.prompt_q === k} onClick={() => set({ prompt_q: d.prompt_q === k ? null : k })} className={pill(d.prompt_q === k)}>{k}</button>)}</div>
        {d.prompt_q ? <><label htmlFor="sm-pa" className="sr-only">Your answer</label><textarea id="sm-pa" value={d.prompt_a ?? ""} onChange={(e) => set({ prompt_a: e.target.value.slice(0, 120) })} rows={2} placeholder="Your answer" className="mt-2 w-full resize-none rounded-xl border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text outline-none focus:border-ab-accent" /></> : null}</fieldset>
      <div><label htmlFor="sm-bio" className="mb-1.5 flex justify-between text-[13px] font-semibold text-ab-text"><span>About you</span><span className="font-normal text-ab-muted">{160 - d.bio.length}</span></label>
        <textarea id="sm-bio" value={d.bio} onChange={(e) => set({ bio: e.target.value.slice(0, 160) })} rows={3} placeholder="A line that sounds like you" className="w-full resize-none rounded-xl border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text outline-none focus:border-ab-accent" /></div>
      <label className="flex cursor-pointer items-start gap-3 text-[14px] leading-5 text-ab-text"><input type="checkbox" checked={d.age_confirmed_18} onChange={(e) => set({ age_confirmed_18: e.target.checked })} className="mt-0.5 h-5 w-5 accent-[var(--ab-accent)]" />I confirm I am 18 or older.</label>
      <button type="submit" disabled={!ok || busy} className="h-12 w-full rounded-full bg-ab-accent text-[16px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-40">{busy ? "Saving…" : saveLabel}</button>
    </form>
  );
}

function Setup({ onSaved }: { onSaved: () => void }) {
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-[560px] px-5 py-7">
      <p className="text-[12px] font-semibold uppercase tracking-[0.24em] text-ab-ink">Create your profile</p>
      <h2 className="mt-1 text-[30px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">Love, in your lineage.</h2>
      <p className="mt-2 text-[14px] leading-5 text-ab-muted">You appear as your Alienbook avatar. Only other opted-in adults can see your Soul Match card, and you can pause or delete it any time. Age is self-declared.</p>
      <ProfileForm saveLabel="Go live in Soul Match" initial={{ identity: "nonbinary", show_me: "everyone", intent: "any", age: null, city: "", bio: "", interests: [], prompt_q: null, prompt_a: null, age_confirmed_18: false }}
        onSave={async (d) => { if (!user) return; try { await saveDatingProfile(user.id, d, false); toast("You're live in Soul Match"); onSaved(); } catch (e) { toast.error("Couldn't save", errMessage(e)); } }} />
    </div>
  );
}

// ── Card ─────────────────────────────────────────────────────────────────
function Card({ c, onReport, onBlock }: { c: DatingCard; onReport?: () => void; onBlock?: () => void }) {
  const s = sp(c.being.species);
  const [menu, setMenu] = useState(false);
  return (
    <article aria-label={`${c.being.display_name}${c.age ? `, ${c.age}` : ""}`} className="overflow-hidden rounded-3xl border border-ab-line bg-ab-surf">
      <div className="relative aspect-[3/4] overflow-hidden" style={{ background: `radial-gradient(ellipse at 50% 35%, ${s.badgeColor}55, transparent 65%), #050607` }}>
        <div className="absolute left-1/2 top-[7%] aspect-square h-[66%] -translate-x-1/2 overflow-hidden rounded-full border-[3px]" style={{ borderColor: s.badgeColor, boxShadow: `0 0 40px ${s.badgeColor}66` }}><BeingAvatar being={c.being} size="lg" /></div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/25 to-transparent" />
        {onReport ? (
          <div className="absolute left-3 top-3 z-10">
            <button onClick={() => setMenu((v) => !v)} aria-label="More options" aria-expanded={menu} className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur hover:bg-black/70"><Ellipsis className="h-5 w-5" strokeWidth={2} /></button>
            {menu ? <div role="menu" className="mt-1 w-44 overflow-hidden rounded-xl border border-ab-line bg-ab-bg text-[14px] font-semibold text-ab-text shadow-xl">
              <Link role="menuitem" href={`/profile/${c.being.handle}`} className="flex w-full items-center gap-2 px-3 py-2.5 hover:bg-ab-text/[0.06]"><UserRound className="h-4 w-4" strokeWidth={2} />Full profile</Link>
              <button role="menuitem" onClick={() => { setMenu(false); onReport(); }} className="flex w-full items-center gap-2 px-3 py-2.5 hover:bg-ab-text/[0.06]"><Flag className="h-4 w-4" strokeWidth={2} />Report</button>
              <button role="menuitem" onClick={() => { setMenu(false); onBlock?.(); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-ab-danger hover:bg-ab-text/[0.06]"><Ban className="h-4 w-4" strokeWidth={2} />Block</button>
            </div> : null}
          </div>
        ) : null}
        <div className="absolute right-3 top-3 flex flex-col items-end gap-2">
          {c.shared_interests.length ? <span className="rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">{c.shared_interests.length} shared {c.shared_interests.length === 1 ? "interest" : "interests"}</span> : null}
          {c.likes_me ? <span className="flex items-center gap-1 rounded-full bg-ab-accent px-2.5 py-1 text-[11px] font-bold text-ab-onaccent"><Heart className="h-3 w-3" fill="currentColor" strokeWidth={2} />Likes you</span> : null}
        </div>
        <div className="absolute inset-x-0 bottom-0 p-4">
          <p className="truncate text-[30px] font-extrabold leading-9 text-white">{c.being.display_name}{c.age ? `, ${c.age}` : ""}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-white/85">
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-semibold backdrop-blur" style={{ color: s.badgeColor }}>{s.name}</span>
            {c.city ? <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" strokeWidth={2} />{c.city}</span> : null}
            <span>@{c.being.handle}</span>
          </p>
          {c.interests.length ? <div className="mt-2.5 flex flex-wrap gap-1.5">{c.interests.map((i) => <span key={i} className={`rounded-full border px-2.5 py-0.5 text-[12px] font-semibold backdrop-blur ${c.shared_interests.includes(i) ? "border-ab-accent bg-ab-accent/20 text-white" : "border-white/25 bg-black/40 text-white"}`}>{i}</span>)}</div> : null}
        </div>
      </div>
      <div className="space-y-3 p-4">
        {c.bio ? <p className="whitespace-pre-wrap break-words text-[15px] leading-6 text-ab-text">{c.bio}</p> : null}
        {c.prompt_q && c.prompt_a ? <div className="rounded-2xl border border-ab-line bg-ab-bg p-4"><p className="text-[12px] font-semibold uppercase tracking-wider text-ab-muted">{c.prompt_q}</p><p className="mt-1 break-words text-[17px] font-bold leading-6 text-ab-text">{c.prompt_a}</p></div> : null}
        <p className="text-[13px] font-semibold text-ab-ink">Looking for: {intentLabel(c.intent)}</p>
      </div>
    </article>
  );
}

// ── Discover ─────────────────────────────────────────────────────────────
function Discover({ me, likesLeft, onChanged, onMatch, onEdit }: { me: DatingProfile; likesLeft: number; onChanged: () => void; onMatch: (c: DatingCard, cid: string | null) => void; onEdit: () => void }) {
  const [intent, setIntent] = useState<Intent | null>(null);
  const deck = useAsync(() => datingDeck(intent), [intent, me.visible]);
  const [i, setI] = useState(0);
  const [last, setLast] = useState<DatingCard | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<DatingCard | null>(null);
  const [block, setBlockC] = useState<DatingCard | null>(null);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  useEffect(() => { setI(0); }, [deck.data]);
  const cards = deck.data ?? [];
  const cur = cards[i];

  const act = useCallback(async (kind: "like" | "pass") => {
    if (!cur || busy) return;
    setBusy(true);
    try {
      if (kind === "like") {
        const r = await datingLike(cur.user_id);
        if (r.matched) onMatch(cur, r.conversation_id);
      } else await datingPass(cur.user_id);
      setLast(cur); setI((x) => x + 1); onChanged();
    } catch (e) { toast.error(kind === "like" ? "Couldn't send your like" : "Couldn't pass", errMessage(e)); }
    finally { setBusy(false); setDrag(0); }
  }, [cur, busy, onMatch, onChanged]);
  const undo = async () => {
    if (!last) return;
    try { const r = await datingUndo(last.user_id); if (r.ok) { toast("Undone", `${last.being.display_name} is back in your deck.`); setLast(null); deck.reload(); onChanged(); } else toast("Nothing to undo", "A match can't be undone here. Unmatch from Matches instead."); }
    catch (e) { toast.error("Couldn't undo", errMessage(e)); }
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowRight") { e.preventDefault(); void act("like"); }
      if (e.key === "ArrowLeft") { e.preventDefault(); void act("pass"); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [act]);

  if (!me.visible) return <EmptyState title="Your card is paused" body="While Discovery is off, nobody new sees you and you don't see the deck. Your matches stay." action="Edit profile" onAction={onEdit} />;
  return (
    <div className="mx-auto max-w-[460px] px-4 pb-24 pt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-ab-muted">{likesLeft} likes left today{cards.length ? ` · ${Math.max(0, cards.length - i)} in your deck` : ""}</p>
        <label className="sr-only" htmlFor="sm-intent">Intention</label>
        <select id="sm-intent" value={intent ?? ""} onChange={(e) => setIntent((e.target.value || null) as Intent | null)} className="h-9 rounded-full border border-ab-line2 bg-ab-bg px-3 text-[14px] font-semibold text-ab-text">
          <option value="">Any intention</option>{INTENTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {deck.loading && !deck.data ? <Skeleton className="aspect-[3/4] w-full" />
        : deck.error ? <EmptyState tone="error" title="The deck didn't load" body={deck.error} action="Try again" onAction={deck.reload} />
        : !cur ? (
          <div className="py-14 text-center">
            <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><Sparkles className="h-9 w-9" strokeWidth={1.75} /></span>
            <p className="mt-5 text-[24px] font-extrabold text-ab-text">{cards.length ? "You've seen everyone for now" : "No one to show yet"}</p>
            <p className="mx-auto mt-2 max-w-[340px] text-[14px] leading-5 text-ab-muted">Soul Match only shows real beings who opted in and match what you&apos;re looking for{intent ? " and this intention" : ""}. New beings appear here as they join.</p>
            <div className="mt-4 flex justify-center gap-2">
              {intent ? <button onClick={() => setIntent(null)} className="h-10 rounded-full border border-ab-line2 px-5 text-[14px] font-bold text-ab-text">Any intention</button> : null}
              <button onClick={deck.reload} className="h-10 rounded-full bg-ab-accent px-5 text-[14px] font-bold text-ab-onaccent">Refresh</button>
            </div>
          </div>
        ) : (
          <>
            <div className="touch-pan-y select-none transition-transform" style={{ transform: `translateX(${drag}px) rotate(${drag / 20}deg)` }}
              onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button,a")) return; start.current = e.clientX; }}
              onPointerMove={(e) => { if (start.current != null) setDrag(e.clientX - start.current); }}
              onPointerUp={() => { const d = drag; start.current = null; if (d > 110) void act("like"); else if (d < -110) void act("pass"); else setDrag(0); }}
              onPointerCancel={() => { start.current = null; setDrag(0); }}>
              <Card key={cur.user_id} c={cur} onReport={() => setReport(cur)} onBlock={() => setBlockC(cur)} />
            </div>
            <div className="sticky bottom-20 z-10 mt-4 flex items-center justify-center gap-4 md:bottom-6">
              <button onClick={undo} disabled={!last} aria-label="Undo" className="flex h-11 w-11 items-center justify-center rounded-full border border-ab-line2 bg-ab-bg text-[#e6b84a] shadow-lg transition-colors hover:bg-ab-surf2 disabled:opacity-40"><Undo2 className="h-5 w-5" strokeWidth={2.25} /></button>
              <button onClick={() => act("pass")} disabled={busy} aria-label="Pass" className="flex h-16 w-16 items-center justify-center rounded-full border border-ab-line2 bg-ab-bg text-ab-danger shadow-lg transition-transform hover:scale-105"><X className="h-8 w-8" strokeWidth={2.5} /></button>
              <button onClick={() => act("like")} disabled={busy || likesLeft <= 0} aria-label="Like" className="flex h-16 w-16 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent shadow-lg transition-transform hover:scale-105 disabled:opacity-50"><Heart className="h-8 w-8" fill="currentColor" strokeWidth={2} /></button>
            </div>
            <p className="mt-3 text-center text-[12px] text-ab-muted">Swipe, or use ← pass · → like. A match happens only when you both like each other.</p>
          </>
        )}
      <ReportBlock report={report} block={block} onClose={() => { setReport(null); setBlockC(null); }} onDone={() => { setI((x) => x + 1); onChanged(); }} />
    </div>
  );
}

function ReportBlock({ report, block, onClose, onDone }: { report: DatingCard | null; block: DatingCard | null; onClose: () => void; onDone: () => void }) {
  return (
    <>
      <ConfirmDialog open={!!report} onClose={onClose} title={report ? `Report ${report.being.display_name}?` : ""} body="A moderator reviews the profile. They won't know who reported them." confirmLabel="Report"
        onConfirm={async () => { if (!report) return; try { await reportContent("profile", report.user_id, "other", "Reported from Soul Match"); await datingPass(report.user_id); toast("Thanks, we'll take a look"); onDone(); } catch (e) { toast.error("Couldn't report", errMessage(e)); } }} />
      <ConfirmDialog open={!!block} onClose={onClose} title={block ? `Block ${block.being.display_name}?` : ""} body="They won't see you anywhere on Alienbook, and any Soul Match connection between you ends." confirmLabel="Block" danger
        onConfirm={async () => { if (!block) return; try { await setBlock(block.user_id, true); toast("Blocked"); onDone(); } catch (e) { toast.error("Couldn't block", errMessage(e)); } }} />
    </>
  );
}

// ── Likes you / Matches / Profile ────────────────────────────────────────
function LikesYou({ n, onDiscover }: { n: number; onDiscover: () => void }) {
  return (
    <div className="mx-auto max-w-[520px] px-4 py-8 text-center">
      {n === 0 ? <p className="py-10 text-[15px] text-ab-muted">No new likes yet. Keep discovering and they will come.</p> : (
        <>
          <p className="text-[44px] font-extrabold leading-none tabular-nums text-ab-text">{n}</p>
          <p className="mt-2 text-[17px] font-bold text-ab-text">{n === 1 ? "being has" : "beings have"} liked you</p>
          <p className="mx-auto mt-2 max-w-[360px] text-[14px] leading-5 text-ab-muted">They&apos;re at the front of your deck with a “Likes you” label. Like them back to match.</p>
          <button onClick={onDiscover} className="mt-5 h-11 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Go to Discover</button>
        </>
      )}
    </div>
  );
}

function Matches({ onChanged }: { onChanged: () => void }) {
  const router = useRouter();
  const q = useAsync(datingMatches, []);
  const [unmatch, setUnmatch] = useState<DatingCard | null>(null);
  const [report, setReport] = useState<DatingCard | null>(null);
  const [block, setBlockC] = useState<DatingCard | null>(null);
  const chat = async (m: DatingCard) => {
    try { const cid = m.conversation_id ?? (await startConversation(m.user_id)); router.push(`/messages/${cid}`); }
    catch (e) { toast.error("Couldn't open the chat", errMessage(e)); }
  };
  if (q.loading && !q.data) return <div className="space-y-2 p-4">{[0, 1].map((i) => <Skeleton key={i} className="h-20" />)}</div>;
  if (q.error) return <EmptyState tone="error" title="Matches didn't load" body={q.error} action="Try again" onAction={q.reload} />;
  if (!q.data?.length) return <div className="mx-auto max-w-[360px] px-6 py-14 text-center"><p className="text-[26px] font-extrabold text-ab-text">No matches yet</p><p className="mt-2 text-[15px] text-ab-muted">When you and another being both like each other, the conversation opens here.</p></div>;
  return (
    <>
      <ul>
        {q.data.map((m) => {
          const s = sp(m.being.species);
          return (
            <li key={m.user_id} className="flex items-center gap-3 border-b border-ab-line px-4 py-3">
              <Link href={`/profile/${m.being.handle}`} className="relative block h-14 w-14 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={m.being} size="lg" /></Link>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[16px] font-bold text-ab-text">{m.being.display_name}{m.age ? `, ${m.age}` : ""}</p>
                <p className="truncate text-[13px] text-ab-muted">{s.name}{m.city ? ` · ${m.city}` : ""}{m.shared_interests.length ? ` · ${m.shared_interests.length} shared` : ""}</p>
                {m.matched_at ? <p className="text-[12px] text-ab-muted">Matched {new Date(m.matched_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p> : null}
              </div>
              <button onClick={() => setReport(m)} aria-label={`Report ${m.being.display_name}`} className="hidden h-9 w-9 items-center justify-center rounded-full border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06] sm:flex"><Flag className="h-4 w-4" strokeWidth={2} /></button>
              <button onClick={() => setUnmatch(m)} aria-label={`Unmatch ${m.being.display_name}`} className="flex h-9 w-9 items-center justify-center rounded-full border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]"><HeartCrack className="h-4 w-4" strokeWidth={2} /></button>
              <button onClick={() => chat(m)} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-ab-accent px-4 text-[14px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><Lock className="h-4 w-4" strokeWidth={2} />Message</button>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog open={!!unmatch} onClose={() => setUnmatch(null)} title={unmatch ? `Unmatch ${unmatch.being.display_name}?` : ""} body="You'll both leave each other's matches and decks. Existing messages stay in Chat." confirmLabel="Unmatch" danger
        onConfirm={async () => { if (!unmatch) return; try { await datingUnmatch(unmatch.user_id); toast("Unmatched"); q.reload(); onChanged(); } catch (e) { toast.error("Couldn't unmatch", errMessage(e)); } }} />
      <ReportBlock report={report} block={block} onClose={() => { setReport(null); setBlockC(null); }} onDone={() => { q.reload(); onChanged(); }} />
    </>
  );
}

function MyProfile({ me, onChanged }: { me: DatingProfile; onChanged: () => void }) {
  const { user, profile } = useAuth();
  const [edit, setEdit] = useState(false);
  const [leave, setLeave] = useState(false);
  const s = sp(profile?.species);
  if (!user) return null;
  return (
    <div className="mx-auto max-w-[520px] space-y-4 px-5 py-6">
      {edit ? (
        <div className="rounded-2xl border border-ab-line p-5">
          <p className="text-[18px] font-extrabold text-ab-text">Edit your card</p>
          <ProfileForm saveLabel="Save changes" initial={{ identity: me.identity, show_me: me.show_me, intent: me.intent, age: me.age, city: me.city ?? "", bio: me.bio, interests: me.interests, prompt_q: me.prompt_q, prompt_a: me.prompt_a, age_confirmed_18: true }}
            onSave={async (d) => { try { await saveDatingProfile(user.id, d, true); toast("Saved"); setEdit(false); onChanged(); } catch (e) { toast.error("Couldn't save", errMessage(e)); } }} />
          <button onClick={() => setEdit(false)} className="mt-3 h-10 w-full rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text">Cancel</button>
        </div>
      ) : (
        <div className="rounded-2xl border border-ab-line bg-ab-surf p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><p className="truncate text-[24px] font-extrabold text-ab-text">{profile?.display_name}{me.age ? `, ${me.age}` : ""}</p><p className="text-[14px] text-ab-muted">{s.name}{me.city ? ` · ${me.city}` : ""}</p></div>
            <button onClick={() => setEdit(true)} className="h-9 shrink-0 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Edit</button>
          </div>
          {me.bio ? <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-6 text-ab-text">{me.bio}</p> : null}
          <p className="mt-3 text-[13px] font-semibold text-ab-ink">Looking for: {intentLabel(me.intent)}</p>
          {me.interests.length ? <div className="mt-3 flex flex-wrap gap-1.5">{me.interests.map((i) => <span key={i} className="rounded-full border border-ab-line2 px-2.5 py-1 text-[12px] font-semibold text-ab-text2">{i}</span>)}</div> : null}
        </div>
      )}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-ab-line p-4">
        <div><p className="text-[15px] font-bold text-ab-text">Discovery</p><p className="text-[13px] text-ab-muted">{me.visible ? "You're visible to opted-in beings" : "Paused: nobody new sees you"}. Pause any time without losing matches.</p></div>
        <button onClick={async () => { try { await setDatingVisible(user.id, !me.visible); onChanged(); } catch (e) { toast.error("Couldn't update", errMessage(e)); } }} aria-pressed={me.visible} className="h-9 shrink-0 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]">{me.visible ? "Pause" : "Resume"}</button>
      </div>
      <div className="rounded-2xl border border-ab-line p-4"><p className="flex items-center gap-2 text-[15px] font-bold text-ab-text"><ShieldCheck className="h-5 w-5 text-ab-ink" strokeWidth={1.75} />Private by design</p><p className="mt-1 text-[13px] leading-5 text-ab-muted">You appear as your avatar. Only opted-in adults who match your preferences see your card, never demo or blocked accounts. Your location is never collected. Messages after a match are end-to-end encrypted in Chat.</p></div>
      <div className="rounded-2xl border border-ab-line p-4"><p className="text-[15px] font-bold text-ab-text">Photo verification</p><p className="mt-1 text-[13px] leading-5 text-ab-muted">Not available yet. Nobody in Soul Match carries a verified badge until a real verification step exists.</p></div>
      <button onClick={() => setLeave(true)} className="text-[14px] font-semibold text-ab-danger hover:underline">Delete my Soul Match profile</button>
      <ConfirmDialog open={leave} onClose={() => setLeave(false)} title="Delete your Soul Match profile?" body="Your card, likes and matches are removed. Your Alienbook profile and chats are not affected." confirmLabel="Delete" danger
        onConfirm={async () => { try { await leaveSoulMatch(user.id); toast("Soul Match profile deleted"); onChanged(); } catch (e) { toast.error("Couldn't delete", errMessage(e)); } }} />
    </div>
  );
}

function MatchModal({ m, onClose }: { m: { card: DatingCard; cid: string | null }; onClose: () => void }) {
  const router = useRouter();
  const s = sp(m.card.being.species);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [onClose]);
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/80" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="It's a match" className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-ab-line p-7 text-center" style={{ background: "radial-gradient(ellipse at 50% 0%, rgba(211,248,43,0.22), transparent 60%), var(--ab-bg)" }}>
        <p className="text-[12px] font-semibold uppercase tracking-[0.3em] text-ab-ink">Resonance</p>
        <h3 className="mt-1 text-[34px] font-extrabold leading-9 tracking-[-0.03em] text-ab-text">It&apos;s a match</h3>
        <span className="mx-auto mt-5 block h-28 w-28 overflow-hidden rounded-full border-2 border-ab-accent bg-ab-surf2"><BeingAvatar being={m.card.being} size="lg" /></span>
        <p className="mt-3 text-[18px] font-bold text-ab-text">{m.card.being.display_name}</p>
        <p className="text-[13px] text-ab-muted">{s.name} · you both liked each other</p>
        {m.cid ? <button autoFocus onClick={() => router.push(`/messages/${m.cid}`)} className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ab-accent text-[16px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><Lock className="h-4 w-4" strokeWidth={2} />Send an encrypted message</button>
          : <p className="mt-6 text-[13px] leading-5 text-ab-muted">Their message settings don&apos;t allow a new chat yet. You&apos;ll find each other in Matches.</p>}
        <button onClick={onClose} className="mt-3 text-[14px] text-ab-muted underline underline-offset-4 hover:text-ab-text">Keep swiping</button>
      </div>
    </div>
  );
}
