# Security test report

**Date:** 2026-11-28 · **Targets:** local isolated Supabase stacks only (main dev stack `127.0.0.1:54322` and the rehearsal stack built from the production schema snapshot). Production was not tested or modified.
Independent review with exploitation: `docs/reports/security-review.md` (council security reviewer). Fix-by-fix status: `docs/03-security.md` → "Independent security review".

## Automated suites — all passing
`npm run test:rls` (refuses production URLs) runs every `supabase/tests/*.test.sql` in a rolled-back transaction, impersonating roles exactly as PostgREST does (`set role anon|authenticated` + JWT claims).

| Suite | Checks | Result | Covers |
|---|---|---|---|
| `core_security.test.sql` | 52 | **52/52** | visibility model (anon / stranger / follower / protected / private community), reply audience inheritance, column-privilege forgery (counters, timestamps, author, admin flag, Starseeds, rank, badges, purchases, notifications), idempotent reactions/notifications, bookmarks & dissonance privacy, follow/block/request rules, report reasons, tombstones, account deletion (cascade, community hand-over, audit kept), append-only audit log, rate limit, daily-automation compatibility (trusted insert keeps `created_at` and counters) |
| `admin_rbac.test.sql` | 17 | **17/17** | all 32 admin RPCs SECURITY DEFINER with empty `search_path`, anon/regular denied, analyst/moderator/support/super_admin matrices, MFA (aal1 denied, setting toggle), **approved authenticators (H-1)**, audit rows for sensitive reads, last super admin protected, audit immutability even for owner/super admin |
| `security_fixes.test.sql` | 30 | **30/30** | regression tests for the review findings: C-1 DM integrity (phase-aware), M-9, H-2, M-1, M-5, M-6, M-7, M-10, L-3, L-4, L-5, L-9, L-11, I-1 (post edit, polls), Unicode hashtags, search visibility (stranger vs. follower) |

Run on both stacks after the final migrations, and inside the rehearsal (after forward and after re-apply): see `docs/reports/migration-rehearsal.md`.

## End-to-end security checks (Playwright, real browser + API)
- `e2e/core.spec.ts` (6/6): signup/onboarding, cross-user post/reply/react/follow/notify, **API: cannot forge counters, impersonate, or read followers-only posts**, mobile layout.
- `e2e/scenarios.spec.ts` (QA suite, results in `docs/reports/qa-e2e.md`): includes session isolation on sign-out, protected profiles in a private window, DM request/block flows.
- Fix-specific browser checks by the fix agents: DM realtime over private `user:<id>` topics (no `postgres_changes` on `messages`), C-1 client guard (hidden third member → send refused, all members and safety numbers shown), feed broadcast carries no content.

## Unit tests (`npm test`, Node test runner, 134/134)
`src/lib/text.ts` (linkify/hashtag/mention parsing, no HTML), `src/lib/safe-next.ts` cases were exercised separately (16/16), E2EE crypto (`ab1`: round trip; wrong person/device/key fail; tampered body/wrapped key/nonce/media fail; ciphertext not reusable across message/conversation/sender), error mapping, broadcast payload parsing, membership guard.

## Edge Function `link-preview`
- IP filter: 26/26 address cases (IPv4 private/reserved, IPv4-mapped/compatible IPv6, NAT64, 6to4, Teredo, ULA, site/link-local, multicast → refused; public v4/v6 → allowed).
- Live calls against the local Edge runtime: all SSRF payloads from the review return a generic `{"error":"unavailable"}` (no connect-error oracle); auth required (401 without a valid JWT).
- ReDoS: the review's pathological 35 KB input parses in < 1 ms (was ~50 s).

## Front-end
- Open redirect (`safeNext`): 16/16 cases (`/\evil`, `/%5C`, `/%09/`, tabs, `//`, encoded `//`, absolute URLs, `/auth*` → `/feed`; normal paths kept).
- Secrets: the browser bundle and repository contain only the public anon key; `SUPABASE_SERVICE_ROLE_KEY` exists only inside Edge Functions (checked by the security reviewer in `.next` and git history).
- HTTP headers (`next.config.ts`): CSP, HSTS, nosniff, `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy; `no-store` + `noindex` on private routes.

## Open items
| Item | Status |
|---|---|
| L-12 nonce-based CSP (`script-src` still allows `'unsafe-inline'` for Next hydration) | open — needs middleware nonces + dynamic rendering |
| DNS-rebinding window in link previews (resolve then fetch) | residual, low |
| Leaked-password protection, TOTP enabled, SMTP, redirect URLs | owner action in the Supabase dashboard (`docs/06-deployment-amplify.md`) |
| Followers-only media stays reachable by its unguessable public URL | documented; signed URLs as a follow-up |
| Reserved-handle list (admin*, official*) | not implemented (display names are sanitised) |
