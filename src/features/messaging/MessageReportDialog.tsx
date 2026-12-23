"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import { REPORT_REASONS } from "@/features/safety/ReportDialog";
import type { ReportReason } from "@/lib/api";
import { reportContent } from "./api";

const MAX = 2000;
const HEADER = "[Decrypted message text, included voluntarily by the reporter. Alienbook can't verify it: the message is end-to-end encrypted.]";

/**
 * Report a message (target_type "message", or a being when `profileId` is given). The server only has
 * ciphertext, so the reporter may choose to include the decrypted text they see.
 */
export function MessageReportDialog({ open, onClose, messageId, profileId, decryptedText, title = "Report message", onReported }: {
  open: boolean; onClose: () => void; messageId?: string; profileId?: string; decryptedText: string; title?: string; onReported?: () => void;
}) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [include, setInclude] = useState(false);
  const [busy, setBusy] = useState(false);
  const quoted = decryptedText.trim();

  const submit = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      const extra = details.trim();
      let body = extra;
      if (include && quoted) {
        const room = MAX - HEADER.length - (extra ? extra.length + 2 : 0) - 4;
        body = `${HEADER}\n"${quoted.slice(0, Math.max(0, room))}"${extra ? "\n\n" + extra : ""}`;
      }
      const r = messageId ? await reportContent("message", messageId, reason, body.slice(0, MAX))
        : await reportContent("profile", profileId!, reason, body.slice(0, MAX));
      toast(r.duplicate ? "You already reported this" : "Thanks, we will review this");
      onReported?.(); onClose(); setReason(null); setDetails(""); setInclude(false);
    } catch (e) { toast.error("Couldn't send report", (e as AppError).message); }
    finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={title} footer={
      <button type="button" disabled={!reason || busy} onClick={submit} className="h-11 w-full rounded-full bg-ab-text text-[15px] font-bold text-ab-bg disabled:opacity-50">{busy ? "Sending…" : "Submit report"}</button>
    }>
      <div className="px-4 pb-4">
        <p className="text-[23px] font-extrabold leading-7 text-ab-text">What&apos;s happening?</p>
        <p className="mt-1 text-[15px] text-ab-muted">Reports are confidential. If you&apos;re in danger, contact local emergency services.</p>
        {quoted ? (
          <div className="mt-4 rounded-xl border border-ab-line bg-ab-surf p-3">
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" checked={include} onChange={(e) => setInclude(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--ab-accent)]" />
              <span>
                <span className="block text-[15px] font-bold text-ab-text">Include the message text</span>
                <span className="block text-[13px] text-ab-muted">Messages are end-to-end encrypted, so moderators can only see what you choose to share. This sends the text below with your report.</span>
              </span>
            </label>
            <p className="mt-2 line-clamp-4 whitespace-pre-wrap break-words border-l-2 border-ab-line2 pl-3 text-[14px] text-ab-text2">{quoted}</p>
          </div>
        ) : null}
        <fieldset className="mt-4">
          <legend className="sr-only">Reason</legend>
          {REPORT_REASONS.map((r) => (
            <label key={r.key} className="flex cursor-pointer items-start gap-3 border-b border-ab-line py-3">
              <input type="radio" name="message-report-reason" value={r.key} checked={reason === r.key} onChange={() => setReason(r.key)} className="mt-1 h-4 w-4 accent-[var(--ab-accent)]" />
              <span><span className="block text-[15px] font-bold text-ab-text">{r.label}</span><span className="block text-[13px] text-ab-muted">{r.sub}</span></span>
            </label>
          ))}
        </fieldset>
        <label className="mt-4 block text-[13px] font-semibold text-ab-muted" htmlFor="message-report-details">Anything else we should know? (optional)</label>
        <textarea dir="auto" id="message-report-details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} rows={3}
          className="mt-1 w-full rounded-md border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text focus:border-ab-accent focus:outline-none" />
      </div>
    </Modal>
  );
}
