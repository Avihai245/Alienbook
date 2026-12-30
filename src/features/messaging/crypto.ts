// Alienbook end-to-end encryption, scheme "ab1". WebCrypto only; nothing here talks to the network.
//
// Identity: one ECDH P-256 key pair per being, shared by all of that being's devices. The public key is
// published to user_keys as "ab1:p256:<base64 raw point>". The private key is used through a
// non-extractable CryptoKey kept in IndexedDB (keystore.ts). At creation its JWK form (IdentitySecret)
// exists once in memory so it can be sealed for this device and encrypted into a key backup
// (backup.ts, scheme "abk1"); a new device restores the same identity from that backup, so the safety
// number does not change. Design and threat model: docs/07-messaging-encryption.md.
// P-256 is used rather than X25519 because every WebCrypto implementation supports it, and both
// sides of a conversation must use the same curve.
//
// Each message:
//   MK   = fresh random AES-256-GCM key
//   body = AES-GCM(MK, nonce96, JSON payload, AAD = "ab1|body|conv|msg|sender|E|S")      -> messages.ciphertext.c / nonce
//   For every recipient R (the other members and the sender's own key, so the sender can re-read):
//     E    = fresh ephemeral P-256 key pair (one per message)
//     ikm  = ECDH(E, R) || ECDH(S, R)          (S = sender's static device key: authenticates the sender)
//     KEK  = HKDF-SHA256(ikm, salt = SHA-256("ab1|conv|msg"), info = "ab1 wrap|sender|fp(S)|R uid|fp(R)|E")
//     wrap = AES-GCM(KEK, nonce96, MK, AAD = "ab1|wrap|conv|msg|R uid")
//   media = AES-GCM(MK, media_nonce96, file bytes, AAD = "ab1|media|conv|msg")             -> chat-media/<conv>/<uid>/<msg>.bin
// messages.ciphertext = "ab1:" + JSON { v, e: E pub, s: S pub, r: [{u, f, n, k}], c }.
// The message id is chosen by the client and bound into every AAD, so the server cannot move or replay
// a ciphertext as another row, another conversation or another sender.
//
// Legacy v0 (production rows before this scheme): NaCl box / secretbox (X25519 + XSalsa20-Poly1305,
// 24-byte nonces). WebCrypto cannot open XSalsa20-Poly1305 and the matching private keys stayed in the
// old client's storage, so v0 messages are shown as "can't be decrypted on this device" and a v0 public
// key counts as "not set up yet" (the being publishes an ab1 key the next time they open Chat).
//
// Key copies (message_key_copies): a device that still holds a previous identity key (keys created before
// backups existed could not be exported; or the key was rotated on that device) re-wraps the message key
// of older messages for the current identity:
//   AK   = HKDF-SHA256(ECDH(identity, identity's own public key), salt = SHA-256("ab1|archive"), info = "ab1 archive|uid|fp")
//   copy = nonce96 || AES-GCM(AK, nonce96, MK, AAD = "ab1|copy|conv|msg|uid|sender|SHA-256(ciphertext|nonce)")
// Only the holder of the identity private key can derive AK, and the AAD pins the copy to the exact row.
//
// Properties and limits: confidentiality and sender authentication against the server; no forward
// secrecy (a stolen identity key opens the history); every device of a being holds the same identity key.

import type { MediaMeta, Payload } from "./types";

export const SCHEME = "ab1";
const KEY_PREFIX = "ab1:p256:";
const MSG_PREFIX = "ab1:";
const CURVE = { name: "ECDH", namedCurve: "P-256" } as const;

type Bytes = Uint8Array<ArrayBuffer>;
const te = new TextEncoder();
const td = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;

