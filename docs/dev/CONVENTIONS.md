# Engineering conventions (read before changing code)

## Sources of truth
- Design: `Alienbook v2.dc.html` in the handoff ZIP, extracted (read-only) at
  `/tmp/claude-0/-home-user-Alienbook/15fb86f3-03f3-547f-a13d-3a054c13686e/scratchpad/zip/alienboook/project/`.
  Screen inventories with exact class strings and line numbers: `docs/zip-inventory/A-*.md`, `B-*.md`, `C-*.md`.
- Recreate markup with the same Tailwind classes / tokens (`ab-bg`, `ab-surf`, `ab-line`, `ab-text`, `ab-muted`, `ab-accent`, `ab-ink`, `ab-onaccent`, `ab-danger` …). The design CSS (`src/styles/*.css`) is imported unchanged.
- Icons: `lucide-react` (same names as `<ab-icon name="…">`). Ali logo: `@/components/brand/AliMark`. Logo: `@/components/brand/AlienbookLogo`.

## Hard rules
1. **No fabricated data.** Never show invented users, counts, "online" numbers, matches, reviews or stats as real. If a number is not in the database, don't show a number. Demo profiles (`profiles.is_demo`) must always carry the Demo label.
2. **No fake features.** If a feature needs a backend that does not exist (payments, AI keys, TURN servers, …), render the design's screen with an honest state ("Not available yet" / feature flag off via `app_settings` key `features.*`) instead of simulating success. Never ask users for their own API keys.
3. **Never touch production.** Do not call the Supabase MCP tools against project `ubkpgylpykejjeserkev` for writes. All DB work happens on the LOCAL stack: `psql -h 127.0.0.1 -p 54322 -U postgres -d postgres` (password `postgres`), API `http://127.0.0.1:54321`. Keys are in `/tmp/claude-0/-home-user-Alienbook/15fb86f3-03f3-547f-a13d-3a054c13686e/scratchpad/local.env`.
4. **Security in the database.** Every permission is enforced by RLS / SECURITY DEFINER RPCs that check `auth.uid()`; hiding a button is never the control. Use helpers in schema `private` (`private.is_staff(roles)`, `private.is_active_user`, `private.can_view_transmission`, `private.is_blocked_pair`, `private.notify`, `private.rate_limit`, `private.setting_int/bool`). New tables: `enable row level security` + explicit policies + explicit grants. Never trust client-supplied counters, timestamps or author ids.
5. **User text is plain text.** Render with React (never `dangerouslySetInnerHTML` for user content); use `@/lib/text` `segments()` for links/#tags/@mentions.
6. **Migrations** are additive, idempotent where possible, each with a rollback file in `supabase/rollback/`. Your migration file prefix is assigned in your task brief. Apply locally with `psql -v ON_ERROR_STOP=1 -1 -f <file>`. The daily demo automation writes as `postgres` with explicit `created_at`; do not add NOT NULL columns without defaults or checks that would reject its rows.
7. **Do not edit shared files** unless your brief says so: `src/lib/api.ts`, `src/lib/types.ts`, `src/components/shell/*`, `src/features/posts/*`, `src/features/feed/*`, `src/app/layout.tsx`, `src/app/globals.css`. Put feature code in your own folder `src/features/<feature>/` (own `api.ts`, `types.ts`) and routes under `src/app/(app)/<route>/`. If you need a shared change, describe it in your final report instead.
8. **Do not commit**; the lead integrates and commits.
9. Every screen needs loading / empty / error states in the design language (`@/components/ui/EmptyState`, `Spinner`, `ab-skeleton`), keyboard access, labels, and must work at 390px and 1440px without horizontal scroll.

## Building blocks
- Data access: `@/lib/api` (typed RPC wrappers), `@/lib/api-extra`, `@/lib/supabase/client` (`supabase()` browser client).
- Auth/session: `useAuth()` from `@/features/auth/AuthProvider` → `{ user, profile (MyProfile incl. roles), unread, isStaff, aal, refreshProfile, signOut }`.
- UI: `Modal`, `ConfirmDialog`, `EmptyState`, `Spinner`/`CenterSpinner`, `BeingAvatar`, `toast()` / `toast.error()`, `BackHeader` (from `@/features/thread/PostDetail`).
- Posts: `TransmissionCard` (full card with all actions), `useFeed(kind, {target, tag})` + `useSentinel` for infinite scroll, `compose.open({...})` to open the composer.
- Page skeleton for a center-column screen: `<main className="min-h-screen border-ab-line md:border-x"><BackHeader title="…" /> … </main>`.

## Local test accounts (local stack only)
| email | password | notes |
|---|---|---|
| alice@test.local | Test-pass-alice-123 | regular |
| bob@test.local | Test-pass-bob-123 | regular |
| dave@test.local | Test-pass-dave-123 | regular |
| carol@test.local | Test-pass-carol-123 | `super_admin` (MFA required for staff RPCs while `security.require_staff_mfa` = true) |

Sign in programmatically for tests via `POST http://127.0.0.1:54321/auth/v1/token?grant_type=password` with the anon key.
The dev server runs at http://localhost:3000 (`npm run dev`); screenshots via `require('playwright')` (Chromium preinstalled).
