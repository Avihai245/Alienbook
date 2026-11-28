# 02 — Database: tables, relations, migrations

Production project: `alienbook` (`ubkpgylpykejjeserkev`, Postgres 17, ap-south-1).
Baseline snapshot of the production schema taken before any change: `supabase/baseline/prod_schema_2026-11-28.sql` (+ grants).

## Core relations (unchanged)
```
auth.users.id ─1:1─ profiles.id
profiles.id ─1:N─ transmissions.author_id      (now ON DELETE SET NULL: tombstones keep threads)
transmissions.id ─1:N─ transmissions.parent_id  (replies; NO ACTION — deletion goes through delete_transmission / tombstones)
transmissions.id ─1:N─ transmissions.quote_of   (new, ON DELETE SET NULL)
profiles.id ─N:M─ profiles.id via follows(follower_id, following_id)  (PK prevents duplicates, CHECK prevents self-follow)
profiles.id ─N:M─ transmissions.id via reactions(user_id, transmission_id, type)  (UNIQUE per type)
```

## Tables added
| Table | Purpose | RLS summary |
|---|---|---|
| `follow_requests` | Requests to follow protected accounts | requester/target read & delete; created by `follow_user()` |
| `notification_preferences` | Per-type notification switches | own rows |
| `mentions` | @mentions parsed from content | readable with the transmission |
| `transmission_hashtags` | #tags parsed from content (trending/search) | readable with the transmission |
| `transmission_revisions` | Edit history | author reads own; staff via admin RPC |
| `link_previews` | Cached Open Graph data | public read; written by the Edge Function only |
| `moderation_actions` | Every moderation decision | staff via admin RPC |
| `moderation_appeals` | User requests for review | own read; created by `submit_appeal()` |
| `community_bans`, `community_join_requests` | Community moderation | mods + the affected being |
| `admin_audit_log` | Immutable audit trail | no direct access; append-only trigger |
| `app_settings` | Settings & feature flags | public flags readable; writes via admin RPC |
| `user_activity_days` | DAU/MAU measurement (real users only) | no direct access |
| `client_events` | Front-end errors / Web Vitals (no PII) | no direct access; `log_client_event()` rate-limited |
| (agents) `lesson_progress`, `dating_profiles`, `dating_likes`, `membership_waitlist`, … | see their migrations | own-row RLS |

## Columns added (all with safe defaults; the automation's inserts are unaffected)
- `profiles`: `avatar_url, banner_url, location, links, is_protected, is_test, account_status, suspended_until, status_reason, followers_count, following_count, posts_count, last_active_at, handle_changed_at`.
- `transmissions`: `root_id, root_author_id, quote_of, reply_count, edited_at, edit_count, deleted_at, moderation_state, moderated_at/by, moderation_reason, inserted_at (real insert time), search_tsv (generated FTS)`.
- `reactions.variant` (✦ resonate / 🔥 ignite / 🌌 awe / 😆 laugh), `follows.inserted_at`, `notifications.actor_id/entity_id/entity_type/read_at/dedupe_key`, `reports.priority/assigned_to/resolved_*/resolution*/target_owner_id`, `communities.status/member_count`, `conversation_members.request_state`, `conversations.dm_key`.

## Semantics
- **Reactions**: Resonate = like (with glyph variant) · Transmit = repost · Codex = bookmark (private who, public count) · Activate = "I'm doing this" commitment (menu + post stats) · Dissonance = "Not interested" (private, hides the post for that being, lowers ranking; exclusive with Resonate).
- **Comments**: replies are `transmissions` with `parent_id`; `reply_count` = direct replies; threads expand recursively; replies inherit the root's audience (`visibility`, `root_author_id`) so permissions follow the original post. Default order oldest → newest.
- **Frequency**: karma from real rows only (posts 4, replies 2, reactions given 1, reactions received 0.5, replies received 1, followers 2). `rank` (0–6) and `dimension_tier` (3/5/7/12) are derived from it, not user-editable.
- **Burst**: `is_burst` posts expire after 24h (max 7 days) and power the stories rail.
- **Demo vs real**: `profiles.is_demo` (labeled everywhere; excluded from DAU/MAU, notifications, sitemap, DMs); `profiles.is_test` separates test accounts.

## Migrations (apply in order)
| File | Phase | Content |
|---|---|---|
| `20261129000001_rbac_enum_values.sql` | A | `app_role` += super_admin, support, analyst |
| `20261129000100_platform_foundation.sql` | A | schema `private`, columns, tables, backfills, indexes, karma view |
| `20261129000200_integrity_triggers.sql` | A | helpers, triggers (threads, counters, notifications, rate limits, blocks, deletion, communities, reports) |
| `20261129000300_rls_hardening.sql` | A | policies + least-privilege grants |
| `20261129000400_social_rpc_api.sql` | A | read/write RPCs |
| `20261129000500_storage_media.sql` | A | `post-media` bucket + limits |
| `20261129000600_frequency_bursts_extras.sql` | A | Frequency, bursts, batch views |
| `20261129000700…750_*.sql` | A | admin, messaging, communities/academy, creative, discovery, extras |
| `20261129000900_phase_b_privacy_signup.sql` | **B** | profile column privileges, server-only notifications, signup hardening, registration gate |
Phase A is backward compatible with the previous site; phase B must ship together with the new frontend.
Each file has a rollback in `supabase/rollback/` (non-destructive: restores behaviour, keeps data).

## Verification
- `supabase/tests/core_security.test.sql` — 49 assertions (all pass locally).
- `supabase/tests/admin_rbac.test.sql` — admin RBAC assertions.
- Data integrity counts before/after: see `docs/reports/data-integrity.md`.
