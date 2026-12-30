"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { editTransmission } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthProvider";
import { span } from "@/features/membership/plans";
import { emitPostPatched } from "./events";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import type { Post } from "@/lib/types";

export function EditPostDialog({ post, onClose, onSaved }: { post: Post; onClose: () => void; onSaved: (content: string) => void }) {
  const [text, setText] = useState(post.content);
  const [busy, setBusy] = useState(false);
  const { profile } = useAuth();
  const m = profile?.membership;
  const remaining = (m?.post_chars ?? 2200) - text.length;
  const save = async () => {
    setBusy(true);
    try {
      await editTransmission(post.id, { content: text });
      onSaved(text); emitPostPatched({ id: post.id, patch: { content: text, edited_at: new Date().toISOString() } });
      toast("Post updated"); onClose();
    } catch (e) { toast.error("Couldn't save", (e as AppError).message); }
    finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Edit post" width={540} footer={
      <div className="flex items-center justify-end gap-3">
        <span className={remaining < 0 ? "text-[13px] font-bold text-ab-danger" : "text-[13px] text-ab-muted"}>{remaining}</span>
        <button disabled={busy || remaining < 0 || !text.trim() || text === post.content} onClick={save} className="h-9 rounded-full bg-ab-accent px-4 text-[15px] font-bold text-ab-onaccent disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
      </div>
    }>
      <div className="px-4 pb-4">
        <textarea dir="auto" autoFocus aria-label="Post text" value={text} onChange={(e) => setText(e.target.value)} rows={6}
          className="w-full resize-none bg-transparent py-2 text-[20px] leading-7 text-ab-text focus:outline-none" />
        <p className="text-[13px] text-ab-muted">Your post will be marked “Edited”, and anyone who can see it can read the earlier versions. You can edit for {span(m?.edit_hours ?? 24)} after posting.</p>
      </div>
    </Modal>
  );
}
