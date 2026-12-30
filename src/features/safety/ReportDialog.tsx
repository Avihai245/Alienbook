"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { reportContent, type ReportReason } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";

export const REPORT_REASONS: { key: ReportReason; label: string; sub: string }[] = [
  { key: "spam", label: "Spam", sub: "Repetitive, misleading or unwanted promotion" },
  { key: "harassment", label: "Harassment or bullying", sub: "Targeting, insulting or threatening someone" },
  { key: "hate", label: "Hate", sub: "Attacks on protected characteristics" },
  { key: "violence", label: "Violence or threats", sub: "Threats, incitement or glorifying violence" },
  { key: "self_harm", label: "Self-harm or suicide", sub: "Content that encourages self-harm" },
  { key: "child_safety", label: "Child safety", sub: "Sexualises, exploits or endangers someone under 18. Reviewed first" },
  { key: "sexual", label: "Sexual content", sub: "Nudity or sexual content" },
  { key: "misinformation", label: "Harmful misinformation", sub: "False claims that could cause real-world harm" },
  { key: "impersonation", label: "Impersonation", sub: "Pretending to be someone else" },
  { key: "privacy", label: "Private information", sub: "Sharing someone's personal details without consent" },
  { key: "scam", label: "Scam or fraud", sub: "Phishing, fake giveaways, financial scams" },
  { key: "copyright", label: "Copyright", sub: "Uses your work without permission" },
  { key: "other", label: "Something else", sub: "Tell us what's wrong" },
];

export function ReportDialog({ open, onClose, targetType, targetId, onReported }: {
  open: boolean; onClose: () => void; targetType: "transmission" | "comment" | "profile" | "message" | "community" | "channel" | "broadcast"; targetId: string; onReported?: () => void;
}) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      const r = await reportContent(targetType, targetId, reason, details);
      toast(r.duplicate ? "You already reported this" : "Thanks, we will review this", "It is hidden for you now.");
      onReported?.(); onClose(); setReason(null); setDetails("");
    } catch (e) { toast.error("Couldn't send report", (e as AppError).message); }
    finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Report" footer={
      <button disabled={!reason || busy} onClick={submit} className="h-11 w-full rounded-full bg-ab-text text-[15px] font-bold text-ab-bg disabled:opacity-50">{busy ? "Sending…" : "Submit report"}</button>
    }>
      <div className="px-4 pb-4">
        <p className="text-[23px] font-extrabold leading-7 text-ab-text">What&apos;s happening?</p>
        <p className="mt-1 text-[15px] text-ab-muted">Reports are confidential. If you&apos;re in danger, contact local emergency services.</p>
        <fieldset className="mt-4">
          <legend className="sr-only">Reason</legend>
          {REPORT_REASONS.map((r) => (
            <label key={r.key} className="flex cursor-pointer items-start gap-3 border-b border-ab-line py-3">
              <input type="radio" name="reason" value={r.key} checked={reason === r.key} onChange={() => setReason(r.key)} className="mt-1 h-4 w-4 accent-[var(--ab-accent)]" />
              <span><span className="block text-[15px] font-bold text-ab-text">{r.label}</span><span className="block text-[13px] text-ab-muted">{r.sub}</span></span>
            </label>
          ))}
        </fieldset>
        <label className="mt-4 block text-[13px] font-semibold text-ab-muted" htmlFor="report-details">Anything else we should know? (optional)</label>
        <textarea dir="auto" id="report-details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={2000} rows={3}
          className="mt-1 w-full rounded-md border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text focus:border-ab-accent focus:outline-none" />
      </div>
    </Modal>
  );
}