export function b64(buf: ArrayBuffer | Bytes): string {
  const a = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unb64(s: string): Bytes {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const cat = (...parts: Bytes[]): Bytes => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
const rand = (n: number): Bytes => globalThis.crypto.getRandomValues(new Uint8Array(n));
const hex = (a: Bytes) => Array.from(a, (x) => x.toString(16).padStart(2, "0")).join("");

export function cryptoSupported(): boolean {
  return typeof globalThis.crypto !== "undefined" && !!globalThis.crypto.subtle && typeof indexedDB !== "undefined";
}

export type ParsedKey = { kind: "ab1"; raw: Bytes } | { kind: "legacy" } | { kind: "invalid" };
export function parsePublicKey(text: string | null | undefined): ParsedKey | null {
  if (!text) return null;
  if (text.startsWith(KEY_PREFIX)) {
    try {
      const raw = unb64(text.slice(KEY_PREFIX.length));
      return raw.length === 65 && raw[0] === 4 ? { kind: "ab1", raw } : { kind: "invalid" };
    } catch { return { kind: "invalid" }; }
  }
  return /^[A-Za-z0-9+/]{43}=$/.test(text) ? { kind: "legacy" } : { kind: "invalid" };
}
export const isUsableKey = (text: string | null | undefined) => parsePublicKey(text)?.kind === "ab1";

/** Short stable id of a public key: first 16 bytes of SHA-256(raw point), hex. */
export async function fingerprintOf(raw: Bytes): Promise<string> {
  return hex(new Uint8Array(await subtle().digest("SHA-256", raw)).slice(0, 16));
}
export async function fingerprintOfText(text: string): Promise<string | null> {
  const p = parsePublicKey(text);
  return p?.kind === "ab1" ? fingerprintOf(p.raw) : null;
}

/** A former identity key this device still holds (kept after a key change so old messages stay readable here). */
export type OldKey = { privateKey: CryptoKey; publicText: string; fingerprint: string };

export type DeviceIdentity = {
  userId: string; privateKey: CryptoKey; publicText: string; fingerprint: string; createdAt: string;
  /** Former identity keys held on this device, newest first. */
  previous?: OldKey[];
  /** Fingerprints of every former identity key of this being (travels inside the backup, so it is authenticated). */
  previousFps?: string[];
};

/**
 * The private key in a form that can be encrypted: JWK fields of the P-256 key. It exists in memory
 * only while a key is created, sealed for this device, backed up or restored; never stored or sent in clear.
 */
export type IdentitySecret = { v: 1; d: string; x: string; y: string; createdAt: string; prev: string[] };

const importPublic = (raw: Bytes) => subtle().importKey("raw", raw, CURVE, false, []);
const dh = async (priv: CryptoKey, pub: CryptoKey): Promise<Bytes> =>
  new Uint8Array(await subtle().deriveBits({ name: "ECDH", public: pub }, priv, 256));
const unb64url = (s: string): Bytes => unb64(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));
const sameBytes = (a: Bytes, b: Bytes) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };

/** A new identity. The returned CryptoKey can derive bits but can never be exported; `secret` is the only exportable copy. */
export async function generateIdentity(userId: string, prev: string[] = []): Promise<{ identity: DeviceIdentity; secret: IdentitySecret }> {
  const pair = (await subtle().generateKey(CURVE, true, ["deriveBits"])) as CryptoKeyPair;
  const jwk = await subtle().exportKey("jwk", pair.privateKey);
  if (!jwk.d || !jwk.x || !jwk.y) throw new Error("key-generation-failed");
  const secret: IdentitySecret = { v: 1, d: jwk.d, x: jwk.x, y: jwk.y, createdAt: new Date().toISOString(), prev: prev.slice(-20) };
  return { identity: await identityFromSecret(userId, secret), secret };
}

/** Rebuilds an identity from its secret (restore). Throws "invalid-identity" unless the private and public halves belong together. */
export async function identityFromSecret(userId: string, secret: IdentitySecret): Promise<DeviceIdentity> {
  const ok = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{42,44}$/.test(v);
  if (!secret || secret.v !== 1 || !ok(secret.d) || !ok(secret.x) || !ok(secret.y)) throw new Error("invalid-identity");
  let privateKey: CryptoKey, raw: Bytes;
  try {
    raw = cat(new Uint8Array([4]), unb64url(secret.x), unb64url(secret.y));
    if (raw.length !== 65) throw new Error("invalid-identity");
    privateKey = await subtle().importKey("jwk", { kty: "EC", crv: "P-256", d: secret.d, x: secret.x, y: secret.y }, CURVE, false, ["deriveBits"]);
    // The public half is what peers encrypt to: make sure this private key really answers for it.
    const probe = (await subtle().generateKey(CURVE, false, ["deriveBits"])) as CryptoKeyPair;
    if (!sameBytes(await dh(privateKey, probe.publicKey), await dh(probe.privateKey, await importPublic(raw)))) throw new Error("invalid-identity");
  } catch { throw new Error("invalid-identity"); }
  const prev = Array.isArray(secret.prev) ? secret.prev.filter((f) => typeof f === "string" && /^[0-9a-f]{32}$/.test(f)).slice(-20) : [];
  return {
    userId, privateKey, publicText: KEY_PREFIX + b64(raw), fingerprint: await fingerprintOf(raw),
    createdAt: typeof secret.createdAt === "string" ? secret.createdAt.slice(0, 40) : new Date().toISOString(), previousFps: prev,
  };
}

