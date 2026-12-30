// E2EE scheme "ab1" (src/features/messaging/crypto.ts) on Node's WebCrypto (globalThis.crypto.subtle).
// The IndexedDB keystore is out of scope; keys here live in memory only.
import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DecryptError, b64, decryptMedia, decryptMessage, encryptMessage, fingerprintOfText, generateDeviceKey, isUsableKey,
  parsePublicKey, safetyNumber, unb64, type DeviceIdentity,
} from "@/features/messaging/crypto";

const CONV = "c0000000-0000-4000-8000-000000000001";
const MSG = "m0000000-0000-4000-8000-000000000001";
let alice: DeviceIdentity, bob: DeviceIdentity, bobOtherDevice: DeviceIdentity, carol: DeviceIdentity;

before(async () => {
  [alice, bob, bobOtherDevice, carol] = await Promise.all([
    generateDeviceKey("alice"), generateDeviceKey("bob"), generateDeviceKey("bob"), generateDeviceKey("carol"),
  ]);
});

const send = (payload: { t?: string } = { t: "hello bob 👽" }, media: ArrayBuffer | null = null) =>
  encryptMessage({ conversationId: CONV, messageId: MSG, sender: alice, recipients: [{ userId: "bob", publicKey: bob.publicText }], payload, media });
const open = (ct: { ciphertext: string; nonce: string }, me: DeviceIdentity, over: Partial<{ conversationId: string; messageId: string; senderId: string; nonce: string; ciphertext: string }> = {}) =>
  decryptMessage({ conversationId: CONV, messageId: MSG, senderId: "alice", ciphertext: ct.ciphertext, nonce: ct.nonce, me, ...over });
const reason = (r: string) => (e: unknown) => e instanceof DecryptError && e.reason === r;

/** Flip one byte of a base64 field in the ab1 envelope. */
function tamper(ciphertext: string, field: "c" | "k" | "n"): string {
  const env = JSON.parse(ciphertext.slice(4)) as { c: string; r: { k: string; n: string }[] };
  const flip = (s: string) => { const a = unb64(s); a[a.length - 1] ^= 1; return b64(a); };
  if (field === "c") env.c = flip(env.c);
  else for (const r of env.r) r[field] = flip(r[field]);
  return "ab1:" + JSON.stringify(env);
}

describe("device keys", () => {
  it("publishes an uncompressed P-256 point as ab1:p256:<base64>", () => {
    assert.match(alice.publicText, /^ab1:p256:[A-Za-z0-9+/]+=*$/);
    const p = parsePublicKey(alice.publicText);
    assert.equal(p?.kind, "ab1");
    assert.equal(p?.kind === "ab1" && p.raw.length, 65);
    assert.ok(isUsableKey(alice.publicText));
  });
  it("keeps the private key non-extractable", async () => {
    assert.equal(alice.privateKey.extractable, false);
    await assert.rejects(globalThis.crypto.subtle.exportKey("pkcs8", alice.privateKey));
  });
  it("fingerprint is 16 bytes of hex and stable", async () => {
    assert.match(alice.fingerprint, /^[0-9a-f]{32}$/);
    assert.equal(await fingerprintOfText(alice.publicText), alice.fingerprint);
    assert.notEqual(alice.fingerprint, bob.fingerprint);
  });
  it("classifies legacy and invalid keys", () => {
    assert.equal(parsePublicKey(null), null);
    assert.equal(parsePublicKey("A".repeat(43) + "=")?.kind, "legacy");
    assert.equal(parsePublicKey("ab1:p256:" + b64(new Uint8Array(65)))?.kind, "invalid"); // not an uncompressed point
    assert.equal(parsePublicKey("ab1:p256:!!!")?.kind, "invalid");
    assert.equal(parsePublicKey("hello")?.kind, "invalid");
    assert.ok(!isUsableKey("A".repeat(43) + "="));
  });
  it("b64/unb64 round-trip buffers larger than one 32 KB chunk", () => {
    const data = globalThis.crypto.getRandomValues(new Uint8Array(60_000));
    assert.deepEqual(unb64(b64(data)), data);
  });
});

