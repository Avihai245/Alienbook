# 03 — Security, permissions & RLS

## Principles
1. Every rule is enforced in Postgres (RLS policies, column privileges, triggers, SECURITY DEFINER RPCs that check `auth.uid()`); the UI only mirrors it.
2. Least privilege: `anon` has SELECT only; `authenticated` has column-scoped INSERT/UPDATE; TRUNCATE/TRIGGER/REFERENCES revoked; counters, timestamps, moderation fields and authorship cannot be written by clients.
3. Server-owned facts: `created_at`, counters, `reply_count`, root/audience inheritance, moderation state, rank/tier, balances are set by triggers/RPCs.
4. Trusted writers (`postgres` — the daily automation —, `service_role`, SECURITY DEFINER RPCs) bypass client normalisation but are never reachable from the browser.
5. Admin roles are read from `user_roles` (never from editable `user_metadata`); staff RPCs require an MFA (`aal2`) session when `security.require_staff_mfa` is on.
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
| conversations / members / messages | members only | via `start_conversation()` (blocks, who_can_dm, message requests); messages are E2EE ciphertext |
| communities / members | public metadata; member lists only if readable | owner creates; self-join public only (role forced `member`); mods via `community_manage()` |
| reports | own | file via `report_content()` (reason whitelist, dedupe, daily limit, auto-hide at threshold) |
| admin tables | none | admin RPCs only, audited |
| storage | public buckets read; chat-media members only | owner folder `<uid>/…` only; size + MIME limits |

## Abuse controls
Rate limits (configurable in `app_settings`): posts 30/h, replies 120/h, reactions 600/h, follows 120/h, reports 30/day, messages 300/h, communities 3/day, link previews 200/day, client events 30/min. Auto-hide after 3 distinct reports pending review. Reason whitelist for reports. Edit window 24h / 10 edits.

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
| 14 | DNS-rebinding window in link previews | Low | Mitigated (resolve + validate each hop, timeouts); residual |
| 15 | Followers-only media reachable by URL (public bucket, random paths) | Low | Accepted/documented; signed URLs as a follow-up |
| 16 | Client-submitted game scores | Low | Capped + rate-limited RPC; cannot be fully trusted (documented) |

## HTTP security
CSP (self + Supabase + Google Fonts; `frame-ancestors 'none'`, `object-src 'none'`), HSTS preload, nosniff, DENY framing, strict referrer, restrictive Permissions-Policy, `no-store`/`noindex` on private routes. User content is rendered as text; links get `rel="noopener noreferrer nofollow ugc"`; only http(s) URLs are linkified; media URLs must be https.

## Tests
`npm run test:rls` runs `supabase/tests/*.test.sql` (refuses production URLs). Current result: see `docs/reports/security-tests.md`.
