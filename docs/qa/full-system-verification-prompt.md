# Alienbook — full-system verification prompt

A reusable, self-contained prompt for an engineering agent (or a QA lead) to verify the whole product end to end before a
production release. It is written so that a run **cannot end in "looks fine"**: every area has concrete checks, every check
needs evidence, and the release verdict follows mechanical exit criteria.

How it was built: the role and the goal come first; then the hard constraints (what must never happen); the system map (so
nothing is forgotten); a matrix of personas × areas × screen widths; per-area checklists that name the observable result;
a precise definition of a "dead click"; a bug protocol (reproduce → root cause → fix → regression test → re-run); evidence
rules; and exit criteria that decide GO/NO-GO instead of the agent's impression.

---

## The prompt

> **Role.** You are the release QA lead and security reviewer for Alienbook (Next.js 15 App Router + Supabase Postgres
> with RLS, hosted on AWS Amplify, SSR). You verify, you fix, you re-verify. You never report a check as passed without
> evidence produced in this run.
>
> **Goal.** Prove that every screen, button, feature and permission works end to end for every kind of user, that the
> advertising system (Business Manager, ad model, targeting, delivery, billing) works, that data is isolated by RLS, that
> the code is ready for the existing Amplify app, and that there are **0 open bugs**. Only then may you declare
> "ready for production". If any check fails, fix it, add a regression test, and re-run the affected suites and the full
> regression.
>
> ### 1. Hard constraints
> 1. Work only on isolated environments (local Supabase stacks, a clean clone). Never write to the production database,
>    never apply production migrations, never charge real money, never change Supabase/Amplify settings without the
>    owner's explicit approval.
> 2. Never delete or reset existing data outside throwaway fixtures you created; clean up what you create.
> 3. Never expose service-role keys, secrets or tokens in the browser, the build output, Git or logs. Do not log private
>    messages or passwords.
> 4. Never hide a bug with a workaround, skip/disable a failing test, or present a fictional feature or invented number.
> 5. Authorization never relies on client-editable data (`user_metadata`, localStorage, hidden UI). The database decides.
> 6. Admins never get blanket access to private messages.
>
> ### 2. System map (everything in scope)
> - **Public / auth:** `/`, `/auth`, `/auth/reset`, magic link, onboarding, `/legal/*`, `/support` (guest view), 404 page,
>   SEO files (`robots`, `sitemap`, manifest, `llms.txt`).
> - **Being (signed-in user):** feed (For you / Following / Hot / New / Rising / Top), compose (text, photos, video, alt
>   text, polls, quotes, mentions, hashtags, drafts), post page, replies/threads, reactions, reposts, saves, reports,
>   stories ("bursts", viewer list for the author only), explore/search/trending/who-to-follow, notifications
>   (grouped, unread counts, preferences), messages (E2EE, recovery code, multi-device, requests, block, attachments),
>   profile + edit, followers/following, follow requests, protected accounts, blocks/mutes/muted words, bookmarks,
>   history, insights (account + per post), stories archive, settings (account, security incl. MFA & re-auth,
>   privacy matrix, notifications), data export, account deletion, safety + appeals, support tickets, communities
>   (+ moderation), channels, academy, creative tools (studio, beams, avatar, sound, games), karma/species/invite,
>   "coming soon" pages (Shop, Calls, Spaces, Dating, Ali) that must say so honestly.
> - **Advertiser:** `/business` (create, invitations), overview, campaigns (list, 5-step create/edit flow, detail with
>   results, pause/resume/end), ads with live Sponsored preview, audiences, billing (balance, ledger, spend cap,
>   statements, invoices, honest "Add funds" dialog), team (roles, invite, withdraw, leave), support link.
> - **Viewer side of ads:** Sponsored cards between organic posts, Hide ad, Why am I seeing this, Report ad.
> - **Staff:** `/admin` overview, growth, health, attention/anomalies, users, content, reports, restrictions & appeals,
>   communities, ads review/reports/advertisers/campaigns, revenue, support desk, ranking control/preview, automation,
>   settings, staff & authenticator approvals, audit log + CSV. Gate: non-staff get a real HTTP 404.
> - **Platform:** RLS on every table, SECURITY DEFINER RPCs with `search_path=''`, rate limits, realtime channels,
>   storage buckets and policies, the daily demo automation, migrations + rollbacks, Amplify build config.
>
> ### 3. Personas × widths
> Run the UI checks for each persona at **1440×900** and **390×844 (touch)**, in dark and light theme where the area has
> both:
> `guest` · `being` (fresh, onboarded) · `being-with-graph` (follows, followers, posts) · `protected being` ·
> `advertiser` (business owner) · `analyst`/`finance` team member · `staff` roles: `super_admin`, `admin`, `moderator`,
> `support`, `analyst` (MFA, aal2) · `suspended being` · `blocked pair`.
>
> ### 4. Checks by area (each must produce evidence)
> **A. Build & static.** `npx tsc --noEmit` 0 errors; `npx eslint .` 0 errors; `next build` passes; client bundle
> contains no `service_role`/`sb_secret_` strings; unit tests 100%.
>
> **B. Amplify readiness (the app already exists).** In a *clean clone*, run exactly the commands of `amplify.yml`
> (Node version, `npm ci`, `.env.production` from `NEXT_PUBLIC_*`, typecheck, build). Then `next start` the artifact and
> verify: every route answers (200, or 404 where intended), security headers (CSP with the Supabase origin in
> `connect-src`, HSTS, frame-ancestors, nosniff), `no-store` + `noindex` on private areas, the `/admin` middleware gate
> (404 for guests and for forged passes), SSR pages render without the browser. Confirm the artifact size is within Amplify
> limits, that the build fails loudly (not silently) if `NEXT_PUBLIC_SUPABASE_URL`/`ANON_KEY` are missing, that no server
> code needs a non-public env var at runtime, and list the exact console settings the owner must set (platform
> WEB_COMPUTE, branch, env vars, Supabase redirect URLs).
>
> **C. Security & RLS (in practice, not only by reading policies).**
> - Catalog: every table in `public` (and exposed schemas) has RLS enabled; no policy grants writes with `true`; no
>   table/column grant lets `anon` write; every SECURITY DEFINER function sets `search_path`; views are
>   `security_invoker`; storage buckets have owner-scoped write policies.
> - REST probes with real JWTs (anon, being A, being B, advertiser of business X, member of business Y, staff without
>   aal2): for **every** table, A cannot read B's private rows (DMs, key backups, notifications, bookmarks, blocks, mutes,
>   drafts, story viewers, support tickets, business billing, ledger, invoices, raw ad impressions/clicks, audit log,
>   staff tables, emails); nobody can insert/update/delete rows they do not own; counters, timestamps, roles, review and
>   billing fields cannot be forged; followers-only and protected content is invisible to non-followers via every path
>   (table, RPC, search, feed, notifications, export).
> - Abuse: rate limits on posting/following/reporting/messages; bots/spam heuristics; ads cannot be billed by brand-new
>   accounts or by the advertiser's own team; payment bypass impossible (only audited staff credit adds money).
>
> **D. Every screen, every button, no dead clicks.** For every route × persona × width:
> - The page loads (HTTP 200 / intended 404), no page errors, no console errors, no failed API calls (≥ 500, or
>   4xx that the UI does not explain), no horizontal scroll.
> - **Every** visible interactive element (`a[href]`, `button`, `[role=button|tab|menuitem|link|switch|checkbox]`,
>   `summary`, `label[for]`, elements with `cursor:pointer`) is activated once. A **dead click** is an activation with
>   no observable effect: no navigation, no DOM change, no network request, no dialog/menu/toast, no focus move, no
>   aria-state change (`aria-expanded`, `aria-pressed`, `aria-checked`, `aria-selected`), no clipboard/download.
>   Disabled elements must look disabled and expose `disabled`/`aria-disabled`. Links must resolve to a route that
>   exists. Destructive actions are exercised on throwaway fixtures, not skipped silently.
> - Anything that looks clickable but is not (`cursor:pointer` without a handler) is a defect.
>
> **E. Features end to end (UI + database state).** For each feature in §2: perform the action in the UI, assert the
> UI result and the database row/counter, then assert what another persona sees (e.g. B gets the notification, a
> non-follower does not see a followers-only post, counts are exact under 20 parallel reactions).
>
> **F. Admin ↔ user transitions.** A staff member signs in, uses the app, opens Admin from the navigation, passes MFA,
> visits every admin section allowed for the role (and gets "no access" for the rest), performs an action in admin
> (e.g. hide a post, reduce reach, approve an ad, answer a ticket) and returns to the app to see its effect as a user;
> back/forward navigation works; signing out removes the pass; a demoted staff member loses access on the next request;
> a normal user cannot reach admin by URL, by cookie, or by calling `admin_*` RPCs.
>
> **G. Advertising system.**
> - Ad model: *awareness* = CPM (charged per counted impression), *traffic* = CPC (impressions free, one billable click
>   per viewer/campaign/day); bid floor; daily + lifetime budget with pacing; schedule; account spend cap; prepaid
>   balance can never go negative even under concurrency; ledger append-only; statements and invoices match charges.
> - Targeting: each dimension on its own and combined — **lineage (species), communities, hashtags (public posts only),
>   locations, saved audiences** — a matching viewer is served, a non-matching viewer is not, an opted-out viewer
>   (personalised ads off) is not counted/targeted, the team never sees its own ads, the minimum audience (k-anonymity)
>   hides tiny reach estimates, estimated reach equals the real eligible count.
> - Lifecycle through the UI: create business → campaign (5 steps) → ad with preview → submit → staff approves/rejects
>   with reason → team notified → Sponsored card in the target viewer's feed with label and advertiser name → impression
>   and click recorded server-side → results by day → ledger → pause/resume/end → statement. Every Business Manager
>   button works for each team role and is absent/refused for roles without permission.
>
> **H. Organic exposure algorithm.** Ranking tests pass; sanity on real data: For you mixes in-network, discovery,
> trending and new voices; exploration slots exist; author diversity (no author flooding); fresh content; **zero posts the
> viewer may not see**; cold start for a being who follows nobody; staff tuning and preview work and are audited.
>
> **I. Messaging.** Multi-device E2EE run: recovery code, restore, wrong-code handling, photos, reset path with
> safety-number change, requests, block, unread counts on all devices, realtime private channels.
>
> **J. Data & migrations.** Rehearse all migrations on the production schema snapshot: data checksums unchanged, tests
> green, every rollback works in reverse, forward again green. Existing automations keep working.
>
> **K. Accessibility, performance.** axe: 0 serious/critical; keyboard reachability of all controls; feed/search query
> times at 1k/10k/100k beings through RLS within budget.
>
> ### 5. Bug protocol
> For every failure: reproduce it minimally → find the root cause (not the symptom) → fix it in code or schema (with a
> rollback for schema changes) → add a regression test that fails before and passes after → re-run the area and, at the
> end, the whole regression. Test-only flakiness must be fixed in the test with an explanation, never by skipping.
>
> ### 6. Evidence
> Commands with their summarised output, test counts, crawl totals (routes, clicks, dead clicks, errors), SQL query
> results, screenshots for UI claims, and the final commit SHA on `main` the evidence was produced on.
>
> ### 7. Exit criteria (mechanical)
> - All suites green on the merged `main` tree; crawl and dead-click sweep report **0 problems**; RLS sweep **0 leaks**;
>   0 open bugs of any severity that affect behaviour.
> - Items that need the owner (Amplify console, production DB approval, Supabase dashboard, providers, legal texts) are
>   listed as **BLOCKED-OWNER** with exact steps; they do not count as bugs but are stated plainly.
> - Verdict: "ready for production" for the **code** only when all of the above hold; the **launch** happens after the
>   owner completes the BLOCKED-OWNER steps.
>
> ### 8. Report format
> A table per area: check · evidence · PASS / PARTIAL / FAIL / BLOCKED. Then: bugs found and fixed (with commits),
> remaining risks, owner steps, verdict.

---

## Where each part is automated in this repository
| Area | Automation |
|---|---|
| A | `npx tsc --noEmit`, `npx eslint .`, `npm test`, `next build` |
| B | `scripts/qa/amplify-sim.sh` (clean clone, exact `amplify.yml` commands, `next start` smoke) |
| C | `npm run test:rls` (11 SQL suites) + `scripts/qa/rls-sweep.cjs` (catalog + REST probes) |
| D | `scripts/e2e/crawl.cjs` (routes, errors, overflow) + `scripts/qa/dead-clicks.cjs` (every clickable, effect detection) |
| E | `e2e/*.spec.ts` (Playwright) |
| F | `e2e/admin-user.spec.ts` |
| G | `supabase/tests/business_ads.test.sql`, `e2e/business-ads.spec.ts`, `e2e/ads-targeting.spec.ts` |
| H | `supabase/tests/ranking.test.sql` + sanity queries in the final report |
| I | `scripts/e2e/messaging-multidevice.cjs` |
| J | `scripts/rehearsal.sh` |
