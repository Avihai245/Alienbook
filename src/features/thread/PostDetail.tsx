"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getReplies, getThread, getReactors } from "@/lib/api";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { CosmicNotes } from "./CosmicNotes";
import { Composer } from "@/features/posts/Composer";
import { onPostCreated, onPostPatched } from "@/features/posts/events";
import { EmptyState } from "@/components/ui/EmptyState";
import { CenterSpinner, Spinner } from "@/components/ui/Spinner";
import { Modal } from "@/components/ui/Modal";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { fullDate } from "@/lib/format";
import { recordHistory } from "@/features/discovery/history";
import type { Post, Profile, ReactionType } from "@/lib/types";

export function BackHeader({ title, sub }: { title: string; sub?: string }) {
  const router = useRouter();
  return (
    <div className="sticky top-[53px] z-20 flex h-[53px] items-center gap-6 bg-ab-bg/75 px-4 backdrop-blur-xl md:top-0">
      <button onClick={() => (window.history.length > 1 ? router.back() : router.push("/feed"))} aria-label="Back" className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.1]"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></button>
      <div className="min-w-0"><h1 className="truncate text-[20px] font-bold leading-6 text-ab-text">{title}</h1>{sub ? <p className="text-[13px] leading-4 text-ab-muted">{sub}</p> : null}</div>
    </div>
  );
}

function Replies({ parent, depth }: { parent: Post; depth: number }) {
  const [items, setItems] = useState<Post[] | null>(null);
  const [next, setNext] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async (after?: Record<string, string> | null) => {
    setBusy(true); setFailed(false);
    try { const r = await getReplies(parent.id, after?.after as string | undefined, after?.after_id as string | undefined); setItems((xs) => [...(after ? xs ?? [] : []), ...r.items]); setNext(r.next as Record<string, string> | null); }
    catch { setFailed(true); }       // QA-12: a failed load ends in an error row with Retry, never an endless spinner
    finally { setBusy(false); }
  }, [parent.id]);
  useEffect(() => { void load(null); }, [load]);
  useEffect(() => onPostCreated(async ({ id, parentId }) => {
    if (parentId !== parent.id) return;
    const t = await getThread(id).catch(() => null); if (t?.post) setItems((xs) => [...(xs ?? []).filter((p) => p.id !== id), t.post as Post]);
  }), [parent.id]);
  const retry = (
    <div role="alert" className="flex items-center justify-between gap-3 border-b border-ab-line px-4 py-3 text-[15px] text-ab-muted">
      <span>Couldn&apos;t load {items === null ? "replies" : "more replies"}. Check your connection.</span>
      <button disabled={busy} onClick={() => load(items === null ? null : next)} className="shrink-0 font-bold text-ab-ink underline underline-offset-2">{busy ? "Retrying…" : "Retry"}</button>
    </div>
  );
  if (items === null) return failed ? retry : <div className="flex justify-center py-6"><Spinner size={5} label="Loading replies" /></div>;
  return (
    <div className={depth > 0 ? "border-l-2 border-ab-line ml-9" : undefined}>
      {items.map((r) => <ReplyNode key={r.id} post={r} depth={depth} />)}
      {failed ? retry : next ? <button disabled={busy} onClick={() => load(next)} className="w-full px-4 py-3 text-left text-[15px] font-semibold text-ab-ink hover:bg-ab-text/[0.03]">{busy ? "Loading…" : "Show more replies"}</button> : null}
    </div>
  );
}

function ReplyNode({ post, depth }: { post: Post; depth: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <TransmissionCard post={post} compactCard />
      {post.counts.replies > 0 && depth < 4 ? (
        open ? <Replies parent={post} depth={depth + 1} /> : (
          <button onClick={() => setOpen(true)} className="w-full border-b border-ab-line px-4 py-2 pl-[68px] text-left text-[14px] font-semibold text-ab-ink hover:bg-ab-text/[0.03]">
            Show {post.counts.replies === 1 ? "1 reply" : `${post.counts.replies} replies`}
          </button>
        )
      ) : post.counts.replies > 0 ? <Link href={`/post/${post.id}`} className="block border-b border-ab-line px-4 py-2 pl-[68px] text-[14px] font-semibold text-ab-ink">Continue this thread →</Link> : null}
    </div>
  );
}

