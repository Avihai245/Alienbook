"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X, Hash, Users, Clock, TrendingUp, Orbit } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { Spinner } from "@/components/ui/Spinner";
import { search } from "@/lib/api";
import type { Community, Profile } from "@/lib/types";
import { NameMark } from "@/components/ui/VerifiedBadge";
import { currentUid } from "./history";
import { atlasHits, loadWireHits, type WireHit } from "./hot";

type Option =
  | { kind: "query"; q: string }
  | { kind: "recent"; q: string }
  | { kind: "tag"; tag: string; count: number }
  | { kind: "wire"; id: string; title: string; source: string }
  | { kind: "atlas"; href: string; title: string; sub: string }
  | { kind: "being"; being: Profile }
  | { kind: "community"; community: Pick<Community, "id" | "slug" | "name" | "member_count"> };

type Suggestions = { q: string; beings: Profile[]; tags: { tag: string; count: number }[]; communities: Option[] };

/** Typeahead needs 2+ characters after a leading # or @ (1-character lookups can't use an index). */
const canSuggest = (term: string) => term.replace(/^[#@]/, "").length >= 2;
const CACHE_MAX = 30;
function remember(cache: Map<string, Suggestions>, key: string, value: Suggestions) {
  cache.delete(key);
  cache.set(key, value);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
}

// Recent searches stay on this device, per account.
const recentKey = () => `ab_recent_searches:${currentUid()}`;
function readRecent(): string[] { try { const v = JSON.parse(localStorage.getItem(recentKey()) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 6) : []; } catch { return []; } }
export function rememberSearch(q: string) {
  const t = q.trim(); if (!t) return;
  try { localStorage.setItem(recentKey(), JSON.stringify([t, ...readRecent().filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 6))); } catch { /* ignore */ }
}

/** The design's search pill (M:1066) with a debounced suggestions dropdown (combobox pattern). */
export function SearchBox({ value, onSubmit, placeholder = "Search posts, people and #topics", autoFocus }: {
  value: string; onSubmit: (q: string) => void; placeholder?: string; autoFocus?: boolean;
}) {
  const router = useRouter();
  const [q, setQ] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<Suggestions | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const wrap = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => setQ(value), [value]);
  useEffect(() => { if (open) setRecent(readRecent()); }, [open]);

  // Debounced suggestions (200 ms) from search(_kind 'suggest'): beings, tags and communities, never the
  // posts full-text search (that runs once the query is submitted, on the results page). Every request
  // gets a sequence number and only the newest one may update the list, so slow, out-of-order responses
  // for earlier keystrokes are dropped. Recent answers are cached for backspacing.
  const seq = useRef(0);
  const cache = useRef(new Map<string, Suggestions>());
  useEffect(() => {
    const term = q.trim();
    const mine = ++seq.current;
    if (!open || !canSuggest(term)) { setRes(null); setLoading(false); return; }
    const hit = cache.current.get(term.toLowerCase());
    if (hit) { setRes({ ...hit, q: term }); setLoading(false); return; }
    setLoading(true);
    const t = setTimeout(() => {
      search(term, "suggest", 5)
        .then((r) => {
          const s: Suggestions = {
            q: term, beings: r.beings.slice(0, 5), tags: r.tags.slice(0, 4),
            communities: r.communities.slice(0, 3).map((c) => ({ kind: "community", community: c }) as Option),
          };
          remember(cache.current, term.toLowerCase(), s);
          if (mine === seq.current) setRes(s);
        })
        .catch(() => { if (mine === seq.current) setRes(null); })
        .finally(() => { if (mine === seq.current) setLoading(false); });
    }, 200);
    return () => clearTimeout(t);
  }, [q, open]);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  // Hot topics from the Wire (loaded once when the box first opens) and matches from the Atlas.
  const [wire, setWire] = useState<WireHit[]>([]);
  const wireLoaded = useRef(false);
  useEffect(() => { if (!open || wireLoaded.current) return; wireLoaded.current = true; void loadWireHits().then(setWire); }, [open]);

  const options: Option[] = useMemo(() => {
    const term = q.trim();
    if (!term) return [...recent.map((r) => ({ kind: "recent", q: r }) as Option), ...wire.slice(0, 5).map((w) => ({ kind: "wire", ...w }) as Option)];
    const list: Option[] = [{ kind: "query", q: term }];
    const words = term.toLowerCase().replace(/^[#@]/, "").split(/\s+/).filter((w) => w.length >= 2);
    if (words.length) {
      list.push(...atlasHits(words).map((a) => ({ kind: "atlas", ...a }) as Option));
      list.push(...wire.filter((w) => words.every((x) => w.title.toLowerCase().includes(x))).slice(0, 4).map((w) => ({ kind: "wire", ...w }) as Option));
    }
    if (res && res.q === term) {
      list.push(...res.tags.map((t) => ({ kind: "tag", tag: t.tag, count: t.count }) as Option));
      list.push(...res.beings.map((b) => ({ kind: "being", being: b }) as Option));
      list.push(...res.communities);
    }
    return list;
  }, [q, res, recent, wire]);
  useEffect(() => setActive(-1), [options.length, q]);

  const choose = (o: Option) => {
    setOpen(false);
    input.current?.blur();
    if (o.kind === "query" || o.kind === "recent") { rememberSearch(o.q); onSubmit(o.q); }
    else if (o.kind === "tag") { rememberSearch("#" + o.tag); onSubmit("#" + o.tag); }
    else if (o.kind === "wire") router.push(`/wire/${o.id}`);
    else if (o.kind === "atlas") router.push(o.href);
    else if (o.kind === "being") router.push(`/profile/${o.being.handle}`);
    else router.push(`/communities/${o.community.slug}`);
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((i) => Math.min(options.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(-1, i - 1)); }
    else if (e.key === "Escape") { setOpen(false); setActive(-1); }
    else if (e.key === "Enter" && open && active >= 0 && options[active]) { e.preventDefault(); choose(options[active]); }
  };

  const showList = open && options.length > 0;
  const optId = (i: number) => `${listId}-opt-${i}`;
  const rowCls = (i: number) => `flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${i === active ? "bg-ab-text/[0.06]" : "hover:bg-ab-text/[0.03]"}`;

  return (
    <form ref={wrap} role="search" onSubmit={(e) => { e.preventDefault(); const t = q.trim(); setOpen(false); input.current?.blur(); if (t) rememberSearch(t); onSubmit(t); }} className="relative">
      <div className="group flex h-[42px] items-center gap-3 rounded-full border border-transparent bg-ab-line px-4 focus-within:border-ab-accent focus-within:bg-ab-bg">
        <Search className="h-[18px] w-[18px] shrink-0 text-ab-muted group-focus-within:text-ab-ink" strokeWidth={2} aria-hidden />
        <input ref={input} value={q} autoFocus={autoFocus} onChange={(e) => { setQ(e.target.value.slice(0, 100)); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
          placeholder={placeholder} aria-label="Search Alienbook" role="combobox" aria-autocomplete="list" aria-expanded={showList} aria-controls={listId}
          aria-activedescendant={active >= 0 ? optId(active) : undefined} enterKeyHint="search" autoComplete="off"
          className="w-full min-w-0 bg-transparent text-[15px] text-ab-text placeholder:text-ab-muted focus:outline-none" />
        {loading ? <Spinner size={5} label="Searching" /> : null}
        {q ? <button type="button" onClick={() => { setQ(""); setRes(null); input.current?.focus(); if (value) onSubmit(""); }} aria-label="Clear" className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><X className="h-3.5 w-3.5" strokeWidth={2.5} /></button> : null}
      </div>
      {showList ? (
        <div id={listId} role="listbox" aria-label="Search suggestions" className="absolute inset-x-0 top-[48px] z-50 max-h-[min(70vh,520px)] overflow-y-auto rounded-xl border border-ab-line bg-ab-bg py-1 shadow-[0_0_15px_rgba(255,255,255,0.2),0_0_3px_1px_rgba(255,255,255,0.15)]">
          {!q.trim() ? (
            <div className="flex items-center justify-between px-4 pb-1 pt-2">
              <p className="text-[15px] font-extrabold text-ab-text">{recent.length ? "Recent" : "Hot right now"}</p>
              {recent.length ? <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { try { localStorage.removeItem(recentKey()); } catch { /* ignore */ } setRecent([]); }} className="text-[13px] font-semibold text-ab-ink hover:underline">Clear all</button> : null}
            </div>
          ) : null}
          {options.map((o, i) => (
            <button type="button" key={i} id={optId(i)} role="option" aria-selected={i === active} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(o)} onMouseEnter={() => setActive(i)} className={rowCls(i)}>
              {o.kind === "query" ? <><Search className="h-5 w-5 shrink-0 text-ab-muted" /><span className="min-w-0 truncate text-[15px] text-ab-text">Search for “<b>{o.q}</b>”</span></>
                : o.kind === "recent" ? <><Clock className="h-5 w-5 shrink-0 text-ab-muted" /><span className="min-w-0 truncate text-[15px] text-ab-text">{o.q}</span></>
                : o.kind === "wire" ? <><TrendingUp className="h-5 w-5 shrink-0 text-ab-ink" /><span className="min-w-0 flex-1"><span className="line-clamp-2 text-[14px] font-bold leading-5 text-ab-text">{o.title}</span><span className="block text-[12px] text-ab-muted">On the Wire · Alienbook Newsroom</span></span></>
                : o.kind === "atlas" ? <><Orbit className="h-5 w-5 shrink-0 text-ab-ink" /><span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold text-ab-text">{o.title}</span><span className="block truncate text-[12px] text-ab-muted">{o.sub}</span></span></>
                : o.kind === "tag" ? <><Hash className="h-5 w-5 shrink-0 text-ab-ink" /><span className="min-w-0 flex-1 truncate text-[15px] font-bold text-ab-text">#{o.tag}</span><span className="shrink-0 text-[13px] text-ab-muted">{o.count.toLocaleString()} {o.count === 1 ? "post" : "posts"}</span></>
                : o.kind === "being" ? (
                  <>
                    <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={o.being} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center text-[15px] font-bold leading-5 text-ab-text"><span className="truncate">{o.being.display_name}</span>{o.being.is_demo ? <NameMark being={o.being} className="ml-1" /> : null}</span>
                      <span className="block truncate text-[13px] leading-4 text-ab-muted">@{o.being.handle}</span>
                    </span>
                  </>
                ) : (
                  <><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><Users className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold leading-5 text-ab-text">{o.community.name}</span><span className="block text-[13px] leading-4 text-ab-muted">{o.community.member_count.toLocaleString()} {o.community.member_count === 1 ? "member" : "members"}</span></span></>
                )}
            </button>
          ))}
        </div>
      ) : null}
    </form>
  );
}
