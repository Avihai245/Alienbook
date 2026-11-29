"use client";
// "Encryption and devices": the being's key, its backups (recovery code, optional passphrase), and how to
// use Chat on another device. Opened from the Chat list header.
import { useId, useMemo, useState } from "react";
import { KeyRound, Lock, ShieldAlert, ShieldCheck, Smartphone } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { PASSPHRASE_MIN_LENGTH, passphraseProblems } from "./backup";
import { useDeviceKey } from "./useDeviceKey";
import { RecoveryCodeStep } from "./KeySetup";

const PRIMARY = "h-10 rounded-full bg-ab-accent px-5 text-[14px] font-bold text-ab-onaccent disabled:opacity-50";
const SECONDARY = "h-10 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-50";
const DANGER_OUTLINE = "h-10 rounded-full border border-ab-danger/50 px-4 text-[14px] font-bold text-ab-danger hover:bg-ab-danger/10 disabled:opacity-50";
const INPUT = "mt-1 h-12 w-full rounded-xl border border-ab-line2 bg-ab-bg px-3 text-[16px] text-ab-text focus:border-ab-accent focus:outline-none focus:ring-1 focus:ring-ab-accent";
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

function PassphraseForm({ changing, onDone, onCancel }: { changing: boolean; onDone: () => void; onCancel: () => void }) {
  const { setPassphrase } = useDeviceKey();
  const { profile, user } = useAuth();
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = { a: useId(), b: useId(), help: useId() };
  const context = useMemo(() => ({ handle: profile?.handle ?? null, email: user?.email ?? null }), [profile?.handle, user?.email]);
  const problems = useMemo(() => (a ? passphraseProblems(a, context) : []), [a, context]);
  const mismatch = !!b && a !== b;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || problems.length || !a || a !== b) return;
    setBusy(true); setError(null);
    try { await setPassphrase(a, context); toast(changing ? "Passphrase changed" : "Passphrase added", "You can now restore your messages with it."); onDone(); }
    catch (err) { setError((err as Error)?.message || "Couldn't save the passphrase."); setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="px-5 pb-6">
      <p className="text-[14px] leading-5 text-ab-muted">
        A passphrase is a second way to unlock your messages on a new device. It protects your key only as well as it resists guessing, so use at least {PASSPHRASE_MIN_LENGTH} characters, for example four or more unrelated words, and don&apos;t reuse your account password.
      </p>
      <label htmlFor={ids.a} className="mt-4 block text-[14px] font-semibold text-ab-text">New passphrase</label>
      <input id={ids.a} type="password" value={a} onChange={(e) => setA(e.target.value.slice(0, 300))} autoComplete="new-password" aria-describedby={ids.help} className={INPUT} />
      <ul id={ids.help} aria-live="polite" className="mt-2 space-y-1 text-[13px] text-ab-muted">
        {a ? (problems.length ? problems.map((p) => <li key={p} className="text-ab-danger">• {p}</li>) : <li className="text-ab-ink">✓ Strong enough</li>) : <li>• At least {PASSPHRASE_MIN_LENGTH} characters, not a common password, not your handle.</li>}
      </ul>
      <label htmlFor={ids.b} className="mt-3 block text-[14px] font-semibold text-ab-text">Repeat passphrase</label>
      <input id={ids.b} type="password" value={b} onChange={(e) => setB(e.target.value.slice(0, 300))} autoComplete="new-password" aria-invalid={mismatch} className={INPUT} />
      {mismatch ? <p role="alert" className="mt-1 text-[13px] text-ab-danger">The two passphrases don&apos;t match.</p> : null}
      {error ? <p role="alert" className="mt-2 text-[14px] text-ab-danger">{error}</p> : null}
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="submit" disabled={busy || !a || !!problems.length || a !== b} className={PRIMARY}>{busy ? "Encrypting…" : changing ? "Change passphrase" : "Add passphrase"}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={SECONDARY}>Cancel</button>
      </div>
    </form>
  );
}