/** A new key pair without its secret (tests, and callers that never back the key up). */
export async function generateDeviceKey(userId: string): Promise<DeviceIdentity> {
  return (await generateIdentity(userId)).identity;
}

/** Fingerprints that count as "my own keys" when checking who sent a message. */
export function ownFingerprints(me: DeviceIdentity): string[] {
  return [me.fingerprint, ...(me.previous ?? []).map((k) => k.fingerprint), ...(me.previousFps ?? [])];
}
const sha256 = async (s: string): Promise<Bytes> => new Uint8Array(await subtle().digest("SHA-256", te.encode(s)));

async function deriveKek(ikm: Bytes, conversationId: string, messageId: string, info: string): Promise<CryptoKey> {
  const base = await subtle().importKey("raw", ikm, "HKDF", false, ["deriveKey"]);
  return subtle().deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: await sha256(`${SCHEME}|${conversationId}|${messageId}`), info: te.encode(info) },
    base, { name: "AES-GCM", length: 256 }, false, ["wrapKey", "unwrapKey"],
  );
}
const wrapInfo = (senderId: string, senderFp: string, recipientId: string, recipientFp: string, e: string) =>
  `${SCHEME} wrap|${senderId}|${senderFp}|${recipientId}|${recipientFp}|${e}`;
const wrapAad = (c: string, m: string, r: string) => te.encode(`${SCHEME}|wrap|${c}|${m}|${r}`);
const bodyAad = (c: string, m: string, sender: string, e: string, s: string) => te.encode(`${SCHEME}|body|${c}|${m}|${sender}|${e}|${s}`);
const mediaAad = (c: string, m: string) => te.encode(`${SCHEME}|media|${c}|${m}`);

type Envelope = { v: 1; e: string; s: string; r: { u: string; f: string; n: string; k: string }[]; c: string };
export type Recipient = { userId: string; publicKey: string };

export async function encryptMessage(args: {
  conversationId: string; messageId: string; sender: DeviceIdentity; recipients: Recipient[]; payload: Payload; media?: ArrayBuffer | null;
}): Promise<{ ciphertext: string; nonce: string; media: { data: Bytes; nonce: string } | null; messageKey: CryptoKey }> {
  const { conversationId: conv, messageId: msg, sender } = args;
  const mk = (await subtle().generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"])) as CryptoKey;
  const eph = (await subtle().generateKey(CURVE, false, ["deriveBits"])) as CryptoKeyPair;
  const e = b64(new Uint8Array(await subtle().exportKey("raw", eph.publicKey)));
  const s = sender.publicText.slice(KEY_PREFIX.length);

  const targets = new Map<string, string>();
  targets.set(sender.userId, sender.publicText);
  for (const r of args.recipients) if (r.userId !== sender.userId) targets.set(r.userId, r.publicKey);

  const wrapped: Envelope["r"] = [];
  for (const [uid, keyText] of targets) {
    const parsed = parsePublicKey(keyText);
    if (parsed?.kind !== "ab1") throw new Error("recipient-has-no-key");
    const R = await importPublic(parsed.raw);
    const fpR = await fingerprintOf(parsed.raw);
    const ikm = cat(await dh(eph.privateKey, R), await dh(sender.privateKey, R));
    const kek = await deriveKek(ikm, conv, msg, wrapInfo(sender.userId, sender.fingerprint, uid, fpR, e));
    const n = rand(12);
    const k = await subtle().wrapKey("raw", mk, kek, { name: "AES-GCM", iv: n, additionalData: wrapAad(conv, msg, uid) });
    wrapped.push({ u: uid, f: fpR, n: b64(n), k: b64(k) });
  }

  const bodyNonce = rand(12);
  const body = await subtle().encrypt({ name: "AES-GCM", iv: bodyNonce, additionalData: bodyAad(conv, msg, sender.userId, e, s) }, mk,
    te.encode(JSON.stringify({ v: 1, ...args.payload })));
  const env: Envelope = { v: 1, e, s, r: wrapped, c: b64(body) };

  let media: { data: Bytes; nonce: string } | null = null;
  if (args.media) {
    const mn = rand(12);
    media = { data: new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv: mn, additionalData: mediaAad(conv, msg) }, mk, args.media)), nonce: b64(mn) };
  }
  return { ciphertext: MSG_PREFIX + JSON.stringify(env), nonce: b64(bodyNonce), media, messageKey: mk };
}

