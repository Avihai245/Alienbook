"use client";
// Screens that stand between a being and Chat until this device has its encryption key:
// saving the recovery code (first setup), restoring on a new device, and resetting a lost key.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Copy, Download, KeyRound, ShieldAlert, ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import type { BackupMethod } from "./backup";
import { RestoreError, useDeviceKey, type PendingCode } from "./useDeviceKey";
import { ListSkeleton } from "./ConversationList";

const PRIMARY = "h-11 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent disabled:opacity-50";
const SECONDARY = "h-11 rounded-full border border-ab-line2 px-6 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-50";
const DANGER = "h-11 rounded-full bg-ab-danger px-6 text-[15px] font-bold text-white hover:opacity-90 disabled:opacity-50";
const LINK = "min-h-6 text-left text-[14px] font-semibold text-ab-ink underline underline-offset-2";
const INPUT = "mt-1 h-12 w-full rounded-xl border border-ab-line2 bg-ab-bg px-3 text-[16px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none focus:ring-1 focus:ring-ab-accent";

function Shell({ onBack, icon, title, children }: { onBack?: () => void; icon?: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-[480px] flex-col justify-center px-6 py-8">
        {onBack ? <button type="button" onClick={onBack} aria-label="Back to chats" className="-ml-2 mb-4 flex h-9 w-9 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08] md:hidden"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></button> : null}
        {icon ?? <KeyRound className="h-12 w-12 text-ab-ink" strokeWidth={1.25} />}
        <h2 className="mt-4 text-[26px] font-extrabold leading-8 text-ab-text">{title}</h2>
        {children}
      </div>
    </div>
  );
}

/**
 * Shows a new recovery code once and stores the backup only after the being confirmed it is saved
 * (ticked the box and typed the last group back). Used for first setup and for "new recovery code".
 */
export function RecoveryCodeStep({ confirmLabel = "Finish setup", onDone, onCancel, cancelLabel }: {
  confirmLabel?: string; onDone: () => void; onCancel?: () => void; cancelLabel?: string;
}) {
  const { beginRecoveryCode } = useDeviceKey();
  const { profile } = useAuth();
  const [pending, setPending] = useState<PendingCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const begin = useRef(beginRecoveryCode);
  begin.current = beginRecoveryCode;
  const ids = { saved: useId(), typed: useId(), err: useId() };

  useEffect(() => {
    let alive = true;
    setPending(null); setError(null);
    begin.current().then((p) => { if (alive) setPending(p); }).catch((e: unknown) => { if (alive) setError((e as Error)?.message || "Couldn't make a recovery code."); });
    return () => { alive = false; };
  }, [attempt]);

  if (error && !pending) {
    return <div className="mt-4"><p role="alert" className="text-[14px] text-ab-danger">{error}</p><button type="button" onClick={() => setAttempt((n) => n + 1)} className={`mt-3 ${SECONDARY}`}>Try again</button></div>;
  }
  if (!pending) return <p className="mt-6 text-[14px] text-ab-muted" role="status">Making your recovery code…</p>;

  const code = pending.code;
  const lastGroup = code.slice(-4);
  const typedOk = typed.trim().toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1") === lastGroup;
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); toast("Recovery code copied", "Paste it into your password manager, then clear your clipboard."); }
    catch { toast.error("Couldn't copy", "Select the code and copy it by hand, or download it."); }
  };
  const download = () => {
    const text = [
      "Alienbook recovery code", profile?.handle ? `Account: @${profile.handle}` : null, `Created: ${new Date().toISOString().slice(0, 10)}`, "", code, "",
      "This code unlocks your end-to-end encrypted messages on a new device.",
      "Keep it somewhere safe and private (a password manager, or printed and stored away).",
      "Alienbook never sees this code and cannot recover it for you.", "",
    ].filter((l) => l !== null).join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url; a.download = "alienbook-recovery-code.txt";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const finish = async () => {
    setBusy(true); setError(null);
    try { await pending.commit(); onDone(); }
    catch (e) { setError((e as Error)?.message || "Couldn't save your backup. Please try again."); }
    finally { setBusy(false); }
  };

  return (
    <div className="mt-4">
      <p className="text-[13px] font-semibold uppercase tracking-wider text-ab-muted">Your recovery code</p>
      <p data-testid="recovery-code" translate="no" className="mt-2 select-all break-words rounded-xl border border-ab-line bg-ab-surf p-4 font-mono text-[18px] font-bold leading-8 tracking-wider text-ab-ink">{code}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={copy} className="flex h-10 items-center gap-2 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Copy className="h-4 w-4" strokeWidth={2} />Copy</button>
        <button type="button" onClick={download} className="flex h-10 items-center gap-2 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Download className="h-4 w-4" strokeWidth={2} />Download</button>
      </div>
      <p className="mt-3 text-[13px] leading-5 text-ab-muted">It is shown only once. Alienbook never receives it and can&apos;t show it again or reset it for you.</p>

      <label htmlFor={ids.saved} className="mt-5 flex min-h-6 cursor-pointer items-start gap-3 text-[15px] text-ab-text">
        <input id={ids.saved} type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-ab-accent" />
        <span>I saved my recovery code somewhere safe.</span>
      </label>
      <label htmlFor={ids.typed} className="mt-4 block text-[14px] font-semibold text-ab-text">To confirm, type the last 4 characters of the code</label>
      <input id={ids.typed} value={typed} onChange={(e) => setTyped(e.target.value.slice(0, 8))} autoComplete="off" autoCapitalize="characters" spellCheck={false} inputMode="text"
        aria-describedby={error ? ids.err : undefined} className={`${INPUT} max-w-[160px] font-mono uppercase tracking-widest`} />
      {error ? <p id={ids.err} role="alert" className="mt-2 text-[14px] text-ab-danger">{error}</p> : null}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy || !saved || !typedOk} onClick={finish} className={PRIMARY}>{busy ? "Saving…" : confirmLabel}</button>
        {onCancel ? <button type="button" disabled={busy} onClick={onCancel} className={LINK}>{cancelLabel ?? "Cancel"}</button> : null}
      </div>
    </div>
  );
}

