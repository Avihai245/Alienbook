# Messaging encryption: multi-device design (QA-06)

Status: implemented on the local stack (migration `20261130000600_messaging_keys.sql`). Scope: direct messages and groups (§0).
Code: `src/features/messaging/{crypto,backup,keystore,archive,useDeviceKey,KeySetup,EncryptionPanel}.ts(x)`.
Tests: `tests/unit/backup.test.ts`, `tests/unit/crypto.test.ts`, `supabase/tests/messaging_keys.test.sql`.

## 0. What Chat covers today (`20261230200000_chat_plus.sql`)

- **Direct messages and groups are end-to-end encrypted** with the same `ab1` envelope: every message has its own key,
  wrapped once for each member who has published one. Members without a key are named in the chat and cannot read it.
  A new group member only gets what is sent after they joined (RLS), a removed one is out of the next message.
  Group names, membership and the lines about it are visible to the server.
- **Channels are not encrypted.** They are public broadcasts, and the client says so. The official one
  (`alienbook`, "Alienbook Chat") is followed by every new account and carries the welcome message.
- **No gate.** Chat opens at once. Saving a recovery code is asked for in a banner after the first chat, not before it;
  until then the history lives on that device only.
- **Delete for everyone** wipes ciphertext, nonce and attachment reference and leaves a mark. **Disappearing messages**:
  the database stamps `expires_at`, stops serving the row at that moment and deletes it within 15 minutes.
- **Replies** carry the quoted excerpt inside the encrypted payload (`r`).
- **Notifications** are empty web pushes: no name, no text, no ids. The browser maker learns that something arrived. The service worker then asks `/api/push` what kind it was (chat, activity or the daily reminder) and gets one word and a count.
- **Translate** uses the browser's own translator when there is one. Otherwise that single message is sent to the
  `translate` function after the reader agrees; it is not stored. **Ask Ali** hands the text over inside the tab
  (sessionStorage), never in a URL.

## 1. The problem

Messages are end-to-end encrypted with scheme `ab1` (P-256 ECDH + HKDF-SHA-256 + AES-256-GCM, see the header of
`crypto.ts`). A being has **one identity key pair**. The public half is in `user_keys`; the private half was a
non-extractable WebCrypto key in one browser's IndexedDB. A second browser or phone could only "set up
encryption on this device", which replaced the key: history unreadable there, the first device locked out of
new messages, and every contact shown a safety-number change (QA-06, launch blocker).

## 2. Options considered

| | (a) Encrypted backup of the identity key | (b) Per-device keys, sender fan-out | (c) Hybrid |
|---|---|---|---|
| New device reads **old** history | Yes: it holds the same key | No. A new device key cannot open messages wrapped before it existed, unless another device is online to re-wrap them or the history is also backed up (which is option a again) | Yes, with both mechanisms |
| First device keeps working | Yes | Yes | Yes |
| Contacts' safety number | Unchanged on restore; changes only on an explicit reset | Changes (or must be re-verified) whenever a device is added, unless device keys are cross-signed by an identity key | Unchanged if cross-signed |
| Server can add a ghost device | No device list exists; the only key is the one in the safety number | **Yes, unless** device lists are signed by an identity key and clients verify the signature: this is the hard part of the design, and it is the same class of bug as C-1 (hidden third recipient) | As (b) |
| Revoke one lost device | Not individually: reset the key (contacts see it) | Yes | Yes |
| Compromise of one device | Exposes the identity key, hence all history (already true today: no forward secrecy in `ab1`) | Exposes what that device received | As (b) |
| Wire format / database | Unchanged (`ab1` envelopes, `user_keys` one row per being) | New envelope with N wraps per member device, device table, signed device lists, changes to `get_inbox`, `start_conversation` and the C-1 client guard | Largest |
| Needs a secret the user must keep | Yes (recovery code) | No, but needs an online, unlocked existing device to approve and to transfer history | Both |

**Decision: (a)**, with a generated high-entropy **recovery code** as the default and an optional strong
**passphrase** as a second slot.

Reasons:
1. It is the only option that meets the stated requirement on its own: *a new device restores the same identity,
   reads the full history, nobody is locked out, and contacts see no safety-number change*. (b) cannot give
   history without either an online sibling device or a backup.
2. It does not touch the message format, `user_keys`, `get_inbox`, `start_conversation` or the membership guard,
   so the C-1 / M-9 fixes are structurally untouched: a DM still has exactly two members and one key each.
