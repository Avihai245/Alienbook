"use client";
import { Portal } from "./Portal";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { joinCommunity, leaveCommunity } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthProvider";
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import type { Role, Visibility } from "./types";

export type JoinState = "owner" | "mod" | "member" | "requested" | "none" | "banned";

export function joinStateOf(v: { role: Role | null; requested: boolean; banned?: boolean }): JoinState {
  if (v.role) return v.role;
  if (v.banned) return "banned";
  return v.requested ? "requested" : "none";
}

/**
 * Join / request / leave flow. Public communities are joined directly; restricted and private ones
 * send a join request (the database refuses direct joins). Leaving and cancelling ask first.
 */
export function useJoin(c: { id: string; name: string; visibility: Visibility }, initial: JoinState, onChange?: (s: JoinState) => void) {
  const { user } = useAuth();
  const router = useRouter();
  const [state, setState] = useState<JoinState>(initial);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<null | "request" | "leave" | "cancel">(null);
  const [message, setMessage] = useState("");
  const set = (s: JoinState) => { setState(s); onChange?.(s); };

  const requireAuth = () => { if (!user) { router.push("/auth?next=" + encodeURIComponent(location.pathname)); return false; } return true; };

  async function join(msg?: string) {
    setBusy(true);
    try {
      const r = await joinCommunity(c.id, msg);
      set(r.state === "member" ? "member" : "requested");
      toast(r.state === "member" ? `Joined ${c.name}` : "Request sent", r.state === "member" ? undefined : "The moderators will review it.");
    } catch (e) { toast.error("Couldn't join", (e as AppError).message); }
    finally { setBusy(false); }
  }
  async function leave(kind: "leave" | "cancel") {
    try { await leaveCommunity(c.id); set("none"); toast(kind === "leave" ? `Left ${c.name}` : "Request cancelled"); }
    catch (e) { toast.error("Couldn't update", (e as AppError).message); }
  }

  const act = () => {
    if (!requireAuth() || busy) return;
    if (state === "none") { if (c.visibility === "public") void join(); else setDialog("request"); }
    else if (state === "member" || state === "mod") setDialog("leave");
    else if (state === "requested") setDialog("cancel");
  };

  const dialogs = (
    <Portal>
      <Modal open={dialog === "request"} onClose={() => setDialog(null)} title="Request to join" width={480}
        footer={<div className="flex justify-end"><button disabled={busy} onClick={async () => { await join(message.trim() || undefined); setDialog(null); setMessage(""); }}
          className="h-10 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-50">{busy ? "Sending…" : "Send request"}</button></div>}>
        <div className="px-4 pb-4">
          <p className="text-[15px] leading-5 text-ab-muted">{c.visibility === "private" ? "This community is private. " : ""}The moderators of {c.name} approve new members. Add a short note if you like.</p>
          <label className="mt-4 block text-[13px] font-semibold text-ab-text" htmlFor="join-note">Note to the moderators (optional)</label>
          <textarea dir="auto" id="join-note" value={message} maxLength={500} rows={3} onChange={(e) => setMessage(e.target.value)} placeholder="Why would you like to join?"
            className="mt-1.5 w-full resize-none rounded-xl border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent" />
          <p className="mt-1 text-right text-[12px] text-ab-muted">{message.length}/500</p>
        </div>
      </Modal>
      <ConfirmDialog open={dialog === "leave"} onClose={() => setDialog(null)} title={`Leave ${c.name}?`} confirmLabel="Leave" danger
        body={c.visibility === "public" ? "You can join again any time." : "You will need a moderator's approval to come back."} onConfirm={() => leave("leave")} />
      <ConfirmDialog open={dialog === "cancel"} onClose={() => setDialog(null)} title="Cancel your request?" confirmLabel="Cancel request" danger onConfirm={() => leave("cancel")} />
    </Portal>
  );

  return { state, busy, act, dialogs };
}

export function joinLabel(state: JoinState, visibility: Visibility, long = false) {
  switch (state) {
    case "owner": return "Owner";
    case "mod": case "member": return "Joined";
    case "requested": return "Requested";
    case "banned": return "Banned";
    default: return visibility === "public" ? (long ? "Join community" : "Join") : (long ? "Request to join" : "Request");
  }
}
