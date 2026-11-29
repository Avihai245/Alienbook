"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Image as ImageIcon, Pin, Search } from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { useAdmin } from "./AdminShell";
import { addNote, getContent, listContent, moderateContent } from "./api";
import {
  ActionList, Chips, Drawer, Empty, ErrorBlock, Field, KV, Loading, NoAccess, NotesPanel, Pill, ReasonDialog, Section, StateBadge, Who,
  btnDanger, btnGhost, btnPrimary, fmtDateTime, inputCls, nf, useAsync,
} from "./ui";
import type { ContentAction, ContentDetail, ContentFilter, ContentItem, ContentList } from "./types";

const FILTERS: { key: ContentFilter; label: string }[] = [
  { key: "all", label: "All" }, { key: "posts", label: "Posts" }, { key: "replies", label: "Replies" }, { key: "reported", label: "Reported" },
  { key: "hidden", label: "Hidden" }, { key: "removed", label: "Removed" }, { key: "deleted", label: "Deleted" }, { key: "pinned", label: "Pinned" },
  { key: "real", label: "Real" }, { key: "test", label: "Test" }, { key: "demo", label: "Demo" },
];

export function ContentView() {
  const { can } = useAdmin();
  const allowed = can("content");
  const router = useRouter(); const pathname = usePathname(); const sp = useSearchParams();
  const openId = sp.get("id");
  const [filter, setFilter] = useState<ContentFilter>((sp.get("filter") as ContentFilter) || "all");
  const [q, setQ] = useState(sp.get("q") ?? ""); const [author, setAuthor] = useState(sp.get("author") ?? ""); const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [applied, setApplied] = useState({ q: sp.get("q") ?? "", author: sp.get("author") ?? "", from: "", to: "" });
  const [data, setData] = useState<ContentList | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [more, setMore] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => { const t = setTimeout(() => setApplied({ q: q.trim(), author: author.trim(), from, to }), 350); return () => clearTimeout(t); }, [q, author, from, to]);
  const args = useCallback(() => ({
    filter, q: applied.q, author: applied.author,
    from: applied.from ? new Date(applied.from + "T00:00:00Z").toISOString() : null,
    to: applied.to ? new Date(new Date(applied.to + "T00:00:00Z").getTime() + 86400000).toISOString() : null,
  }), [filter, applied]);
  useEffect(() => {
    if (!allowed) return;
    let on = true; setError(null); setData(null);
    listContent(args()).then((r) => on && setData(r)).catch((e) => on && setError(e));
    return () => { on = false; };
  }, [args, allowed, nonce]);

  if (!allowed) return <NoAccess what="content review" />;
  const open = (id: string | null) => { const u = new URLSearchParams(sp.toString()); if (id) u.set("id", id); else u.delete("id"); router.replace(`${pathname}${u.toString() ? "?" + u : ""}`, { scroll: false }); };
  const loadMore = async () => {
    if (!data?.next) return; setMore(true);
    try { const r = await listContent({ ...args(), before: data.next.before, beforeId: data.next.before_id }); setData({ ...r, items: [...data.items, ...r.items] }); }
    catch (e) { setError(e); } finally { setMore(false); }
  };
  const patchItem = (id: string, patch: Partial<ContentItem>) => setData((d) => d ? { ...d, items: d.items.map((x) => x.id === id ? { ...x, ...patch } : x) } : d);

  return (
    <div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_200px]">
        <label className="relative block">
          <span className="sr-only">Search transmission text</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ab-muted" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search text" className={`${inputCls} pl-9`} />
        </label>
        <label className="block"><span className="sr-only">Author handle</span><input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="@author" className={inputCls} /></label>
      </div>
      <div className="mt-3 grid max-w-[420px] grid-cols-2 gap-3">
        <Field label="From (UTC)"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} /></Field>
        <Field label="To (UTC)"><input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} /></Field>
      </div>
      <div className="mt-3"><Chips label="Filter content" options={FILTERS} value={filter} onChange={setFilter} /></div>
      <p className="mt-2 text-[12px] text-ab-muted">Staff see hidden, removed and followers-only transmissions here. Direct messages are end-to-end encrypted and never shown.</p>

      <div className="mt-4">
        {error ? <ErrorBlock error={error} onRetry={() => setNonce((n) => n + 1)} /> : !data ? <Loading rows={6} /> : data.author_missing ? (
          <Empty title={`No being called @${applied.author.replace(/^@/, "")}`} />
        ) : data.items.length === 0 ? <Empty title="Nothing matches" body="No transmissions for these filters." /> : (
          <>
            <ul className="divide-y divide-ab-line overflow-hidden rounded-2xl border border-ab-line">
              {data.items.map((c) => <ContentRow key={c.id} c={c} onOpen={() => open(c.id)} />)}
            </ul>
            {data.next ? <div className="mt-4 flex justify-center"><button onClick={loadMore} disabled={more} className={btnGhost}>{more ? <Spinner size={5} /> : "Load more"}</button></div> : null}
          </>
        )}
      </div>
      {openId ? <ContentDrawer id={openId} onClose={() => open(null)} onChanged={(id, patch) => patchItem(id, patch)} /> : null}
    </div>
  );
}