describe("encryptMessage / decryptMessage", () => {
  it("round-trips for the recipient and for the sender's own device", async () => {
    const ct = await send();
    assert.ok(ct.ciphertext.startsWith("ab1:"));
    assert.ok(!ct.ciphertext.includes("hello bob"));
    const forBob = await open(ct, bob);
    assert.equal(forBob.payload.t, "hello bob 👽");
    assert.equal(forBob.senderKey, alice.publicText);
    assert.equal((await open(ct, alice)).payload.t, "hello bob 👽");
  });
  it("wraps the message key once per recipient device fingerprint", async () => {
    const env = JSON.parse((await send()).ciphertext.slice(4)) as { r: { u: string; f: string }[] };
    assert.deepEqual(env.r.map((r) => [r.u, r.f]).sort(), [["alice", alice.fingerprint], ["bob", bob.fingerprint]].sort());
  });
  it("a being who is not a recipient cannot open it", async () => {
    await assert.rejects(open(await send(), carol), reason("not-for-device"));
  });
  it("the same account on another device (different key) cannot open it", async () => {
    await assert.rejects(open(await send(), bobOtherDevice), reason("not-for-device"));
  });
  it("a wrong private key under the right fingerprint fails authentication", async () => {
    const impostor: DeviceIdentity = { ...bob, privateKey: carol.privateKey };
    await assert.rejects(open(await send(), impostor), reason("corrupt"));
  });
  it("tampered body ciphertext fails", async () => {
    const ct = await send();
    await assert.rejects(open({ ...ct, ciphertext: tamper(ct.ciphertext, "c") }, bob), reason("corrupt"));
  });
  it("tampered wrapped key or wrap nonce fails", async () => {
    const ct = await send();
    await assert.rejects(open({ ...ct, ciphertext: tamper(ct.ciphertext, "k") }, bob), reason("corrupt"));
    await assert.rejects(open({ ...ct, ciphertext: tamper(ct.ciphertext, "n") }, bob), reason("corrupt"));
  });
  it("tampered body nonce fails", async () => {
    const ct = await send();
    const n = unb64(ct.nonce); n[0] ^= 1;
    await assert.rejects(open(ct, bob, { nonce: b64(n) }), reason("corrupt"));
  });
  it("AAD binding: the server cannot replay it as another message, conversation or sender", async () => {
    const ct = await send();
    await assert.rejects(open(ct, bob, { messageId: "m0000000-0000-4000-8000-000000000002" }), reason("corrupt"));
    await assert.rejects(open(ct, bob, { conversationId: "c0000000-0000-4000-8000-000000000002" }), reason("corrupt"));
    await assert.rejects(open(ct, bob, { senderId: "carol" }), reason("corrupt"));
  });
  it("a swapped static sender key fails (sender authentication)", async () => {
    const ct = await send();
    const env = JSON.parse(ct.ciphertext.slice(4)) as { s: string };
    env.s = carol.publicText.slice("ab1:p256:".length);
    await assert.rejects(open({ ...ct, ciphertext: "ab1:" + JSON.stringify(env) }, bob), reason("corrupt"));
  });
  it("legacy and malformed rows are reported, not thrown as crashes", async () => {
    await assert.rejects(open({ ciphertext: "legacy-nacl-box", nonce: "x" }, bob), reason("legacy"));
    await assert.rejects(open({ ciphertext: "ab1:{not json", nonce: "x" }, bob), reason("corrupt"));
    await assert.rejects(open({ ciphertext: 'ab1:{"v":2,"r":[]}', nonce: "x" }, bob), reason("corrupt"));
    await assert.rejects(decryptMessage({ conversationId: CONV, messageId: MSG, senderId: "alice", ciphertext: null, nonce: null, me: bob }), reason("legacy"));
  });
  it("refuses to encrypt to a recipient without an ab1 key", async () => {
    await assert.rejects(encryptMessage({
      conversationId: CONV, messageId: MSG, sender: alice, recipients: [{ userId: "bob", publicKey: "A".repeat(43) + "=" }], payload: { t: "x" },
    }), /recipient-has-no-key/);
  });
  it("sanitises the decrypted payload", async () => {
    const ct = await encryptMessage({
      conversationId: CONV, messageId: MSG, sender: alice, recipients: [{ userId: "bob", publicKey: bob.publicText }],
      payload: { t: "x".repeat(5000), m: { kind: "image", name: "n".repeat(300), mime: "image/png", size: 10, w: 2, h: 3 }, evil: "<script>" } as never,
    });
    const { payload } = await open(ct, bob);
    assert.equal(payload.t?.length, 4000);
    assert.equal(payload.m?.name.length, 200);
    assert.equal((payload as Record<string, unknown>).evil, undefined);
  });
});

describe("encrypted media", () => {
  it("round-trips with the message key, and tampering fails", async () => {
    const file = globalThis.crypto.getRandomValues(new Uint8Array(4096));
    const ct = await send({ t: "pic" }, file.buffer);
    assert.ok(ct.media);
    const { mediaKey } = await open(ct, bob);
    const plain = new Uint8Array(await decryptMedia(mediaKey, CONV, MSG, ct.media!.nonce, ct.media!.data.buffer));
    assert.deepEqual(plain, file);
    const bad = ct.media!.data.slice(); bad[10] ^= 1;
    await assert.rejects(decryptMedia(mediaKey, CONV, MSG, ct.media!.nonce, bad.buffer));
    await assert.rejects(decryptMedia(mediaKey, CONV, "m-other", ct.media!.nonce, ct.media!.data.buffer));
  });
});

describe("safetyNumber()", () => {
  it("is 12 groups of 5 digits and the same on both sides", async () => {
    const ab = await safetyNumber({ userId: "alice", publicText: alice.publicText }, { userId: "bob", publicText: bob.publicText });
    const ba = await safetyNumber({ userId: "bob", publicText: bob.publicText }, { userId: "alice", publicText: alice.publicText });
    assert.match(ab, /^(\d{5} ){11}\d{5}$/);
    assert.equal(ab, ba);
  });
  it("changes when a key changes", async () => {
    const a = await safetyNumber({ userId: "alice", publicText: alice.publicText }, { userId: "bob", publicText: bob.publicText });
    const b = await safetyNumber({ userId: "alice", publicText: alice.publicText }, { userId: "bob", publicText: bobOtherDevice.publicText });
    assert.notEqual(a, b);
  });
});

describe("groups and replies", () => {
  it("every member opens a group message, someone outside does not, and the quoted reply stays inside the ciphertext", async () => {
    const ct = await encryptMessage({
      conversationId: CONV, messageId: MSG, sender: alice, media: null,
      recipients: [{ userId: "bob", publicKey: bob.publicText }, { userId: "carol", publicKey: carol.publicText }],
      payload: { t: "Friday?", r: { id: MSG, u: "bob", x: "same place" } },
    });
    for (const me of [alice, bob, carol]) assert.deepEqual((await open(ct, me)).payload.r, { id: MSG, u: "bob", x: "same place" });
    await assert.rejects(open(ct, bobOtherDevice), reason("not-for-device"));
    assert.ok(!ct.ciphertext.includes("same place"));
  });
});
