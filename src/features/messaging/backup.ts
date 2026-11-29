// Identity key backup, scheme "abk1". WebCrypto only; nothing here talks to the network or to storage.
// Design and threat model: docs/07-messaging-encryption.md.
//
// The identity private key (IdentitySecret, see crypto.ts) is encrypted in the browser with a key derived
// from a secret only the being knows:
//   recovery code  32 characters of Crockford base32 = 150 random bits + 10 checksum bits, generated here.
//                  Guessing it is infeasible (2^150), online or offline, whatever the KDF costs.
//   passphrase     chosen by the being (optional, strength rules below); stretched with 600 000 rounds.
//
//   master = PBKDF2-HMAC-SHA-256(secret, salt, iter)                               256 bits
//   auth   = HKDF-SHA-256(master, salt, info = "abk1 auth|uid|method")             256 bits -> server stores SHA-256(auth)
//   enc    = HKDF-SHA-256(master, salt, info = "abk1 enc|uid|method")              AES-256-GCM key, never leaves the device
//   blob   = "abk1:" + JSON { v, n, c }, c = AES-GCM(enc, n, JSON(IdentitySecret),
//                                                    AAD = "abk1|uid|method|version|alg|iter|salt|fingerprint")
// The server releases the blob only for the right `auth` and throttles wrong ones (key_backup_fetch), so a
// stolen session cannot test passphrases offline. `auth` and `enc` are independent HKDF outputs: knowing
// `auth` (the server sees it) says nothing about `enc`. The AAD binds the blob to its owner, slot, KDF
// parameters and public key, so any change to the row makes decryption fail.
import { b64, unb64, type IdentitySecret } from "./crypto";

export const BACKUP_SCHEME = "abk1";
export const BACKUP_VERSION = 1;
const BLOB_PREFIX = "abk1:";

export type BackupMethod = "code" | "passphrase";
export type KdfParams = { alg: "pbkdf2-sha256"; iter: number; salt: string };

/** Work factor used for new backups, and the floor this client accepts when restoring (never lower). */
export const KDF_ITERATIONS: Record<BackupMethod, number> = { code: 10_000, passphrase: 600_000 };
export const KDF_MAX_ITERATIONS = 5_000_000;

type Bytes = Uint8Array<ArrayBuffer>;
const te = new TextEncoder();
const td = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;
const rand = (n: number): Bytes => globalThis.crypto.getRandomValues(new Uint8Array(n));

export class BackupError extends Error {
  /** wrong: the secret does not open the backup (or the blob was altered). unsupported: parameters this client refuses. */
  readonly reason: "wrong" | "unsupported";
  constructor(reason: "wrong" | "unsupported") { super(reason); this.reason = reason; }
}

// ───────────────────────── recovery code ─────────────────────────
// Crockford base32: no I, L, O or U, so a code read aloud or copied by hand has no look-alike characters.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_DATA_CHARS = 30;  // 150 bits
const CODE_CHECK_CHARS = 2;  // 10 bits of SHA-256, catches typos before anything is sent

async function codeChecksum(data: string): Promise<string> {
  const h = new Uint8Array(await subtle().digest("SHA-256", te.encode(`${BACKUP_SCHEME}-code|${data}`)));
  return ALPHABET[h[0] >> 3] + ALPHABET[((h[0] & 7) << 2) | (h[1] >> 6)];
}
const grouped = (s: string) => s.match(/.{1,4}/g)!.join("-");

/** A new recovery code, formatted in eight groups of four: "7K3M-…". */
export async function generateRecoveryCode(): Promise<string> {
  // 256 is a multiple of 32, so masking a random byte gives an unbiased symbol.
  const data = Array.from(rand(CODE_DATA_CHARS), (b) => ALPHABET[b & 31]).join("");
  return grouped(data + (await codeChecksum(data)));
}

/** Canonical form of a typed recovery code (upper case, look-alikes mapped, separators dropped), or null if it is not one. */
export async function parseRecoveryCode(input: string): Promise<string | null> {
  const s = input.toUpperCase().replace(/[\s\-_.]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== CODE_DATA_CHARS + CODE_CHECK_CHARS || [...s].some((c) => !ALPHABET.includes(c))) return null;
  const data = s.slice(0, CODE_DATA_CHARS);
  return (await codeChecksum(data)) === s.slice(CODE_DATA_CHARS) ? s : null;
}
export const formatRecoveryCode = (canonical: string) => grouped(canonical);

