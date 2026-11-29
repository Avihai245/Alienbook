# Alienbook — final report

**Date:** 2026-11-29 · **Branch:** `claude/stoic-newton-o9i9bv` → `main` · **Environment tested:** isolated local Supabase stacks
(main dev stack + rehearsal stack built from the production schema snapshot) and the Next.js app (dev server + production build).
**Production was not changed.** No production migration, setting, payment or data change was made; those require the owner's approval.

## 1. Results table
Statuses: PASS = built, tested and working · PARTIAL = works with a stated gap · BLOCKED = needs access/approval/provider · FAIL = known defect.

| Area | Built / fixed | Tested (evidence) | Status | Remaining risk |
|---|---|---|---|---|
| ZIP import & design fidelity | all prototype screens as real routes; 30 fidelity fixes | visual comparison of 49 screens (`visual-comparison.md`), 97 UI checks | PASS | intended deviations documented (Spaces, Calls, Shop are honest "coming soon") |
| UI/UX, mobile, accessibility | 390 px layouts, rail that fits 720 px screens, keyboard/touch reaction picker, labels, contrast | crawl: 248 page visits, 867 buttons clicked, guest/being/advertiser × 1440/390 → 0 app errors (1 transient dev-server reset, re-checked clean); axe 0 serious | PASS | light theme screenshots only partly captured |
| Database & migrations | 26 migrations (phase A/B), each with rollback | rehearsal on production snapshot: data checksums unchanged, all rollbacks, re-apply; 11 SQL suites green (`migration-rehearsal.md`) | PASS | production apply needs approval + backup |
| Authentication & account | sign-up/in, reset, magic link, onboarding, MFA, re-auth for password/email, sign out other sessions | `core.spec`, `personal-area.spec` (8/8), S01–S02, S26 | PASS | SMTP / secure password change are dashboard settings (owner) |
| Profiles & personal area | profile, edit, privacy matrix incl. blocked state, insights (views, reach, engagement, follower growth), saved, archive, export, delete | `personal_area.test.sql` 66/66, E2E 8/8 | PASS | — |
| Feed & organic exposure | "For you" v2 (sources → scoring → diversity/exploration), Following, Hot/New/Rising/Top, who-to-follow, trending; staff tuning, preview, health, reduced reach | `ranking.test.sql` 40/40; 100k-being load test (`performance.md`); design `08-organic-exposure.md` | PASS | reputation is a formula (graph rank only at scale) |
| Posts & stories | create/edit/delete, photos/video with alt text, polls (atomic), quotes, mentions autocomplete, drafts; stories viewer, author-only "Seen by", share, archive | `content_stories.test.sql` 87/87, content E2E 11/11 (across reruns) | PASS | — |
| Comments, reactions, saves, reports | threads, deep-reply notifications, five reactions with exact counts, glyph change, codex, reports with validated targets | S06–S11, S17, S31 (parallel reactions), content E2E | PASS | — |
| Followers & safety | follow/requests, protected accounts, blocks, mutes, muted words | S12–S13, S16, S23, `core_security` | PASS | — |
| Messaging (E2EE) | multi-device via recovery-code backup, requests, block, attachments, realtime | `messaging_keys.test.sql` 68/68, unit 168/168, 26-step multi-device run, S15 | PASS | no per-device revocation / forward secrecy (documented) |
| Notifications | grouped, exact unread counts, preferences, all types linked | S14, S24, `personal_area` | PASS | no push/email (needs provider) |
| Communities & Academy | communities with mod tools, private communities; courses with progress | S20–S21, `core_security` | PASS | — |
| Business Manager & ads | businesses with roles, campaigns, ads with live preview, staff review, Sponsored delivery, server-side measurement, prepaid ledger, invoices, pause/resume | `business_ads.test.sql` 150/150 (incl. 15-session concurrency), lifecycle E2E 3/3 | PARTIAL | **no payment provider**: money only via audited staff credit; ads off (`features.ads=false`) until the owner decides |
| Support | user + advertiser tickets, staff queue, internal notes, privacy-minimal requester card, stats | `support.test.sql` 16/16, E2E 2/2 | PASS | in-app only (no email provider) |
| Admin | focused console in 7 groups, real 404 for non-staff, overview, growth, attention rules, restrictions, staff & authenticator approval, audit + CSV, ranking control | `admin_v2` 18/18, `admin_rbac` 17/17, gate E2E 3/3, browser pass 70/70 | PASS | anomaly rules evaluate on page view (no scheduler) |
| Automations | daily demo automation keeps inserting as `postgres` with back-dated rows; health view | S32, `core_security` "automation insert", rehearsal | PASS | verify the next production run after deploy |
| Security | two independent reviews with exploitation; all Critical/High/Medium fixed and regression-tested | `security-review.md`, `security-review-phase2.md`, `security_fixes` 30/30, `phase2_security` 22/22 | PASS | open Lows: nonce CSP, admin JS chunks not gated (no data), DNS-rebinding window |
| Performance | set-wise RLS, index-backed feeds/search, broadcast realtime | 1k/10k/100k load tests through RLS (`performance.md`) | PASS | not measured on Supabase compute (no staging access) |
| SEO | metadata, OG, JSON-LD, sitemap, robots, llms.txt, installable web app | build output, route crawl | PASS | — |
| AWS Amplify | `amplify.yml`, env-var plan, headers, middleware-compatible SSR build | `next build` passes (78 pages + middleware) | **BLOCKED** | no AWS access from this environment — deployment and live verification must be done by the owner |
| QA | 7 Playwright specs + scripts, 11 SQL suites, 168 unit tests | final regression on the merged `main` tree (after PR #3): **E2E 71/71 passed** (18.9 min, 1 worker), **SQL 11/11 suites green**, **unit 168/168** | PASS | PR #3 only hardened two tests (ambiguous link locator, timeouts on a shared dev server) — no app change |

## 2. Where we started
A design prototype (ZIP) and a production Supabase project with 62 demo + 5 real profiles, ~1,046 posts, ~1,165 replies and 848 follows,
written daily by a demo automation. Followers-only posts were readable by anyone, counters and timestamps could be forged, and there
was no admin, moderation, messaging security or real backend logic behind the screens.

## 3. What was built (summary)
See `features-completed.md` (phase 1) and the phase-2 docs: `04-business-ads.md`, `05-admin.md`, `07-messaging-encryption.md`,
`08-organic-exposure.md`, `09-support.md`, `docs/dev/OWNER-ACTIONS-personal-area.md`.

## 4. Problems found and fixed (highlights)
- Visibility leak of followers-only posts; counter/author forgery; role escalation (phase 1).
- **DM interception by a hidden third member (Critical)**, staff MFA self-bootstrap, report abuse, rate-limit bypass (review 1).
- Single-device DMs that locked out other devices (QA-06) → recovery-code backup.
- Ad images from foreign hosts, swappable approved images, private-hashtag inference through reach estimates, billing from brand-new
  accounts (review 2) → fixed in `20261130000800_phase2_security.sql`.
- Feed/search that did not scale (3–9 s at 100k beings) → 15–55 ms.
- QA bugs (reactions, polls, offline toasts, mention spam, alt text, flaky start, network error shown as "account doesn't exist").

## 5. Decisions taken independently
- Exposure model: principles learned from X's open-source code (AGPL — nothing copied), re-implemented in SQL with tunable, audited parameters.
- Ads are a prepaid ledger with staff-granted credit until a payment provider is chosen; ads stay off by default.
- "Reduced reach" is transparent (the being is notified and can appeal), never a secret shadow-ban.
- Minimum ad audience of 20 and established-viewer rule (k-anonymity and fraud resistance).
- DM multi-device via an encrypted identity backup (recovery code) rather than per-device keys.

## 6. What is not done / risks
- **Owner actions (BLOCKED):** AWS Amplify app and branches, staging project, Supabase dashboard settings (TOTP, leaked-password
  protection, redirect URLs, SMTP, secure password change), production backup and migration approval, Edge Function deploy, bootstrap
  of the first super admin, final legal texts (policy pages are drafts with placeholders).
- **Needs providers:** card payments for ads, email/push notifications, AI (Ali), calls/Spaces infrastructure.
- **Known limitations:** `remaining-gaps.md` plus the "Not done" sections of each phase-2 document.

## 7. Production readiness — decision
**GO for merging the code to `main`. NO-GO for switching production on today** — not because of a known defect, but because the
release conditions that need the owner are open: the site has not run on AWS Amplify/staging (no access here), the production database
migrations need a fresh backup and explicit approval, the legal pages are drafts, and the Supabase Auth settings above must be set.
Once those are done, follow `docs/06-deployment-amplify.md` (backup → staging → phase A → deploy → phase B → smoke test).

## 8. Final end-to-end verification (scheduled check, 2026-11-29 07:17 UTC, on the merged `main` tree)
Everything below ran on the code that is on `main` (`git diff origin/main HEAD` empty), against the isolated local stacks.

| Check | Result | Status |
|---|---|---|
| Phase-2 workstreams (advertiser/Business Manager, content & stories, personal area, multi-device DMs, admin v2, support, ranking v2) | all merged; no open work in progress | PASS |
| `npm run test:rls` — 11 SQL suites | 11/11 green (business_ads 150, content_stories 87, messaging_keys 68, personal_area 66, ranking 40, security_fixes 30, phase2_security 22, admin_v2 18, admin_rbac 17, support 16, core_security) | PASS |
| `npm test` — unit | 168/168 | PASS |
| `npx tsc --noEmit`, `npx eslint .` | 0 errors | PASS |
| Production build (`NEXT_DIST_DIR=.next-verify next build`) | 78 pages + middleware; no service-role or secret key in the client bundle | PASS |
| Playwright — all specs (core, scenarios, support, business-ads, content-stories, personal-area, admin-gate, mobile) | **71/71 passed** | PASS |
| Multi-device encrypted messaging script | **26/26 steps** (recovery code, restore, photos, reset, safety numbers, requests, block, realtime) — the script now makes its own photo fixture | PASS |
| Screen + button crawl: guest, being, advertiser × 1440 / 390 | **248 page visits, 859 buttons clicked, 0 problems** (no page/console errors, no 5xx, no horizontal scroll; non-staff get 404 on `/admin`) | PASS |
| Staff screens | covered by `admin_v2`/`admin_rbac` SQL suites and the admin-gate + business-ads staff views E2E (MFA-gated console) | PASS |
| Algorithm — tests | `ranking.test.sql` 40/40 | PASS |
| Algorithm — sanity on the demo graph (viewer following 10+) | top 50 of "For you": 25 in-network, 23 global, 2 exploration; 24 from followed / 26 discovery; 19 distinct authors in the top 20 (max 2 per author); all fresh (< 7 days); **0 posts the viewer may not see** (followers-only, removed, blocked) | PASS |
| Algorithm — cold start (being who follows no one) | "For you" 30 items (trending 28, lineage 1, new voice 1); Following 0 (correct); Hot/Top/Latest 30, Rising 21 | PASS |
| Migration rehearsal (production snapshot, 26 migrations) | forward → data checksums identical (62 profiles, 1,046 posts, 1,165 replies, 847 follows; content/counters/follows/profiles md5 unchanged) → all suites green → 26 rollbacks in reverse → forward again → all suites green | PASS |
| Merge to `main` | PRs #2, #3, #4 (+ this report) merged; `main` tree == tested tree | PASS |
| AWS Amplify deployment | cannot be checked from this environment (no AWS access); **not claimed to work** | **BLOCKED** |

### What the owner must do to deploy and verify on Amplify
1. **Amplify app**: connect the repository, branch `main` (and a `staging` branch), using `amplify.yml`; platform *Web Compute* (SSR).
2. **Environment variables** (no secrets): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable key), `NEXT_PUBLIC_SITE_URL`, optional `NEXT_PUBLIC_AUTH_PROVIDERS` — see the table at the top of `docs/06-deployment-amplify.md`. Never add the service-role key.
3. **Supabase dashboard**: Site URL and redirect URLs for the Amplify domain, leaked-password protection, TOTP MFA on, email confirmations + SMTP, secure password change.
4. **Backup, then staging**: take a fresh backup; create a staging project, apply baseline + all migrations, deploy the `staging` branch against it and run `npm run test:rls` and `npm run test:e2e` there.
5. **Production** (only with your explicit approval): phase-A migrations → Amplify deploys `main` → phase-B migrations (incl. the eight `20261130*` migrations) → deploy the `link-preview` Edge Function → bootstrap the first super admin (TOTP).
6. **Verify live**: open the Amplify URL — home, sign-in, post/reply/react/follow, DM with recovery code, a protected profile in a private window, `/admin` returns 404 for a normal being and opens for staff with MFA, Admin → Dashboard counts match the backup counts, and the demo automation's next daily run still inserts posts.
7. Keep `features.ads = false` until a payment provider is chosen.

