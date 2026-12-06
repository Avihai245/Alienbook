"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { search, startConversation } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";

/** Pick a being, open (or reuse) the encrypted DM and hand the link to the chat composer. */
export function ShareToFriendDialog({ url, onClose }: { url: string; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Profile[]>([]);
  useEffect(() => {
    if (q.trim().length < 1) { setRes([]); return; }
    const t = setTimeout(() => search(q, "beings", 8).then((r) => setRes(r.beings.filter((b) => !b.is_demo))).catch(() => setRes([])), 220);
    return () => clearTimeout(t);
  }, [q]);
  const pick = async (b: Profile) => {
    try { const id = await startConversation(b.id); onClose(); router.push(`/messages/${id}?draft=${encodeURIComponent(url)}`); }
    catch (e) { toast.error("Couldn't open chat", (e as AppError).message); }
  };
  return (
    <Modal open onClose={onClose} title="Send to a friend" width={480}>
      <div className="px-4 pb-4">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search beings" aria-label="Search beings"
          className="h-11 w-full rounded-full border border-ab-line2 bg-transparent px-4 text-[15px] text-ab-text focus:border-ab-accent focus:outline-none" />
        <ul className="mt-2">
          {res.map((b) => (
            <li key={b.id}><button onClick={() => pick(b)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-ab-text/[0.04]">
              <span className="h-10 w-10 overflow-hidden rounded-full"><BeingAvatar being={b} /></span>
              <span className="min-w-0"><span className="block truncate text-[15px] font-bold text-ab-text">{b.display_name}</span><span className="block truncate text-[13px] text-ab-muted">@{b.handle}</span></span>
            </button></li>
          ))}
          {q && res.length === 0 ? <li className="px-2 py-4 text-[15px] text-ab-muted">No beings found. Guide profiles can’t receive messages.</li> : null}
        </ul>
      </div>
    </Modal>
  );
}
