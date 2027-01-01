"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Plus, Search, ShieldCheck, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { useSentinel } from "@/features/feed/useFeed";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { compact, pluralize } from "@/lib/format";
import type { AppError } from "@/lib/errors";
import { listCommunities } from "./api";
import { CommunityCover } from "./art";
import { CreateCommunityModal } from "./CreateCommunityModal";
import { SUBJECTS, subjectOf } from "@/features/subjects/subjects";
import { joinLabel, joinStateOf, useJoin } from "./useJoin";
import type { CommunityCard, CommunityTab } from "./types";

const TABS: [CommunityTab, string][] = [["trending", "Trending"], ["new", "New"], ["mine", "Yours"]];

export function CommunitiesHome() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<CommunityTab>("trending");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [subject, setSubject] = useState<string | null>(null);
  const [startIn, setStartIn] = useState<string | null>(null);      // the subject a link asked to start a community in
  const [items, setItems] = useState<CommunityCard[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const [creating, setCreating] = useState(false);
  const gen = useRef(0);

  useEffect(() => { const t = setTimeout(() => setDebounced(q), 250); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    try { const s = new URLSearchParams(location.search); if (s.get("create") === "1") { setStartIn(subjectOf(s.get("subject"))?.slug ?? null); setCreating(true); } } catch { /* ignore */ }
  }, []);

  const load = useCallback(async (offset: number) => {
    const my = offset === 0 ? ++gen.current : gen.current;
    setLoading(true); setError(null);
    try {
      const r = await listCommunities(tab, { q: debounced, subject, offset });
      if (my !== gen.current) return;
      setItems((xs) => (offset === 0 ? r.items : [...xs, ...r.items.filter((x) => !xs.some((y) => y.id === x.id))]));
      setNext(r.next);
    } catch (e) { if (my === gen.current) setError(e as AppError); }
    finally { if (my === gen.current) setLoading(false); }
  }, [tab, debounced, subject]);

  useEffect(() => {
    if (authLoading) return;
    if (tab === "mine" && !user) { setItems([]); setNext(null); setLoading(false); return; }
    setItems([]); void load(0);
  }, [load, authLoading, tab, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const more = useCallback(() => { if (next != null && !loading) void load(next); }, [next, loading, load]);
  const sentinel = useSentinel(more, next != null && !loading);
  const openCreate = () => { if (!user) { toast("Sign in to create a community"); router.push("/auth?next=" + encodeURIComponent(`/communities?create=1${subject ? `&subject=${subject}` : ""}`)); return; } setStartIn(subject); setCreating(true); };
  const tabCls = (on: boolean) => `relative flex h-[53px] flex-1 items-center justify-center text-[15px] transition-colors hover:bg-ab-text/[0.06] ${on ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`;
  const chip = (on: boolean) => `h-8 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold transition-colors ${on ? "border-ab-text bg-ab-text text-ab-bg" : "border-ab-line2 text-ab-text2 hover:text-ab-text"}`;

  return (
    <main className="ab-page @container min-h-screen border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/80 backdrop-blur-xl md:top-0">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <div className="min-w-0"><h1 className="text-[20px] font-bold leading-6 text-ab-text">Communities</h1><p className="truncate text-[13px] text-ab-muted">For every topic. <Link href="/topics" className="font-semibold text-ab-ink hover:underline">See all topics</Link></p></div>
          <button onClick={openCreate} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-ab-accent px-5 text-[14px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><Plus className="h-4 w-4" strokeWidth={2.5} />Create</button>
        </div>
        <div role="tablist" aria-label="Communities" className="flex">
          {TABS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={tabCls(tab === k)}>
              {l}{tab === k ? <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-ab-accent" /> : null}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pt-3">
        <div className="flex h-10 items-center gap-2 rounded-full border border-transparent bg-ab-line px-4 focus-within:border-ab-accent focus-within:bg-ab-bg">
          <Search className="h-4 w-4 shrink-0 text-ab-muted" strokeWidth={2} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search communities" aria-label="Search communities" maxLength={80}
            className="w-full bg-transparent text-[15px] text-ab-text placeholder:text-ab-muted focus:outline-none" />
          {q ? <button onClick={() => setQ("")} aria-label="Clear search" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><X className="h-3 w-3" strokeWidth={2.5} /></button> : null}
        </div>
      </div>
      {tab !== "mine" ? (
        <div className="ab-noscroll flex gap-2 overflow-x-auto px-4 pt-3" aria-label="Topics">
          <button onClick={() => setSubject(null)} aria-pressed={subject === null} className={chip(subject === null)}>All topics</button>
          {SUBJECTS.map((s) => <button key={s.slug} onClick={() => setSubject(subject === s.slug ? null : s.slug)} aria-pressed={subject === s.slug} className={chip(subject === s.slug)}>{s.name}</button>)}
        </div>
      ) : null}

      {tab === "mine" && !user && !authLoading ? (
        <EmptyState title="Your communities live here" body="Sign in to see the communities you've joined and the ones you run." action="Sign in" href="/auth?next=/communities" />
      ) : null}
      {error && items.length === 0 ? <EmptyState tone="error" title="The signal dropped" body={error.message} action="Try again" onAction={() => load(0)} /> : null}
      {!loading && !error && items.length === 0 && !(tab === "mine" && !user) ? (
        debounced || subject ? (
          <EmptyState title={debounced ? "No communities match" : `Start the first community in ${subjectOf(subject)?.name}`} body={debounced ? `Nothing matches “${debounced}”${subject ? ` in ${subjectOf(subject)?.name}` : ""}. Try another word, or start it yourself.` : "Nobody has opened one yet. Whoever does runs it."} action="Create a community" onAction={openCreate} />
        ) : tab === "mine" ? (
          <EmptyState title="You haven't joined any communities yet" body="Find your tribe in Trending, or start your own. Every community begins with one voice." action="Create a community" onAction={openCreate} />
        ) : (
          <EmptyState title="Nothing here yet" body="Start the first one. Every community begins with one voice." action="Create a community" onAction={openCreate} />
        )
      ) : null}

      <div className="grid gap-4 p-4 @xl:grid-cols-2">
        {items.map((c) => <CommunityTile key={c.id} c={c} onChange={(patch) => setItems((xs) => xs.map((x) => (x.id === c.id ? { ...x, ...patch } : x)))} />)}
        {loading && items.length === 0 ? Array.from({ length: 4 }).map((_, i) => <TileSkeleton key={i} />) : null}
      </div>
      {next != null ? <div ref={sentinel} className="flex justify-center py-6">{loading ? <Spinner size={5} /> : null}</div> : null}
      <CreateCommunityModal open={creating} subject={startIn} onClose={() => setCreating(false)} />
    </main>
  );
}

function TileSkeleton() {
  return (
    <div aria-hidden className="overflow-hidden rounded-2xl border border-ab-line bg-ab-surf">
      <div className="ab-skeleton h-44" />
      <div className="space-y-2 p-4"><div className="ab-skeleton h-3.5 w-full rounded" /><div className="ab-skeleton h-3.5 w-2/3 rounded" /><div className="ab-skeleton mt-4 h-7 w-1/3 rounded-full" /></div>
    </div>
  );
}

function CommunityTile({ c, onChange }: { c: CommunityCard; onChange: (p: Partial<CommunityCard>) => void }) {
  const j = useJoin(c, joinStateOf(c.viewer), (s) => {
    const role = s === "member" ? "member" : s === "none" || s === "requested" ? null : c.viewer.role;
    const delta = (role ? 1 : 0) - (c.viewer.role ? 1 : 0);
    onChange({ viewer: { role, requested: s === "requested" }, member_count: Math.max(0, c.member_count + delta) });
  });
  const joined = j.state === "member" || j.state === "mod" || j.state === "owner";
  const locked = c.visibility !== "public";
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-[18px] border border-ab-line bg-[var(--ab-card)] transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-ab-line2 focus-within:border-ab-accent">
      <Link href={`/communities/${c.slug}`} aria-label={c.name} className="absolute inset-0 z-[1] rounded-2xl focus:outline-none" />
      <CommunityCover slug={c.slug} name={c.name} topic={c.topic} accent={c.accent} preset={c.cover_preset} coverUrl={c.cover_url} className="h-44 bg-ab-surf2">
        {locked || c.status !== "active" ? (
          <span className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[12px] font-semibold text-white backdrop-blur">
            {c.status !== "active" ? <><ShieldCheck className="h-3.5 w-3.5" />{c.status === "suspended" ? "Suspended" : "Archived"}</>
              : <><Lock className="h-3.5 w-3.5" />{c.visibility === "private" ? "Private" : "Approval to join"}</>}
          </span>
        ) : null}
      </CommunityCover>
      <div className="flex flex-1 flex-col p-4">
        <p className="mb-1 text-[20px] font-extrabold leading-6 tracking-[-0.015em] text-ab-text">{c.name}</p>
        <p className="line-clamp-2 flex-1 text-[15px] leading-[21px] text-ab-text2">{c.description || "No description yet."}</p>
        <div className="mt-3 flex items-center gap-2">
          {c.faces.length ? <div className="flex -space-x-2" aria-hidden>{c.faces.slice(0, 4).map((p) => <div key={p.id} className="h-7 w-7 overflow-hidden rounded-full ring-2 ring-ab-surf"><BeingAvatar being={p} /></div>)}</div> : null}
          <span className="text-[13px] text-ab-muted">{pluralize(c.post_count, "post")}{subjectOf(c.subject) ? ` · ${subjectOf(c.subject)?.name}` : ""}</span>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-[13px] text-ab-text2">{compact(c.member_count) || "0"} {c.member_count === 1 ? "member" : "members"}{c.joins_7d > 0 ? <span className="ml-2 font-semibold text-ab-ink">+{c.joins_7d} this week</span> : null}</span>
          {c.status === "active" && j.state !== "owner" && j.state !== "banned" ? (
            <button onClick={() => j.act()} disabled={j.busy}
              className={"relative z-[2] " + (joined || j.state === "requested" ? "h-10 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:border-ab-danger/60 hover:text-ab-danger" : "h-10 rounded-full bg-ab-text px-5 text-[15px] font-bold text-ab-bg hover:opacity-90")}>
              {joinLabel(j.state, c.visibility)}
            </button>
          ) : j.state === "owner" ? <span className="rounded-full bg-ab-accent/15 px-3 py-1 text-[12px] font-bold text-ab-ink">Owner</span> : null}
        </div>
      </div>
      {j.dialogs}
    </div>
  );
}