3. (b) moves trust to a server-held device list. Doing that safely needs signed device lists and a verification
   UX; getting it slightly wrong lets the server (or anyone who can write the table) read messages. That is too
   much new attack surface for a launch fix.
4. The security level of (a) is set by the backup secret, and a generated 150-bit code makes that as strong as
   the key itself. No weak-password risk by default.

What (a) does not give (accepted, documented in §8): per-device revocation and forward secrecy. Both belong to
a future `ab2` scheme (per-device keys cross-signed by this same identity key, plus a ratchet); the identity key
and its backup introduced here are the foundation that design would build on, so nothing here is throw-away.

## 3. Design

### 3.1 Identity key
- Generated in the browser as an **extractable** P-256 pair only for the moment of creation. Its JWK form
  (`IdentitySecret {v, d, x, y, createdAt, prev[]}`) is immediately
  1. imported again as a **non-extractable** `CryptoKey` (used for all messaging), and
  2. sealed with a fresh non-extractable AES-256-GCM key (`DeviceSeal`) kept next to it in IndexedDB.
  The seal exists so a device that already has the key can create a *new* recovery code without the old one
  ("I lost my code but I am still signed in on my laptop" loses nothing). Plaintext key material is never stored
  and never leaves the device.
- `prev[]` lists fingerprints of the being's former identity keys. It travels inside the encrypted backup, so
  it is authenticated, and lets a restored device recognise its own older messages.

### 3.2 Backup blob (scheme `abk1`, version 1)
```
secret  = recovery code (canonical 32 chars)  |  NFKC-normalised passphrase
master  = PBKDF2-HMAC-SHA-256(secret, salt[16], iter)            iter: code 10 000, passphrase 600 000
auth    = HKDF-SHA-256(master, salt, "abk1 auth|<uid>|<method>")  -> sent to the server, stored as SHA-256(auth)
enc     = HKDF-SHA-256(master, salt, "abk1 enc|<uid>|<method>")   -> AES-256-GCM key, never leaves the device
blob    = "abk1:" + JSON{v, n, c},  c = AES-GCM(enc, n, JSON(IdentitySecret),
                                      AAD = "abk1|uid|method|version|alg|iter|salt|key fingerprint")
```
- **Recovery code**: 30 random Crockford-base32 characters (150 bits from `crypto.getRandomValues`, unbiased)
  + 2 checksum characters, shown as 8 groups of 4. Guessing it is infeasible online or offline, so its work
  factor is irrelevant (10 000 rounds keeps restore instant on phones).
- **Passphrase** (optional): at least 14 characters, 8 distinct, not a common password / sequence / repetition,
  not containing the handle or e-mail name; stretched with 600 000 PBKDF2 rounds (current OWASP figure for
  PBKDF2-SHA-256). PBKDF2 is used because it is the only password KDF in WebCrypto; see §3.4 for how it is replaced.
- The AAD binds the blob to its owner, slot, KDF parameters and public key: changing any of them, or moving the
  blob to another account or slot, makes decryption fail.
- `auth` and `enc` are independent HKDF outputs. The server sees `auth` in transit and stores only its hash;
  neither helps to compute `enc`.

### 3.3 Server (`20261130000600_messaging_keys.sql`)
- `public.key_backups (user_id, method, version, kdf jsonb, key_fingerprint, auth_hash, ciphertext, …)`,
  primary key `(user_id, method)`: at most two rows per being. `on delete cascade` from `profiles`.
- RLS on; **no** table privilege for `anon` or `service_role`; `authenticated` has a column-level `SELECT` on
  metadata only (`method, version, kdf, key_fingerprint, timestamps`) under an owner-only policy. `ciphertext`
  and `auth_hash` are not selectable by anyone through the API.
- `key_backup_put(method, version, kdf, auth, ciphertext, key_fingerprint)`: owner only; validates the versioned
  KDF parameters (`private.key_backup_kdf_ok`), sizes (blob 32–4096 chars, `abk1:` prefix, kdf ≤ 512 bytes with
  exactly three known fields), requires the fingerprint to equal the key the caller currently publishes, 30 writes/day.
