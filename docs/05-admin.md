# 05 — Admin console

Route: `/admin` (noindex, `no-store`). Visible in the nav only to staff; non-staff get a 404 page. Every permission is enforced in Postgres by 32 `public.admin_*` SECURITY DEFINER functions (`search_path=''`) that call `private.is_staff(roles)`; the UI is a mirror.

## Access
1. Roles live in `public.user_roles` (`super_admin`, `admin`, `moderator`, `support`, `analyst`; legacy `profiles.is_admin` = admin). Clients cannot write `user_roles`.
2. While `app_settings.security.require_staff_mfa` is true (default), staff need an **aal2** session: the console walks through TOTP enrollment (QR + secret) or verification. **Supabase Auth → MFA (TOTP) must be enabled in production**, otherwise no staff member can pass the gate.
3. **Approved authenticators (000820, security review H-1).** An aal2 session only counts when every verified authenticator on the staff account is approved. Authenticators verified when a role is granted are approved automatically; one enrolled later (e.g. a new phone — or an attacker holding the password) blocks staff access with "waiting for super admin approval" until another super admin runs `admin_approve_staff_factors(<user id>)` (audited). Self-approval is refused.
4. Bootstrap the first super admin (once): sign in, enrol TOTP in the console's MFA step or Settings → Security, then in SQL `insert into public.user_roles (user_id, role) values ('<auth user id>', 'super_admin');` (this approves the verified authenticator). If the only super admin later re-enrols, the owner approves in SQL: `insert into private.staff_factor_approvals (factor_id, user_id) select id, user_id from auth.mfa_factors where user_id = '<id>' and status = 'verified' on conflict do nothing;`

## Role matrix
| Capability | super_admin | admin | moderator | support | analyst |
|---|---|---|---|---|---|
| Dashboard, automation health, demo stats | ✓ | ✓ | ✓ | ✓ | ✓ |
| User list & detail (no email) | ✓ | ✓ | ✓ | ✓ | — |
| Reveal email (audited) | ✓ | ✓ | — | ✓ | — |
| Notes on users | ✓ | ✓ | ✓ | ✓ | — |
| Content: hide / remove / restore / pin | ✓ | ✓ | ✓ | — | — |
| Reports & appeals: assign, resolve, decide | ✓ | ✓ | ✓ | read | — |
| Suspend (N days) / restore | ✓ | ✓ | ✓ | — | — |
| Ban | ✓ | ✓ | — | — | — |
| Edit name/bio (moderation), test flag, rank | ✓ | ✓ | — | — | — |
| Communities: suspend / archive / transfer owner | ✓ | ✓ | ✓ (suspend) | — | — |
| Settings & feature flags | ✓ (incl. `security.*`) | ✓ (not `security.*`) | — | — | — |
| Roles grant/revoke | ✓ (never the last super_admin) | — | — | — | — |
| Hard delete user (typed handle) | ✓ | — | — | — | — |
| Audit log | ✓ | ✓ | — | — | — |
Only a super_admin can act on another staff account; super_admins cannot be suspended/banned/deleted while they hold the role. **No role can read direct messages** (they are E2EE; reported DMs show only sender and time, plus any text the reporter chose to include).

## Screens
- **Dashboard** — date range (7/30/90/custom) and user type (real/demo/test): real users, demo profiles, test accounts, signups per day, DAU/MAU (from `user_activity_days`; tracked from release, never backfilled), suspended/banned, posts/replies/reactions/follows real vs demo, engagement, D1/D7 retention where data exists, open reports, client errors and Web Vitals p75.
- **Users** — search, filters, cursor pagination, detail with moderation history, reports filed/against, notes, actions per the matrix. Suspension also sets `auth.users.banned_until` and revokes refresh sessions (existing access tokens can still read until expiry, ≤1h).
- **Content** — all transmissions incl. hidden/removed, filters, edit history, actions with reason; the author is notified.
- **Reports / Appeals** — queue by status/priority, resolve with an optional atomic action; reporters are notified.
- **Communities**, **Automation** (runs reconstructed from `inserted_at`; last run, rows per run, 30-day history, missed days, estimated next run — no "run now", no duplicate scheduler), **Settings**, **Audit log** (append-only; account deletion only nulls the actor reference).

## Tests
`supabase/tests/admin_rbac.test.sql` — 14 assertions (anon/regular users denied on all admin functions; analyst no PII; moderator limits; aal1 denied under MFA; audit written and immutable).

## Known limitations
Denied attempts are not audited (the error rolls back the transaction); hard delete does not remove Storage files; a manually set rank is recomputed when the being opens their Frequency (rank is derived by design).
