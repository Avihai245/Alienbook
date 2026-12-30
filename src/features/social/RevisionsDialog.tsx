"use client";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { CenterSpinner } from "@/components/ui/Spinner";
import { fullDate } from "@/lib/format";
import type { AppError } from "@/lib/errors";
import { getRevisions } from "./api";

/** Every version of an edited post, newest first. */
export function RevisionsDialog({ id, current, editedAt, onClose }: { id: string; current: string; editedAt: string; onClose: () => void }) {
  const [rows, setRows] = useState<{ content: string; replaced_at: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { let on = true; getRevisions(id).then((r) => on && setRows(r)).catch((e) => on && setError((e as AppError).message)); return () => { on = false; }; }, [id]);
  const box = "border-t border-ab-line px-4 py-3";
  return (
    <Modal open onClose={onClose} title="Edit history" width={540}>
      <div className={box}><p className="text-[13px] font-semibold text-ab-muted">Current version · {fullDate(editedAt)}</p><p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-5 text-ab-text">{current}</p></div>
      {error ? <p role="alert" className={`${box} text-[15px] text-ab-muted`}>{error}</p> : rows === null ? <CenterSpinner /> : rows.length === 0 ? <p className={`${box} text-[15px] text-ab-muted`}>Earlier versions of this post aren&apos;t public.</p>
        : rows.map((r) => (
          <div key={r.replaced_at} className={box}><p className="text-[13px] font-semibold text-ab-muted">Until {fullDate(r.replaced_at)}</p><p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-5 text-ab-text">{r.content}</p></div>
        ))}
    </Modal>
  );
}
