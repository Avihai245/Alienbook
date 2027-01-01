"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { isSection } from "@/components/shell/nav";
import { ArrowLeft } from "lucide-react";
import { getThread, getReactors } from "@/lib/api";
import { getPostContext, getSortedReplies, type PostContext, type ReplySort } from "@/features/social/api";
import { RevisionsDialog } from "@/features/social/RevisionsDialog";
import { replyLimit } from "@/features/social/replyScope";
import { pluralize } from "@/lib/format";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { CosmicNotes } from "./CosmicNotes";
import { Composer } from "@/features/posts/Composer";
import { onPostCreated, onPostPatched } from "@/features/posts/events";
import { EmptyState } from "@/components/ui/EmptyState";
import { CenterSpinner, Spinner } from "@/components/ui/Spinner";
import { Modal } from "@/components/ui/Modal";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { fullDate } from "@/lib/format";
import { useAuth } from "@/features/auth/AuthProvider";
import { recordHistory } from "@/features/discovery/history";
import type { Post, Profile, ReactionType } from "@/lib/types";

export function BackHeader({ title, sub }: { title: string; sub?: string }) {
  const router = useRouter();
  const section = isSection(usePathname() || "");
  return (
    <div className="sticky top-[53px] z-20 flex h-[53px] items-center gap-3 bg-ab-bg/75 px-4 backdrop-blur-xl md:top-0">
      {section ? null : <button onClick={() => (window.history.length > 1 ? router.back() : router.push("/feed"))} aria-label="Back" className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.1]"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></button>}
      <div className="min-w-0"><h1 className="truncate text-[20px] font-bold leading-6 text-ab-text">{title}</h1>{sub ? <p className="text-[13px] leading-4 text-ab-muted">{sub}</p> : null}</div>
    </div>
  );
}

function Replies({ parent, depth, sort, authorId, hidden = false, onHidden, initial }: { initial?: Post[]; parent: Post; depth: number; sort: ReplySort; authorId: string | null; hidden?: boolean; onHidden?: (id: string, hidden: boolean) => void }) {
  const [items, setItems] = useState<Post[] | null>(initial?.length ? initial : null);
  const [next, setNext] = useState<Record<string, string | number> | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const gen = useRef(0);
  const load = useCallback(async (after?: Record<string, string | number> | null) => {
    const mine = after ? gen.current : ++gen.current;
    setBusy(true); setFailed(false);
    try {
      const r = await getSortedReplies(parent.id, sort, after ?? null, hidden);
      if (mine !== gen.current) return;           // the order changed while this page was loading
      setItems((xs) => { const base = after ? xs ?? [] : []; const seen = new Set(base.map((p) => p.id)); return [...base, ...r.items.filter((p) => !seen.has(p.id))]; });
      setNext(r.next);
    }
    catch { if (mine === gen.current) setFailed(true); }       // QA-12: a failed load ends in an error row with Retry, never an endless spinner
    finally { if (mine === gen.current) setBusy(false); }
  }, [parent.id, sort, hidden]);
  useEffect(() => { void load(null); }, [load]);
  useEffect(() => onPostCreated(async ({ id, parentId }) => {
    if (parentId !== parent.id || hidden) return;
    const t = await getThread(id).catch(() => null); if (t?.post) setItems((xs) => [...(xs ?? []).filter((p) => p.id !== id), t.post as Post]);
  }), [parent.id, hidden]);
  const moved = (id: string, h: boolean) => { setItems((xs) => (xs ?? []).filter((p) => p.id !== id)); onHidden?.(id, h); };
  const retry = (
    <div role="alert" className="flex items-center justify-between gap-3 border-b border-ab-line px-4 py-3 text-[15px] text-ab-muted">
      <span>Couldn&apos;t load {items === null ? "replies" : "more replies"}. Check your connection.</span>
      <button disabled={busy} onClick={() => load(items === null ? null : next)} className="shrink-0 font-bold text-ab-ink underline underline-offset-2">{busy ? "Retrying…" : "Retry"}</button>
    </div>
  );
  // A failed refresh keeps the replies that are already on the page.
  if (items === null) return failed ? retry : <div className="flex justify-center py-6"><Spinner size={5} label="Loading replies" /></div>;
  return (
    <div className={depth > 0 ? "ml-10" : undefined}>
      {items.map((r) => <ReplyNode key={r.id} post={r} depth={depth} sort={sort} authorId={authorId} hidden={hidden} onHidden={moved} />)}
      {failed ? retry : next ? <button disabled={busy} onClick={() => load(next)} className="w-full px-4 py-3 text-left text-[15px] font-semibold text-ab-ink hover:bg-ab-text/[0.03]">{busy ? "Loading…" : "Show more replies"}</button> : null}
    </div>
  );
}

