"use client";
import { useEffect, useRef, useState } from "react";
import { CircleCheck, X } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { fetchKeys, getFollowList, search, startConversation } from "./api";
import { isUsableKey } from "./crypto";

/** Design M:2749-2770. Only one-to-one chats exist; demo profiles can't be messaged. */
export function NewChatDialog({ myId, myHandle, onClose, onStarted }: { myId: string; myHandle: string | null; onClose: () => void; onStarted: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<Profile[] | null>(null);
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => { document.removeEventListener("keydown", k); prev?.focus?.(); };
  }, [onClose]);

  useEffect(() => {
    let alive = true;
    const term = q.trim();
    const t = setTimeout(async () => {
      try {
        const list = term
          ? (await search(term, "beings", 20)).beings
          : myHandle ? (await getFollowList(myHandle, "following")).items : [];
        const real = list.filter((p) => p.id !== myId && !p.is_demo && p.account_status === "active");
        const k = await fetchKeys(real.map((p) => p.id)).catch(() => ({}));
        if (!alive) return;
        setPeople(real); setKeys(k); setErr(null);
      } catch (e) { if (alive) { setErr((e as AppError).message); setPeople([]); } }
    }, term ? 220 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [q, myId, myHandle]);

  const create = async () => {
    if (!sel) return;
    setBusy(true);
    try { const id = await startConversation(sel.id); onStarted(id); }
    catch (e) { toast.error("Couldn't start the chat", (e as AppError).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div ref={ref} role="dialog" aria-modal="true" aria-label="New chat" className="relative flex max-h-[80vh] w-full max-w-[480px] flex-col overflow-hidden rounded-2xl border border-ab-line bg-ab-bg">
        <div className="flex items-center justify-between border-b border-ab-line px-4 py-3">
          <p className="text-[18px] font-extrabold text-ab-text">New chat</p>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><X className="h-5 w-5" strokeWidth={2} /></button>
        </div>
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search beings" aria-label="Search beings"
          className="m-3 h-11 rounded-full border border-ab-line2 bg-transparent px-4 text-[15px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none" />
        <div className="min-h-[120px] flex-1 overflow-y-auto">
          {people === null ? <div className="flex justify-center py-8"><Spinner size={5} /></div> : null}
          {people && !q.trim() && people.length ? <p className="px-4 pb-1 text-[13px] font-semibold uppercase tracking-wider text-ab-muted">Beings you follow</p> : null}
          {people?.map((p) => {
            const on = sel?.id === p.id;
            const ready = isUsableKey(keys[p.id]);
            return (
              <button key={p.id} type="button" onClick={() => setSel(on ? null : p)} aria-pressed={on}
                className={`flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-ab-text/[0.05] ${on ? "bg-ab-accent/10" : ""}`}>
                <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold text-ab-text">{p.display_name}</span>
                  <span className="block truncate text-[13px] text-ab-muted">@{p.handle}{ready ? "" : " · hasn't set up encryption yet"}</span>
                </span>
                {on ? <CircleCheck className="h-5 w-5 shrink-0 text-ab-ink" strokeWidth={2} /> : null}
              </button>
            );
          })}
          {people && people.length === 0 ? (
            <p className="px-4 py-4 text-[15px] text-ab-muted">
              {err ?? (q.trim() ? "No beings found." : "Search for a being to start an encrypted chat.")} Guide profiles can&apos;t receive messages.
            </p>
          ) : null}
        </div>
        <div className="border-t border-ab-line p-3">
          <button type="button" onClick={create} disabled={!sel || busy} className="h-11 w-full rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent disabled:opacity-40">{busy ? "Starting…" : "Start chat"}</button>
        </div>
      </div>
    </div>
  );
}
