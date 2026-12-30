"use client";
// This being's encryption identity on this device: loading it, backing it up (recovery code / passphrase),
// restoring it on a new device, and resetting it. Design: docs/07-messaging-encryption.md.
import { supabase } from "@/lib/supabase/client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cryptoSupported, fingerprintOfText, generateIdentity, identityFromSecret, parsePublicKey, type IdentitySecret, type OldKey } from "./crypto";
import {
  BackupError, deriveBackupKeys, generateRecoveryCode, normalizePassphrase, openBackup, openDeviceSeal, parseRecoveryCode, passphraseProblems,
  sealBackup, sealForDevice, type BackupMethod,
} from "./backup";
import { deleteDeviceKey, loadDeviceKey, patchDeviceKey, saveDeviceKey, type StoredIdentity } from "./keystore";
import { fetchBackup, fetchBackupSlots, fetchPublishedKey, publishKey, publishKeyIfAbsent, putBackup, removeBackup as removeBackupRpc, type BackupSlot } from "./api";
import { archiveOlderKeys } from "./archive";

export type BackupInfo = { code: BackupSlot | null; passphrase: BackupSlot | null };

export type KeyState =
  | { status: "loading" }
  | { status: "unsupported"; message: string }
  /**
   * canBackUp: this device holds the sealed exportable copy of the key (keys made before backups existed do not).
   * needsBackupStep: no backup exists yet and the being has not chosen to go without one on this device.
   */
  | { status: "ready"; identity: StoredIdentity; firstSetup: boolean; backup: BackupInfo; canBackUp: boolean; needsBackupStep: boolean }
  /** The key is published and a backup of it exists: this device can restore it with the code or passphrase. */
  | { status: "needs-restore"; methods: BackupMethod[] }
  /** The key lives only on another device (no backup). It must be backed up there first, or reset here. */
  | { status: "needs-setup"; reason: "other-device" | "missing-local" }
  | { status: "error"; message: string };

/** One message for every way a restore can fail because of the secret or the stored blob. */
export const RESTORE_FAILED = "That didn't work. Check your recovery code or passphrase and try again.";
export class RestoreError extends Error {
  readonly kind: "wrong" | "rate-limited" | "unsupported" | "network";
  constructor(kind: RestoreError["kind"], message: string) { super(message); this.kind = kind; }
}

export type PendingCode = {
  /** Formatted recovery code to show once. */
  code: string;
  /** Encrypts the key with this code and stores the backup (replacing any earlier recovery code). */
  commit: () => Promise<void>;
};

type Ctx = {
  state: KeyState;
  identity: StoredIdentity | null;
  retry: () => void;
  /** Makes a new recovery code. Nothing is stored until `commit()` (after the being confirmed it is saved). */
  beginRecoveryCode: () => Promise<PendingCode>;
  /** Adds or replaces the passphrase backup. Throws with the first unmet requirement. */
  setPassphrase: (passphrase: string, context?: { handle?: string | null; email?: string | null }) => Promise<void>;
  /** Removes one backup, or every backup when no method is given. */
  removeBackup: (method?: BackupMethod) => Promise<void>;
  /** Go on without a backup on this device. */
  skipBackup: () => Promise<void>;
  /** Restores the published identity from its backup. Throws RestoreError. */
  restore: (method: BackupMethod, secret: string) => Promise<void>;
  /**
   * Replaces the identity key with a new one made on this device: peers see a safety-number change,
   * backups of the old key are deleted, and devices without the old key lose earlier history.
   */
  replaceKey: () => Promise<void>;
};
const KeyCtx = createContext<Ctx | null>(null);

async function withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  return locks ? (locks.request(name, fn) as Promise<T>) : fn();
}
const lockName = (uid: string) => `ab-e2ee:${uid}`;

const backupInfo = (slots: BackupSlot[], fingerprint: string): BackupInfo => ({
  code: slots.find((s) => s.method === "code" && s.key_fingerprint === fingerprint) ?? null,
  passphrase: slots.find((s) => s.method === "passphrase" && s.key_fingerprint === fingerprint) ?? null,
});
function ready(identity: StoredIdentity, slots: BackupSlot[], firstSetup = false): KeyState {
  const backup = backupInfo(slots, identity.fingerprint);
  const canBackUp = !!identity.seal;
  return { status: "ready", identity, firstSetup, backup, canBackUp, needsBackupStep: canBackUp && !backup.code && !backup.passphrase && !identity.backupSkippedAt };
}