function ReplyNode({ post, depth, sort, authorId, hidden, onHidden }: { post: Post; depth: number; sort: ReplySort; authorId: string | null; hidden: boolean; onHidden: (id: string, hidden: boolean) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <TransmissionCard post={post} compactCard threadAuthorId={authorId} hiddenReply={hidden} onHiddenChange={onHidden} />
      {post.counts.replies > 0 && depth < 4 ? (
        <>
          <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="w-full px-4 pb-2 pl-[72px] text-left text-[14px] font-semibold text-ab-ink hover:bg-ab-text/[0.03]">
            {open ? "Hide" : "Show"} {post.counts.replies === 1 ? "1 reply" : `${post.counts.replies} replies`}
          </button>
          {open ? <Replies parent={post} depth={depth + 1} sort={sort} authorId={authorId} /> : null}
        </>
      ) : post.counts.replies > 0 ? <Link href={`/post/${post.id}`} className="block px-4 pb-2 pl-[72px] text-[14px] font-semibold text-ab-ink">Continue this thread →</Link> : null}
    </div>
  );
}

/** `initial` is what the server read as a signed-out visitor, so the discussion is in the page before any script runs. */
export function PostDetail({ id, initial = null }: { id: string; initial?: { post: Post; ancestors: Post[]; replies: Post[] } | null }) {
  const [post, setPost] = useState<Post | null>(initial?.post ?? null);
  const [ancestors, setAncestors] = useState<Post[]>(initial?.ancestors ?? []);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">(initial ? "ok" : "loading");
  const [live, setLive] = useState(false);       // this browser has read the post itself
  const shown = useRef(initial ? id : "");
  const [who, setWho] = useState<{ type: ReactionType; list: Profile[] | null } | null>(null);
  // Extra context (thread, quotes, who can reply, hidden replies). The page works without it.
  const [ctx, setCtx] = useState<PostContext | null>(null);
  const [sort, setSort] = useState<ReplySort>("top");
  const [history, setHistory] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [replyVersion, setReplyVersion] = useState(0);
  const { user, loading: authLoading } = useAuth();
  const scope = post?.reply_scope;
  useEffect(() => {
    if (authLoading) return;
    let on = true;
    getPostContext(id).then((c) => on && setCtx(c)).catch(() => on && setCtx(null));
    return () => { on = false; };
  }, [id, user?.id, authLoading, scope]);
  useEffect(() => { setShowHidden(false); setCtx(null); }, [id]);
  const onHidden = (_: string, hidden: boolean) => {
    setCtx((c) => (c ? { ...c, hidden_replies: Math.max(0, c.hidden_replies + (hidden ? 1 : -1)) } : c));
    if (!hidden) setReplyVersion((v) => v + 1);    // it goes back to its place in the main list
  };
  useEffect(() => {
    let on = true;
    if (shown.current !== id) { setLive(false); setState("loading"); }
    getThread(id).then((t) => { if (!on) return; if (!t.post) { setState("missing"); return; } setPost(t.post); setAncestors(t.ancestors); shown.current = id; setLive(true); setState("ok"); try { recordHistory(t.post); } catch { /* local history is best-effort */ } })
      .catch(() => { if (on && shown.current !== id) setState("error"); });
    return () => { on = false; };
  }, [id]);
  useEffect(() => onPostPatched(({ id: pid, patch }) => { if (pid === id) setPost((p) => (p ? ({ ...p, ...patch } as Post) : p)); }), [id]);
  const openWho = async (type: ReactionType) => { setWho({ type, list: null }); setWho({ type, list: await getReactors(id, type).catch(() => []) }); };

  return (
    <main className="ab-page min-h-screen border-ab-line md:border-x">
      <BackHeader title="Post" />
      {state === "loading" ? <CenterSpinner /> : null}
      {state === "missing" ? <EmptyState title="This post is unavailable" body="It may have been deleted, or its author limits who can see it." action="Back to feed" href="/feed" /> : null}
      {state === "error" ? <EmptyState tone="error" title="The signal dropped" body="We couldn't load this post. Check your connection and try again." action="Retry" onAction={() => location.reload()} /> : null}
      {state === "ok" && post ? (
        <>
          {ancestors.map((a) => <TransmissionCard key={a.id} post={a} showThreadLine />)}
          <TransmissionCard post={post} showThreadLine={!!ctx?.thread.length} threadAuthorId={ctx?.root_author_id} />
          <CosmicNotes postId={post.id} authorId={post.author?.id} />
          <div className="flex flex-wrap gap-x-5 gap-y-1 px-4 py-2 text-[14px] md:px-7">
            <time key={live ? "here" : "server"} suppressHydrationWarning className="w-full text-ab-muted" dateTime={post.created_at}>{fullDate(post.created_at)}{post.edited_at ? <> · <button onClick={() => setHistory(true)} className="text-ab-ink hover:underline">Edited {fullDate(post.edited_at)}</button></> : null}</time>
            <span><b className="text-ab-text">{(post.counts.views ?? 0).toLocaleString()}</b> <span className="text-ab-muted">Views</span></span>
            {([["transmit", "Reposts"], ["resonate", "Likes"], ["codex", "Saves"]] as [ReactionType, string][]).map(([k, label]) => (
              k === "codex" ? <span key={k}><b className="text-ab-text">{(post.counts.codex ?? 0).toLocaleString()}</b> <span className="text-ab-muted">{label}</span></span>
              : <button key={k} onClick={() => openWho(k)} className="hover:underline"><b className="text-ab-text">{(post.counts[k as "transmit"] ?? 0).toLocaleString()}</b> <span className="text-ab-muted">{label}</span></button>
            ))}
            {ctx && ctx.quotes > 0 ? <Link href={`/post/${post.id}/quotes`} className="hover:underline"><b className="text-ab-text">{ctx.quotes.toLocaleString()}</b> <span className="text-ab-muted">{ctx.quotes === 1 ? "Quote" : "Quotes"}</span></Link> : null}
            {post.counts.dissonance != null ? <span title="Only you can see this"><b className="text-ab-text">{post.counts.dissonance.toLocaleString()}</b> <span className="text-ab-muted">Not interested (private)</span></span> : null}
          </div>
          {ctx?.thread.map((t, i) => <TransmissionCard key={t.id} post={t} showThreadLine={i < ctx.thread.length - 1} />)}
          {post.deleted ? null : user && ctx && !ctx.can_reply ? (
            <p className="px-4 py-4 text-[15px] text-ab-muted md:px-7">{replyLimit(post.reply_scope, post.author?.handle) ?? "You can't reply to this conversation"}.</p>
          ) : <Composer variant="reply" replyTo={post} />}
          {post.counts.replies > 1 ? (
            <div role="group" aria-label="Sort replies" className="flex items-center gap-1 px-4 pt-2 md:px-6">
              {([["top", "Top"], ["new", "Newest"], ["old", "Oldest"]] as [ReplySort, string][]).map(([k, label]) => (
                <button key={k} onClick={() => setSort(k)} aria-pressed={sort === k} className={`h-8 rounded-full px-3 text-[14px] font-bold ${sort === k ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:bg-ab-text/[0.06] hover:text-ab-text"}`}>{label}</button>
              ))}
            </div>
          ) : null}
          <Replies key={`${sort}:${replyVersion}`} parent={post} depth={0} sort={sort} authorId={ctx?.root_author_id ?? null} onHidden={onHidden} initial={sort === "top" && replyVersion === 0 ? initial?.replies : undefined} />
          {ctx && ctx.hidden_replies > 0 ? (
            <>
              <button onClick={() => setShowHidden((v) => !v)} aria-expanded={showHidden} className="w-full px-4 py-3 text-left text-[14px] font-semibold text-ab-muted md:px-7 hover:bg-ab-text/[0.03]">{showHidden ? "Close hidden replies" : `Show ${pluralize(ctx.hidden_replies, "hidden reply", "hidden replies")}`}</button>
              {showHidden ? <Replies parent={post} depth={0} sort="old" authorId={ctx.root_author_id} hidden onHidden={onHidden} /> : null}
            </>
          ) : null}
          {history && post.edited_at ? <RevisionsDialog id={post.id} current={post.content} editedAt={post.edited_at} onClose={() => setHistory(false)} /> : null}
        </>
      ) : null}
      <Modal open={!!who} onClose={() => setWho(null)} title={who ? { resonate: "Liked by", activate: "Reactions", transmit: "Reposted by", codex: "Saved", dissonance: "" }[who.type] : ""} width={480}>
        {who?.list === null ? <CenterSpinner /> : who?.list?.length === 0 ? <p className="px-4 pb-6 text-[15px] text-ab-muted">No one yet.</p> : (
          <ul className="pb-2">{who?.list?.map((p) => (
            <li key={p.id}><Link href={`/profile/${p.handle}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-ab-text/[0.03]"><span className="h-10 w-10 overflow-hidden rounded-full"><BeingAvatar being={p} /></span><span className="min-w-0"><span className="block truncate font-bold text-ab-text">{p.display_name}</span><span className="block truncate text-[13px] text-ab-muted">@{p.handle}</span></span></Link></li>
          ))}</ul>
        )}
      </Modal>
    </main>
  );
}