**Decision (unchanged): GO for the code on `main`; NO-GO for switching production on** until steps 1–6 are done by the owner.

## 9. Full-system verification, round 3 (2026-11-29, evening) — every screen, every button, advertising, RLS, Amplify
Method: `docs/qa/full-system-verification-prompt.md` (personas × areas × widths, dead-click definition, bug protocol, exit
criteria). Everything ran against the isolated local stacks; the browser suites ran against a **production build** made from a
clean clone with the exact `amplify.yml` commands (what Amplify runs), not the dev server.

### Results
| Check | Result | Status |
|---|---|---|
| SQL suites (`npm run test:rls`) | **13/13** green — business_ads 152, content_stories 87, messaging_keys 68, personal_area 66, ranking 40, rls_sweep 40, security_fixes 30, phase2_security 22, admin_v2 18, admin_rbac 17, support 16, moderation_privacy 12, core_security | PASS |
| Unit tests | 168/168 | PASS |
| TypeScript / ESLint | 0 errors / 0 errors, 0 warnings | PASS |
| Amplify simulation (clean clone, `amplify.yml`, `next start`, headers, gate, SSR) | 65/65 checks; artifact 21 MB (limit 220 MB) | PASS |
| Amplify build with **no console configuration** (`SIM_NO_CONSOLE=1`) | passes with the public defaults + branch domain; bundle has the production URL + publishable key, no local address, no secret | PASS |
| Playwright, all specs, production build | **80/81**, then the 1 failure (S09, test timing) fixed and re-run → pass; includes ads-targeting 6/6 and business-ads 3/3 | PASS |
| New: admin ↔ user transitions (`e2e/admin-user.spec.ts`) | 4/4 — MFA, every allowed section, no access to the rest, back/forward, console action seen in the app, demotion on the next request, non-staff never reach it | PASS |
| New: ad model + targeting through the UI (`e2e/ads-targeting.spec.ts`) | 6/6 — lineage, community, hashtag (public posts only), location, saved audience, combined; CPM per impression, CPC per first click; budget and zero balance stop delivery; every Business Manager button per role | PASS |
| New: campaign builder on a phone (`e2e/ads-mobile.spec.ts`) | 1/1 — five steps at 390 px, image upload, live preview, no horizontal scroll, database matches | PASS |
| New: Being Studio (`e2e/studio.spec.ts`) | 1/1 — download JPEG, use as profile picture, post to feed | PASS |
| Route crawl (guest / being / advertiser × 1440 / 390, production build) | **248 page visits, 1,131 buttons, 0 problems** | PASS |
| Dead-click sweep (static handler check + click-effect detection, 4 personas × 2 widths) | guest 106 pages, being 108 (3,452 elements, 777 clicks), advertiser 20, staff 36 — **0 dead clicks, 0 broken links**. Open: the guest /studio sweep at 1440 does not finish inside the time limit in the headless browser; the page itself is verified responsive by hand (≤ 32% main-thread load with 20 layers and the heaviest filter) and passes for guest 390 and being 1440/390 | PASS (1 sweep limit open) |
| RLS sweep (`scripts/qa/rls-sweep.cjs`: catalog + REST, 9 personas, 100 tables, 196 RPCs, 998 write probes) | **0 leaks, 0 unexpected writes, 0 catalog FAIL**, 14/14 positive controls | PASS |
| Migration rehearsal (production schema snapshot + demo data, 29 migrations) | data checksums unchanged, 13 suites green twice, 29 rollbacks | PASS |
| Production schema = rehearsed baseline (read-only fingerprint) | identical: 393 columns, 30 functions, 143 policies, 60 tables, 2 triggers | PASS |
| "Execute each file as one string" (the method for production) | schema fingerprint identical to applying the files directly: 771 columns, 414 functions, 150 policies, 100 tables, 107 triggers | PASS |