/** Former keys this device keeps so messages from before a key change stay readable here (newest first). */
function formerKeys(local: StoredIdentity | null, currentFp: string): OldKey[] {
  if (!local) return [];
  const all: OldKey[] = [{ privateKey: local.privateKey, publicText: local.publicText, fingerprint: local.fingerprint }, ...(local.previous ?? [])];
  const seen = new Set<string>([currentFp]);
  return all.filter((k) => (seen.has(k.fingerprint) ? false : (seen.add(k.fingerprint), true))).slice(0, 8);
}

async function storeIdentity(userId: string, secret: IdentitySecret, local: StoredIdentity | null, extra: Partial<StoredIdentity> = {}): Promise<StoredIdentity> {
  const identity = await identityFromSecret(userId, secret);
  const stored: StoredIdentity = {
    ...identity, previous: formerKeys(local, identity.fingerprint),
    seal: await sealForDevice(secret, userId, identity.fingerprint), codeSavedAt: null, archivedFor: null, backupSkippedAt: null, ...extra,
  };
  await saveDeviceKey(stored);
  return stored;
}

async function hasNoConversations(userId: string): Promise<boolean> {
  const { count, error } = await supabase().from("conversation_members").select("conversation_id", { count: "exact", head: true }).eq("user_id", userId);
  return !error && count === 0;
}

async function loadState(userId: string): Promise<KeyState> {
  let local: StoredIdentity | null;
  try { local = await loadDeviceKey(userId); }
  catch { return { status: "unsupported", message: "This browser blocked secure storage (for example in a private window), so your encryption key can't be kept on this device." }; }
  let [published, slots] = await Promise.all([fetchPublishedKey(userId), fetchBackupSlots(userId)]);
  if (parsePublicKey(published)?.kind !== "ab1") {
    // Nothing usable is published yet (no key, or a key from the previous encryption version).
    if (local) { await publishKey(userId, local.publicText); return ready(local, slots); }
    const { secret } = await generateIdentity(userId);
    const created = await storeIdentity(userId, secret, null);
    if (published) { await publishKey(userId, created.publicText); return ready(created, [], true); }
    // No key at all: if another device publishes first, its key stands and this one is discarded.
    published = await publishKeyIfAbsent(userId, created.publicText);
    if (published === created.publicText) return ready(created, [], true);
    await deleteDeviceKey(userId);
    local = null;
    slots = await fetchBackupSlots(userId);
  }
  if (local && local.publicText === published) return ready(local, slots);
  const fp = published ? await fingerprintOfText(published) : null;
  const methods = (["code", "passphrase"] as const).filter((m) => slots.some((s) => s.method === m && s.key_fingerprint === fp));
  // A second device with no conversations yet has no history to lose: it takes over quietly instead of asking.
  if (!methods.length && (await hasNoConversations(userId))) {
    const { secret } = await generateIdentity(userId);
    const fresh = await storeIdentity(userId, secret, local);
    await publishKey(userId, fresh.publicText);
    return ready(fresh, [], true);
  }
  return methods.length ? { status: "needs-restore", methods } : { status: "needs-setup", reason: local ? "other-device" : "missing-local" };
}