// ───────────────────────── passphrase rules ─────────────────────────
const COMMON = [
  "password", "passphrase", "qwerty", "azerty", "letmein", "welcome", "iloveyou", "admin", "dragon", "monkey", "football", "baseball",
  "sunshine", "princess", "starwars", "superman", "batman", "trustno1", "abc123", "123456", "111111", "000000", "654321", "123123",
  "alienbook", "alien", "secret", "changeme", "master", "shadow", "michael", "jennifer", "whatever", "freedom", "computer", "internet",
];
export const PASSPHRASE_MIN_LENGTH = 14;
export const PASSPHRASE_MAX_LENGTH = 256;

export const normalizePassphrase = (input: string) => input.normalize("NFKC").trim();

/**
 * Requirements a passphrase does not meet yet (empty = acceptable). The rules aim at what makes offline
 * guessing expensive: length, variety, and nothing an attacker would try first.
 */
export function passphraseProblems(input: string, context: { handle?: string | null; email?: string | null } = {}): string[] {
  const p = normalizePassphrase(input);
  const out: string[] = [];
  const chars = [...p];
  if (chars.length < PASSPHRASE_MIN_LENGTH) out.push(`Use at least ${PASSPHRASE_MIN_LENGTH} characters (four or more unrelated words work well).`);
  if (chars.length > PASSPHRASE_MAX_LENGTH) out.push(`Use at most ${PASSPHRASE_MAX_LENGTH} characters.`);
  if (new Set(chars.map((c) => c.toLowerCase())).size < 8) out.push("Use at least 8 different characters.");
  const lower = p.toLowerCase();
  const squashed = lower.replace(/[^a-z0-9]/g, "");
  const stripped = squashed.replace(/[0-9]+/g, "");
  if (COMMON.some((w) => squashed === w || stripped === w || (w.length >= 6 && squashed.startsWith(w) && squashed.length - w.length <= 6))) {
    out.push("That is too close to a commonly used password.");
  }
  if (/(.)\1{4,}/.test(lower) || /^(.{1,4})\1+$/.test(lower)) out.push("Avoid repeating the same characters.");
  if (/(?:0123456|1234567|2345678|3456789|9876543|abcdefg|qwertyu|asdfghj)/.test(squashed)) out.push("Avoid keyboard or number sequences.");
  const personal = [context.handle, context.email?.split("@")[0]].filter((x): x is string => !!x && x.length >= 3).map((x) => x.toLowerCase());
  if (personal.some((x) => lower.includes(x))) out.push("Don't include your handle or email address.");
  return out;
}

// ───────────────────────── key derivation ─────────────────────────
/** Throws BackupError("unsupported") unless these are parameters this client is willing to derive with. */
export function assertKdf(method: BackupMethod, version: number, kdf: KdfParams): void {
  let saltLen = 0;
  try { saltLen = unb64(String(kdf?.salt ?? "")).length; } catch { saltLen = 0; }
  if (version !== BACKUP_VERSION || !kdf || kdf.alg !== "pbkdf2-sha256" || !Number.isInteger(kdf.iter)
    || kdf.iter < KDF_ITERATIONS[method] || kdf.iter > KDF_MAX_ITERATIONS || saltLen < 16 || saltLen > 32) {
    throw new BackupError("unsupported");
  }
}
export const newKdf = (method: BackupMethod): KdfParams => ({ alg: "pbkdf2-sha256", iter: KDF_ITERATIONS[method], salt: b64(rand(16)) });

export type DerivedKeys = { auth: string; enc: CryptoKey };

/** `secret` is the canonical recovery code or the normalised passphrase. */
export async function deriveBackupKeys(secret: string, userId: string, method: BackupMethod, version: number, kdf: KdfParams): Promise<DerivedKeys> {
  assertKdf(method, version, kdf);
  const salt = unb64(kdf.salt);
  const base = await subtle().importKey("raw", te.encode(secret), "PBKDF2", false, ["deriveBits"]);
  const master = await subtle().deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: kdf.iter }, base, 256);
  const hk = await subtle().importKey("raw", master, "HKDF", false, ["deriveBits", "deriveKey"]);
  const info = (use: string) => te.encode(`${BACKUP_SCHEME} ${use}|${userId}|${method}`);
  const auth = await subtle().deriveBits({ name: "HKDF", hash: "SHA-256", salt, info: info("auth") }, hk, 256);
  const enc = await subtle().deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: info("enc") }, hk, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { auth: b64(auth), enc };
}