- `key_backup_fetch(method, auth)`: releases the blob only when `SHA-256(auth)` matches. Any failure (wrong
  token, malformed token, other slot, no backup at all) returns the identical `{"ok": false}` and records an
  attempt; after 10 failures per hour or 30 per day the function refuses (`PT429`) even for a right token.
  A stolen session therefore cannot download a passphrase-protected blob for offline guessing.
- `key_backup_remove(method?)`: owner only.
- Trigger on `user_keys`: when the published key changes (a reset) or is deleted, backups of the previous key
  are deleted in the same transaction. A backup therefore always belongs to the published key.
- `public.message_key_copies` (see §3.6): owner-only RLS, fixed-size opaque values.
- No `admin_*` / admin-console function references either table (checked by the SQL test); neither table is in
  a realtime publication; nothing is logged by these functions.

### 3.4 KDF versioning
`version` + `kdf {alg, iter, salt}` are stored per row and bound into the AAD. The client has a floor per method
(`KDF_ITERATIONS`) and a ceiling, and **refuses** (`BackupError("unsupported")`) any version, algorithm or
iteration count outside them, so a tampered row cannot make it derive a cheap `auth` from a real passphrase.
To raise the cost or switch to Argon2id (WASM): add version 2 to `backup.ts` and to `key_backup_kdf_ok` /
`key_backups_version_check`; version-1 rows keep working, and any device that holds the seal can re-seal
the key under the new version without the being re-entering anything (that migration step is not written yet; there is no version 2).

### 3.5 Flows
| Flow | What happens | Identity key | Contacts see |
|---|---|---|---|
| First setup (first device) | Key is created and published; the chat list later asks to **Save your recovery code**: copy / download, tick "I saved it", type the last 4 characters. The backup is uploaded only then. "Skip for now" is possible after an explicit warning (single-device mode, banner stays in the chat list) | new | nothing (first key) |
| New device | **Restore your encrypted messages** → code (or passphrase) → the client derives `auth`, fetches the blob, decrypts, checks that the private key matches the *published* public key, stores it non-extractable + sealed | **unchanged** | **nothing** |
| Wrong code | Malformed, mistyped, wrong, rotated-away code, wrong passphrase, tampered blob: one message, "That didn't work. Check your recovery code or passphrase and try again." | unchanged | nothing |
| New recovery code (rotate) | On a device that has the key: new code shown and confirmed, slot replaced; the old code stops working | unchanged | nothing |
| Add / change / remove passphrase | Second slot, same key | unchanged | nothing |
| Remove backup | Rows deleted; set-up devices keep working; new devices cannot restore until a new code exists | unchanged | nothing |
| "I lost my code" (and no device left) | Explicit screen listing the consequences + checkbox → new key published, old backups deleted by the trigger, then the save-code step for the new key | **replaced** | **"safety number changed"** banner, new number. The notice is kept in the viewer's local trust store until dismissed (or the new number is verified), so it survives reloads |
| Key exists elsewhere, no backup yet | Instructions to create a code on the working device, "check again", or reset | — | — |
| Pre-existing device (key made before this change, not exportable) | "Turn on multi-device": creates a new exportable key, keeps the old one on that device | replaced once | one safety-number change |

### 3.6 Older history after a key change (`message_key_copies`)
A reset or the one-time upgrade leaves messages that are wrapped only for the former key. A device that still
holds that former key (it is kept in IndexedDB as `previous`) re-wraps the per-message AES key for the current
identity, once, in the background (`archive.ts`):
```
AK   = HKDF-SHA-256(ECDH(identity private, identity public), salt = SHA-256("ab1|archive"), info = "ab1 archive|uid|fp")
copy = nonce || AES-GCM(AK, nonce, MK, AAD = "ab1|copy|conv|msg|uid|sender|SHA-256(ciphertext|nonce)")
```
Only a holder of the identity private key can derive `AK`; the AAD pins each copy to one exact message row.
Result: after a reset on a new phone, restoring the *new* key on the old laptop makes the whole history
readable again on every device. If no device holds the old key any more, the old history is gone (this is the
cost of losing the code, and the reset screen says so).

## 4. Threat model

Assets: message plaintext, attachment plaintext, the identity private key, the recovery code / passphrase.

