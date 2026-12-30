# 03 — Security, permissions & RLS

## Principles
1. Every rule is enforced in Postgres (RLS policies, column privileges, triggers, SECURITY DEFINER RPCs that check `auth.uid()`); the UI only mirrors it.
2. Least privilege: `anon` has SELECT only; `authenticated` has column-scoped INSERT/UPDATE; TRUNCATE/TRIGGER/REFERENCES revoked; counters, timestamps, moderation fields and authorship cannot be written by clients.
3. Server-owned facts: `created_at`, counters, `reply_count`, root/audience inheritance, moderation state, rank/tier, balances are set by triggers/RPCs.
4. Trusted writers (`postgres` — the daily automation —, `service_role`, SECURITY DEFINER RPCs) bypass client normalisation but are never reachable from the browser.
5. Admin roles are read from `user_roles` (never from editable `user_metadata`); staff RPCs require an MFA (`aal2`) session when `security.require_staff_mfa` is on, **and** every verified authenticator on the staff account must be approved (`private.staff_factor_approvals`): factors verified when a role is granted are approved automatically, a factor added later needs another super admin (`admin_approve_staff_factors`). A stolen staff password therefore cannot enrol its own authenticator (000820, H-1).
6. No secrets in the browser, Git or Amplify. The service role exists only inside Edge Functions.

## Visibility model (`transmissions` SELECT policy)
A row is visible when the viewer is the author, or **all** of:
- `moderation_state = 'visible'` and not an expired Burst;
- community is public/restricted, or the viewer is a member (private communities);
- `visibility = 'public'` and the root author is not protected, **or** the viewer is the root author, **or** follows the root author;
- no block in either direction between viewer and author.
Replies inherit `visibility`/`root_author_id` from the thread root, so a reply under a followers-only post is followers-only. The same rule is available as `private.can_view_transmission(id, viewer)` and is used by every write path (react, reply, quote, report, poll vote, award).

## Table policy summary
| Table | Read | Write |
|---|---|---|
| profiles | public columns only (column privileges); private fields via `get_my_profile()` | own row, allowed columns only; handle/bio/link validated by trigger |
| transmissions | visibility model above | insert as self (validated, rate-limited); edit own within 24h (history kept); delete via `delete_transmission()` (tombstone if replies) |
| reactions | resonate/activate/transmit when the post is visible; codex/dissonance own only | own; one per type (unique); dissonance ⟂ resonate |
| follows | public graph except protected accounts (parties/followers only) | follow as self (not blocked, not protected → request); unfollow or remove follower |
| follow_requests | requester/target | via `follow_user()`; respond via `respond_follow_request()` |
| blocks / mutes | own | own (block removes follows both ways) |
| notifications | own | **server only** (`private.notify`, dedupe, preferences, blocks, mutes, demo recipients skipped); mark read own |
| conversations / members / messages | members only | only via `start_conversation()` (phase B revokes direct inserts); a `dm` has exactly its two parties (trigger, also for the owner); blocks apply to every conversation type; declined requests cannot be re-sent; messages are E2EE ciphertext |
| communities / members | public metadata; member lists only if readable | owner creates; self-join public only (role forced `member`); mods via `community_manage()` |
| reports | own | file via `report_content()`: the reporter must be able to see the target; reason whitelist, dedupe, daily limit; auto-hide only counts established reporters (account ≥ 72 h, confirmed email, active) and never hides staff posts |
| admin tables | none | admin RPCs only, audited |
| storage | public buckets by URL; listing only of your own folder (phase B); chat-media members only | owner folder `<uid>/…` only; size + MIME limits |

## Abuse controls
Rate limits (configurable in `app_settings`): posts 30/h, replies 120/h, reactions 600/h, follows 120/h, reports 30/day, messages 300/h, conversations 40/day, communities 3/day, link previews 200/day, client events 30/min. Limits count **attempts** in the append-only `private.rate_events` (000820), so deleting rows does not reset them. Auto-hide after 3 distinct established reporters pending review. Reason whitelist for reports. Edit window 24h / 10 edits.