/** First setup on a being's first device: Chat opens after the recovery code is saved (or explicitly skipped). */
export function BackupGate({ onBack }: { onBack: () => void }) {
  const { skipBackup } = useDeviceKey();
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [busy, setBusy] = useState(false);
  if (confirmSkip) {
    return (
      <Shell onBack={onBack} icon={<ShieldAlert className="h-12 w-12 text-ab-ink" strokeWidth={1.25} />} title="Continue without a backup?">
        <ul className="mt-3 space-y-2 text-[14px] leading-5 text-ab-text2">
          <li>• Your messages will be readable <b>only in this browser on this device</b>.</li>
          <li>• On another phone or computer you would have to reset your key, and your earlier messages could not be read there.</li>
          <li>• If this browser&apos;s data is cleared, your message history is lost for good.</li>
        </ul>
        <p className="mt-3 text-[14px] text-ab-muted">You can create a recovery code later from Chat → Encryption and devices.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={() => setConfirmSkip(false)} className={PRIMARY}>Back to my recovery code</button>
          <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { await skipBackup(); } finally { setBusy(false); } }} className={SECONDARY}>Continue without a backup</button>
        </div>
      </Shell>
    );
  }
  return (
    <Shell onBack={onBack} icon={<ShieldCheck className="h-12 w-12 text-ab-ink" strokeWidth={1.25} />} title="Save your recovery code">
      <p className="mt-2 text-[15px] leading-5 text-ab-muted">
        Your messages are end-to-end encrypted with a key that only your devices hold. This code is how you unlock them on another phone or computer, or after this browser&apos;s data is cleared.
      </p>
      <RecoveryCodeStep onDone={() => toast("Recovery code saved", "Use it to restore your messages on any new device.")} onCancel={() => setConfirmSkip(true)} cancelLabel="Skip for now" />
    </Shell>
  );
}

function ResetStep({ onCancel, onBack }: { onCancel: () => void; onBack: () => void }) {
  const { replaceKey } = useDeviceKey();
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const reset = async () => {
    setBusy(true); setError(null);
    try { await replaceKey(); toast("Encryption key reset", "Save the new recovery code to finish."); }
    catch (e) { setError((e as Error)?.message || "Couldn't reset your key. Please try again."); setBusy(false); }
  };
  return (
    <Shell onBack={onBack} icon={<ShieldAlert className="h-12 w-12 text-ab-danger" strokeWidth={1.25} />} title="Reset your encryption key?">
      <p className="mt-2 text-[15px] leading-5 text-ab-muted">Only do this if you can&apos;t find your recovery code or passphrase and no longer have a device where Chat still works.</p>
      <ul className="mt-4 space-y-2 text-[14px] leading-5 text-ab-text2">
        <li>• A new key is created on this device. <b>Messages sent or received before now can&apos;t be read here</b>, and the old backup is deleted.</li>
        <li>• Your other devices stop reading new messages until you restore the new key there.</li>
        <li>• Everyone you chat with is told that your safety number changed.</li>
        <li>• Alienbook can&apos;t undo this and can&apos;t recover the old messages.</li>
      </ul>
      <p className="mt-3 text-[14px] text-ab-muted">Still signed in to Chat on another device? Open Chat there, choose Encryption and devices → New recovery code, and restore here instead. Nothing is lost that way.</p>
      <label htmlFor={id} className="mt-5 flex min-h-6 cursor-pointer items-start gap-3 text-[15px] text-ab-text">
        <input id={id} type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-ab-accent" />
        <span>I understand that my earlier messages will be unreadable on this device.</span>
      </label>
      {error ? <p role="alert" className="mt-3 text-[14px] text-ab-danger">{error}</p> : null}
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" disabled={busy || !understood} onClick={reset} className={DANGER}>{busy ? "Resetting…" : "Reset encryption key"}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={SECONDARY}>Cancel</button>
      </div>
    </Shell>
  );
}

