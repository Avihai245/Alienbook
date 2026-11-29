# Alienbook — independent security review, Phase 2 areas (local stack)

Reviewer: independent security / Supabase-Postgres reviewer. I did not build these areas; every claim in `docs/04-business-ads.md`, `docs/05-admin.md`, `docs/07-messaging-encryption.md`, `docs/08-organic-exposure.md`, `docs/09-support.md` and `docs/dev/OWNER-ACTIONS-personal-area.md` was treated as unverified and re-tested.
Date: 2026-11-29. Target: local stack only (API `http://127.0.0.1:54321`, DB `127.0.0.1:54322`, app `http://localhost:3000`, Next.js 15.5.29 dev server). Production (`ubkpgylpykejjeserkev`) was never contacted, no Supabase MCP tool was used, `next build` was not run.
No application code or migration was changed. Throwaway beings `sec2_*@test.local` (11) and their data were created through the public API and removed afterwards (see "Cleanup"). carol was not touched.

Scope: migrations `20261130000100_ranking_v2` … `20261130000700_admin_v2`, `src/middleware.ts`, `src/features/admin/StaffPass.tsx`, `src/features/business/SponsoredCard.tsx`, `src/features/admin/AuditView.tsx` (CSV), `src/lib/safe-next.ts`, plus regression of the earlier review's C-1, H-1, H-2, M-1 (and M-8).

## Summary

| Severity | Count |
|---|---|
| Critical | 0 |
| High | 1 |
| Medium | 3 |
| Low | 6 |
| Info | 8 |

The new areas are in much better shape than phase 1: every new table has RLS, every new SECURITY DEFINER function has `search_path=''`, no new function is executable by `anon` except three read-only public ones, business isolation, the support desk and key backups held against every direct attack, and the money path (row locks, check constraint, append-only ledger) survived parallel races. **The earlier fixes C-1, H-1, H-2 and M-1 did not regress.** The problems are all in the advertising system's trust boundaries: the "own storage only" rule for ad images is not enforced (High), an approved image can be replaced without review, audience estimates are an exact oracle over hashtags of non-public posts, and billing trusts brand-new accounts.

