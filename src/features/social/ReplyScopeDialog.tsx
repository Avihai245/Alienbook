"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import type { ReplyScope } from "@/lib/types";
import { setReplyScope } from "./api";
import { REPLY_SCOPES } from "./replyScope";

export function ReplyScopeDialog({ id, value, onClose, onSaved }: { id: string; value: ReplyScope; onClose: () => void; onSaved: (s: ReplyScope) => void }) {
  const [busy, setBusy] = useState(false);
  const pick = async (s: ReplyScope) => {
    setBusy(true);
    try { await setReplyScope(id, s); onSaved(s); toast("Reply setting updated"); onClose(); }
    catch (e) { toast.error("Couldn't update", (e as AppError).message); }
    finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Who can reply?" width={420}>
      <div role="radiogroup" aria-label="Who can reply?" className="pb-3">
        {REPLY_SCOPES.map((s) => (
          <button key={s.key} role="radio" aria-checked={value === s.key} disabled={busy} onClick={() => pick(s.key)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]">
            <s.icon className="h-5 w-5 shrink-0 text-ab-ink" strokeWidth={2} aria-hidden /><span className="flex-1">{s.label}</span>{value === s.key ? <Check className="h-5 w-5 text-ab-ink" aria-hidden /> : null}
          </button>
        ))}
        <p className="px-4 pt-1 text-[13px] leading-5 text-ab-muted">People you mention can always reply unless you choose “No one”. Your account&apos;s own reply setting also applies.</p>
      </div>
    </Modal>
  );
}
