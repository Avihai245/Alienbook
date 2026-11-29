// Identity key backup, scheme "abk1" (src/features/messaging/backup.ts), and key copies for older history
// (crypto.ts), on Node's WebCrypto. Storage and network are out of scope: these are the pure functions.
import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DecryptError, b64, decryptMessage, encryptMessage, generateIdentity, identityFromSecret, makeKeyCopy, ownFingerprints, safetyNumber, unb64,
  type DeviceIdentity, type IdentitySecret,
} from "@/features/messaging/crypto";
import {
  BACKUP_VERSION, BackupError, KDF_ITERATIONS, KDF_MAX_ITERATIONS, assertKdf, deriveBackupKeys, formatRecoveryCode, generateRecoveryCode, newKdf,
  normalizePassphrase, openBackup, openDeviceSeal, parseRecoveryCode, passphraseProblems, sealBackup, sealForDevice, type KdfParams, type SealedBackup,
} from "@/features/messaging/backup";

const UID = "a0000000-0000-4000-8000-00000000000a";
const CONV = "c0000000-0000-4000-8000-000000000001";
const reason = (r: string) => (e: unknown) => e instanceof BackupError && e.reason === r;
const locked = (r: string) => (e: unknown) => e instanceof DecryptError && e.reason === r;

let laptop: DeviceIdentity, secret: IdentitySecret, bob: DeviceIdentity;
let code: string, canonical: string, sealed: SealedBackup;

/** What a new device does: derive from the typed secret and the stored parameters, then open the blob. */
async function restore(typed: string, b: SealedBackup = sealed, over: Partial<{ userId: string; fingerprint: string; kdf: KdfParams; ciphertext: string }> = {}) {
  const c = b.method === "code" ? await parseRecoveryCode(typed) : normalizePassphrase(typed);
  if (!c) throw new BackupError("wrong");
  const kdf = over.kdf ?? b.kdf;
  const keys = await deriveBackupKeys(c, over.userId ?? UID, b.method, b.version, kdf);
  const s = await openBackup({ ciphertext: over.ciphertext ?? b.ciphertext, version: b.version, kdf, key_fingerprint: over.fingerprint ?? b.key_fingerprint, userId: over.userId ?? UID, method: b.method, enc: keys.enc });
  return { auth: keys.auth, identity: await identityFromSecret(over.userId ?? UID, s) };
}
function tamperBlob(ciphertext: string, field: "c" | "n"): string {
  const blob = JSON.parse(ciphertext.slice(5)) as { v: number; n: string; c: string };
  const a = unb64(blob[field]); a[0] ^= 1; blob[field] = b64(a);
  return "abk1:" + JSON.stringify(blob);
}

before(async () => {
  ({ identity: laptop, secret } = await generateIdentity(UID));
  bob = (await generateIdentity("bob")).identity;
  code = await generateRecoveryCode();
  canonical = (await parseRecoveryCode(code))!;
  sealed = await sealBackup({ identitySecret: secret, fingerprint: laptop.fingerprint, userId: UID, method: "code", secret: canonical });
});

describe("recovery code", () => {
  it("is 8 groups of 4 Crockford base32 characters (150 random bits + checksum)", () => {
    assert.match(code, /^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/);
    assert.equal(canonical.length, 32);
    assert.equal(formatRecoveryCode(canonical), code);
  });
  it("is different every time", async () => {
    const many = await Promise.all(Array.from({ length: 50 }, () => generateRecoveryCode()));
    assert.equal(new Set(many).size, 50);
  });
  it("accepts lower case, spaces and look-alike characters", async () => {
    assert.equal(await parseRecoveryCode(code.toLowerCase().replace(/-/g, " ")), canonical);
    assert.equal(await parseRecoveryCode(code.replace(/0/g, "O").replace(/1/g, "l")), canonical);
  });
  it("rejects a typo, a short code and other text before anything is derived", async () => {
    const i = code[0] === "7" ? "8" : "7";
    assert.equal(await parseRecoveryCode(i + code.slice(1)), null);
    assert.equal(await parseRecoveryCode(code.slice(0, -1)), null);
    assert.equal(await parseRecoveryCode("correct horse battery staple"), null);
    assert.equal(await parseRecoveryCode(""), null);
  });
});

