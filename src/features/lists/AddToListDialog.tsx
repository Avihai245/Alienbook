"use client";
import { useEffect, useState } from "react";
import { Check, Plus } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { CenterSpinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { pluralize } from "@/lib/format";
import type { AppError } from "@/lib/errors";
import { emitListsChanged, myLists, setListMember, type ListSummary } from "@/features/social/api";
import { ListDialog } from "./ListDialog";

export function AddToListDialog({ member, onClose }: { member: { id: string; handle: string }; onClose: () => void }) {
  const [lists, setLists] = useState<ListSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  useEffect(() => { let on = true; myLists(member.id).then((l) => on && setLists(l)).catch((e) => on && setError((e as AppError).message)); return () => { on = false; }; }, [member.id]);
  const put = (l: ListSummary, on: boolean) => setLists((xs) => (xs ?? []).map((x) => (x.id === l.id ? { ...x, has_member: on, member_count: x.member_count + (on ? 1 : -1) } : x)));
  const toggle = async (l: ListSummary) => {
    put(l, !l.has_member);
    try { await setListMember(l.id, member.id, !l.has_member); emitListsChanged(); }
    catch (e) { put({ ...l }, l.has_member); setLists((xs) => (xs ?? []).map((x) => (x.id === l.id ? l : x))); toast.error("Couldn't update the list", (e as AppError).message); }
  };
  if (creating) return <ListDialog onClose={() => setCreating(false)} onSaved={async (l) => {
    const row: ListSummary = { ...l, member_count: 0, has_member: false };
    setLists((xs) => [row, ...(xs ?? [])]);
    try { await setListMember(l.id, member.id, true); setLists((xs) => (xs ?? []).map((x) => (x.id === l.id ? { ...x, has_member: true, member_count: 1 } : x))); emitListsChanged(); }
    catch (e) { toast.error("Couldn't add to the list", (e as AppError).message); }
  }} />;
  return (
    <Modal open onClose={onClose} title={`Add @${member.handle} to a list`} width={440}>
      <button onClick={() => setCreating(true)} className="flex w-full items-center gap-3 border-b border-ab-line px-4 py-3 text-left text-[15px] font-bold text-ab-ink hover:bg-ab-text/[0.04]"><Plus className="h-5 w-5" aria-hidden />New list</button>
      {error ? <p role="alert" className="px-4 py-6 text-[15px] text-ab-muted">{error}</p> : lists === null ? <CenterSpinner /> : lists.length === 0 ? <p className="px-4 py-6 text-[15px] text-ab-muted">You don&apos;t have any lists yet.</p> : (
        <div className="pb-3">{lists.map((l) => (
          <button key={l.id} role="checkbox" aria-checked={l.has_member} onClick={() => toggle(l)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-ab-text/[0.04]">
            <span className="min-w-0 flex-1"><span dir="auto" className="block truncate text-[15px] font-bold text-ab-text">{l.name}</span><span className="block text-[13px] text-ab-muted">{pluralize(l.member_count, "person", "people")}</span></span>
            <span aria-hidden className={`flex h-6 w-6 items-center justify-center rounded-md border ${l.has_member ? "border-ab-accent bg-ab-accent text-ab-onaccent" : "border-ab-line2"}`}>{l.has_member ? <Check className="h-4 w-4" strokeWidth={3} /> : null}</span>
          </button>
        ))}</div>
      )}
    </Modal>
  );
}