export function EncryptionPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, removeBackup, replaceKey } = useDeviceKey();
  const [view, setView] = useState<"home" | "code" | "passphrase" | "upgrade">("home");
  const [confirm, setConfirm] = useState<null | "all" | "passphrase">(null);
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const upId = useId();
  const close = () => { setView("home"); setUnderstood(false); onClose(); };
  if (!open) return null;

  let body;
  if (state.status !== "ready") {
    body = <p className="px-5 pb-6 text-[15px] text-ab-muted">{state.status === "loading" ? "Loading your encryption key…" : "This device doesn't have your encryption key yet. Open a chat to restore it first."}</p>;
  } else if (view === "code") {
    body = (
      <div className="px-5 pb-6">
        <p className="text-[14px] leading-5 text-ab-muted">{state.backup.code ? "Your previous recovery code stops working as soon as you finish. Devices that are already set up keep working." : "Use this code to unlock your messages on another phone or computer."}</p>
        <RecoveryCodeStep confirmLabel={state.backup.code ? "Replace my recovery code" : "Save recovery code"} onCancel={() => setView("home")}
          onDone={() => { toast(state.backup.code ? "New recovery code saved" : "Recovery code saved", state.backup.code ? "The old code no longer works." : "Use it to restore your messages on any new device."); setView("home"); }} />
      </div>
    );
  } else if (view === "passphrase") {
    body = <PassphraseForm changing={!!state.backup.passphrase} onDone={() => setView("home")} onCancel={() => setView("home")} />;
  } else if (view === "upgrade") {
    const upgrade = async () => {
      setBusy(true);
      try { await replaceKey(); setView("code"); setUnderstood(false); }
      catch (e) { toast.error("Couldn't update your key", (e as Error)?.message); }
      finally { setBusy(false); }
    };
    body = (
      <div className="px-5 pb-6">
        <p className="text-[14px] leading-5 text-ab-muted">This device&apos;s key was created before backups existed and was built so that it can never leave this browser. To use Chat on more than one device you need a new key that can be backed up.</p>
        <ul className="mt-3 space-y-2 text-[14px] leading-5 text-ab-text2">
          <li>• A new key is created here and you save a recovery code for it.</li>
          <li>• This device keeps the old key, so your history stays readable here, and it copies the keys of your older messages so devices you restore later can read them too.</li>
          <li>• The beings you chat with see <b>one</b> safety-number change. Restoring on other devices afterwards changes nothing for them.</li>
        </ul>
        <label htmlFor={upId} className="mt-4 flex min-h-6 cursor-pointer items-start gap-3 text-[15px] text-ab-text">
          <input id={upId} type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-ab-accent" />
          <span>I understand my safety number will change once.</span>
        </label>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" disabled={busy || !understood} onClick={upgrade} className={PRIMARY}>{busy ? "Creating key…" : "Create new key"}</button>
          <button type="button" disabled={busy} onClick={() => setView("home")} className={SECONDARY}>Cancel</button>
        </div>
      </div>
    );
  } else {
    const { backup, canBackUp, identity } = state;
    const any = !!backup.code || !!backup.passphrase;
    body = (
      <div className="px-5 pb-6">
        <div className="rounded-xl border border-ab-line bg-ab-surf p-4">
          <p className="flex items-center gap-2 text-[15px] font-bold text-ab-text">
            {any ? <ShieldCheck className="h-5 w-5 shrink-0 text-ab-ink" strokeWidth={2} /> : <ShieldAlert className="h-5 w-5 shrink-0 text-ab-danger" strokeWidth={2} />}
            <span data-testid="backup-status">{any ? "Backup is on" : "No backup"}</span>
          </p>
          <p className="mt-1 text-[14px] leading-5 text-ab-muted">
            {any ? "Your key is stored encrypted with a secret only you have. Alienbook can't open it."
              : "Your messages can be read only in this browser. If its data is cleared, or you sign in on another device, your history can't be recovered."}
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-[12px] text-ab-muted"><Lock className="h-3 w-3 shrink-0" strokeWidth={2} />This device&apos;s key: <span className="font-mono">{identity.fingerprint.slice(0, 16)}</span></p>
        </div>

        {canBackUp ? (
          <>
            <section className="mt-5">
              <h3 className="flex items-center gap-2 text-[15px] font-bold text-ab-text"><KeyRound className="h-4 w-4 shrink-0" strokeWidth={2} />Recovery code</h3>
              <p className="mt-1 text-[14px] leading-5 text-ab-muted">{backup.code ? `Created ${day(backup.code.updated_at)}. Lost it? Make a new one here — nothing changes for your chats.` : "A code generated on your device. The safest way to unlock your messages elsewhere."}</p>
              <button type="button" onClick={() => setView("code")} className={`mt-2 ${backup.code ? SECONDARY : PRIMARY}`}>{backup.code ? "New recovery code" : "Create a recovery code"}</button>
            </section>
            <section className="mt-5">
              <h3 className="flex items-center gap-2 text-[15px] font-bold text-ab-text"><Lock className="h-4 w-4 shrink-0" strokeWidth={2} />Passphrase <span className="text-[12px] font-semibold text-ab-muted">optional</span></h3>
              <p className="mt-1 text-[14px] leading-5 text-ab-muted">{backup.passphrase ? `Set ${day(backup.passphrase.updated_at)}.` : "A phrase you choose, as a second way to unlock your messages."}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={() => setView("passphrase")} className={SECONDARY}>{backup.passphrase ? "Change passphrase" : "Add a passphrase"}</button>
                {backup.passphrase ? <button type="button" onClick={() => setConfirm("passphrase")} className={DANGER_OUTLINE}>Remove passphrase</button> : null}
              </div>
            </section>
            <section className="mt-5">
              <h3 className="flex items-center gap-2 text-[15px] font-bold text-ab-text"><Smartphone className="h-4 w-4 shrink-0" strokeWidth={2} />Use Chat on another device</h3>
              <p className="mt-1 text-[14px] leading-5 text-ab-muted">Sign in there, open Chat and choose <b>Restore your encrypted messages</b>. Enter your recovery code{backup.passphrase ? " or passphrase" : ""}: your full history appears and this device keeps working.</p>
            </section>
            {any ? (
              <section className="mt-6 border-t border-ab-line pt-4">
                <button type="button" onClick={() => setConfirm("all")} className={DANGER_OUTLINE}>Remove backup</button>
                <p className="mt-2 text-[13px] text-ab-muted">Deletes the encrypted copy of your key from Alienbook. Devices that are already set up keep working; new devices can&apos;t restore until you create a new code.</p>
              </section>
            ) : null}
          </>
        ) : (
          <section className="mt-5">
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-ab-text"><Smartphone className="h-4 w-4 shrink-0" strokeWidth={2} />Use Chat on more than one device</h3>
            <p className="mt-1 text-[14px] leading-5 text-ab-muted">This device&apos;s key can&apos;t be backed up. Create a new key to add a recovery code and read your messages on other devices.</p>
            <button type="button" onClick={() => setView("upgrade")} className={`mt-2 ${PRIMARY}`}>Turn on multi-device</button>
          </section>
        )}
      </div>
    );
  }

  return (
    <>
      <Modal open onClose={close} title="Encryption and devices" width={520}>{body}</Modal>
      <ConfirmDialog open={confirm !== null} onClose={() => setConfirm(null)} danger
        confirmLabel={confirm === "passphrase" ? "Remove passphrase" : "Remove backup"}
        title={confirm === "passphrase" ? "Remove your passphrase?" : "Remove your backup?"}
        body={confirm === "passphrase" ? "You won't be able to restore your messages with this passphrase any more."
          : "New devices won't be able to restore your messages, and if this browser's data is cleared your history is lost. Your recovery code and passphrase stop working."}
        onConfirm={async () => {
          try { await removeBackup(confirm === "passphrase" ? "passphrase" : undefined); toast(confirm === "passphrase" ? "Passphrase removed" : "Backup removed"); }
          catch (e) { toast.error("Couldn't remove it", (e as Error)?.message); }
        }} />
    </>
  );
}
