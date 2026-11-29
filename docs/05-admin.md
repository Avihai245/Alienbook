# 05 — Admin console

One place to run the network: `/admin`. Built for a small team — few areas, each number links to the page where staff act on it, nothing shown that is not counted from database rows.

Every permission is enforced in Postgres by `public.admin_*` SECURITY DEFINER functions (`search_path=''`) that start with `private.admin_require(roles)` (role **and** approved second factor). The UI is a mirror; hiding a button is never the control. No role can read direct messages.

## Access
1. Roles live in `public.user_roles` (`super_admin`, `admin`, `moderator`, `support`, `analyst`; legacy `profiles.is_admin` = admin). Clients cannot write `user_roles`.
2. While `app_settings.security.require_staff_mfa` is true (default), staff need an **aal2** session: the console walks through TOTP enrollment (QR + secret) or verification. **Supabase Auth → MFA (TOTP) must be enabled in production**, otherwise no staff member can pass the gate.
3. **Approved authenticators.** An aal2 session only counts when every verified authenticator on the staff account is approved. Authenticators verified when a role is granted are approved automatically; one enrolled later (a new phone — or an attacker holding the password) blocks staff access until another super admin approves it in **System → Staff** (`admin_approve_staff_factors`, audited; typed-handle confirmation; self-approval refused).
4. Bootstrap the first super admin (once): sign in, enrol TOTP in the console's MFA step or Settings → Security, then in SQL `insert into public.user_roles (user_id, role) values ('<auth user id>', 'super_admin');` (this approves the verified authenticator). If the only super admin later re-enrols, the owner approves in SQL: `insert into private.staff_factor_approvals (factor_id, user_id) select id, user_id from auth.mfa_factors where user_id = '<id>' and status = 'verified' on conflict do nothing;`