export class DecryptError extends Error {
  readonly reason: "legacy" | "not-for-device" | "corrupt";
  constructor(reason: "legacy" | "not-for-device" | "corrupt") { super(reason); this.reason = reason; }
}

export type Decrypted = {
  payload: Payload; senderKey: string; mediaKey: CryptoKey;
  /** How the message key was reached: this identity's wrap, a former key held on this device, or a key copy. */
  via: "current" | "previous" | "copy";
};
/** A row of message_key_copies. */
export type KeyCopy = { wrapped: string; key_fingerprint: string };
type RowRef = { conversationId: string; messageId: string; senderId: string; ciphertext: string | null; nonce: string | null };

const archiveKeys = new WeakMap<CryptoKey, Promise<CryptoKey>>();
/** AES key only the holder of this identity's private key can derive (ECDH with its own public key). */
function archiveKeyOf(userId: string, key: OldKey): Promise<CryptoKey> {
  let p = archiveKeys.get(key.privateKey);
  if (!p) {
    p = (async () => {
      const parsed = parsePublicKey(key.publicText);
      if (parsed?.kind !== "ab1") throw new Error("no-key");
      const base = await subtle().importKey("raw", await dh(key.privateKey, await importPublic(parsed.raw)), "HKDF", false, ["deriveKey"]);
      return subtle().deriveKey(
        { name: "HKDF", hash: "SHA-256", salt: await sha256(`${SCHEME}|archive`), info: te.encode(`${SCHEME} archive|${userId}|${key.fingerprint}`) },
        base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    })();
    archiveKeys.set(key.privateKey, p);
  }
  return p;
}
const copyAad = async (r: RowRef, userId: string) =>
  te.encode(`${SCHEME}|copy|${r.conversationId}|${r.messageId}|${userId}|${r.senderId}|${hex(await sha256(`${r.ciphertext}|${r.nonce}`))}`);

async function openMessage(args: RowRef & { me: DeviceIdentity; copy?: KeyCopy | null }, exportable: boolean): Promise<Decrypted> {
  const { conversationId: conv, messageId: msg, me } = args;
  if (!args.ciphertext || !args.ciphertext.startsWith(MSG_PREFIX) || !args.nonce) throw new DecryptError("legacy");
  let env: Envelope;
  try { env = JSON.parse(args.ciphertext.slice(MSG_PREFIX.length)) as Envelope; } catch { throw new DecryptError("corrupt"); }
  if (env?.v !== 1 || !Array.isArray(env.r)) throw new DecryptError("corrupt");
  const keys: OldKey[] = [me, ...(me.previous ?? [])];
  const wrapKey = keys.find((k) => env.r.some((r) => r.u === me.userId && r.f === k.fingerprint));
  const copyKey = wrapKey || !args.copy ? undefined : keys.find((k) => k.fingerprint === args.copy!.key_fingerprint);
  if (!wrapKey && !copyKey) throw new DecryptError("not-for-device");
  try {
    let mk: CryptoKey;
    if (wrapKey) {
      const mine = env.r.find((r) => r.u === me.userId && r.f === wrapKey.fingerprint)!;
      const sRaw = unb64(env.s);
      const ikm = cat(await dh(wrapKey.privateKey, await importPublic(unb64(env.e))), await dh(wrapKey.privateKey, await importPublic(sRaw)));
      const kek = await deriveKek(ikm, conv, msg, wrapInfo(args.senderId, await fingerprintOf(sRaw), me.userId, wrapKey.fingerprint, env.e));
      mk = await subtle().unwrapKey("raw", unb64(mine.k), kek, { name: "AES-GCM", iv: unb64(mine.n), additionalData: wrapAad(conv, msg, me.userId) },
        { name: "AES-GCM", length: 256 }, exportable, ["decrypt"]);
    } else {
      const blob = unb64(args.copy!.wrapped);
      const rawKey = await subtle().decrypt({ name: "AES-GCM", iv: blob.slice(0, 12), additionalData: await copyAad(args, me.userId) },
        await archiveKeyOf(me.userId, copyKey!), blob.slice(12));
      mk = await subtle().importKey("raw", rawKey, { name: "AES-GCM", length: 256 }, exportable, ["decrypt"]);
    }
    const pt = await subtle().decrypt({ name: "AES-GCM", iv: unb64(args.nonce), additionalData: bodyAad(conv, msg, args.senderId, env.e, env.s) }, mk, unb64(env.c));
    const raw = JSON.parse(td.decode(pt)) as Payload & { v?: number };
    return { payload: sanitizePayload(raw), senderKey: KEY_PREFIX + env.s, mediaKey: mk, via: wrapKey ? (wrapKey === me ? "current" : "previous") : "copy" };
  } catch {
    throw new DecryptError("corrupt");
  }
}

/**
 * Opens a message with this identity. Older messages open through a former key held on this device
 * (`me.previous`) or through the caller-supplied key copy; anything else is "not-for-device".
 */
export function decryptMessage(args: RowRef & { me: DeviceIdentity; copy?: KeyCopy | null }): Promise<Decrypted> {
  return openMessage(args, false);
}

/**
 * Re-wraps the key of a message this device can only open through a former key (or through a copy made
 * for a former key) so every device holding the current identity can open it. null when no copy is needed.
 */
export async function makeKeyCopy(args: RowRef & { me: DeviceIdentity; copy?: KeyCopy | null }): Promise<KeyCopy | null> {
  const opened = await openMessage(args, true);
  if (opened.via === "current" || (opened.via === "copy" && args.copy?.key_fingerprint === args.me.fingerprint)) return null;
  const iv = rand(12);
  const raw = await subtle().exportKey("raw", opened.mediaKey);
  const ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv, additionalData: await copyAad(args, args.me.userId) }, await archiveKeyOf(args.me.userId, args.me), raw));
  return { wrapped: b64(cat(iv, ct)), key_fingerprint: args.me.fingerprint };
}

