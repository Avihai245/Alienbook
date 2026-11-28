# Migration rehearsal (isolated local stack)

**Date:** 2026-11-28 · **Script:** `scripts/rehearsal.sh` · **Target:** second isolated Supabase stack (`sbrehearsal`, Postgres 17, port 55322). Production was not touched.

## Procedure
1. Reset the isolated database.
2. Load the **production schema snapshot** (`supabase/baseline/prod_schema_2026-11-28.sql`) and its grants (`prod_grants_2026-11-28.sql`).
3. Load the demo seed (62 demo beings, 1,046 posts, 1,165 replies, 847 follows — the shape of production).
4. Record checksums: counts + md5 of transmission content, counters, follows and profiles.
5. Apply all 18 forward migrations in order (each in a single transaction, `ON_ERROR_STOP`).
6. Recompute checksums → must be identical.
7. Run the SQL suites (`admin_rbac`, `core_security`, `security_fixes`).
8. Apply all 18 rollbacks in reverse order → verify behaviour restored and checksums identical.
9. Apply all forward migrations again (idempotency) → run the suites again.

## Result — **REHEARSAL PASSED**

| Step | Result |
|---|---|
| Forward migrations (18) | all ok, ≈ 3.4 s total (largest: 000100 1.1 s, 000810 0.36 s) |
| Data after forward | **unchanged** — profiles 62, posts 1,046, replies 1,165, follows 847; content md5 `e28ebeca…`, counters md5 `430bd785…`, follows md5 `e11d7a8d…`, profiles md5 `14a6a98d…` identical before/after |
| SQL suites after forward | `admin_rbac` 17/17, `core_security` 52/52, `security_fixes` 27/27 |
| Rollbacks (18, reverse order 910 → 000001) | all ok |
| Data after rollback | **preserved** (same checksums) |
| Forward again | all ok (every migration is re-runnable) |
| SQL suites after re-apply | 17/17, 52/52, 27/27 |

Forward order: `000001, 000100, 000200, 000300, 000400, 000500, 000600, 000700, 000710, 000720, 000730, 000740, 000750, 000800, 000810, 000820` (phase A), then `000900, 000910` (phase B, after the new site is live).

## Issues found and fixed during rehearsal
- **000300 was not re-runnable**: it created policies on new tables without dropping them first; the re-apply step failed with `policy "follow_requests: parties read" … already exists`. Every `create policy` is now preceded by `drop policy if exists` (commit `4efbaed`).
- **Main dev stack drift**: the long-lived development database had an older `community_manage` (000400 had been re-applied after 000720 during development). All migrations were re-applied in order there and the function/policy catalogues of both stacks now match exactly (258 functions, 153 policies).

## Not covered here
- The real production database (requires the owner's approval and a fresh backup — see `docs/06-deployment-amplify.md`).
- Supabase Auth/Storage/Realtime service configuration (dashboard settings).

Raw log: produced by `scripts/rehearsal.sh` (kept outside the repository in the session scratchpad).
