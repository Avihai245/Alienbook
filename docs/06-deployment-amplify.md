# 06 — AWS Amplify, environments, deployment & rollback plan

## Environment variables (no secrets in Amplify)
| Name | Where | Value | Secret? |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `.env.production` (default) or Amplify console (override) | `https://ubkpgylpykejjeserkev.supabase.co` (prod) / staging project URL | No |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `.env.production` (default) or Amplify console (override) | the project's publishable key (`sb_publishable_…`) | No (public by design; RLS protects data) |
| `NEXT_PUBLIC_SITE_URL` | default: the branch's Amplify domain; Amplify console (override, e.g. custom domain) | `https://<domain>` | No |
| (removed) `NEXT_PUBLIC_AUTH_PROVIDERS` | — | No longer used: /auth always shows Google, Apple, Microsoft, Facebook and X; each starts working once enabled in Supabase Auth | No |
| `ALLOWED_ORIGINS` | Supabase Edge Function secret (link-preview) | comma-separated site origins | No |
| `SUPABASE_SERVICE_ROLE_KEY` | **Only** inside Supabase Edge Functions (provided automatically) | — | Yes — never in Amplify, Git or the browser |

## Amplify configuration
- Build spec: `amplify.yml` (Node 22, `npm ci`, type-check, `next build`, artifacts `.next`, caches `.next/cache` + `node_modules`). Platform must be **Web Compute (SSR)**.
- Branches: `main` → production; `staging` → staging (separate env vars pointing at a staging Supabase project). Enable branch auto-build only for these two.
- Routing: handled by Next.js (no SPA rewrites needed); direct links and refresh work for every route because each route is server-rendered.
- Headers: CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy and `no-store` + `noindex` for private areas are emitted by Next (`next.config.ts`).
- Custom domain + SSL: configure in Amplify → Domain management (ACM certificate, auto-renewed).
- Caching: public SSR pages revalidate every 60 s (`anonServerClient`), sitemap hourly; personalised data is never rendered on the server.

**Status:** this environment has no AWS access, so the Amplify app, existing branches, domain, IAM and build logs could not be inspected or changed (BLOCKED). The build itself is verified locally with `npm run build`.

## Connecting the existing Amplify app (owner checklist)
The repository is ready for the Amplify app that already exists. **No environment variables are required in the console:**
the public production values (Supabase URL + publishable key) are committed in `.env.production`, and the site URL defaults
to the branch's Amplify domain (`https://<branch>.<app-id>.amplifyapp.com`, from Amplify's `AWS_BRANCH`/`AWS_APP_ID`).
1. **App settings → General**: platform **Web Compute** (SSR; not "Web" static hosting). Build image: Amazon Linux 2023 (default).
   The build spec is `amplify.yml` in the repository (Amplify picks it up automatically; do not override it in the console).
2. **Branch**: `main` (production). Optionally `staging` with console variables pointing at a staging Supabase project.
3. **Environment variables — optional overrides only**: `NEXT_PUBLIC_SITE_URL` once a custom domain is attached (e.g.
   `https://alienbook.example`); `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` only to point a branch at another
   project. Console values win over `.env.production`. **Never add a secret** (service_role / `sb_secret_…`): the build refuses.
4. **Build guard**: `preBuild` runs `scripts/amplify-check-env.sh`. It resolves the values like Next.js (console →
   `.env.production.local` → `.env.production`) and **stops the build** with a clear message if one is missing or not https, if a
   secret key appears in the console or in any env file, or if a service-role variable is set.
5. After the deploy: add the site's domain to Supabase **Auth → URL configuration** (Site URL + redirect URLs `/auth/callback`,
   `/auth/reset`), then run the smoke test in step 7 of the deployment plan below.

**Order matters:** the new site needs the new database. Apply the migrations to production (deployment plan below) **before**
`main` with `.env.production` is deployed; otherwise the new site would talk to the old schema.

What was verified without AWS (`scripts/qa/amplify-sim.sh`): a clean clone runs exactly the `amplify.yml` commands (Node 22,
console values → `.env.production.local`, site-URL default, env check, `npm ci`, typecheck, build); with **no console values**
(`SIM_NO_CONSOLE=1`) the build passes and the bundle carries the production URL and publishable key and no local address; the
compute artifact is ~21 MB (limit 220 MB); `next start` serves every route; security headers, CSP `connect-src` with the Supabase
origin, `no-store`/`noindex` on private areas, the `/admin` 404 gate (also with a forged pass), SSR HTML with JSON-LD on public
posts/profiles, robots and sitemap with the site URL.