function sanitizePayload(p: Payload): Payload {
  const out: Payload = {};
  if (typeof p.t === "string") out.t = p.t.slice(0, 4000);
  const m = p.m as MediaMeta | undefined;
  if (m && typeof m === "object" && ["image", "video", "audio", "file"].includes(m.kind)) {
    out.m = {
      kind: m.kind, name: String(m.name ?? "attachment").slice(0, 200), mime: String(m.mime ?? "application/octet-stream").slice(0, 100),
      size: Number(m.size) || 0, w: Number(m.w) || undefined, h: Number(m.h) || undefined, dur: Number(m.dur) || undefined,
    };
  }
  const r = p.r;
  if (r && typeof r === "object" && typeof r.id === "string" && typeof r.u === "string") out.r = { id: r.id.slice(0, 40), u: r.u.slice(0, 40), x: String(r.x ?? "").slice(0, 200) };
  return out;
}

export async function decryptMedia(mediaKey: CryptoKey, conversationId: string, messageId: string, nonce: string, data: ArrayBuffer): Promise<ArrayBuffer> {
  return subtle().decrypt({ name: "AES-GCM", iv: unb64(nonce), additionalData: mediaAad(conversationId, messageId) }, mediaKey, data);
}

/**
 * Safety number for a pair of beings: 12 groups of 5 digits. Each half is derived only from one being's
 * id and current public key (iterated SHA-512), so both devices show the same number when the keys match.
 */
export async function safetyNumber(a: { userId: string; publicText: string }, b: { userId: string; publicText: string }): Promise<string> {
  const half = async (p: { userId: string; publicText: string }) => {
    const parsed = parsePublicKey(p.publicText);
    if (parsed?.kind !== "ab1") throw new Error("no-key");
    let h = new Uint8Array(await subtle().digest("SHA-512", cat(te.encode(`${SCHEME}-safety|`), parsed.raw, te.encode(p.userId))));
    for (let i = 0; i < 512; i++) h = new Uint8Array(await subtle().digest("SHA-512", cat(h, parsed.raw)));
    const groups: string[] = [];
    for (let i = 0; i < 6; i++) {
      const c = h.subarray(i * 5, i * 5 + 5);
      const n = (((c[0] * 256 + c[1]) * 256 + c[2]) * 256 + c[3]) * 256 + c[4];
      groups.push(String(n % 100000).padStart(5, "0"));
    }
    return groups;
  };
  const [x, y] = [a, b].sort((p, q) => (p.userId < q.userId ? -1 : 1));
  return [...(await half(x)), ...(await half(y))].join(" ");
}