export function DeviceKeyProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [state, setState] = useState<KeyState>({ status: "loading" });
  const [nonce, setNonce] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    let alive = true;
    setState((s) => (s.status === "ready" && s.identity.userId === userId ? s : { status: "loading" }));
    (async (): Promise<KeyState> => {
      if (!cryptoSupported()) {
        return { status: "unsupported", message: "This browser can't run end-to-end encryption (WebCrypto and IndexedDB are required, over HTTPS)." };
      }
      return withLock(lockName(userId), () => loadState(userId));
    })()
      .then((s) => { if (alive) setState(s); })
      .catch((e: unknown) => { if (alive) setState({ status: "error", message: (e as { message?: string })?.message || "Couldn't load your encryption key." }); });
    return () => { alive = false; };
  }, [userId, nonce]);

  const retry = useCallback(() => setNonce((n) => n + 1), []);

  // Another device (or tab) may replace the key, or add / rotate / remove a backup, while this tab is open.
  const sig = state.status === "ready"
    ? `ready|${state.identity.publicText}|${state.backup.code?.updated_at ?? ""}|${state.backup.passphrase?.updated_at ?? ""}` : state.status;
  useEffect(() => {
    if (sig === "loading" || sig === "unsupported") return;
    let busy = false;
    const check = () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      Promise.all([fetchPublishedKey(userId), fetchBackupSlots(userId)]).then(([pub, slots]) => {
        const cur = stateRef.current;
        if (cur.status === "ready") {
          if (pub && pub !== cur.identity.publicText && parsePublicKey(pub)?.kind === "ab1") { retry(); return; }
          const next = backupInfo(slots, cur.identity.fingerprint);
          if ((next.code?.updated_at ?? "") !== (cur.backup.code?.updated_at ?? "") || (next.passphrase?.updated_at ?? "") !== (cur.backup.passphrase?.updated_at ?? "")) {
            loadDeviceKey(userId).then((local) => { if (local && local.fingerprint === cur.identity.fingerprint) setState(ready(local, slots)); }).catch(() => undefined);
          }
        } else if (cur.status === "needs-setup" || cur.status === "needs-restore") {
          // A recovery code may have been created on the other device in the meantime.
          const had = cur.status === "needs-restore" ? cur.methods.length : 0;
          if (slots.length !== had) retry();
        }
      }).catch(() => undefined).finally(() => { busy = false; });
    };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => { window.removeEventListener("focus", check); document.removeEventListener("visibilitychange", check); };
  }, [userId, sig, retry]);

  // Older history held under a former key: copy those message keys for the current identity (once).
  const readyIdentity = state.status === "ready" ? state.identity : null;
  useEffect(() => {
    if (!readyIdentity?.previous?.length || readyIdentity.archivedFor === readyIdentity.fingerprint) return;
    let cancelled = false;
    const t = setTimeout(() => { archiveOlderKeys(readyIdentity, () => cancelled).catch(() => undefined); }, 1500);
    return () => { cancelled = true; clearTimeout(t); };
  }, [readyIdentity]);

  const refreshReady = useCallback(async (firstSetup = false) => {
    const [local, slots] = await Promise.all([loadDeviceKey(userId), fetchBackupSlots(userId)]);
    if (local) setState({ ...ready(local, slots), firstSetup } as KeyState);
  }, [userId]);

  /** The exportable form of the key this device holds, for sealing a new backup. */
  const openLocalSecret = useCallback(async (): Promise<{ local: StoredIdentity; secret: IdentitySecret }> => {
    const local = await loadDeviceKey(userId);
    if (!local?.seal) throw new Error("This device can't back up its key. Turn on multi-device encryption first.");
    return { local, secret: await openDeviceSeal(local.seal, userId, local.fingerprint) };
  }, [userId]);

  const beginRecoveryCode = useCallback(async (): Promise<PendingCode> => {
    const code = await generateRecoveryCode();
    const canonical = await parseRecoveryCode(code);
    if (!canonical) throw new Error("Couldn't make a recovery code. Please try again.");
    return {
      code,
      commit: async () => {
        await withLock(lockName(userId), async () => {
          const { local, secret } = await openLocalSecret();
          await putBackup(await sealBackup({ identitySecret: secret, fingerprint: local.fingerprint, userId, method: "code", secret: canonical }));
          await patchDeviceKey(userId, local.fingerprint, { codeSavedAt: new Date().toISOString(), backupSkippedAt: null });
        });
        await refreshReady();
      },
    };
  }, [userId, openLocalSecret, refreshReady]);

  const setPassphrase = useCallback(async (passphrase: string, context: { handle?: string | null; email?: string | null } = {}) => {
    const problems = passphraseProblems(passphrase, context);
    if (problems.length) throw new Error(problems[0]);
    await withLock(lockName(userId), async () => {
      const { local, secret } = await openLocalSecret();
      await putBackup(await sealBackup({ identitySecret: secret, fingerprint: local.fingerprint, userId, method: "passphrase", secret: normalizePassphrase(passphrase) }));
      await patchDeviceKey(userId, local.fingerprint, { backupSkippedAt: null });
    });
    await refreshReady();
  }, [userId, openLocalSecret, refreshReady]);

  const removeBackup = useCallback(async (method?: BackupMethod) => {
    await removeBackupRpc(method);
    const [local, slots] = await Promise.all([loadDeviceKey(userId), fetchBackupSlots(userId)]);
    if (!local) return;
    const left = backupInfo(slots, local.fingerprint);
    // Removing the last backup is a decision: don't walk the being straight back into the setup step.
    const patch = { ...(method !== "passphrase" ? { codeSavedAt: null } : {}), ...(!left.code && !left.passphrase ? { backupSkippedAt: new Date().toISOString() } : {}) };
    await patchDeviceKey(userId, local.fingerprint, patch);
    await refreshReady();
  }, [userId, refreshReady]);

  const skipBackup = useCallback(async () => {
    const local = await loadDeviceKey(userId);
    if (local) await patchDeviceKey(userId, local.fingerprint, { backupSkippedAt: new Date().toISOString() });
    await refreshReady();
  }, [userId, refreshReady]);

  const restore = useCallback(async (method: BackupMethod, input: string) => {
    const wrong = () => new RestoreError("wrong", RESTORE_FAILED);
    await withLock(lockName(userId), async () => {
      const secret = method === "code" ? await parseRecoveryCode(input) : normalizePassphrase(input);
      let slots: BackupSlot[], published: string | null;
      try { [slots, published] = await Promise.all([fetchBackupSlots(userId), fetchPublishedKey(userId)]); }
      catch { throw new RestoreError("network", "Couldn't reach Alienbook. Check your connection and try again."); }
      const fp = published ? await fingerprintOfText(published) : null;
      const slot = slots.find((s) => s.method === method && s.key_fingerprint === fp);
      if (!secret || !slot || !fp) throw wrong();
      let identitySecret: IdentitySecret;
      try {
        // The parameters come from the server; deriveBackupKeys refuses anything weaker than this client's floor.
        const keys = await deriveBackupKeys(secret, userId, method, slot.version, slot.kdf);
        const got = await fetchBackup(method, keys.auth);
        if (!got) throw wrong();
        identitySecret = await openBackup({ ciphertext: got.ciphertext, version: slot.version, kdf: slot.kdf, key_fingerprint: fp, userId, method, enc: keys.enc });
      } catch (e) {
        if (e instanceof RestoreError) throw e;
        if (e instanceof BackupError) {
          throw e.reason === "unsupported" ? new RestoreError("unsupported", "This backup uses settings this version of Alienbook doesn't accept. Reload the page and try again.") : wrong();
        }
        const code = (e as { code?: string })?.code;
        if (code === "rate_limited") throw new RestoreError("rate-limited", "Too many attempts. For your protection, restoring is paused for a while. Try again later.");
        throw new RestoreError("network", "Couldn't reach Alienbook. Check your connection and try again.");
      }
      // The backup must hold the private half of exactly the key peers encrypt to.
      let probe;
      try { probe = await identityFromSecret(userId, identitySecret); } catch { throw wrong(); }
      if (probe.publicText !== published) throw wrong();
      const local = await loadDeviceKey(userId).catch(() => null);
      await storeIdentity(userId, identitySecret, local, method === "code" ? { codeSavedAt: new Date().toISOString() } : {});
    });
    await refreshReady();
  }, [userId, refreshReady]);

  const replaceKey = useCallback(async () => {
    await withLock(lockName(userId), async () => {
      const [local, published] = await Promise.all([loadDeviceKey(userId).catch(() => null), fetchPublishedKey(userId)]);
      const publishedFp = published ? await fingerprintOfText(published) : null;
      const prev = [...new Set([...(local?.previousFps ?? []), ...(local ? [local.fingerprint] : []), ...(publishedFp ? [publishedFp] : [])])];
      const { secret } = await generateIdentity(userId, prev);
      const created = await storeIdentity(userId, secret, local);
      try { await publishKey(userId, created.publicText); }
      catch (e) {
        // Nothing changed for anyone else: put this device back as it was.
        if (local) await saveDeviceKey(local); else await deleteDeviceKey(userId);
        throw e;
      }
    });
    await refreshReady(true);
  }, [userId, refreshReady]);

  const value = useMemo<Ctx>(() => ({
    state, identity: state.status === "ready" ? state.identity : null, retry, beginRecoveryCode, setPassphrase, removeBackup, skipBackup, restore, replaceKey,
  }), [state, retry, beginRecoveryCode, setPassphrase, removeBackup, skipBackup, restore, replaceKey]);
  return <KeyCtx.Provider value={value}>{children}</KeyCtx.Provider>;
}

export function useDeviceKey(): Ctx {
  const v = useContext(KeyCtx);
  if (!v) throw new Error("useDeviceKey must be used inside <DeviceKeyProvider>");
  return v;
}