### Bugs found in this round and fixed
| # | Bug | Fix |
|---|---|---|
| 1 | **Amplify builds failed**: Settings › Security created the browser Supabase client while rendering on the server, so `next build` died in prerender when the public env vars were absent | client created where it is used (`SecuritySettings.tsx`) |
| 2 | Amplify needed manual console setup; a pasted secret key would have shipped | `amplify.yml` + `scripts/amplify-check-env.sh`: values resolved like Next.js (console → `.env.production.local` → `.env.production`), site URL defaults to the branch domain, build refused on missing/non-https values or any secret |
| 3 | **Dialogs kept only the first typed character** (focus jumped back on every keystroke) — 22 dialogs | `Modal.tsx`: effect runs once per opening |
| 4 | Dialogs focused their Close button | first field gets focus (visible elements only) |
| 5 | No way to turn off personalised ads | Settings › Privacy › Ads switch |
| 6 | Small audiences showed "— of N" | "Fewer than 20 beings" + reason |
| 7 | "Why am I seeing this" could cite a followers-only hashtag | `20261201000200_ads_fixes.sql` |
| 8 | Staff identities readable on reports, appeals, settings, announcements (RLS-SWEEP-1) | column grants (`20261201000100`) |
| 9 | `private.notify` / `touch_activity` executable by API roles (RLS-SWEEP-2) | revoked |
| 10 | Who moderated a post, and a restore's staff note, readable by everyone (RLS-SWEEP-3) | moved to `private.transmission_moderation` (`20261201000300`) |
| 11 | View counts of posts the caller cannot see (RLS-SWEEP-4) | answer 0 unless visible |
| 12 | Dead clicks: support-desk Search with nothing to search; community "See all" while Members is open; Beams "Record" gave no feedback for seconds | disabled / hidden / "Starting camera…" |
| 13 | Being Studio froze slow devices (filters + shadows redrawn 60×/s) | 30 fps and an adaptive frame budget (≤ ~25% of the main thread) |
| 15 | Studio: unlimited stickers/text slowed the page | at most 20 layers, buttons disable with a note |
| 14 | Advertiser copy: "Reach 1 beings", "1 ads", campaign charts saying "not tracked" for days without impressions | singular/plural; "no impressions" / "no clicks" |

Test-only corrections (no app change): S09 waits for the server's confirmation before a full page load; ads-targeting waits for
focus inside the dialog; the dead-click sweep got unique per-document element ids (an id collision had made it click the
neighbouring button), a reload after camera clicks, a late-effect check, and it no longer publishes (post to feed / use as
profile — covered by `e2e/studio.spec.ts`).

### Production
- **Read-only checks**: schema fingerprint identical to the rehearsed snapshot; data snapshot before any change: 67 profiles
  (62 demo), 1,048 posts, 1,165 replies, 848 follows, 9 reactions, 67 users.
- **Backup taken** (the only production change so far, approved by the owner as part of "production + migrations"): schema
  `backup_20261129` with a copy of every public table (59) and the storage metadata; not exposed to the API; content checksum
  verified equal to the live table.
- **Migrations: not applied yet.** The owner approved them; the method (a Supabase access token, or fetching the files from the
  public GitHub repository inside the database with `pg_net`) is the owner's choice. Both apply the exact repository files.
- **Amplify**: the public defaults (`.env.production`: Supabase URL + publishable key) are ready but **not committed yet** — they
  are committed and merged right after the migrations, so the new site never talks to the old schema.