describe("backup round trip", () => {
  it("stores no key material in clear and stays within the server's size limit", () => {
    assert.match(sealed.ciphertext, /^abk1:/);
    assert.ok(sealed.ciphertext.length <= 4096);
    for (const part of [secret.d, secret.x, secret.y, canonical]) assert.ok(!JSON.stringify(sealed).includes(part));
    assert.match(sealed.auth, /^[A-Za-z0-9+/]{43}=$/);
    assert.equal(sealed.key_fingerprint, laptop.fingerprint);
  });
  it("restores the same identity on a new device: same public key, same safety number", async () => {
    const phone = (await restore(code)).identity;
    assert.equal(phone.publicText, laptop.publicText);
    assert.equal(phone.fingerprint, laptop.fingerprint);
    assert.equal(phone.privateKey.extractable, false);
    const pair = (me: DeviceIdentity) => safetyNumber({ userId: UID, publicText: me.publicText }, { userId: "bob", publicText: bob.publicText });
    assert.equal(await pair(phone), await pair(laptop));
  });
  it("derives the same proof token the laptop registered", async () => {
    assert.equal((await restore(code)).auth, sealed.auth);
  });
  it("lets the restored device read the history and send, while the first device keeps working", async () => {
    const phone = (await restore(code)).identity;
    const fromBob = await encryptMessage({ conversationId: CONV, messageId: "m1", sender: bob, recipients: [{ userId: UID, publicKey: laptop.publicText }], payload: { t: "before the phone existed" } });
    const mine = await encryptMessage({ conversationId: CONV, messageId: "m2", sender: laptop, recipients: [{ userId: "bob", publicKey: bob.publicText }], payload: { t: "sent from the laptop" } });
    for (const me of [phone, laptop]) {
      assert.equal((await decryptMessage({ conversationId: CONV, messageId: "m1", senderId: "bob", ciphertext: fromBob.ciphertext, nonce: fromBob.nonce, me })).payload.t, "before the phone existed");
      assert.equal((await decryptMessage({ conversationId: CONV, messageId: "m2", senderId: UID, ciphertext: mine.ciphertext, nonce: mine.nonce, me })).payload.t, "sent from the laptop");
    }
    const fromPhone = await encryptMessage({ conversationId: CONV, messageId: "m3", sender: phone, recipients: [{ userId: "bob", publicKey: bob.publicText }], payload: { t: "sent from the phone" } });
    for (const me of [bob, laptop]) {
      const d = await decryptMessage({ conversationId: CONV, messageId: "m3", senderId: UID, ciphertext: fromPhone.ciphertext, nonce: fromPhone.nonce, me });
      assert.equal(d.payload.t, "sent from the phone");
      assert.equal(d.senderKey, laptop.publicText); // bob sees the key he already knows
    }
  });
  it("works with a passphrase slot too, with its own token and key", async () => {
    const pass = "violet kettle orbit 42 marmalade";
    const b = await sealBackup({ identitySecret: secret, fingerprint: laptop.fingerprint, userId: UID, method: "passphrase", secret: normalizePassphrase(pass) });
    assert.equal(b.kdf.iter, 600_000);
    const r = await restore(`  ${pass} `, b);
    assert.equal(r.identity.publicText, laptop.publicText);
    assert.equal(r.auth, b.auth);
    await assert.rejects(restore("violet kettle orbit 42 marmalada", b), reason("wrong"));
  });
});