function ContentRow({ c, onOpen }: { c: ContentItem; onOpen: () => void }) {
  return (
    <li className="relative px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
      <div className="flex flex-wrap items-center gap-2">
        <Who p={c.author} link={false} size={28} />
        <span className="text-[12px] text-ab-muted">{fmtDateTime(c.created_at)}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <Pill>{c.parent_id ? "Reply" : "Post"}</Pill>
        <StateBadge state={c.moderation_state} deleted={!!c.deleted_at} />
        {c.pinned ? <Pill tone="accent"><Pin className="h-3 w-3" />Pinned</Pill> : null}
        {c.visibility !== "public" ? <Pill>{c.visibility}</Pill> : null}
        {c.community ? <Pill>c/{c.community.slug}</Pill> : null}
        {c.open_reports ? <Pill tone="danger">{c.open_reports} open report{c.open_reports > 1 ? "s" : ""}</Pill> : null}
        {c.edit_count ? <Pill>edited ×{c.edit_count}</Pill> : null}
        {c.media_urls.length ? <Pill><ImageIcon className="h-3 w-3" />{c.media_urls.length}</Pill> : null}
      </div>
      <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap break-words text-[15px] leading-5 text-ab-text">{c.content || <span className="text-ab-muted">{c.deleted_at ? "(deleted — no content kept)" : "(no text)"}</span>}</p>
      <button onClick={onOpen} className="absolute inset-0" aria-label={`Review transmission by @${c.author?.handle ?? "deleted"}`} />
    </li>
  );
}

function ContentDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: (id: string, patch: Partial<ContentItem>) => void }) {
  const { can } = useAdmin();
  const { data, error, reload } = useAsync(() => getContent(id), [id]);
  const [act, setAct] = useState<ContentAction | null>(null);
  const [showMedia, setShowMedia] = useState(false);
  const run = async (a: ContentAction, reason: string) => {
    const r = await moderateContent(id, a, reason || null);
    toast(({ hide: "Hidden", remove: "Removed", restore: "Restored", pin: "Pinned", unpin: "Unpinned" } as const)[a], "The author was notified.");
    onChanged(id, { moderation_state: r.moderation_state as ContentItem["moderation_state"], pinned: r.pinned });
    await reload();
  };
  const c = data?.item;
  return (
    <Drawer open onClose={onClose} title="Transmission">
      {error ? <ErrorBlock error={error} onRetry={reload} /> : !data || !c ? <Loading rows={4} /> : (
        <DrawerBody d={data} showMedia={showMedia} setShowMedia={setShowMedia} canModerate={can("moderate")} onAct={setAct}
          onNote={async (b) => { await addNote("transmission", id, b); await reload(); }} canNote={can("notes")} />
      )}
      {act ? (
        <ReasonDialog open onClose={() => setAct(null)} title={`${act[0].toUpperCase()}${act.slice(1)} this transmission`} confirmLabel={act[0].toUpperCase() + act.slice(1)}
          danger={act === "remove"} reasonRequired={act === "hide" || act === "remove"}
          body={{ hide: "Hidden transmissions disappear for everyone except the author while under review.", remove: "Removed transmissions disappear for everyone except the author. The author can appeal.", restore: "Makes the transmission visible again.", pin: "Pins it to the top of the author's profile (replaces their current pin).", unpin: "Removes the profile pin." }[act]}
          onConfirm={(r) => run(act, r)} />
      ) : null}
    </Drawer>
  );
}