## Findings & status
| # | Finding (start state) | Severity | Status |
|---|---|---|---|
| 1 | Followers-only posts readable by anyone | Critical | Fixed (policy + test) |
| 2 | Counter / timestamp / author forgery through PATCH | High | Fixed (column privileges + triggers + tests) |
| 3 | Community role escalation (self-insert as owner) | High | Fixed (trigger + test) |
| 4 | Forged notifications | Medium | Fixed (phase B + test) |
| 5 | Self-awarded badges, fake purchases, free awards/unlocks, self-completed missions | Medium | Fixed (policies dropped; RPCs) |
| 6 | anon table write privileges | Medium | Fixed (revoked) |
| 7 | View-count inflation via `record_post_view` | Low | Fixed (one view per being per day; guests not counted) |
| 8 | Private profile fields public (balance, invite code, referrer, admin flag) | Medium | Fixed (phase B column privileges + test) |
| 9 | Poll voters / bookmarks / not-interested public | Low | Fixed |
| 10 | Duplicate legacy policies | Low | Cleaned |
| 11 | `rank_feed` (definer) surfaced private-community/protected ids | Low | Fixed |
| 12 | SECURITY DEFINER functions callable by anon (advisor) | Info | Remaining ones are read-only aggregates that check `auth.uid()` or expose public data; documented |
| 13 | Leaked-password protection disabled | Medium | **Owner action** in Supabase dashboard |
| 14 | DNS-rebinding window in link previews | Low | Mitigated (resolve + validate each hop, timeouts, IPv6 global-unicast only); residual one-lookup window |
| 15 | Followers-only media reachable by URL (public bucket, random paths) | Low | Listing removed (phase B); unguessable URLs remain public — signed URLs as a follow-up |
| 16 | Client-submitted game scores | Low | Capped + rate-limited RPC; cannot be fully trusted (documented) |

### Independent security review (council, 2026-11-28) — `docs/reports/security-review.md`
| ID | Finding | Sev | Fix | Evidence |
|---|---|---|---|---|
| C-1 | Hidden third member in a DM (E2EE interception), DM key squatting | Critical | 000820 member-integrity trigger + `start_conversation` member-set check (detaches squatted keys) + rate limit; 000910 revokes direct inserts; client refuses to send in a DM whose member set is wrong | `security_fixes.test.sql` C-1 ×3–4 |
| H-1 | Staff MFA self-bootstrap with a stolen password | High | approved-authenticator allow-list, `admin_approve_staff_factors` | `admin_rbac.test.sql` H-1 ×3 |
| H-2 | Three throwaway accounts hide any post | High | target visibility check, established reporters only, staff posts exempt | `security_fixes` H-2 ×5 |
| M-1 | Rate limits reset by delete-and-repeat | Medium | attempt log `private.rate_events` | `security_fixes` M-1 |
| M-2 | link-preview SSRF via IPv6 forms; error oracle | Medium | IPv6 global unicast only, generic errors | unit cases 26/26 + live calls |
| M-3 | Legacy karma RPCs leak private-community membership | Medium | 000910 revoke | — (grant change) |
| M-4 | Public-bucket listing exposes private media | Medium | 000910 owner-folder listing only | — |
| M-5 | `link_previews.url` world-readable | Medium | 000820 revoke (read via `post_json`) | `security_fixes` M-5 |
| M-6 | Soul Match profiles readable beyond audience | Medium | own-row policy; compatible likes only | `security_fixes` M-6 ×2 |
| M-7 | Community bans not enforced on replies | Medium | bans for all rows; membership for replies in restricted/private | `security_fixes` M-7 ×2 |
| M-8 | Open redirect in `safeNext` | Medium | `src/lib/safe-next.ts` (origin check, control chars) | 16/16 cases |
| M-9 | Decline/block bypass via new or group conversations | Medium | declined check, blocks in every type, phase B revoke. Groups since `20261230200000`: a block does not stop the sender for everyone else; the one who blocked gets no bell or push, the client folds the message, and neither can add the other to a group | `security_fixes` M-9 ×2 |
| M-10 | Community mods undo staff removals | Medium | `moderation_scope` trigger | `security_fixes` M-10 ×3 |
| L-1/L-2 | anon role/membership oracles; public votes/awards | Low | 000910 revokes/policies | — |
| L-3 | Followers-only quote excerpt notified to outsider | Low | notify only if the quoted author can see it | `security_fixes` L-3 |
| L-4 | `javascript:` link via edit | Low | shared URL validation on update | `security_fixes` L-4 |
| L-5 | Weekly handle limit bypass | Low | `onboarding_complete` sticky | `security_fixes` L-5 |
| L-6 | Presence reveals who is online | Low | random per-tab keys | code |
| L-7 | ReDoS in link-preview parser | Low | linear bounded tag scan | < 1 ms on the PoC input |
| L-8 | Poll option/vote integrity | Low | `create_poll` definer; 000910 revokes direct inserts; no vote removal after close | `security_fixes` I-1 |
| L-9 | Bidi/zero-width display names | Low | stripped by trigger (reserved-name list: not implemented — residual) | `security_fixes` L-9 |
| L-10 | Unbounded ad timeseries / oracle rows | Low | clamp 90 days; length check; server-set role | — |
| L-11 | Deleting a private community re-audiences posts | Low | posts hidden instead | `security_fixes` L-11 |
| L-12 | CSP `script-src 'unsafe-inline'` | Low | **Open**: needs nonce-based CSP via middleware (dynamic rendering); documented follow-up | — |
| I-1 | Post edit and `create_poll` broken | Info | definer revision helper; definer `create_poll` | `security_fixes` I-1 ×2 |
| I-2/I-4 | Auth config; suspended tokens valid ≤ 1 h | Info | **Owner action** (dashboard) / accepted (JWT expiry 1 h) | — |
| I-3/I-5/I-7/I-9/I-10 | theoretical races, aggregate counts, private community metadata, nosniff on storage, legacy `search_path=public` | Info | documented; not exploitable as tested | — |

