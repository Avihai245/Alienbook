"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download, Trash2, AlertTriangle } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import type { AppError } from "@/lib/errors";
import { deleteAccountCompletely, downloadMyData } from "./deleteAccount";
import { Help, SectionTitle, SettingsPage, dangerBtn, input, outlineBtn, primaryBtn } from "./ui";

/** /settings/data — export (export_my_data → JSON file) and permanent account deletion. */
export function DataSettings() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [exporting, setExporting] = useState(false);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isLastAdmin = !!profile?.roles?.includes("super_admin");

  const doExport = async () => {
    if (!profile) return;
    setExporting(true);
    try { const size = await downloadMyData(profile.handle); toast("Your data is downloading", `${Math.max(1, Math.round(size / 1024)).toLocaleString()} KB JSON file`); }
    catch (e) { toast.error("Couldn't export your data", (e as AppError).message ?? String(e)); }
    finally { setExporting(false); }
  };

  const matches = !!profile && typed.trim().replace(/^@/, "").toLowerCase() === profile.handle.toLowerCase();
  const doDelete = async () => {
    if (!user || !profile || !matches) return;
    setError(null); setStep("Starting…");
    try {
      await deleteAccountCompletely(user.id, typed.trim().replace(/^@/, ""), setStep);
      setStep("Signing out…");
      // The auth user no longer exists; drop the local session without a server round trip.
      await supabase().auth.signOut({ scope: "local" }).catch(() => undefined);
      try { sessionStorage.clear(); } catch { /* ignore */ }
      toast("Your account has been deleted", "Thank you for being part of Alienbook.");
      router.replace("/");
    } catch (e) {
      setStep(null);
      setError((e as AppError).message ?? String(e));
    }
  };

  return (
    <SettingsPage title="Your data" sub="Settings">
      <SectionTitle first>Download your data</SectionTitle>
      <Help>Get a copy of everything Alienbook stores about your account as a JSON file: your account details, profile, settings, transmissions and replies, reactions, follows, blocks and mutes, communities, reports you filed and your direct messages (as encrypted data — only your devices can decrypt them).</Help>
      <div className="px-4 pb-2"><button onClick={doExport} disabled={exporting} className={primaryBtn}><Download className="mr-2 h-4 w-4" />{exporting ? "Preparing…" : "Download my data"}</button></div>

      <SectionTitle>Delete your account</SectionTitle>
      <div className="mx-4 rounded-2xl border border-ab-danger/40 p-4">
        <p className="flex items-center gap-2 text-[17px] font-extrabold text-ab-text"><AlertTriangle className="h-5 w-5 text-ab-danger" />This is permanent</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[14px] leading-5 text-ab-text2">
          <li>Your profile, @handle, followers and following, reactions, bookmarks, settings and notifications are deleted immediately.</li>
          <li>Your transmissions and replies are deleted. Where other beings replied under one of yours, it stays as an empty “deleted” placeholder so their replies keep their place — your words and media are removed.</li>
          <li>Your photos, videos, avatar, banner and chat attachments are removed from storage.</li>
          <li>Direct messages you sent are deleted for everyone in the conversation.</li>
          <li>Communities you own pass to their longest-standing moderator or member.</li>
          <li>Your @handle becomes available to others. This can&apos;t be undone and we can&apos;t restore your account.</li>
        </ul>
        <p className="mt-3 text-[14px] text-ab-muted">Want a copy first? Download your data above before you continue.</p>
        {!open ? (
          <button onClick={() => setOpen(true)} className={`${dangerBtn} mt-4`}><Trash2 className="mr-2 h-4 w-4" />Delete my account</button>
        ) : (
          <div className="mt-4">
            {isLastAdmin ? <p className="mb-2 text-[14px] font-semibold text-ab-danger">You hold the super admin role. If you are the only super admin, deletion will be refused until another super admin is appointed.</p> : null}
            <label htmlFor="confirm-handle" className="block text-[15px] font-bold text-ab-text">Type your handle <span className="font-mono">@{profile?.handle}</span> to confirm</label>
            <input id="confirm-handle" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={profile?.handle} disabled={!!step} className={`${input} mt-2 font-mono`} />
            {error ? <p role="alert" className="mt-2 text-[14px] text-ab-danger">{error}</p> : null}
            {step ? <p role="status" className="mt-2 flex items-center gap-2 text-[14px] text-ab-muted"><Spinner size={5} label="Deleting" />{step}</p> : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={doDelete} disabled={!matches || !!step} className={dangerBtn}>{step ? "Deleting…" : "Permanently delete account"}</button>
              <button onClick={() => { setOpen(false); setTyped(""); setError(null); }} disabled={!!step} className={outlineBtn}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </SettingsPage>
  );
}