const blobAad = (userId: string, method: BackupMethod, version: number, kdf: KdfParams, fingerprint: string) =>
  te.encode(`${BACKUP_SCHEME}|${userId}|${method}|${version}|${kdf.alg}|${kdf.iter}|${kdf.salt}|${fingerprint}`);

export type SealedBackup = { method: BackupMethod; version: number; kdf: KdfParams; auth: string; ciphertext: string; key_fingerprint: string };

/** Encrypts the identity secret for one backup slot. */
export async function sealBackup(args: { identitySecret: IdentitySecret; fingerprint: string; userId: string; method: BackupMethod; secret: string; kdf?: KdfParams }): Promise<SealedBackup> {
  const kdf = args.kdf ?? newKdf(args.method);
  const { auth, enc } = await deriveBackupKeys(args.secret, args.userId, args.method, BACKUP_VERSION, kdf);
  const n = rand(12);
  const c = await subtle().encrypt({ name: "AES-GCM", iv: n, additionalData: blobAad(args.userId, args.method, BACKUP_VERSION, kdf, args.fingerprint) }, enc,
    te.encode(JSON.stringify(args.identitySecret)));
  return { method: args.method, version: BACKUP_VERSION, kdf, auth, key_fingerprint: args.fingerprint,
    ciphertext: BLOB_PREFIX + JSON.stringify({ v: BACKUP_VERSION, n: b64(n), c: b64(c) }) };
}

/** Decrypts a backup blob. Throws BackupError("wrong") for a wrong secret and for any altered byte or parameter. */
export async function openBackup(args: { ciphertext: string; version: number; kdf: KdfParams; key_fingerprint: string; userId: string; method: BackupMethod; enc: CryptoKey }): Promise<IdentitySecret> {
  assertKdf(args.method, args.version, args.kdf);
  try {
    if (!args.ciphertext.startsWith(BLOB_PREFIX)) throw new Error("format");
    const blob = JSON.parse(args.ciphertext.slice(BLOB_PREFIX.length)) as { v: number; n: string; c: string };
    if (blob.v !== BACKUP_VERSION) throw new Error("format");
    const pt = await subtle().decrypt({ name: "AES-GCM", iv: unb64(blob.n), additionalData: blobAad(args.userId, args.method, args.version, args.kdf, args.key_fingerprint) },
      args.enc, unb64(blob.c));
    return JSON.parse(td.decode(pt)) as IdentitySecret;
  } catch {
    throw new BackupError("wrong");
  }
}

// ───────────────────────── this device's sealed copy ─────────────────────────
// So a device that already has the key can make a new recovery code or passphrase without the old one,
// it keeps the identity secret encrypted under an AES key that is itself non-extractable and lives in
// IndexedDB next to it. The secret is decrypted only for the moment a new backup is sealed.
export type DeviceSeal = { key: CryptoKey; iv: Bytes; data: Bytes };
const sealAad = (userId: string, fingerprint: string) => te.encode(`${BACKUP_SCHEME}|device|${userId}|${fingerprint}`);

export async function sealForDevice(identitySecret: IdentitySecret, userId: string, fingerprint: string): Promise<DeviceSeal> {
  const key = (await subtle().generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])) as CryptoKey;
  const iv = rand(12);
  const data = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv, additionalData: sealAad(userId, fingerprint) }, key, te.encode(JSON.stringify(identitySecret))));
  return { key, iv, data };
}
export async function openDeviceSeal(seal: DeviceSeal, userId: string, fingerprint: string): Promise<IdentitySecret> {
  const pt = await subtle().decrypt({ name: "AES-GCM", iv: seal.iv, additionalData: sealAad(userId, fingerprint) }, seal.key, seal.data);
  return JSON.parse(td.decode(pt)) as IdentitySecret;
}