| ID | Sev | Component | One-line description |
|---|---|---|---|
| H-1 | High | Ads (`public.ad_save` → `private.own_post_media`, `SponsoredCard.tsx`) | An ad image on **any host** passes the "own storage only" check: after staff approval the advertiser can serve anything, and every viewer's browser fetches the advertiser's server (tracking pixel: IP, user agent, time). |
| M-1 | Medium | Ads + Storage (`post-media owner update` policy) | An approved ad image can be overwritten in Storage (`x-upsert`) at the same URL; the ad stays `approved` and serves the new picture without re-review. |
| M-2 | Medium | Ads targeting (`public.ad_estimate_reach`, `private.ad_eligible`) | Exact reach counts include hashtags from followers-only / protected / private-community posts, with no minimum audience: any signed-in being can test whether a specific being used a hashtag in a private post, and can target one person. |
| M-3 | Medium | Ads billing (`record_ad_impression`, `record_ad_click`, `private.ad_eligible`) | Brand-new, unestablished accounts are billable viewers: a 77-second-old account produced a billed 50-cent click; open sign-up lets a competitor drain any traffic campaign. |
| L-1 | Low | Business (`businesses` SELECT policy/grant) | Billing email, legal name, tax id and billing address are readable by every member (advertiser, analyst) through PostgREST although the RPCs and the matrix restrict them to owner/admin/finance. |
| L-2 | Low | Business (`business_invitation_respond`) | A pending invitation keeps the privileges of an inviter who has since been removed or demoted (removed admin's invitation still makes the invitee admin). |
| L-3 | Low | Personal export (`export_my_data`, section `ad_accounts`) | The export returns the live balance/spend of a business's ad account to whoever created it, also after they were demoted to a non-billing role or removed from the business. |
| L-4 | Low | Staff identity (`ad_creatives.reviewed_by`, `transmissions.moderated_by`) | Advertisers can read which moderator reviewed their ad; `export_my_data` (and the author's row) exposes the staff id that moderated a post, unlike the ledger/appeals which deliberately hide it. |
| L-5 | Low | Admin ranking (`admin_ranking_preview`) | "Feed as this being sees it" returns excerpts of followers-only/private posts visible to the target and is not audited. |
| L-6 | Low | Admin gate (`src/middleware.ts`) | The console's JavaScript is served without the gate (`/_next/static/chunks/app/(app)/admin/*.js` → 200, 2.7 MB naming every admin RPC); the 404 only hides the HTML route. |
| I-1 … I-8 | Info | various | Non-idempotent tag stripping, small throttle overshoot, minor oracles, test reliability — see below. |

## Methodology
1. **Code review** of the seven migrations (6 448 lines), the middleware/StaffPass, the sponsored card, CSV export and `safe-next`.
2. **Catalogue inventory** as `postgres`: RLS flags, policies, table and column grants for `anon`/`authenticated`/`service_role`, SECURITY DEFINER + `proconfig` + EXECUTE privileges, realtime publication, PostgREST exposed schemas, DB logging settings.
3. **Exploitation through the real API with real JWTs**: 11 throwaway beings (`POST /auth/v1/signup`, password grant), four of them staff (moderator, analyst, support, admin) with a TOTP factor enrolled **through GoTrue** and a role granted as `postgres` (which approves the verified factor, as documented); aal2 tokens from `/auth/v1/factors/{id}/verify`. Businesses, campaigns, ads, credits, tickets, stories, polls, key backups and DMs were created through the RPCs. `features.ads` was switched on for the delivery tests and restored.
4. **Concurrency** with `xargs -P`: 18 parallel impressions against one budget, 12 parallel ticket creations, 60 parallel wrong recovery tokens, 20 parallel poll votes.
5. **HTTP**: the `/admin` gate with no / forged / non-staff / anon-key / staff aal1 / staff aal2 cookies, path variants, RSC requests, static chunks; DB and dev-server logs checked for tokens and backup secrets.
6. Existing suites (`npm run test:rls`): 9 files green; `ranking.test.sql` fails 1/40 (see I-7); `admin_v2` and `business_ads` failed while my live fixtures and `features.ads=true` were present and pass (18/18, 150/150) after cleanup.

Reproduction preamble (helpers in `scratchpad/sec2/lib.sh`):
```bash
API=http://127.0.0.1:54321; ANON=$NEXT_PUBLIC_SUPABASE_ANON_KEY
rpc() { curl -s -X POST "$API/rest/v1/rpc/$1" -H "apikey: $ANON" -H "Authorization: Bearer $2" -H 'Content-Type: application/json' -d "$3"; }
rest() { curl -s -X "$1" "$API$2" -H "apikey: $ANON" -H "Authorization: Bearer $3" -H 'Content-Type: application/json' ${4:+-d "$4"}; }
# $A = advertiser (owner of business $BA), $V/$V_ID = viewers, $MOD2 = moderator aal2 token, $ADM2 = admin aal2 token
```

## Findings

### H-1 — High — Ad images are not restricted to Alienbook storage
**Component:** `public.ad_save()` (`supabase/migrations/20261130000200_business_ads.sql:944`) relies on `private.own_post_media()` (defined in `20261129000720_communities_academy.sql:29`), which only matches the **path**: `^https?://[^[:space:]/?#]+/storage/v1/object/public/post-media/<auth.uid()>/…`. The host is any host, and `http:` is accepted. `SponsoredCard.tsx:107` renders it as `<img src={ad.media_url}>`; the CSP allows `img-src https:`.

**Description:** The design promise is "Images are served from our own storage only (no third-party pixels)" (`docs/04-business-ads.md`). An advertiser submits `https://evil.example/storage/v1/object/public/post-media/<own uid>/pixel.png`; staff approve whatever that server returns at review time. After approval the server can return a different picture (scam, adult content) with no re-review, can return different pictures per viewer, and logs every viewer's IP address, user agent and impression time — the viewer-privacy guarantee of the ads system ("raw rows with viewer ids are not readable by advertisers") is bypassed at the HTTP layer. The same check guards community avatars/covers.

**Reproduction (verified):**
```bash
AD=$(rpc ad_save $A "{\"_campaign\":\"$C2\",\"_ad\":null,\"_data\":{\"headline\":\"Awareness\",\"url\":\"https://example.com/y\",
  \"media_url\":\"https://evil.example/storage/v1/object/public/post-media/$A_ID/pixel.png\"}}" | jq -r .id)   # accepted, draft
rpc ad_submit_for_review $A "{\"_campaign\":\"$C2\"}"
rpc admin_ads_review_decide $MOD2 "{\"_ad\":\"$AD\",\"_decision\":\"approved\"}"
# with features.ads = true and funds:
rpc get_feed_ads $V '{"_limit":3}'
# [{"ad_id":"93ab…","media_url":"https://evil.example/storage/v1/object/public/post-media/b3dc…/pixel.png","advertiser":"Sec2 Alpha",…}]
```
**Fix:** Validate the full origin: compare against the project's storage origin (e.g. an `app_settings` key `storage.public_origin`, or `current_setting('app.settings.storage_url')`), require `https`, and additionally require that the object exists (`exists (select 1 from storage.objects where bucket_id='post-media' and name = <uid>/<file>)`). Better: store `bucket/path` instead of a URL and build the URL on the client. Tighten CSP `img-src` to `'self' data: blob: <supabase origin>` (plus the link-preview image proxy if any). Re-check every existing ad/community row with a non-matching host.

### M-1 — Medium — Approved ad image replaced in Storage without re-review
**Component:** Storage policy `post-media owner update` (UPDATE allowed for the owner folder, so `x-upsert: true` overwrites), `private.ad_creatives_rereview()` only reacts to changes of the `ad_creatives` row.

**Reproduction (verified; image hashes shown):**
```bash
curl -s -X POST "$API/storage/v1/object/post-media/$A_ID/ad1.png" -H "apikey: $ANON" -H "Authorization: Bearer $A" -H 'Content-Type: image/png' --data-binary @benign.png
URL="$API/storage/v1/object/public/post-media/$A_ID/ad1.png"
AD3=$(rpc ad_save $A "{\"_campaign\":\"$C2\",\"_ad\":null,\"_data\":{\"headline\":\"Own image\",\"url\":\"https://example.com/z\",\"media_url\":\"$URL\"}}" | jq -r .id)
rpc admin_ads_review_decide $MOD2 "{\"_ad\":\"$AD3\",\"_decision\":\"approved\"}"
curl -s $URL | md5sum            # 2bb9c072… (= benign.png)
curl -s -X PUT "$API/storage/v1/object/post-media/$A_ID/ad1.png" -H "apikey: $ANON" -H "Authorization: Bearer $A" \
  -H 'Content-Type: image/png' -H 'x-upsert: true' --data-binary @swapped.png
curl -s $URL | md5sum            # d5127315… (= swapped.png)
psql … -c "select review_status from ad_creatives where id='$AD3'"   # approved
```
**Impact:** Staff review of ad imagery is bypassable by any advertiser; the same applies to post images (edit history does not see it), which matters less because posts are not reviewed in advance.
**Fix:** Copy the reviewed image into a staff-owned, immutable path on submission (e.g. bucket `ad-media`, path `<creative id>/<sha256>`, no UPDATE/DELETE policy for clients) and store that path; or record the object's `etag`/`version` (`storage.objects.version`) and the SHA-256 at review time and refuse to serve when it changed. Dropping the `post-media owner update` policy (uploads use new random names anyway) closes the overwrite path for every feature.

### M-2 — Medium — Audience reach is an exact oracle over private posts and allows one-person targeting
**Component:** `public.ad_estimate_reach()` (business_ads.sql:830–849) and the same predicate in `private.ad_eligible()` (lines 1105–1107): the hashtag condition reads `public.transmissions` as the definer for **all** posts of the last 90 days, regardless of `visibility`, protected accounts or private communities; location is a substring match on a public profile field; the count is returned exactly (no k-anonymity threshold). Anyone can open a business (`business_create`, 5 per being) and call it with the `view` capability. `privacy_settings.personalized_ads` exists but no ads function reads it.

**Reproduction (verified):** victim `sec2_v3` has the public profile location "Zyxville 4711" and posts a **followers-only** post containing `#hivpositive`; the attacker (owner of an unrelated business `$BB`, not a follower) cannot read the post (`GET /rest/v1/transmissions?id=eq.…` → `[]`) but:
```bash
rpc ad_estimate_reach $B "{\"_business\":\"$BB\",\"_targeting\":{\"locations\":[\"zyxville 4711\"],\"hashtags\":[\"hivpositive\"]}}"   # {"reach": 1, "total": 25}
rpc ad_estimate_reach $B "{\"_business\":\"$BB\",\"_targeting\":{\"locations\":[\"zyxville 4711\"],\"hashtags\":[\"somethingelse\"]}}" # {"reach": 0, "total": 25}
```
**Impact:** Inference of special-category data (health, sexuality, politics) from posts the victim restricted to followers or to a private community; a campaign with that audience reaches only the victim (personal harassment through ads, and `ad_daily_stats.reach` per day tells the advertiser on which days the victim was active).
**Fix:** In both functions use only hashtags of posts that are public to everyone (`visibility='public'`, author not protected, community public, `moderation_state='visible'`) — or drop hashtag-by-author targeting in favour of hashtags the viewer *followed/engaged with publicly*. Round reach estimates and refuse audiences below a minimum (e.g. `< 100` → "fewer than 100"), and refuse to launch campaigns whose audience is below the same floor. Honour `privacy_settings.personalized_ads = false` (only untargeted ads) and expose the toggle in Settings.

### M-3 — Medium — Fresh sybil accounts generate billable clicks and impressions
**Component:** `public.record_ad_click()` / `record_ad_impression()` / `private.ad_eligible()`: the only viewer conditions are "not demo, account active, not on the team", plus per-viewer caps (3 impressions/campaign/day, 1 billable click/campaign/day, 20 clicks/h). No account age, confirmed email, reputation (`author_signals`) or `private.is_established_reporter`-style condition, although the ranking and reporting systems already use one.

**Reproduction (verified):** a traffic campaign with a 50-cent CPC; a viewer account created 77 seconds earlier:
```bash
rpc record_ad_impression $V "{\"_ad\":\"$AD1\"}"     # true
rpc record_ad_click $V "{\"_ad\":\"$AD1\"}"          # {"ok": true, "counted": true}
psql … -c "select k.created_at - u.created_at, k.billable, k.cost_mc from ad_clicks k join auth.users u on u.id = k.user_id"
#  00:01:17.66 | t | 50000        → ledger: charge -50 "Ad delivery · T1"
```
**Impact:** With open sign-up (no CAPTCHA; email confirmation is an owner setting) one script with N accounts charges a competitor N × CPC per campaign per day (bids go up to $100 per click) and N × 3 impressions; the advertiser has no refund flow other than staff adjustments.
**Fix:** Count (and bill) only established viewers (account ≥ 72 h, confirmed email, reputation ≥ threshold — reuse `private.is_established_reporter`/`author_signals`), record non-qualifying events with `billable=false, invalid_reason='new_account'`; add per-campaign anomaly rules (clicks from accounts younger than N days, CTR spikes) to `admin_attention`; consider a click-to-impression minimum delay and IP/ASN signals from the edge.

### L-1 — Low — Billing details readable by every business member
`grant select (…, billing_email, legal_name, tax_id, billing_address, country …) on businesses to authenticated` with policy `Members read their business` (`is_business_member(id)`). `business_get` deliberately hides these fields from advertiser/analyst, PostgREST does not:
```bash
rest GET "/rest/v1/businesses?id=eq.$BA&select=name,billing_email,tax_id,billing_address" $A2   # A2 = advertiser
# [{"name":"Sec2 Alpha","billing_email":"billing@alpha.test","tax_id":"TAX-A-SECRET","billing_address":"1 Alpha Street"}]
```
Fix: grant `SELECT` only on `id, name, status, status_reason, created_at, is_test` and read billing fields through `business_get`/`business_billing` (or a second policy-protected view gated on `business_can(id,'billing_view')`).

### L-2 — Low — Invitations outlive the inviter's authority
`business_invitation_respond` inserts the invited role without re-checking that the inviter still holds a role that may grant it. Repro (verified): owner promotes A2 to admin → A2 invites X as `admin` → owner removes A2 → X accepts → X is `admin` (`business_billing` works for X). Owners can see and revoke pending invitations, so impact is limited. Fix: on accept, require `private.business_can_grant(<current role of invited_by>, i.role)` (or revoke an inviter's pending invitations in `business_member_remove`/`business_member_set_role`).

### L-3 — Low — Personal export leaks a business's live balance to former members
`export_my_data` (`20261130000500_personal_area.sql:822–826`) exports `to_jsonb(a)` for every `ad_accounts` row with `owner_id = caller`; since 000200 that row belongs to the business, and `owner_id` stays the creator. Repro (verified): V2 creates business Gamma, makes V3 owner, V3 demotes V2 to analyst and then removes V2; staff credit $7.77; `rpc export_my_data $V2 | jq .ad_accounts` → `[{"name":"Sec2 Gamma","balance_cents":777,"spent_mc":0,…}]` while `business_get` returns `"account": null`. Fix: drop the section (memberships are already exported) or restrict it to accounts where `business_can(business_id,'billing_view')`.

### L-4 — Low — Staff identities exposed to users
- `ad_creatives.reviewed_by` is in the column grant for all members: `rest GET "/rest/v1/ad_creatives?business_id=eq.$BA&select=review_status,reviewed_by" $A` → the moderator's uuid, then `GET /profiles?id=eq.<uuid>&select=handle` → `sec2_mod`. A rejected advertiser learns which moderator to pressure.
- `export_my_data` exports `to_jsonb(transmissions)` including `moderated_by` (and `moderation_reason`); `transmissions.moderated_by` is also in the SELECT column grant for anon/authenticated (pre-existing).
The ledger and appeals deliberately hide staff (`- 'decided_by'`). Fix: revoke the column grants for `reviewed_by`/`moderated_by`, and remove them from the export (`- 'moderated_by'`).

### L-5 — Low — Unaudited "feed as this being sees it"
`admin_ranking_preview` (ranking_v2.sql:737) returns excerpts of everything the target can see — e.g. a followers-only Burst of someone the target follows — plus the target's affinity/seen signals, and writes no `admin_audit` row (verified: 0 rows after a preview). Fix: audit every preview (`ranking_preview`, target handle) and consider limiting excerpts to public posts or showing ids only for non-public posts.

### L-6 — Low — Console code reachable without the gate
The middleware matcher covers `/admin` and `/admin/:path*` only. `curl http://localhost:3000/_next/static/chunks/app/(app)/admin/layout.js` without any cookie → `200`, 2.7 MB, containing the names and call shapes of all admin RPCs (`admin_delete_user`, `admin_export_audit`, `admin_approve_staff_factors`, …). In production the chunk names are hashed but still public once known. Not an authorization issue (the database enforces it), but `docs/05-admin.md` claims the gate keeps "the console's existence and code away from non-staff". Fix: document the limit, or serve the console from a separate route group/app whose bundles are only referenced from gated responses (and accept that static assets are public).

### Info
- **I-1** `private.support_clean(_t, false)` strips tags in one pass: `<scr<script>ipt>alert(1)</scr</x>ipt>` → `<script>alert(1)</script>`. Harmless today (React renders text), but the subject is embedded in notification text and would matter for a future email template. Loop until stable or HTML-escape at render time.
- **I-2** `key_backup_fetch` throttle: 60 parallel wrong tokens from one session recorded 11 failures before `PT429` (limit 10) — negligible overshoot; a per-user advisory lock would make it exact. Right tokens are then refused for the hour (documented DoS by a stolen session).
- **I-3** `ad_why` / `ad_hide` / `ad_report` accept any approved ad id (also paused/ended campaigns, also for viewers never served it) and return the advertiser name.
- **I-4** `in_app_target` accepts any same-site path (e.g. `/auth/signout`); staff review is the only control.
- **I-5** Without MFA a session can change the password without the current one (`secure_password_change=false` locally; owner action in `OWNER-ACTIONS-personal-area.md`). With MFA GoTrue refuses at aal1: `AAL2 required to unenroll verified factor`, `AAL2 session is required to update email or password`.
- **I-6** `private` schema: 114 of 201 functions are executable by `anon` through the default PUBLIC grant, among them the new `viewer_context`, `for_you`, `post_signals`, `profile_is_restricted` (explicitly granted). Not reachable: PostgREST answers `PGRST106 Only … public, graphql_public` and pg_graphql is not enabled. `viewer_context` also refuses other viewers itself.
- **I-7** `supabase/tests/ranking.test.sql` fails 1/40 on the shared local DB even with no review data present ("a brand-new being's first post … is promoted into an exploration slot", `main_rank 47`): the assertion depends on other recent posts in the DB. Reliability issue, not a security finding.
- **I-8** No two-person rule for ad credit: an admin cannot credit a business they belong to, but can credit one owned by an accomplice (audited). Consider a second approver above a threshold.

## Regression of the earlier review
| ID | Check (live) | Result |
|---|---|---|
| C-1 | `POST /conversations` with a squatted `dm_key`; `POST /conversation_members` (self or by a member); `PATCH conversations.dm_key`; third member inserted as `postgres` | `42501 permission denied` ×4; trigger `a direct conversation has exactly two members`; `start_conversation` returned the clean 2-member DM |
| H-1 | admin (aal2, approved) enrols a second TOTP from its aal2 session and verifies it | `mfa_required: a new authenticator on this staff account is waiting for super admin approval` |
| H-2 | three 2-minute-old accounts report a public post | reports accepted, post stays `visible` |
| M-1 | 29 posts in one request, all deleted, then 2 more | 30th accepted, 31st `PT429` |
| M-8 | `safeNext` code review (decode, control chars, `//`, origin check) | intact |

## Attacks that FAILED (controls that work)
| Area | Attack | Result |
|---|---|---|
| Business isolation | Member of B reads A's `businesses`, `business_members`, `business_invitations`, `ad_accounts`, `ad_campaigns`, `ad_ledger`, `ad_invoices`, `ad_daily_stats`, `ad_audiences` | `[]` / `42501` |
| Business isolation | B calls `business_get/team/campaigns/billing/insights/invoice`, `ad_estimate_reach`, `business_invite`, `business_member_set_role`, `business_update`, `business_set_spend_cap` on A; `ad_save`/`ad_set_paused`/`ad_archive`/`ad_campaign_get` on A's ids | `P0002 not found` (no existence oracle) |
| Role escalation | advertiser sets own role to owner, invites, edits billing, removes the owner; admin grants owner | `42501` |
| Invitations | another being accepts or revokes someone else's invitation | `P0002 invitation not found` |
| Money | PATCH `ad_accounts.balance_cents`, INSERT `ad_ledger`, INSERT `business_members`, PATCH `businesses.status` | `42501` (no table privilege) |
| Money | moderator / analyst / aal1 staff call `admin_ads_adjust_balance` or approve ads | `permission denied` / `mfa_required` |
| Money races | 18 parallel impressions by 6 viewers on a $1-per-impression ad with $1.50 available | exactly 1 paid impression, balance and ledger consistent (`200 → 150 → 50`, `balance_cents*1000 >= unbilled_mc`) |
| Delivery | unapproved (pending) ad, unfunded campaign, edited approved ad (headline) | not served; edit → `pending` |
| Fraud | anon `get_feed_ads`/`record_ad_impression`; team member impression/click; click without impression; second click same day; impression replay within 30 s | `401` / `false` / `{"ok":false}` / `counted:false` / `false` |
| Viewer data | viewer reads `ad_clicks`, `ad_impressions` (cost, billable, invalid_reason), `ad_campaigns.spent_mc` | `42501` / `[]`; `get_feed_ads` returns no cost fields |
| Feed | sponsored content in `get_feed('best')` | none |
| Targeting | private community in targeting | `only active public communities can be targeted` |
| Ad content | `javascript:` destination; HTML in headline/body | refused / stored as text (React renders text) |
| Support | another being: `support_get_ticket`, `support_reply`, `close`, `rate`; direct `GET support_tickets/messages` | `P0002` / `42501` |
| Support | internal note + internal assign/priority events → requester thread, list preview, notification payload, `export_my_data` | none of them contain the note, staff handle, priority or assignee |
| Support | business context without membership; foreign campaign; invisible post; `page` = `//evil`, `/\evil`; unknown key | all refused |
| Support | moderator / analyst on desk RPCs; support at aal1 | `permission denied` / analyst only `admin_support_stats` / `mfa_required` |
| Support | 12 parallel `support_create_ticket` (limit 5/day) | 5 × 200, 7 × 429 |
| Support | requester card for staff | no email, no sign-in data; counts only |
| Stories | non-follower records view of followers-only Burst; anon; author self-view; blocked viewer; non-author `get_story_viewers`; direct `story_views` read | `recorded:false` / `401` / `42501` / `[]`; duplicate views counted once |
| Polls | anon / non-author `create_poll`; 20 parallel `vote_poll` on two options | refused; 1 vote, 19 × `409` |
| Content | `media_alt` without media, 1001-char alt, PATCH `media_alt` | `22023` / `22001` / `42501` |
| Notifications | 5 deep replies by one being | root author gets 1 grouped `comment`; parent author 5 (rate-limited) |
| Personal area | `post_insights` on another's post; `mark_notifications_read` with another's id; anon `record_profile_visit`; `creator_analytics(_days=10000)` | `42501` / 0 rows / `401` / clamped to 90, own data only |
| Personal area | `get_profile` when blocked | reduced card (`limited`, counts zeroed, `blocked_by:true` by design QA-13) |
| Export | key backups section | metadata only (no ciphertext, auth_hash, kdf) |
| Key backups | other user reads `key_backups` (any column), fetches with the right token, overwrites | `42501` / `{"ok":false}` / `this backup is not for your current encryption key` |
| Key backups | KDF below floor, extra kdf key, 5 000-char blob | refused |
| Key backups | key reset (`PATCH user_keys`) and account deletion | backups deleted (trigger / cascade) |
| Key copies | insert a copy for a message the caller cannot read | RLS violation |
| Key backups | admin/support access path | no `admin_*`/support function references `key_backups`/`message_key_copies`; `service_role` has no grant; tables not in realtime |
| Logs | DB log for failing `key_backup_fetch` | statement logged without parameters (`log_parameter_max_length_on_error=0`, `log_statement=ddl`); tokens not found in dev/PostgREST logs |
| Ranking | `viewer_context`/`for_you` through PostgREST (`Content-Profile: private`), GraphQL | `PGRST106` / `PGRST202` / pg_graphql disabled |
| Ranking | analyst `admin_set_ranking`, `admin_ranking_preview`; support `admin_set_reach_limit` | `permission denied` |
| Admin gate | `/admin` with no cookie, forged JWT, non-staff own token, anon key; `/ADMIN`, `/%61dmin`, `?_rsc=1`, `/x/../admin` | `404` (no console HTML); staff aal1/aal2 → `200`; no token in HTML |
| Admin gate | header bypass (CVE-2025-29927) | Next 15.5.29 is patched |
| Audit log | admin `GET/PATCH/DELETE /admin_audit_log`; `admin_export_audit` as admin | `42501` / `super_admin` only |
| CSV export | cells starting with `= + - @ \t \r` | prefixed with `'`, all quoted |

## Inventory (live catalogue, after all migrations)
- **Tables:** 98 in `public`, **all with RLS enabled**; views `karma_events`, `karma_scored` are `security_invoker=on`. New tables: `businesses`, `business_members`, `business_invitations`, `ad_audiences`, `ad_ledger`, `ad_invoices`, `ad_invoice_lines`, `ad_daily_stats`, `ad_hidden`, `ad_reports`, `support_tickets`, `support_messages`, `support_macros`, `story_views`, `insights_daily`, `author_signals`, `key_backups`, `message_key_copies` (+ `private.ranking_params`, `private.insights_state`, `private.profile_visit_tokens`, `private.metrics_*`).
- **Grants for `anon` on new tables:** none. **`authenticated`:** `SELECT` only (column lists) on `businesses` (**incl. billing fields — L-1**), `business_members`, `business_invitations`, `ad_accounts`, `ad_campaigns`, `ad_creatives` (**incl. `reviewed_by` — L-4**), `ad_targeting`, `ad_audiences`, `ad_daily_stats`, `ad_invoices`, `ad_invoice_lines`, `ad_ledger` (without `created_by`), `story_views`, `key_backups` (metadata columns); `message_key_copies` `SELECT, DELETE` + column `INSERT/UPDATE` under owner policies. No grants at all on `support_*`, `ad_impressions`, `ad_clicks`, `ad_hidden`, `ad_reports`, `insights_daily`, `author_signals`. Raw ad tables lost all client writes.
- **Policies on new tables:** read-only, scoped by `is_business_member` / `business_can(…,'billing_view'|'team')` / owner (`auth.uid()`); no write policies except `message_key_copies` (owner + visible message + current key fingerprint). No `using (true)`.
- **SECURITY DEFINER functions:** 175 in `public` (69 `admin_*`). Every function created by the seven new migrations has `search_path=''`. The 16 definer functions still on `search_path=public` are all legacy (`bump_ai_usage`, `cosmic_*`, `has_role`, `is_community_mod`, `is_conversation_*`, `post_view_count`, `purchase_space_item`, `rank_feed`, `record_post_view`, `transmission_score`, `user_karma`); none are new.
- **`anon`-executable definer functions in `public` (17):** new or changed in phase 2 — `get_profile` (changed, public card), `get_trending` (public posts of non-protected authors in public communities only), `suggest_beings` (public profile cards, honours `show_in_suggestions`). All business/ads, support, insights, story, key-backup, export and admin RPCs are revoked from `anon` (verified `401`).
- **Staff RPCs:** all `admin_*` added by ranking, ads, support and admin v2 start with `private.admin_require(...)` (spot-checked live for moderator, analyst, support and aal1 staff).
- **`private` schema:** 201 functions, 66 definer, 114 executable by `anon` via PUBLIC (I-6); not exposed.
- **Realtime publication:** unchanged (`conversations`, `conversation_members`, `messages`, `message_reactions`, `notifications`, `reactions`, `follows`, `transmissions`); no new table added.
- **Logging:** `log_statement=ddl`, `log_parameter_max_length_on_error=0`, `log_min_duration_statement=-1`.

## Recommended fix order
1. H-1 and M-1 together (pin ad media to an immutable, origin-checked object) before `features.ads` is turned on anywhere; tighten CSP `img-src`.
2. M-3 (established viewers only for billing) and M-2 (public-only hashtags, minimum audience size, honour `personalized_ads`) — also before ads go live.
3. L-1, L-3, L-4 (column grants / export), L-2 (invitation re-check), L-5 (audit previews).
4. L-6 documentation, Info items.

## Cleanup
- All 11 `sec2_*@test.local` accounts were deleted one by one (`delete from auth.users where email = …`); cascades removed their profiles, posts, stories, story views, polls, follows, blocks, support tickets/messages, key backups, user keys, DMs (incl. one ciphertext row inserted as `postgres` for the key-copy test), notifications, roles, TOTP factors and sessions. Two tombstoned thread rows left by the deletion order, 70 `private.rate_events` rows and the 4 `private.staff_factor_approvals` rows of the throwaway staff factors were deleted afterwards. Verified 0 residual rows in 20 tables.
- The three throwaway businesses ("Sec2 Alpha/Beta/Gamma") were removed with their campaigns, ads, targeting, daily stats, impressions, clicks and ad accounts; their 4 append-only `ad_ledger` rows were removed in one transaction with `session_replication_role = replica` (local stack, throwaway data only; schema and triggers untouched).
- Storage object `post-media/<sec2_a>/ad1.png` deleted.
- `app_settings.features.ads` restored to `false` (other settings unchanged; `security.require_staff_mfa=true`, `registration.open=true`).
- carol was not used: her factor ("Alienbook staff 2026-11-29 03:01") and the 24 approvals are as before; no session of hers was created or revoked.
- The append-only `admin_audit_log` keeps 10 rows from this review (`ad_review_approved` ×3, `ad_balance_credit` ×2, `support_note`, `support_assign`, `support_update`, `support_reply`, `support_ticket_view`; actor now null). By design they cannot be deleted.
- PoC helpers and data: `/tmp/claude-0/-home-user-Alienbook/15fb86f3-03f3-547f-a13d-3a054c13686e/scratchpad/sec2/` (`lib.sh`, `inv.sql`, `inv2.sql`, `totp.py`, `cleanup_biz.sql`, `rls.out`). The token files in that folder belong to deleted accounts and are no longer valid.

## Fix status (lead, migration `20261130000800_phase2_security.sql`)
| ID | Fix | Evidence (`supabase/tests/phase2_security.test.sql`, 22/22) |
|---|---|---|
| H-1 | `private.own_post_media` (ads, community avatars/covers) requires this project's own storage host (`x-forwarded-host`, or `app_settings.media.public_origin` when set), https except localhost, the caller's own folder, **and** an existing `storage.objects` row | 4 checks: own file accepted; same path on another host, missing file, other folder refused |
| M-1 | `post-media owner update` policy removed (stored files are immutable; uploads already use unique names); approval pins `media_object_id` + `media_object_version`, and `private.ad_eligible` stops delivery when the stored object differs | 4 checks incl. "replaced file stops delivery" |
| M-2 | hashtag targeting reads **public** posts only (`private.ad_public_hashtag_user`); the `personalized_ads` opt-out is honoured; audiences below `ads.min_audience` (default 20) are not estimated precisely, cannot be submitted and are not served; estimates rounded to 10 | 5 checks |
| M-3 | only established viewers (`private.ad_viewer_established`: account ≥ `ads.min_viewer_age_hours` (48), confirmed email, active, reputation ≥ 0.2) are shown — and therefore billed for — ads | 3 checks |
| L-1 | `businesses` billing columns no longer readable by every member (column grants; RPCs gate by role) | 2 checks |
| L-2 | invitation void once the inviter can no longer grant the role | 2 checks |
| L-3 | `export_my_data` ad-account balances only for billing roles | code |
| L-4 | `ad_creatives.reviewed_by` not readable by advertisers; `moderated_by` removed from the export | 2 checks |
| L-5 | `admin_ranking_preview` audited (`ranking_preview`), non-public excerpts masked | code |
| L-6 | open: admin JS chunks are served without the gate — they contain no data; every admin RPC enforces roles + MFA in Postgres | accepted (documented) |
Existing suites keep passing with the new protections relaxed only inside their own fixtures (`business_ads.test.sql`, `e2e/business-ads.spec.ts`).