| Adversary | Can | Cannot |
|---|---|---|
| Database reader (leak, SQL injection, backup tape, curious staff with SQL) | See ciphertext, public keys, backup blobs, `auth_hash`, KDF salts, who talks to whom and when | Read messages or keys. Recovery-code backups: 2^150 guesses. Passphrase backups: offline guessing at 600 000 PBKDF2 rounds per guess against `auth_hash` or the blob — this is why the code is the default, the passphrase is optional, and its rules are strict |
| Staff through the product (admin console, support desk) | Nothing: no admin RPC reads these tables; RLS gives staff no extra rows; `service_role` has no table privilege | Read blobs, tokens, key copies or messages |
| Malicious or compromised server (active) | Deny service; delete backups; serve a wrong blob (detected: AEAD + AAD + public-key match); replace a being's published key (pre-existing limit of `ab1`: contacts get the safety-number change, verified contacts lose the mark); lower KDF parameters in a row (refused by the client floor) | Decrypt, forge a backup that restores a key of its choice without the code, add a hidden recipient (C-1 guard unchanged), move or replay ciphertext between rows |
| Stolen session (XSS-free cookie theft, borrowed unlocked browser profile without the key) | Read metadata; delete the backup; reset the key (visible to contacts) | Fetch a blob without knowing the secret (`auth` required, 10 tries/hour), read history |
| Thief of an unlocked, set-up device | Read messages on that device (as before) and create a new recovery code from it | — (this is the same exposure as before; OS-level protection is the control) |
| Someone who finds the recovery code | Still needs the account sign-in (the blob is released only to the owner's session) | Use the code alone |
| Network attacker | Nothing beyond TLS | — |

Other properties:
- **Tampering is detected** at every layer: message envelopes (unchanged), backup blobs (AES-GCM with bound
  AAD, then `identityFromSecret` proves the private key answers for the published public key), key copies (AAD
  bound to row and ciphertext hash).
- **No secret material in logs**: the SQL functions raise fixed messages and never echo arguments; the client
  never writes codes, passphrases, tokens or key material to the console, to storage in clear, or to URLs. The
  code is rendered once and held only in component state until the step closes.
- **Constant error**: one client message for every secret-related failure, one server answer for every failed fetch.
- **Account deletion** removes backups and key copies (FK cascade; tested through `delete_my_account`).

## 5. What the server stores for a being with a backup
`key_backups`: method, version, `{alg, iter, salt}`, key fingerprint, SHA-256 of the proof token, the encrypted
blob (≈340 characters), timestamps. `export_my_data` (Profile workstream) lists the metadata only.

## 6. Operational notes
- Settings (private): `limits.key_backup_attempts_per_hour` (10), `…_per_day` (30), `limits.key_backup_changes_per_day` (30).
- Rollback (`supabase/rollback/20261130000600_messaging_keys.down.sql`) removes the functions, trigger, policies
  and grants and keeps both tables (unreachable) so re-applying the migration restores every backup.
  A client built from this version against a rolled-back database shows an error in Chat; roll the client back too.
- Database logging: the RPC arguments (proof token, blob) must not reach server logs. The local stack logs
  `log_statement = ddl`, `log_parameter_max_length_on_error = 0` (checked 2026-11-29), so neither a successful
  nor a failing `key_backup_*` call writes its parameters. Keep these values on production (do not turn on
  `log_statement = all` / `mod` or parameter logging). Even if a proof token leaked, it only lets that being's
  own session download a blob it still cannot open (`auth` and `enc` are independent HKDF outputs).
- Support script for "I lost my code": if any device still opens Chat → Encryption and devices → New recovery
  code. Otherwise only the reset path exists; staff cannot help, by design.

## 7. Verification
See the workstream report; the reproducible parts are `npm test`, `npm run test:rls` and
the two-device Playwright script described there.

## 8. Limits and follow-ups
- No per-device revocation: a lost *unlocked* device means resetting the key (contacts see it). No forward secrecy.
- Passphrase backups are only as strong as the passphrase against someone who has the database.
- A being who skips the backup stays single-device (banner in the chat list until a code is created).
- Devices whose key predates this change must do the one-time upgrade (one safety-number change).
- Group conversations are not offered in the product; the design carries over unchanged (one identity key per member).
- Trust state (keys seen per contact, "verified" marks, unacknowledged safety-number changes) is kept per
  device in IndexedDB, not in the backup: a freshly restored device starts with the contact's current key as
  its baseline and does not show a change that happened before it was set up.
- Read state syncs between a being's devices while Chat is open; the navigation badge on other screens catches up on focus or on the next message.
