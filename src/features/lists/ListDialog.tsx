"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import { emitListsChanged, saveList } from "@/features/social/api";

export type ListDraft = { id?: string; name: string; description: string | null; pinned: boolean };

/** Create or edit a list. */
export function ListDialog({ initial, onClose, onSaved }: { initial?: ListDraft; onClose: () => void; onSaved: (l: ListDraft & { id: string }) => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [pinned, setPinned] = useState(initial?.pinned ?? false);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const { id } = await saveList({ id: initial?.id, name, description, pinned });
      emitListsChanged(); toast(initial?.id ? "List updated" : "List created");
      onSaved({ id, name: name.trim(), description: description.trim() || null, pinned }); onClose();
    } catch (e) { toast.error("Couldn't save the list", (e as AppError).message); }
    finally { setBusy(false); }
  };
  const field = "mt-1 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none";
  return (
    <Modal open onClose={onClose} title={initial?.id ? "Edit list" : "New list"} width={480}>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-4 px-4 pb-5">
        <label className="block text-[13px] font-bold text-ab-text">Name<input dir="auto" autoFocus value={name} maxLength={50} onChange={(e) => setName(e.target.value)} className={`${field} h-11 font-normal`} /></label>
        <label className="block text-[13px] font-bold text-ab-text">Description (optional)<textarea dir="auto" value={description} maxLength={200} rows={2} onChange={(e) => setDescription(e.target.value)} className={`${field} resize-none py-2 font-normal`} /></label>
        <label className="flex min-h-11 items-center gap-3 text-[15px] text-ab-text"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="h-5 w-5 accent-[var(--ab-accent)]" />Show as a tab on Home</label>
        <p className="text-[13px] leading-5 text-ab-muted">Lists are private. Nobody else can see them, and people aren&apos;t told when you add them.</p>
        <div className="flex justify-end"><button type="submit" disabled={busy || !name.trim()} className="h-10 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-50">{busy ? "Saving…" : initial?.id ? "Save" : "Create"}</button></div>
      </form>
    </Modal>
  );
}