function DrawerBody({ d, showMedia, setShowMedia, canModerate, onAct, onNote, canNote }: {
  d: ContentDetail; showMedia: boolean; setShowMedia: (v: boolean) => void; canModerate: boolean; onAct: (a: ContentAction) => void; onNote: (b: string) => Promise<void>; canNote: boolean;
}) {
  const c = d.item;
  return (
    <div>
      <Who p={c.author} />
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Pill>{c.parent_id ? "Reply" : "Post"}</Pill><StateBadge state={c.moderation_state} deleted={!!c.deleted_at} />
        {c.pinned ? <Pill tone="accent">Pinned</Pill> : null}{c.visibility !== "public" ? <Pill>{c.visibility}</Pill> : null}
        {c.open_reports ? <Pill tone="danger">{c.open_reports} open report{c.open_reports > 1 ? "s" : ""}</Pill> : null}
      </div>
      {d.parent ? (
        <div className="mt-3 rounded-xl border border-ab-line px-3 py-2">
          <p className="text-[12px] text-ab-muted">Replying to @{d.parent.author?.handle ?? "deleted"}</p>
          <p className="line-clamp-3 whitespace-pre-wrap break-words text-[13px] text-ab-text">{d.parent.excerpt || "(no text)"}</p>
        </div>
      ) : null}
      <p className="mt-3 whitespace-pre-wrap break-words text-[16px] leading-6 text-ab-text">{c.content || <span className="text-ab-muted">{c.deleted_at ? "(deleted by the author — no content kept)" : "(no text)"}</span>}</p>
      {c.link_url ? <p className="mt-2 break-all text-[13px] text-ab-muted">Link: {c.link_url}</p> : null}
      {c.media_urls.length ? (
        <div className="mt-3">
          {!showMedia ? <button className={btnGhost} onClick={() => setShowMedia(true)}><ImageIcon className="h-4 w-4" />Show {c.media_urls.length} media item{c.media_urls.length > 1 ? "s" : ""}</button> : (
            <ul className="grid grid-cols-2 gap-2">
              {c.media_urls.map((u) => (
                <li key={u} className="overflow-hidden rounded-xl border border-ab-line">
                  {/\.(mp4|webm|mov)(\?|$)/i.test(u) ? <video src={u} controls preload="metadata" className="aspect-square w-full bg-black object-contain" />
                    :   <img src={u} alt="Attached media" loading="lazy" className="aspect-square w-full object-cover" />}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {canModerate ? (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-ab-line pt-4">
          {c.moderation_state !== "hidden" && c.moderation_state !== "removed" ? <button className={btnGhost} onClick={() => onAct("hide")}>Hide</button> : null}
          {c.moderation_state !== "removed" ? <button className={btnDanger} onClick={() => onAct("remove")}>Remove</button> : null}
          {c.moderation_state !== "visible" ? <button className={btnPrimary} onClick={() => onAct("restore")}>Restore</button> : null}
          {!c.parent_id && c.moderation_state === "visible" && !c.deleted_at ? <button className={btnGhost} onClick={() => onAct(c.pinned ? "unpin" : "pin")}>{c.pinned ? "Unpin" : "Pin to profile"}</button> : null}
          {c.moderation_state === "visible" && !c.deleted_at ? <Link href={`/post/${c.root_id ?? c.id}`} className={btnGhost}><ExternalLink className="h-4 w-4" />Open in app</Link> : null}
        </div>
      ) : null}

      <Section title="Details">
        <KV rows={[
          ["Created", fmtDateTime(c.created_at)], ["Inserted", fmtDateTime(c.inserted_at)],
          ["Edited", c.edited_at ? `${fmtDateTime(c.edited_at)} (×${c.edit_count})` : "never"], ["Deleted by author", c.deleted_at ? fmtDateTime(c.deleted_at) : "no"],
          ["Moderation", c.moderated_at ? `${c.moderation_state} by @${c.moderated_by ?? "system"} · ${fmtDateTime(c.moderated_at)}` : "never moderated"],
          ["Moderation reason", c.moderation_reason ?? "—"],
          ["Community", c.community ? `${c.community.name} (${c.community.status})` : "—"], ["Type / tag", `${c.post_type} · ${c.frequency_tag}`],
          ["Counters", `${nf(c.counts.resonate)} resonate · ${nf(c.counts.replies)} replies · ${nf(c.counts.transmit)} reposts · ${nf(c.counts.dissonance)} dissonance`],
          ["ID", <code key="id" className="break-all font-mono text-[12px]">{c.id}</code>],
        ]} />
        {c.author?.is_demo ? <p className="mt-2 text-[12px] text-ab-muted">Demo posts can carry historical counters without matching reaction rows; counters are shown as stored.</p> : null}
      </Section>

      <Section title={`Edit history (${d.revisions.length})`} sub="Previous versions, newest first.">
        {d.revisions.length === 0 ? <p className="text-[13px] text-ab-muted">Never edited.</p> : (
          <ol className="space-y-2">{d.revisions.map((r) => (
            <li key={r.id} className="rounded-xl border border-ab-line px-3 py-2">
              <p className="text-[12px] text-ab-muted">Replaced {fmtDateTime(r.created_at)}</p>
              <p className="whitespace-pre-wrap break-words text-[14px] text-ab-text">{r.content || "(no text)"}</p>
            </li>
          ))}</ol>
        )}
      </Section>

      <Section title={`Reports (${d.reports.length})`}>
        {d.reports.length === 0 ? <p className="text-[13px] text-ab-muted">No reports.</p> : (
          <ul className="divide-y divide-ab-line rounded-2xl border border-ab-line">{d.reports.map((r) => (
            <li key={r.id} className="px-3 py-2 text-[13px]">
              <div className="flex flex-wrap items-center gap-2"><Pill tone={r.status === "open" || r.status === "reviewing" ? "danger" : "muted"}>{r.status}</Pill><b className="text-ab-text">{r.reason}</b><span className="text-ab-muted">@{r.reporter?.handle ?? "deleted"} · {fmtDateTime(r.created_at)}</span>
                <Link href={`/admin/reports?id=${r.id}`} className="ml-auto font-semibold text-ab-ink hover:underline">Open</Link></div>
              {r.details ? <p className="mt-1 whitespace-pre-wrap break-words text-ab-text">{r.details}</p> : null}
            </li>
          ))}</ul>
        )}
      </Section>

      <Section title="Moderation history"><ActionList items={d.moderation} /></Section>
      <Section title="Staff notes"><NotesPanel notes={d.notes} onAdd={onNote} canAdd={canNote} /></Section>
    </div>
  );
}