function RestoreStep({ methods, onLost, onBack }: { methods: BackupMethod[]; onLost: () => void; onBack: () => void }) {
  const { restore } = useDeviceKey();
  const [method, setMethod] = useState<BackupMethod>(methods.includes("code") ? "code" : methods[0]);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = { input: useId(), err: useId() };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim() || busy) return;
    setBusy(true); setError(null);
    try { await restore(method, value); toast("Messages restored", "This device can now read and send your encrypted messages."); }
    catch (err) { setError(err instanceof RestoreError ? err.message : "Something went wrong. Please try again."); setBusy(false); }
  };
  return (
    <Shell onBack={onBack} title="Restore your encrypted messages">
      <p className="mt-2 text-[15px] leading-5 text-ab-muted">
        Your messages are locked with a key that Alienbook never sees. Enter your {methods.length > 1 ? "recovery code or passphrase" : method === "code" ? "recovery code" : "passphrase"} to unlock them on this device. Your history comes back and nothing changes for the beings you chat with.
      </p>
      {methods.length > 1 ? (
        <div className="mt-4 flex gap-1.5" role="tablist" aria-label="Unlock with">
          {methods.map((m) => (
            <button key={m} type="button" role="tab" aria-selected={method === m} onClick={() => { setMethod(m); setValue(""); setError(null); }}
              className={`h-9 rounded-full px-4 text-[14px] font-semibold ${method === m ? "bg-ab-accent/20 text-ab-ink" : "text-ab-muted hover:bg-ab-text/[0.06]"}`}>{m === "code" ? "Recovery code" : "Passphrase"}</button>
          ))}
        </div>
      ) : null}
      <form onSubmit={submit} className="mt-4">
        <label htmlFor={ids.input} className="block text-[14px] font-semibold text-ab-text">{method === "code" ? "Recovery code" : "Passphrase"}</label>
        {method === "code" ? (
          <input id={ids.input} value={value} onChange={(e) => setValue(e.target.value.slice(0, 80))} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
            placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" aria-invalid={!!error} aria-describedby={error ? ids.err : undefined} className={`${INPUT} font-mono uppercase`} />
        ) : (
          <input id={ids.input} type="password" value={value} onChange={(e) => setValue(e.target.value.slice(0, 300))} autoComplete="off"
            aria-invalid={!!error} aria-describedby={error ? ids.err : undefined} className={INPUT} />
        )}
        {error ? <p id={ids.err} role="alert" className="mt-2 text-[14px] text-ab-danger">{error}</p> : null}
        <button type="submit" disabled={busy || !value.trim()} className={`mt-5 ${PRIMARY}`}>{busy ? "Unlocking…" : "Restore messages"}</button>
      </form>
      <button type="button" onClick={onLost} className={`mt-6 ${LINK}`}>{methods.length > 1 ? "I lost my code and passphrase" : method === "code" ? "I lost my code" : "I forgot my passphrase"}</button>
    </Shell>
  );
}

/** Shown instead of a conversation while this device has no usable key. */
export function KeyGate({ onBack }: { onBack: () => void }) {
  const { state, retry } = useDeviceKey();
  const [resetting, setResetting] = useState(false);
  useEffect(() => { if (state.status === "ready") setResetting(false); }, [state.status]);
  if (state.status === "loading") return <div className="flex flex-1 items-center justify-center"><ListSkeleton /></div>;
  if (state.status === "unsupported" || state.status === "error") {
    return <EmptyState tone="error" title="Encryption isn't available here" body={state.message} action="Try again" onAction={retry} />;
  }
  if (state.status === "ready") return null;
  if (resetting) return <ResetStep onCancel={() => setResetting(false)} onBack={onBack} />;
  if (state.status === "needs-restore") return <RestoreStep methods={state.methods} onLost={() => setResetting(true)} onBack={onBack} />;
  return (
    <Shell onBack={onBack} title="Your encryption key is on another device">
      <p className="mt-2 text-[15px] leading-5 text-ab-muted">
        {state.reason === "other-device"
          ? "Your encryption key was replaced on another device, and no recovery code has been created for the new key yet."
          : "Chat was set up on another device and no recovery code has been created yet, so this browser can't unlock your messages."}
      </p>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-[14px] leading-5 text-ab-text2">
        <li>On the device where Chat works, open <b>Chat → Encryption and devices</b>.</li>
        <li>Choose <b>Create a recovery code</b> and save it.</li>
        <li>Come back here and enter the code. Your full history is restored and nothing changes for the beings you chat with.</li>
      </ol>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="button" onClick={retry} className={PRIMARY}><span className="inline-flex items-center gap-2"><Check className="h-4 w-4" strokeWidth={2.5} />I&apos;ve created a code — check again</span></button>
      </div>
      <button type="button" onClick={() => setResetting(true)} className={`mt-6 ${LINK}`}>I can&apos;t use that device any more</button>
    </Shell>
  );
}
