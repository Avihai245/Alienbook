# Phase 2 — shared brief for parallel workstreams

Goal (owner's request, 2026-11-29): turn Alienbook from "a site with social features" into a complete, professional
social network: every content flow verified end to end, a full personal area, a smart organic exposure model, a
self-serve Business Manager for advertisers, a focused admin with a support desk, and real security testing.
Read `docs/dev/CONVENTIONS.md`, `docs/01-architecture.md`, `docs/03-security.md` and `docs/reports/qa-e2e.md` first.

## Hard rules (owner constraints — non-negotiable)
- Local stacks only. **Never** touch production (`ubkpgylpykejjeserkev`), never use Supabase MCP tools, never real payments.
- No fake features, no mock data shown as real, no buttons that only look like they work. If something needs an
  external provider (payments, email, push, AI), build the real flow up to the provider boundary and show an honest
  "not connected" state — never simulate success.
- All authorization in Postgres (RLS, column privileges, SECURITY DEFINER RPCs with `search_path = ''` and explicit
  `auth.uid()` checks). Never trust `user_metadata`. No service_role or secrets in the browser/Git.
- Admins/support never read private messages. Logs never contain passwords, tokens or message content.
- Do not invent economics for Starseeds. Ads money is real currency in cents and is a separate ledger.
- Do not delete or rewrite existing data. Do not disable the daily demo automation (it inserts as `postgres`).
- Do not rebuild what already works. Fix root causes; no temporary workarounds.
- Keep WCAG 2.2 AA (labels, focus, 24 px targets, contrast), 390 px without horizontal scroll, both themes.

## Environment
- Supabase local: API `http://127.0.0.1:54321`, DB `127.0.0.1:54322` (user `postgres`, password `postgres`).
  `.env.local` points to it. Dev server normally on `http://localhost:3000` (check with curl; start `npm run dev`
  in the background only if it is down). **Never run `next build` into `.next`** (use `NEXT_DIST_DIR=.next-verify`
  and restore `tsconfig.json` afterwards).
- Test beings: alice / bob / carol (super_admin) / dave `@test.local` — credentials and helpers in `e2e/helpers.ts`,
  `e2e/qa-helpers.ts` (`newUser()` creates throwaway beings; prefer those so shared accounts stay clean; delete
  them afterwards one by one). carol needs an approved TOTP factor for admin RPCs (see `supabase/tests/admin_rbac.test.sql`
  for how tests fake aal2 + approved factors; in the browser use the console's MFA step).
- Chromium + Playwright are preinstalled (`require('playwright')`). The machine is shared by several agents:
  use generous timeouts, retry flaky waits, and do not run load tests.
- Put scratch scripts/screenshots under `/tmp/claude-0/-home-user-Alienbook/15fb86f3-03f3-547f-a13d-3a054c13686e/scratchpad/<your-area>/`.

## Migrations
- One migration file per workstream, written against the schema **after all existing migrations** (…000910):
  | Workstream | File |
  |---|---|
  | Ranking v2 (lead) | `supabase/migrations/20261130000100_ranking_v2.sql` |
  | Business / Ads | `supabase/migrations/20261130000200_business_ads.sql` |
  | Support desk | `supabase/migrations/20261130000300_support.sql` |
  | Content & stories | `supabase/migrations/20261130000400_content_stories.sql` |
  | Profile & personal area | `supabase/migrations/20261130000500_personal_area.sql` |
  | Messaging key backup | `supabase/migrations/20261130000600_messaging_keys.sql` |
  | Admin v2 | `supabase/migrations/20261130000700_admin_v2.sql` |
- Each needs a rollback `supabase/rollback/<same name>.down.sql` (restores behaviour, keeps data) and must be
  **re-runnable** (`create or replace`, `if not exists`, `drop policy/trigger if exists` before create).
  Verify: forward → rollback → forward on the local DB (`psql -v ON_ERROR_STOP=1 -1 -f …`).
- If you must change a function another migration owns, copy its **current** body from the database
  (`select pg_get_functiondef('…'::regprocedure)`) into your migration, change it there, and restore the previous
  body in your rollback. Ownership of shared functions:
  `get_feed`, `rank_score`, `search` → lead · `post_json`, `toggle_reaction`, `transmissions_*` triggers,
  `get_bursts` → Content · `get_profile`, `get_my_profile`, notifications RPCs → Profile · messaging functions →
  Messaging · `admin_*` core → Admin v2 (Ads and Support create their **own** `admin_*` RPCs).
- Staff RPC convention: start with `private.admin_require(array[...roles])`, audit sensitive actions with
  `private.admin_audit(action, target_type, target_id, details)`, `comment on function … is 'admin-console: …'`,
  `revoke execute … from public, anon; grant execute … to authenticated`. `supabase/tests/admin_rbac.test.sql`
  checks every function with that comment.
- Add SQL tests for your area as `supabase/tests/<area>.test.sql` (pattern: `security_fixes.test.sql`; one
  transaction, rolled back, impersonate with role + JWT claims). `npm run test:rls` must stay green.
- Rate limits: use `private.rate_limit(what, private.recent_count(kind, uid, window), limit)` (attempt log).
- New tables: RLS enabled, least-privilege grants, indexes for every query you add (think 1M+ rows), FKs with
  sensible `on delete`, and add personal data to `export_my_data` (owned by Profile workstream — tell the lead what to add).

## Frontend ownership (do not edit files outside your area except the tiny additive edits listed)
| Area | Owner |
|---|---|
| `src/features/feed/FeedView.tsx` (sponsored slot integration), `src/features/business/**`, `src/app/(app)/business/**`, `src/app/(app)/ads/**`, `src/features/extras/ads/**`, `src/features/admin/ads/**`, `src/app/(app)/admin/ads/**`, `src/app/(app)/admin/revenue/**` | Business / Ads |
| `src/features/support/**`, `src/app/(app)/support/**`, `src/features/admin/support/**`, `src/app/(app)/admin/support/**` | Support |
| `src/features/posts/**`, `src/features/feed/BurstRail.tsx`, new `src/features/stories/**`, `src/features/thread/**`, `src/features/safety/**` | Content |
| `src/features/profiles/**`, `src/features/settings/**`, `src/features/notifications/**`, `src/features/auth/**`, `src/components/shell/AppShell.tsx`, `src/features/extras/creator/**` (insights) | Profile |
| `src/features/messaging/**` | Messaging |
| `src/features/admin/**` except `ads/` and `support/`, `src/app/(app)/admin/**` except `ads|revenue|support`, incl. `AdminShell.tsx` nav | Admin v2 |
| Shared, additive edits only (re-read right before editing, use small Edit operations, never rewrite): `src/lib/types.ts`, `src/lib/api.ts`, `src/components/shell/nav.ts`, `src/lib/errors.ts` | everyone |

## Contracts between workstreams
- Admin nav (Admin v2 owns `AdminShell.tsx`) links to: `/admin/support` (roles super_admin, admin, support),
  `/admin/ads` — advertisers + campaign review (super_admin, admin, moderator for review), `/admin/revenue`
  (super_admin, admin, analyst read), `/admin/ranking` (super_admin, admin). The owning workstream builds the page.
- Feed items may carry `rank_reason` (`'following' | 'affinity' | 'trending' | 'new_voice' | 'lineage' | null`) from
  `get_feed` (lead). Content renders a subtle "why" label on the card when present.
- Sponsored items are **never** mixed into `get_feed`; Business/Ads serves them through its own RPC and FeedView
  inserts clearly labelled "Sponsored" cards between organic items.
- User-facing entry points: "Support" → `/support`, "Business" → `/business` (add one nav entry each in `nav.ts`).

## Definition of done (every workstream)
1. Real data end to end, verified in a browser with **at least two beings** where interaction is involved
   (Playwright script + screenshots at 1440 and 390 in your scratch folder).
2. `npx tsc --noEmit` clean, `npx eslint <changed files>` clean, `npm test` green, `npm run test:rls` green.
3. Migration forward/rollback/forward verified; SQL tests for permissions and isolation added.
4. Do **not** commit or push — the lead commits. Final report: files changed, what each change does, test
   evidence, decisions taken, and what is not done and why (be precise; unfinished work must be named).