describe("wrong secret", () => {
  it("another valid recovery code derives a different token and cannot open the blob", async () => {
    const other = await generateRecoveryCode();
    const keys = await deriveBackupKeys((await parseRecoveryCode(other))!, UID, "code", sealed.version, sealed.kdf);
    assert.notEqual(keys.auth, sealed.auth);
    await assert.rejects(restore(other), reason("wrong"));
  });
  it("fails the same way for a mistyped code", async () => {
    const i = code[5] === "7" ? "8" : "7";
    await assert.rejects(restore(code.slice(0, 5) + i + code.slice(6)), reason("wrong"));
  });
  it("the proof token says nothing about the encryption key (independent derivations)", async () => {
    const a = await deriveBackupKeys(canonical, UID, "code", sealed.version, sealed.kdf);
    const otherUser = await deriveBackupKeys(canonical, "someone-else", "code", sealed.version, sealed.kdf);
    assert.notEqual(a.auth, otherUser.auth);
    assert.equal(a.enc.extractable, false);
    assert.deepEqual(a.enc.usages.slice().sort(), ["decrypt", "encrypt"]);
  });
});

describe("tampering", () => {
  it("rejects a blob with a flipped ciphertext or nonce byte", async () => {
    await assert.rejects(restore(code, sealed, { ciphertext: tamperBlob(sealed.ciphertext, "c") }), reason("wrong"));
    await assert.rejects(restore(code, sealed, { ciphertext: tamperBlob(sealed.ciphertext, "n") }), reason("wrong"));
    await assert.rejects(restore(code, sealed, { ciphertext: "abk1:{}" }), reason("wrong"));
    await assert.rejects(restore(code, sealed, { ciphertext: sealed.ciphertext.slice(5) }), reason("wrong"));
  });
  it("rejects changed KDF parameters, owner or key fingerprint (all bound as associated data)", async () => {
    await assert.rejects(restore(code, sealed, { kdf: { ...sealed.kdf, iter: sealed.kdf.iter + 1 } }), reason("wrong"));
    await assert.rejects(restore(code, sealed, { kdf: { ...sealed.kdf, salt: newKdf("code").salt } }), reason("wrong"));
    await assert.rejects(restore(code, sealed, { userId: "b0000000-0000-4000-8000-00000000000b" }), reason("wrong"));
    await assert.rejects(restore(code, sealed, { fingerprint: bob.fingerprint }), reason("wrong"));
  });
  it("rejects a blob moved to the other slot", async () => {
    const keys = await deriveBackupKeys(canonical, UID, "code", sealed.version, sealed.kdf);
    await assert.rejects(openBackup({ ciphertext: sealed.ciphertext, version: sealed.version, kdf: sealed.kdf, key_fingerprint: sealed.key_fingerprint, userId: UID, method: "passphrase", enc: keys.enc }),
      (e: unknown) => e instanceof BackupError);
  });
  it("rejects a secret whose private and public halves don't belong together", async () => {
    const other = (await generateIdentity("x")).secret;
    await assert.rejects(identityFromSecret(UID, { ...secret, x: other.x, y: other.y }), /invalid-identity/);
    await assert.rejects(identityFromSecret(UID, { ...secret, d: "AAAA" }), /invalid-identity/);
    await assert.rejects(identityFromSecret(UID, { ...secret, v: 2 } as unknown as IdentitySecret), /invalid-identity/);
  });
});