### Real 404 for everyone else (QA-19)
`src/middleware.ts` (matcher `/admin`, `/admin/:path*` only) answers **HTTP 404** with the normal not-found page unless the request carries a valid staff pass:
- `<StaffPass />` (mounted in `src/app/providers.tsx`) writes the cookie `ab_staff` **only** for a signed-in being whose own profile lists a staff role: `Path=/admin`, `SameSite=Strict`, `Secure` on https, `Max-Age` = remaining token life (≤ 1 h). It holds the being's own Supabase access token, is rewritten on token refresh and cleared on sign-out or when the role is gone. It is never sent with requests outside `/admin`.
- The middleware calls `admin_session` in Postgres with that token (3 s timeout). 200 → the page is served with `Cache-Control: private, no-store`; anything else (no cookie, malformed, expired, forged, a non-staff being's own token, timeout, network error) → 404. The token is never logged.
- This is **not** the authorization control — the database is. The middleware only keeps the console's existence and code away from non-staff. A staff member who opens `/admin` with an expired pass gets the 404 page once; `StaffPass` refreshes the pass and reloads automatically.
- Check: `e2e/admin-gate.spec.ts` (guest 404, forged pass 404, non-staff 404 even with their own token as pass, staff 200, after sign-out 404).

## Navigation
Two levels: seven areas, and inside an area its pages. Items a role cannot use are not rendered; Support and Advertising appear once their backend is deployed (`admin_support_stats` / `admin_ads_stats` exist — a role refusal still counts as deployed, so a moderator sees campaign review without the money summary).

| Area | Page | Route | Roles |
|---|---|---|---|
| Overview | Overview | `/admin` | all staff |
| People | Users (+ detail) | `/admin/users`, `/admin/users/[id]` | super_admin, admin, moderator, support |
| | Restrictions | `/admin/restrictions` | super_admin, admin, moderator; support read |
| Content & Safety | Reports & appeals | `/admin/reports` | super_admin, admin, moderator; support read |
| | Content | `/admin/content` | super_admin, admin, moderator; support read |
| | Communities | `/admin/communities` | super_admin, admin, moderator; support read |
| Support | Support desk *(Support workstream)* | `/admin/support` | super_admin, admin, support (analyst sees the ticket counts on Overview) |
| Advertising | Advertisers & campaigns *(Ads workstream)* | `/admin/ads` | super_admin, admin, moderator (review) |
| | Revenue *(Ads workstream)* | `/admin/revenue` | super_admin, admin; analyst read |
| Growth | Growth & engagement | `/admin/growth` | super_admin, admin, analyst |
| | Exposure model | `/admin/ranking` | super_admin, admin; analyst read (no preview) |
| System | Health | `/admin/health` | all staff (analyst: no account names) |
| | Demo & automation | `/admin/automation` | super_admin, admin, analyst |
| | Settings | `/admin/settings` | super_admin, admin (`security.*`: super_admin) |
| | Staff | `/admin/staff` | super_admin; admin read |
| | Audit log | `/admin/audit` | super_admin, admin (CSV export: super_admin) |

**Global jump** (header, roles with user access): an exact `@handle`, a being id or a transmission id opens the being's page or the post in Content (`admin_lookup`).

## What was kept, merged, removed — and why
| Decision | Why |
|---|---|
| **Kept**: Users, user detail, Content, Reports & appeals, Communities, Demo & automation, Settings, Audit log | They work, are tested and are where staff act. Only additions: Users/Content read `?filter=` / `?q=` so tiles and rules can link to a filtered view. |
| **Replaced** the old Dashboard (≈35 numbers, date range × user type) with **Overview**: 12 tiles and 4 charts, real users only, each tile a link | The old page mixed daily operation with analysis; nothing on it led anywhere. `admin_dashboard` stays in the database (still covered by `admin_rbac.test.sql`) but the console no longer calls it — remove it in a later migration if nobody else uses it. |
| **Moved** analysis (signups, activation, retention, DAU/WAU/MAU, creation, real/test/demo split) to **Growth & engagement** | Analysts read it; operators don't need it daily. Reads a pre-aggregated rollup instead of scanning source tables per request. |
| **Moved** client errors and web vitals to **System → Health**, next to the anomaly rules | "Is something wrong?" has one address. |
| **Merged** suspended, banned and reduced reach into one **Restrictions** list | One question — "who is limited, why, by whom, until when" — one page. Applying a restriction stays on the being's page / report resolution (context is there); lifting is possible from the list. |
| **Merged** staff list, authenticator approval and the role matrix into **Staff** | Role changes were only reachable through a being's page and approval had no UI at all. |
| Appeals stay a tab of Reports; **completed**: a reach limit can be appealed, the queue shows the limit in force, overturning lifts it | The notice sent with a reach limit already promised an appeal. |
| **Not built**: per-page custom date pickers on Overview, anomaly history / acknowledge / paging, saved views, a second ads or support summary page | Each adds surface without a daily decision behind it. Overview shows only what is firing *now*. |
| Support and Ads pages are **linked, not duplicated** | Their owners build them; Overview shows one tile each and hides it while the RPC is missing. |

## Screens
- **Overview** (`admin_overview`) — a strip with the anomaly rules that are firing now (or "Nothing unusual"), then: active today, WAU, MAU, signups (7 d, vs previous 7), posts + replies (7 d), engagement rate (share of daily active beings who posted, replied, reacted or followed), open reports (oldest age, priority 1, appeals), restricted accounts, open support tickets*, ad spend today*, demo automation state, client errors (24 h vs the week before). Charts (30 days, real users): daily active, signups, posts + replies, client errors. *Only while the owning RPC exists.* Demo/test totals are a footnote, never mixed into the numbers.
- **Growth & engagement** (`admin_growth`) — 30/90/180 days × real / test / demo. Signups, activation (acted within 24 h of signing up), weekly cohorts with D1/D7/D30 (a signup day counts only once day *n* is over), DAU/WAU/MAU, stickiness, posts/replies, reactions/follows, creators and interacting beings per day, top communities and hashtags, creator concentration (share of posts and of reactions received held by the top 10 % of creators). The page says when data is too little: fewer than 14 tracked days, cohorts under 20 signups ("small sample"), fewer than 10 creators, "not yet" for days that have not elapsed. Activity tracking is never backfilled.
- **Health** (`admin_attention`, `admin_health`) — the eight rules with current value, baseline, threshold and a one-sentence explanation each; firing rules list the accounts/items involved with links. Below: client errors per day and by name, failed uploads, realtime problems, web vitals p75.
- **Restrictions** (`admin_list_restrictions`) — being, type, reason, who set it, when, expiry; "Restore account" (`admin_set_account_status`) or "Restore full reach" (`admin_set_reach_limit(null)`), both audited and notified.
- **User detail** — adds **Reduce reach** (half / quarter / not recommended; 7–90 days or until lifted; reason required). The being is notified in plain words ("recommended less widely") and can appeal. It is called *Reduced reach* everywhere; there is no hidden restriction.
- **Staff** (`admin_list_staff`) — authenticators waiting for approval (super_admin approves after typing the handle), staff with roles, authenticator state and last sign-in, grant/revoke (`admin_set_role`), and the role matrix.
- **Exposure model** (`/admin/ranking`; RPCs of the ranking migration) — health tiles for 7/30 days, parameters grouped with a plain-language explanation per group, inputs validated against min/max/step, per-parameter Save and Reset, a warning that changes apply immediately, "Recompute author signals", and "Feed as a being sees it" with reason, source and score breakdown per post. Analysts see parameters and health read-only.
- **Audit log** — filter by action, actor, target id and dates; **Export CSV** (super_admin, newest 5,000 rows of the current filter; the export is itself audited; cells are quoted and formula-safe).
- **Users, Content, Reports / Appeals, Communities, Demo & automation, Settings** — as before (see role matrix). Settings gained the groups *Attention thresholds* (`anomaly.*`) and *Support desk*; `ranking.*` overrides are edited only on the Exposure model page.

## Anomaly rules
Computed on request from short indexed windows; thresholds are `app_settings` keys (Settings → Attention thresholds).

| Rule | Fires when | Settings (default) | Opens |
|---|---|---|---|
| Signup spike | real signups (test accounts and demo excluded) in 24 h ≥ factor × 14-day daily average, and ≥ minimum | `anomaly.signup_spike_factor` (3), `anomaly.signup_spike_min` (20) | Users |
| Mass follows / reactions from new accounts | an account younger than N days makes ≥ F follows or ≥ R reactions in one hour (`private.rate_events`) | `anomaly.new_account_days` (3), `…_follows_per_hour` (40), `…_reactions_per_hour` (150) | the accounts |
| Accounts hitting rate limits | ≥ N accounts used ≥ 90 % of an hourly limit in the last hour | `anomaly.rate_limit_accounts` (5) | the accounts |
| Report surge on one being | ≥ N reports in 24 h against one being's profile or content | `anomaly.report_surge_reports` (3) | the being, Reports |
| Repeated identical links or text | same link, or same text ≥ 20 chars, posted ≥ N times in 24 h (demo excluded) | `anomaly.duplicate_posts` (5) | Content search |
| Demo automation has not run | demo profiles exist and none wrote a transmission for > N hours | `anomaly.automation_max_gap_hours` (36) | Demo & automation |
| Client error spike | errors in the last hour ≥ factor × 7-day hourly average, and ≥ minimum | `anomaly.error_spike_factor` (3), `anomaly.error_spike_min` (10) | Health → Faults |
| Possible message-request spam | one being starts ≥ N conversations in 24 h (count only — content is never read) | `anomaly.dm_requests_per_day` (15) | the accounts |

A refused (rate-limited) attempt is rolled back with its log row, so "hits" cannot be counted; the rule measures accounts *at* their limit instead.

## Daily rollup
`private.metrics_daily` (one row per UTC day × real/test/demo: signups, activated, DAU/WAU/MAU, posts, replies, reactions, follows, creators, interactors, D1/D7/D30 retained) and `private.metrics_snapshots` (top communities, top hashtags, creator concentration for 7 and 30 days). `private.metrics_refresh(from, to)` is an idempotent upsert. No scheduler is required: `private.metrics_ensure()` runs inside `admin_overview` / `admin_growth`, recomputes today and yesterday when the newest row is older than 10 minutes, fills missing days (first run backfills up to 400 days), refreshes cohort columns for the last 32 days and the lists hourly; concurrent callers skip. With pg_cron it can also be scheduled: `select cron.schedule('alienbook-metrics', '*/15 * * * *', 'select private.metrics_ensure(true)');`

## Role matrix
| Capability | super_admin | admin | moderator | support | analyst |
|---|---|---|---|---|---|
| Overview, Health | ✓ | ✓ | ✓ | ✓ | ✓ (no account names) |
| Users: list, detail, notes | ✓ | ✓ | ✓ | ✓ | — |
| Reveal email (audited) | ✓ | ✓ | — | ✓ | — |
| Suspend / restore, reduce reach | ✓ | ✓ | ✓ | read | — |
| Ban / unban | ✓ | ✓ | — | — | — |
| Content: hide / remove / restore / pin | ✓ | ✓ | ✓ | read | — |
| Reports & appeals: assign, resolve, decide | ✓ | ✓ | ✓ | read | — |
| Communities: suspend / archive / transfer owner | ✓ | ✓ | ✓ (suspend) | read | — |
| Edit name/bio (moderation), test flag, rank | ✓ | ✓ | — | — | — |
| Growth & engagement | ✓ | ✓ | — | — | read |
| Exposure model: parameters, recompute, preview | ✓ | ✓ | — | — | read (no preview) |
| Demo & automation statistics | ✓ | ✓ | — | — | read |
| Settings & feature flags | ✓ (incl. `security.*`) | ✓ (not `security.*`) | — | — | — |
| Staff list | ✓ | read | — | — | — |
| Roles grant/revoke, authenticator approval | ✓ (never the last super_admin; never own authenticator) | — | — | — | — |
| Hard delete user (typed handle) | ✓ | — | — | — | — |
| Audit log | ✓ + CSV export | ✓ | — | — | — |
| Direct messages | — | — | — | — | — |

Only a super_admin can act on another staff account; super_admins cannot be suspended/banned/deleted while they hold the role; staff accounts cannot be reach-limited.

## RPCs added by Admin v2 (`20261130000700_admin_v2.sql`)
| RPC | Roles | Notes |
|---|---|---|
| `admin_overview()` | all staff | refreshes the rollup when stale |
| `admin_growth(_days, _user_type)` | super_admin, admin, analyst | 7–365 days; `real` / `test` / `demo` |
| `admin_attention()` | all staff | subjects (handles, text samples) only for roles with user access |
| `admin_health(_days)` | all staff | client errors, vitals |
| `admin_list_restrictions(_kind, _id, _offset, _limit)` | super_admin, admin, moderator, support | `_id` = one being (used by user detail) |
| `admin_list_staff()` | super_admin, admin | no emails |
| `admin_export_audit(_action, _actor, _target_id, _from, _to, _limit)` | super_admin | audited (`audit_export`) |
| `admin_lookup(_q)` | super_admin, admin, moderator, support | global jump |
| `admin_session()` *(changed)* | any staff role | new permission keys: `health, growth, restrictions, reach, staff, audit_export, ranking, ranking_edit, support, ads, revenue` |
| `admin_list_appeals` *(changed)* | as before | adds `reach` (limit in force) to profile appeals |
| `admin_decide_appeal` *(changed)* | as before | overturning a profile appeal also lifts a reach limit (`reach_restore` audited) |

Used from other migrations: `admin_set_reach_limit`, `admin_list_reach_limits`, `admin_ranking_*`, `admin_approve_staff_factors`, `admin_set_role`, `admin_set_account_status`, `admin_support_stats`, `admin_ads_stats`.

Audit actions written by the new flows: `reach_limit`, `reach_restore`, `user_suspend`, `user_restore`, `appeal_upheld` / `appeal_overturned`, `staff_factor_approve`, `role_grant` / `role_revoke`, `ranking_update`, `ranking_recompute`, `audit_export`.

## Tests
- `supabase/tests/admin_rbac.test.sql` — every function commented `admin-console:` is SECURITY DEFINER with an empty search_path, revoked from anon, refused for regular users; analyst no PII; moderator limits; aal1 denied under MFA; audit written and immutable.
- `supabase/tests/admin_v2.test.sql` — 17 assertions: role × RPC matrix (72 combinations), aal1 refused, analyst read-only and without handles/samples, rules fire with linked subjects and obey their thresholds, rollup idempotent and equal to direct counts, reach limit → notice → appeal → overturn lifts it, support read-only, staff list / authenticator approval / self-approval refused, audit export filtered and itself audited, global jump.
- `e2e/admin-gate.spec.ts` — the HTTP 404 gate.

## Known limitations
- Denied attempts are not audited (the error rolls back the transaction); hard delete does not remove Storage files; a manually set rank is recomputed when the being opens their Frequency.
- Rate-limit *hits* are not recorded anywhere, so the rule counts accounts at ≥ 90 % of a limit. `private.rate_events` is pruned after two days per being.
- Anomaly rules are evaluated when a staff member opens Overview or Health; there is no background evaluation, history, acknowledgement or push/e-mail alert (needs a scheduler and a provider).
- The rollup refreshes on demand (≤ 10 minutes old when the console is open). Without pg_cron nothing refreshes it while nobody looks, which only delays the first load after a long pause.
- The 404 gate needs the Next.js middleware to run (Node/edge hosting, e.g. Amplify SSR); a fully static export would not have it — the database checks would still hold.
- An expired pass costs a staff member one 404 flash before the automatic reload. A revoked role closes the gate at once (the middleware asks the database on every request).
