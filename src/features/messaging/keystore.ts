// Identity key storage in IndexedDB. CryptoKey objects are stored as structured clones: the private key
// used for messaging is non-extractable, and the exportable form (needed to make a new backup) is kept
// only encrypted under a second non-extractable key (`seal`, see backup.ts). Nothing here holds plaintext.
import type { DeviceIdentity } from "./crypto";
import type { DeviceSeal } from "./backup";

/** What this device stores for a being: the identity plus local bookkeeping that never leaves the device. */
export type StoredIdentity = DeviceIdentity & {
  /** Encrypted exportable copy of the private key. Missing on keys created before backups existed (they cannot be backed up). */
  seal?: DeviceSeal | null;
  /** When the being confirmed, on this device, that the current recovery code was saved (or restored with it). */
  codeSavedAt?: string | null;
  /** Fingerprint for which this device finished copying older message keys (see archive.ts). */
  archivedFor?: string | null;
  /** When the being chose, on this device, to go on without a backup (the setup step is not shown again). */
  backupSkippedAt?: string | null;
};

const DB = "alienbook-e2ee";
const VERSION = 1;
const DEVICE = "device";
const PEERS = "peers";

export type PeerRecord = {
  userId: string;
  /** Fingerprints of every public key this device has seen published for the being, oldest first. */
  seen: string[];
  /** Fingerprint the viewer marked as verified (compared the safety number), if any. */
  verified: string | null;
  /**
   * Fingerprint of a key change the viewer has not acknowledged yet. The "safety number changed" notice
   * stays (across reloads) until the viewer dismisses it or verifies the new number.
   */
  alert: string | null;
};

let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise<IDBDatabase>((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try { req = indexedDB.open(DB, VERSION); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DEVICE)) db.createObjectStore(DEVICE, { keyPath: "userId" });
      if (!db.objectStoreNames.contains(PEERS)) db.createObjectStore(PEERS, { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("indexeddb-unavailable"));
    req.onblocked = () => reject(new Error("indexeddb-blocked"));
  }).catch((e) => { dbp = null; throw e; });
  return dbp;
}

function tx<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return open().then((db) => new Promise<T | undefined>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const r = run(t.objectStore(store));
    t.oncomplete = () => resolve(r ? r.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

export async function loadDeviceKey(userId: string): Promise<StoredIdentity | null> {
  const rec = await tx<StoredIdentity>(DEVICE, "readonly", (s) => s.get(userId));
  return rec && rec.privateKey ? rec : null;
}
export async function saveDeviceKey(id: StoredIdentity): Promise<void> {
  await tx(DEVICE, "readwrite", (s) => { s.put(id); });
}
export async function deleteDeviceKey(userId: string): Promise<void> {
  await tx(DEVICE, "readwrite", (s) => { s.delete(userId); });
}
/** Merges local bookkeeping into the stored record, if it is still the same key. */
export async function patchDeviceKey(userId: string, fingerprint: string, patch: Partial<Pick<StoredIdentity, "codeSavedAt" | "archivedFor" | "backupSkippedAt">>): Promise<void> {
  const cur = await loadDeviceKey(userId);
  if (cur && cur.fingerprint === fingerprint) await saveDeviceKey({ ...cur, ...patch });
}

// Peer records are keyed per viewer so two accounts on one browser never share trust state.
const peerKey = (viewer: string, peer: string) => `${viewer}:${peer}`;
export async function loadPeer(viewer: string, peer: string): Promise<PeerRecord | null> {
  const rec = await tx<PeerRecord & { key: string }>(PEERS, "readonly", (s) => s.get(peerKey(viewer, peer)));
  return rec ? { userId: rec.userId, seen: rec.seen ?? [], verified: rec.verified ?? null, alert: rec.alert ?? null } : null;
}
async function savePeer(viewer: string, rec: PeerRecord): Promise<void> {
  await tx(PEERS, "readwrite", (s) => { s.put({ ...rec, key: peerKey(viewer, rec.userId) }); });
}

/**
 * Records the peer's current key. `changed` is true when it differs from the key seen before, and stays
 * true for that key until the viewer acknowledges the change (ackPeerKeyChange / setPeerVerified).
 */
export async function notePeerKey(viewer: string, peer: string, fingerprint: string): Promise<{ record: PeerRecord; changed: boolean }> {
  const rec = (await loadPeer(viewer, peer)) ?? { userId: peer, seen: [], verified: null, alert: null };
  const last = rec.seen[rec.seen.length - 1];
  if (last === fingerprint) return { record: rec, changed: rec.alert === fingerprint };
  const next: PeerRecord = { ...rec, seen: [...rec.seen.filter((f) => f !== fingerprint), fingerprint].slice(-20), alert: last ? fingerprint : null };
  await savePeer(viewer, next);
  return { record: next, changed: !!last };
}

/** The viewer has seen the "safety number changed" notice for the peer's current key and dismissed it. */
export async function ackPeerKeyChange(viewer: string, peer: string): Promise<void> {
  const rec = await loadPeer(viewer, peer);
  if (rec?.alert) await savePeer(viewer, { ...rec, alert: null });
}

export async function setPeerVerified(viewer: string, peer: string, fingerprint: string | null): Promise<PeerRecord> {
  const rec = (await loadPeer(viewer, peer)) ?? { userId: peer, seen: fingerprint ? [fingerprint] : [], verified: null, alert: null };
  // Verifying the current number also acknowledges a pending change notice for it.
  const next = { ...rec, verified: fingerprint, alert: fingerprint && rec.alert === fingerprint ? null : rec.alert };
  await savePeer(viewer, next);
  return next;
}