## Supabase settings to confirm (dashboard; not reachable from this environment)
1. Auth → URL configuration: Site URL = production domain; Redirect URLs include `https://<domain>/auth/callback`, `https://<domain>/auth/reset` (and the staging domain).
2. Auth → Password security: enable **Leaked password protection**, min length 8.
3. Auth → MFA: **TOTP enroll + verify enabled** (required: staff cannot open the admin console without it while `security.require_staff_mfa` is on).
4. Auth → Email confirmations: enabled; SMTP: custom SMTP for production volume.
5. Auth → Rate limits: keep defaults or tighten sign-in/sign-up limits.
6. Providers: enable Google, Apple, Azure (Microsoft), Facebook and Twitter (X) in Supabase Auth → Providers; add the site callback URL. Until enabled, a button explains it is being connected.
7. Bootstrap one super admin: first sign in and **enrol a TOTP authenticator** (Settings → Security), then run
   `insert into public.user_roles(user_id, role) values ('<your user id>', 'super_admin');` — granting the role approves the authenticators verified at that moment (000820). An authenticator added later must be approved by another super admin (`admin_approve_staff_factors`) or, for the only super admin, by the owner in SQL: `insert into private.staff_factor_approvals (factor_id, user_id) select id, user_id from auth.mfa_factors where user_id = '<id>' and status = 'verified' on conflict do nothing;`.

## Deployment plan (requires owner approval before step 3)
1. **Backup**: confirm a fresh point-in-time backup / take a manual backup in Supabase (Database → Backups). Record counts (`docs/reports/data-integrity.md` query).
2. **Staging**: create a Supabase staging branch or project, apply `supabase/baseline` + all migrations, deploy the `staging` Amplify branch against it, run `npm run test:rls` and `npm run test:e2e` against staging.
3. **Production DB — phase A** (backward compatible; the old site keeps working): apply migrations in order `000001, 000100, 000200, 000300, 000400, 000500, 000600, 000700, 000710, 000720, 000730, 000740, 000750, 000800, 000810, 000820` (Supabase SQL editor / `supabase db push` / MCP `apply_migration`). Verify the daily automation's next run (around 14:30 UTC) still inserts rows (Admin → Automation).
4. **Production web**: merge to `main` → Amplify builds and deploys the new site.
5. **Production DB — phase B**: immediately after the new site is live, apply `000900` (profile column privileges, server-only notifications, signup hardening) and `000910` (direct conversation/poll inserts revoked, storage listing limited to the owner's folder, legacy karma/role RPCs revoked, votes/award gifts private).
   Then the platform-completion migrations, in order: `20261130000100_ranking_v2`, `000200_business_ads`, `000300_support`, `000400_content_stories`, `000500_personal_area`, `000600_messaging_keys`, `000700_admin_v2`, `000800_phase2_security`, then `20261201000100_rls_sweep_fixes`, `20261201000200_ads_fixes`, `20261201000300_moderation_privacy`. They change ads tables and RPCs, feed ranking, storage policies and column grants that only the new site uses, so they ship together with it. Keep `features.ads = false` until the owner has reviewed `docs/04-business-ads.md` (no payment provider is connected). Set `media.public_origin` (app_settings) to the project URL if a custom API domain is used.
   Security sweep (`20261224160000`): apply the migration **first** (it creates the scheduler secret and makes cron send it; the old functions ignore the header), check that `app_settings` `media.public_origin` is this project's URL, then deploy `brief-writer`, `cosmos-ingest`, `wire`, `bootstrap-art`, `kit-covers`, `studio`, `narrate` and `demo-portraits`, keeping each one's current `verify_jwt` setting.
   Reading aloud (`20261230150000`): apply the migration, then deploy `narrate` (`index.ts` and `script.ts`, `verify_jwt` on). It needs `ELEVENLABS_API_KEY`; `ELEVENLABS_VOICE_ID` replaces the default voice. Then record the lessons once in Admin → Automation → Studio voice. Articles are recorded the first time a member presses Listen, inside `limits.narration_chars_per_day`. Any order is safe: without a recording the device's own voice reads.
6. **Deploy Edge Function** `link-preview` (`supabase functions deploy link-preview`) and set `ALLOWED_ORIGINS`.
7. **Smoke test** (10 min): sign in with an existing account, post/reply/react/follow, DM, open a protected profile in a private window, check Admin → Dashboard counts vs. step-1 counts.

## Rollback plan
| Failure | Action | Data impact |
|---|---|---|
| Frontend bug | Amplify → redeploy previous build (one click) | none |
| Phase B breaks the old site (if rolled back to it) | run `supabase/rollback/20261129000910_*.down.sql` then `…000900_*.down.sql` | none |
| Serious DB regression | run rollbacks in reverse order: 20261201000300 → 200 → 100, then 20261130000800 → 700 → 600 → 500 → 400 → 300 → 200 → 100, then 910 → 900 → 820 → 810 → 800 → 750 → 740 → 730 → 720 → 710 → 700 → 600 → 500 → 400 → 300 → 200 → 100 → 000001 | none — rollbacks restore behaviour and keep new tables/columns |
| Data corruption | Supabase point-in-time restore to the step-1 backup | loses writes after the backup → last resort |
Rollback rehearsal results: `docs/reports/migration-rehearsal.md`.