describe("KDF versioning", () => {
  const ok: KdfParams = { alg: "pbkdf2-sha256", iter: 600_000, salt: b64(new Uint8Array(16)) };
  it("new backups use version 1, PBKDF2-SHA-256, a fresh 16-byte salt and the method's work factor", () => {
    assert.equal(BACKUP_VERSION, 1);
    const a = newKdf("passphrase"), b = newKdf("passphrase");
    assert.deepEqual({ alg: a.alg, iter: a.iter, len: unb64(a.salt).length }, { alg: "pbkdf2-sha256", iter: 600_000, len: 16 });
    assert.notEqual(a.salt, b.salt);
    assert.equal(newKdf("code").iter, KDF_ITERATIONS.code);
    assert.equal(sealed.version, 1);
  });
  it("refuses a version it does not know", async () => {
    assert.throws(() => assertKdf("code", 2, ok), reason("unsupported"));
    assert.throws(() => assertKdf("code", 0, ok), reason("unsupported"));
    await assert.rejects(deriveBackupKeys(canonical, UID, "code", 2, sealed.kdf), reason("unsupported"));
  });
  it("refuses parameters weaker than its floor, so a tampered row cannot downgrade the work factor", async () => {
    assert.doesNotThrow(() => assertKdf("passphrase", 1, ok));
    assert.throws(() => assertKdf("passphrase", 1, { ...ok, iter: 599_999 }), reason("unsupported"));
    assert.throws(() => assertKdf("code", 1, { ...ok, iter: KDF_ITERATIONS.code - 1 }), reason("unsupported"));
    assert.throws(() => assertKdf("code", 1, { ...ok, iter: 1 }), reason("unsupported"));
    await assert.rejects(deriveBackupKeys("some long passphrase here", UID, "passphrase", 1, { ...ok, iter: 1000 }), reason("unsupported"));
  });
  it("refuses absurd or malformed parameters", () => {
    assert.throws(() => assertKdf("code", 1, { ...ok, iter: KDF_MAX_ITERATIONS + 1 }), reason("unsupported"));
    assert.throws(() => assertKdf("code", 1, { ...ok, iter: 600_000.5 }), reason("unsupported"));
    assert.throws(() => assertKdf("code", 1, { ...ok, alg: "md5" } as unknown as KdfParams), reason("unsupported"));
    assert.throws(() => assertKdf("code", 1, { ...ok, salt: b64(new Uint8Array(8)) }), reason("unsupported"));
    assert.throws(() => assertKdf("code", 1, { ...ok, salt: "not base64 !!" }), reason("unsupported"));
    assert.throws(() => assertKdf("code", 1, null as unknown as KdfParams), reason("unsupported"));
  });
});

describe("passphrase rules", () => {
  it("accepts a long phrase of unrelated words", () => {
    assert.deepEqual(passphraseProblems("violet kettle orbit 42 marmalade"), []);
  });
  it("rejects short, common, repetitive, sequential and personal passphrases", () => {
    for (const weak of ["hunter2", "password123456", "aaaaaaaaaaaaaaaaaa", "abcabcabcabcabcabc", "qwertyuiop1234567", "Password2026!!"]) {
      assert.ok(passphraseProblems(weak).length > 0, weak);
    }
    assert.ok(passphraseProblems("zorblax likes green tea a lot", { handle: "zorblax" }).length > 0);
    assert.ok(passphraseProblems("my mail is ada.lovelace ok then", { email: "ada.lovelace@example.com" }).length > 0);
  });
});

describe("device seal", () => {
  it("keeps the exportable secret encrypted under a non-extractable key, bound to the being and the key", async () => {
    const seal = await sealForDevice(secret, UID, laptop.fingerprint);
    assert.equal(seal.key.extractable, false);
    assert.ok(!Buffer.from(seal.data).toString("latin1").includes(secret.d));
    assert.deepEqual(await openDeviceSeal(seal, UID, laptop.fingerprint), secret);
    await assert.rejects(openDeviceSeal(seal, "someone-else", laptop.fingerprint));
    await assert.rejects(openDeviceSeal(seal, UID, bob.fingerprint));
  });
});