### End-to-end sweep (2026-12-24): migration `20261224160000_security_sweep`
Checked against OWASP Top 10:2025, the Supabase production checklist, a Supabase RLS checklist and the December 2026 Next.js security release. Every "Fixed" row has a check in `security_sweep.test.sql` unless another proof is named.

| # | Finding | Severity | Status |
|---|---|---|---|
| 17 | One being could vote several times on a poll option by naming another poll's id | High | Fixed (policy + composite foreign key) |
| 18 | Posts, profile pictures, aura cards, gathering covers and scheduled posts accepted pictures from any site, so the author could log every viewer's IP address | High | Fixed (`private.own_media`: own folder, own host, file exists). Server-side writers (NASA posts, studio) are exempt; media already on a post stays |
| 19 | Scheduled posts skipped community bans, length and rate limits | Medium | Fixed (published as the author, through the normal rules). Also fixed: a schedule without a frequency always failed |
| 20 | `rate_cosmic_note` returned a note on a followers-only post to anyone with its id; fresh accounts decided which notes show | Medium | Fixed |
| 21 | Banned accounts kept AI quota, learning points and uploads; `bump_ai_usage` stored any text as a kind | Medium | Fixed |
| 22 | No limit on uploads (storage cost) | Medium | Fixed (`limits.uploads_per_day`, 200 per folder per day) |
| 23 | `brief-writer`, `cosmos-ingest`, `wire`, `bootstrap-art`, `kit-covers` could be called by anyone, spending AI credit or posting as Guides | High | Fixed (secret in Vault, sent by `private.cron_headers()`, checked by `check_cron_secret`); each function run locally without, with a wrong and (not `brief-writer`, `wire`) with the right secret |
| 24 | `studio`, `narrate`, `demo-portraits` accepted any MFA factor, also one enrolled by someone with a stolen staff password | High | Fixed (`admin_session()` must report `mfa_ok`); run locally with AAL1, unapproved and approved factors |
| 25 | New tables came with write, truncate and trigger privileges for `anon`/`authenticated` | Medium | Fixed for all tables and as the default for future ones: **a new table needs explicit write grants** (`rls_sweep.test.sql`) |
| 26 | `has_role`/`is_admin` told anyone who is staff | Low | Fixed (answers only about the caller) |
| 27 | The daily cap on learning points could be passed with parallel calls | Low | Fixed (advisory lock; reviewed, not load-tested) |
| 28 | A suspended host's gathering stayed open by direct link | Low | Fixed |
| 29 | Known vulnerabilities in `next` 15.5.29, `postcss`, `zod` (unused) and dev tools | High | Fixed (`next` 15.5.31, `postcss` override, `zod` removed; `npm audit` reports 0). CI now fails on high ones; Dependabot is on |
| 30 | CI had write permissions it did not need and never ran the database security tests | Low | Fixed (`contents: read`, `database` job) |

Still open: nonce-based CSP (L-12); link previews load the picture from the linked site; guest view counts can be inflated with random visitor ids; Realtime delete events carry primary keys; the public feed broadcast channel can be spoofed (it only carries ids).
**Owner actions** in the Supabase dashboard: enable leaked-password protection (13), and enrol an authenticator for each staff account.

## HTTP security
CSP (self + Supabase + Google Fonts; `script-src-attr 'none'`, `frame-src 'none'`, `frame-ancestors 'none'`, `object-src 'none'`), HSTS preload, nosniff, DENY framing, strict referrer, restrictive Permissions-Policy, `no-store`/`noindex` on private routes. User content is rendered as text; links get `rel="noopener noreferrer nofollow ugc"`; only http(s) URLs are linkified; `script-src` also has `'wasm-unsafe-eval'` (compiling WebAssembly for the on-device face tracking of the lens camera; it does not allow `eval`) and `connect-src` has `blob:`; beings can attach media only from their own Alienbook folder.

## Tests
`npm run test:rls` runs `supabase/tests/*.test.sql` (refuses production URLs). Current result: see `docs/reports/security-tests.md`. `scripts/db-local.sh` builds the schema in an empty local Supabase database first; CI runs it, the SQL tests and `scripts/qa/rls-sweep.cjs` on every pull request.