export function PostDetail({ id }: { id: string }) {
  const [post, setPost] = useState<Post | null>(null);
  const [ancestors, setAncestors] = useState<Post[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [who, setWho] = useState<{ type: ReactionType; list: Profile[] | null } | null>(null);
  useEffect(() => {
    let on = true;
    setState("loading");
    getThread(id).then((t) => { if (!on) return; if (!t.post) { setState("missing"); return; } setPost(t.post); setAncestors(t.ancestors); setState("ok"); try { recordHistory(t.post); } catch { /* local history is best-effort */ } })
      .catch(() => on && setState("error"));
    return () => { on = false; };
  }, [id]);
  useEffect(() => onPostPatched(({ id: pid, patch }) => { if (pid === id) setPost((p) => (p ? ({ ...p, ...patch } as Post) : p)); }), [id]);
  const openWho = async (type: ReactionType) => { setWho({ type, list: null }); setWho({ type, list: await getReactors(id, type).catch(() => []) }); };

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="Post" />
      {state === "loading" ? <CenterSpinner /> : null}
      {state === "missing" ? <EmptyState title="This post is unavailable" body="It may have been deleted, or its author limits who can see it." action="Back to feed" href="/feed" /> : null}
      {state === "error" ? <EmptyState tone="error" title="The signal dropped" body="We couldn't load this transmission. Check your connection and try again." action="Retry" onAction={() => location.reload()} /> : null}
      {state === "ok" && post ? (
        <>
          {ancestors.map((a) => <TransmissionCard key={a.id} post={a} showThreadLine />)}
          <TransmissionCard post={post} />
          <CosmicNotes postId={post.id} authorId={post.author?.id} />
          <div className="flex flex-wrap gap-x-5 gap-y-1 border-b border-ab-line px-4 py-3 text-[15px]">
            <time className="w-full text-ab-muted" dateTime={post.created_at}>{fullDate(post.created_at)}{post.edited_at ? ` · Edited ${fullDate(post.edited_at)}` : ""}</time>
            <span><b className="text-ab-text">{(post.counts.views ?? 0).toLocaleString()}</b> <span className="text-ab-muted">Views</span></span>
            {([["transmit", "Transmits"], ["resonate", "Resonance"], ["activate", "Activations"], ["codex", "Codex saves"]] as [ReactionType, string][]).map(([k, label]) => (
              k === "codex" ? <span key={k}><b className="text-ab-text">{(post.counts.codex ?? 0).toLocaleString()}</b> <span className="text-ab-muted">{label}</span></span>
              : <button key={k} onClick={() => openWho(k)} className="hover:underline"><b className="text-ab-text">{(post.counts[k as "transmit"] ?? 0).toLocaleString()}</b> <span className="text-ab-muted">{label}</span></button>
            ))}
            {post.counts.dissonance != null ? <span title="Only you can see this"><b className="text-ab-text">{post.counts.dissonance.toLocaleString()}</b> <span className="text-ab-muted">Dissonance (private)</span></span> : null}
          </div>
          {!post.deleted ? <Composer variant="reply" replyTo={post} /> : null}
          <Replies parent={post} depth={0} />
        </>
      ) : null}
      <Modal open={!!who} onClose={() => setWho(null)} title={who ? { resonate: "Resonated", activate: "Activated", transmit: "Transmitted", codex: "Saved", dissonance: "" }[who.type] : ""} width={480}>
        {who?.list === null ? <CenterSpinner /> : who?.list?.length === 0 ? <p className="px-4 pb-6 text-[15px] text-ab-muted">No one yet. Historical demo counts have no individual reactions behind them.</p> : (
          <ul className="pb-2">{who?.list?.map((p) => (
            <li key={p.id}><Link href={`/profile/${p.handle}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-ab-text/[0.03]"><span className="h-10 w-10 overflow-hidden rounded-full"><BeingAvatar being={p} /></span><span className="min-w-0"><span className="block truncate font-bold text-ab-text">{p.display_name}</span><span className="block truncate text-[13px] text-ab-muted">@{p.handle}</span></span></Link></li>
          ))}</ul>
        )}
      </Modal>
    </main>
  );
}