describe("key reset and older history", () => {
  const row = (id: string, m: { ciphertext: string; nonce: string }, senderId: string) => ({ conversationId: CONV, messageId: id, senderId, ciphertext: m.ciphertext, nonce: m.nonce });

  it("a reset makes a different identity: new safety number, and a device without the old key cannot read old messages", async () => {
    const old = await encryptMessage({ conversationId: CONV, messageId: "old1", sender: bob, recipients: [{ userId: UID, publicKey: laptop.publicText }], payload: { t: "from before the reset" } });
    const { identity: fresh, secret: freshSecret } = await generateIdentity(UID, [laptop.fingerprint]);
    assert.notEqual(fresh.fingerprint, laptop.fingerprint);
    assert.deepEqual(freshSecret.prev, [laptop.fingerprint]);
    const pair = (me: DeviceIdentity) => safetyNumber({ userId: UID, publicText: me.publicText }, { userId: "bob", publicText: bob.publicText });
    assert.notEqual(await pair(fresh), await pair(laptop));
    await assert.rejects(decryptMessage({ ...row("old1", old, "bob"), me: fresh }), locked("not-for-device"));
    // The old backup does not unlock the new identity's history either: it restores the old key.
    assert.equal((await restore(code)).identity.fingerprint, laptop.fingerprint);
    assert.ok(ownFingerprints(fresh).includes(laptop.fingerprint));
  });

  it("a device that kept the old key copies old message keys so restored devices can read them", async () => {
    const old = await encryptMessage({ conversationId: CONV, messageId: "old2", sender: bob, recipients: [{ userId: UID, publicKey: laptop.publicText }], payload: { t: "older history" } });
    const { identity: next, secret: nextSecret } = await generateIdentity(UID, [laptop.fingerprint]);
    const upgraded: DeviceIdentity = { ...next, previous: [{ privateKey: laptop.privateKey, publicText: laptop.publicText, fingerprint: laptop.fingerprint }] };
    // the upgraded device still reads it directly
    assert.equal((await decryptMessage({ ...row("old2", old, "bob"), me: upgraded })).via, "previous");
    const copy = await makeKeyCopy({ ...row("old2", old, "bob"), me: upgraded });
    assert.ok(copy);
    assert.equal(copy.key_fingerprint, next.fingerprint);
    assert.match(copy.wrapped, /^[A-Za-z0-9+/]{80}$/);

    const phone = await identityFromSecret(UID, nextSecret); // restored from the new backup: no old key
    await assert.rejects(decryptMessage({ ...row("old2", old, "bob"), me: phone }), locked("not-for-device"));
    const d = await decryptMessage({ ...row("old2", old, "bob"), me: phone, copy });
    assert.deepEqual([d.payload.t, d.via, d.senderKey], ["older history", "copy", bob.publicText]);

    // a copy is pinned to its row: another message, another sender or an altered ciphertext is refused
    const other = await encryptMessage({ conversationId: CONV, messageId: "old3", sender: bob, recipients: [{ userId: UID, publicKey: laptop.publicText }], payload: { t: "another" } });
    await assert.rejects(decryptMessage({ ...row("old3", other, "bob"), me: phone, copy }), locked("corrupt"));
    await assert.rejects(decryptMessage({ ...row("old2", old, "mallory"), me: phone, copy }), locked("corrupt"));
    const flipped = unb64(copy.wrapped); flipped[20] ^= 1;
    await assert.rejects(decryptMessage({ ...row("old2", old, "bob"), me: phone, copy: { ...copy, wrapped: b64(flipped) } }), locked("corrupt"));
    // someone else's identity cannot open it
    await assert.rejects(decryptMessage({ ...row("old2", old, "bob"), me: { ...bob, userId: UID }, copy: { ...copy, key_fingerprint: bob.fingerprint } }), locked("corrupt"));
  });

  it("makes no copy for messages the current key already opens", async () => {
    const m = await encryptMessage({ conversationId: CONV, messageId: "new1", sender: bob, recipients: [{ userId: UID, publicKey: laptop.publicText }], payload: { t: "current" } });
    assert.equal(await makeKeyCopy({ ...row("new1", m, "bob"), me: laptop }), null);
  });
});
