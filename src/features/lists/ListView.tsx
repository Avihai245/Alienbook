"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PenLine, Trash2, X } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { CenterSpinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { BackHeader } from "@/features/thread/PostDetail";
import { search } from "@/lib/api";
import { pluralize } from "@/lib/format";
import { toAppError, type AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { deleteList, emitListsChanged, getList, getListFeed, setListMember, type ListDetail } from "@/features/social/api";
import { PagedPosts } from "@/features/social/PagedPosts";
import { ListDialog } from "./ListDialog";

export function ListView({ id }: { id: string }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [list, setList] = useState<ListDetail | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "edit" | "people" | "delete">(null);
  const load = useCallback(() => { setError(null); getList(id).then(setList).catch((e) => ((e as AppError).code === "22P02" ? setList(null) : setError((e as AppError).message))); }, [id]);
  useEffect(() => { if (user) load(); }, [user, load]);

  if (!user && !loading) return <main className="min-h-screen border-ab-line md:border-x"><BackHeader title="List" /><EmptyState title="Sign in to see your lists" action="Sign in" href={`/auth?next=/lists/${id}`} /></main>;
  if (error) return <main className="min-h-screen border-ab-line md:border-x"><BackHeader title="List" /><EmptyState tone="error" title="The signal dropped" body={error} action="Try again" onAction={load} /></main>;
  if (list === undefined) return <main className="min-h-screen border-ab-line md:border-x"><BackHeader title="List" /><CenterSpinner /></main>;
  if (list === null) return <main className="min-h-screen border-ab-line md:border-x"><BackHeader title="List" /><EmptyState title="List not found" body="It was deleted, or it belongs to someone else. Lists are private." action="Your lists" href="/lists" /></main>;

  const pill = "h-9 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]";
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title={list.name} sub={pluralize(list.members.length, "person", "people")} />
      <div className="border-b border-ab-line px-4 pb-4 pt-1">
        {list.description ? <p dir="auto" className="text-[15px] leading-5 text-ab-text">{list.description}</p> : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={() => setDialog("people")} className={pill}>{list.members.length ? "Manage people" : "Add people"}</button>
          <button onClick={() => setDialog("edit")} className={`${pill} flex items-center gap-1.5`}><PenLine className="h-4 w-4" aria-hidden />Edit</button>
          <button onClick={() => setDialog("delete")} aria-label="Delete list" className="flex h-9 w-9 items-center justify-center rounded-full border border-ab-line2 text-ab-danger hover:bg-ab-danger/10"><Trash2 className="h-4 w-4" aria-hidden /></button>
        </div>
      </div>
      <PagedPosts id={`list:${id}:${list.members.map((m) => m.id).join()}`} load={(c) => getListFeed(id, c)}
        empty={list.members.length ? { title: "No posts yet", body: "When people on this list post, it shows up here." } : { title: "This list is empty", body: "Add people to see their posts here.", action: "Add people", onAction: () => setDialog("people") }} />
      {dialog === "edit" ? <ListDialog initial={list} onClose={() => setDialog(null)} onSaved={(l) => setList({ ...list, ...l })} /> : null}
      {dialog === "people" ? <PeopleDialog list={list} onClose={() => setDialog(null)} onChange={(members) => { setList((l) => (l ? { ...l, members } : l)); emitListsChanged(); }} /> : null}
      <ConfirmDialog open={dialog === "delete"} onClose={() => setDialog(null)} title={`Delete “${list.name}”?`} body="The people on it aren't affected. This can't be undone." confirmLabel="Delete" danger
        onConfirm={async () => { try { await deleteList(id); emitListsChanged(); toast("List deleted"); router.push("/lists"); } catch (e) { toast.error("Couldn't delete", (e as AppError).message); } }} />
    </main>
  );
}

function PeopleDialog({ list, onClose, onChange }: { list: ListDetail; onClose: () => void; onChange: (m: Profile[]) => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Profile[]>([]);
  const term = q.trim().replace(/^@/, "");
  useEffect(() => {
    if (term.length < 2) { setFound([]); return; }
    let on = true;
    const t = setTimeout(() => { search(term, "suggest", 8).then((r) => on && setFound(r.beings)).catch(() => on && setFound([])); }, 200);
    return () => { on = false; clearTimeout(t); };
  }, [term]);
  const isIn = (p: Profile) => list.members.some((m) => m.id === p.id);
  const set = async (p: Profile, on: boolean) => {
    const before = list.members;
    onChange(on ? [p, ...before] : before.filter((m) => m.id !== p.id));
    try { await setListMember(list.id, p.id, on); } catch (e) { onChange(before); toast.error("Couldn't update the list", toAppError(e).message); }
  };
  const rows = term.length >= 2 ? found : list.members;
  return (
    <Modal open onClose={onClose} title="People on this list" width={480}>
      <div className="px-4 pb-2"><input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people to add" placeholder="Search people to add" className="h-11 w-full rounded-full border border-ab-line2 bg-transparent px-4 text-[15px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none" /></div>
      <ul className="min-h-40 pb-3">
        {rows.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-4 py-2">
            <Link href={`/profile/${p.handle}`} className="flex min-w-0 flex-1 items-center gap-3"><span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p} /></span><span className="min-w-0"><span className="block truncate text-[15px] font-bold text-ab-text">{p.display_name}</span><span className="block truncate text-[13px] text-ab-muted">@{p.handle}</span></span></Link>
            {isIn(p) ? <button onClick={() => set(p, false)} aria-label={`Remove @${p.handle}`} className="flex h-9 items-center gap-1 rounded-full border border-ab-line2 px-3 text-[14px] font-bold text-ab-text hover:text-ab-danger"><X className="h-4 w-4" aria-hidden />Remove</button>
              : <button onClick={() => set(p, true)} aria-label={`Add @${p.handle}`} className="h-9 rounded-full bg-ab-text px-4 text-[14px] font-bold text-ab-bg">Add</button>}
          </li>
        ))}
        {!rows.length ? <li className="px-4 py-6 text-[15px] text-ab-muted">{term.length >= 2 ? "No one found." : "Search for a name or @handle to add the first person."}</li> : null}
      </ul>
    </Modal>
  );
}
