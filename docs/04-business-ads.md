# 04 — Business Manager & Ads

Self-serve advertising for Alienbook: a business account with a team, a prepaid ad account, campaigns with
per-ad staff review, clearly labelled **Sponsored** cards in the feed (served by their own RPC, never by
`get_feed`), results, a ledger, statements/invoices, and a staff console for review, advertisers and revenue.

- Migration: `supabase/migrations/20261130000200_business_ads.sql` (rollback: `supabase/rollback/20261130000200_business_ads.down.sql`)
- SQL tests: `supabase/tests/business_ads.test.sql` (152 checks, incl. real multi-session concurrency)
- Browser E2E: `e2e/business-ads.spec.ts` (three beings + staff, 1440 and 390 px, both themes); `e2e/ads-targeting.spec.ts` (targeting on every dimension, delivery to matched viewers only, CPM vs CPC, every button per role)
- Feature flag: `app_settings.features.ads` (default `false`). While off, everything can be set up and reviewed,
  but nothing is served and nothing is charged; the advertiser area says so in a banner.

## 1. What was built

### Lifecycle

```
business ─ team (owner · admin · advertiser · analyst · finance) ─ invitations by @handle
   └─ ad account (1:1; prepaid balance in cents, optional account spend cap)
         ├─ campaigns: objective (awareness = CPM, traffic = CPC) · audience · daily + lifetime budget · schedule
         │     └─ ads: headline, text, image (own storage only), link (https or internal path), button — live preview
         │           └─ staff review per ad (approve / reject with reason) → team notified
         ├─ delivery → "Sponsored" card in the feed → impression / click (server side, viewer = auth.uid())
         ├─ ad_ledger (append-only, running balance) → monthly statement → numbered invoice
         └─ ad_daily_stats (rollup behind every report and chart)
```

### Advertiser area (`/business`, `/ads` redirects there)
| Route | What it does |
|---|---|
| `/business` | Your businesses, pending invitations (accept/decline), "Open a business account" (name, legal name, billing email). |
| `/business/[id]` | Overview: balance (billing roles only), delivery state, impressions/clicks/spend by day (real rollup data), recent campaigns. |
| `/business/[id]/campaigns` | Table with delivery state (`delivering`, `in_review`, `rejected`, `no_funds`, `daily_budget`, `scheduled`, `completed`, `paused`, …) and pause/resume. |
| `/business/[id]/campaigns/new`, `…/[cid]/edit` | Five-step flow: objective → audience (lineage, communities, hashtags, locations, or a saved audience; **estimated reach is a real count** of eligible beings, minus your own team) → budget & schedule (shows what the budget buys at the bid) → ad with live Sponsored preview → review & submit. |
| `/business/[id]/campaigns/[cid]` | Results (impressions, reach, clicks, CTR, CPC, spend; charts by day), ads with review status and rejection reason, pause/resume/end. |
| `/business/[id]/audiences` | Saved audiences (create/edit/delete; campaigns keep their own copy of the targeting). |
| `/business/[id]/billing` | Available balance, accrued-but-unposted delivery, ledger with running balance, spend cap, billing details, statements. **Add funds** opens an honest "Card payments are not connected yet" dialog (no simulated charge). |
| `/business/[id]/billing/invoices/[period]` | Printable statement for the open month; once the month is closed it becomes invoice `AB-YYYYMM-NNNNNN` with a bill-to snapshot. |
| `/business/[id]/team` | Members and roles, invite by handle, withdraw invitations, leave. |
| Support | Every business page links to `/support?topic=ads&business=<id>` (Support desk checks membership with `public.is_business_member`). |

### Delivery (feed)
- `public.get_feed_ads(_limit, _exclude)` returns at most 5 eligible ads for `auth.uid()` (one per business, scored by bid × CTR).
  `FeedView` places them **between** organic items (before the 4th card, then every 12th, max 3 per feed session) as
  `SponsoredCard` with the "Sponsored" label and the advertiser name. `get_feed` is untouched.
- Eligibility (`private.ad_eligible`): approved + active ad, active campaign inside its schedule, active business,
  budget/pacing/balance/spend cap OK for one more unit, audience matches, viewer is not on the advertiser's team, has not
  hidden the campaign, is under the frequency cap; demo and inactive profiles are never served.
- `record_ad_impression(_ad)` / `record_ad_click(_ad)`: the viewer is always `auth.uid()` (anon refused). Per-viewer
  advisory lock, hourly rate limits, duplicate window for re-renders, frequency cap, click needs a prior impression, one
  billable click per viewer/campaign/day, team members and demo profiles never count. Raw rows (with viewer ids) are not
  readable by advertisers — they see aggregates only.
- Charging (`private.ad_charge`): locks the account row, then the campaign row, re-checks balance, daily budget (with
  pacing), lifetime budget and spend cap, then accrues in milli-cents. Delivery stops by itself on exhausted
  balance/budget/schedule. Accrued delivery is posted to the ledger as a `charge` when it reaches
  `ads.billing_threshold_cents` and whenever billing is opened. A check constraint keeps
  `balance_cents * 1000 >= unbilled_mc`, so even a bug elsewhere could not overspend.
- Pacing: the daily budget is spread over the remaining part of the UTC day; `ads.pacing_burst_pct` may be spent ahead.
- Viewer controls on every card: **Hide ad** (`ad_hide`), **Why am I seeing this?** (`ad_why`, only reasons true for the
  viewer), **Report ad** (`ad_report`: misleading, offensive, scam, adult, other; hides it for the reporter).

### Review & edits
- Every ad is reviewed on its own. Submitting a campaign sends its drafts to review. Editing the content of an approved ad
  (trigger `ad_creatives_rereview`) sends it back to `pending`; it stops serving until approved again.
- Status, counters, review fields, balances and ledger rows cannot be written by clients (privileges revoked; triggers).

### Money
- Real currency in integer **cents** (USD), separate from Starseeds. The only way to add money is the audited staff RPC
  `admin_ads_adjust_balance` (`credit`, `refund`, `adjustment`, reason required; staff cannot credit a business they belong to).
- `ad_ledger` is append-only (no update/delete/truncate even as table owner), each row continues the previous balance.
  Advertisers see kind, amount, running balance, campaign, description — never which staff member posted it.
- Invoices are issued lazily for closed months (`private.ad_issue_invoices`, run when billing is opened; idempotent,
  numbered, immutable, lines equal the ledger charges).

### Staff console
| Route / RPC | Roles |
|---|---|
| `/admin/ads` — review queue (`admin_ads_review_queue`, `admin_ads_review_decide`: approve / reject with reason, audited, team notified) | super_admin, admin, moderator |
| `/admin/ads` — viewer reports (`admin_ads_reports`, `admin_ads_report_resolve`: dismiss / take down, audited) | super_admin, admin, moderator |
| `/admin/ads` — advertisers list + detail drawer (`admin_ads_businesses`, `admin_ads_business`; ledger and billing contact only for super_admin, admin, analyst) | all staff roles |
| suspend / close / restore an advertiser (`admin_ads_set_business_status`, audited, team notified) | super_admin, admin |
| grant credit / refund / adjust (`admin_ads_adjust_balance`, audited) | super_admin, admin |
| `/admin/ads` — all campaigns with delivery state (`admin_ads_campaigns`) | super_admin, admin, moderator, analyst |
| `/admin/revenue` — spend by day and advertiser, refunds, outstanding balances (`admin_ads_revenue`), "No payment provider is connected." | super_admin, admin, analyst |
| `admin_ads_stats()` → `{spend_today_cents, spend_7d_cents, pending_review, active_campaigns, active_businesses, currency, ads_live}` (used by the Admin v2 overview) | super_admin, admin, analyst |

All staff RPCs start with `private.admin_require(...)` (staff MFA enforced), carry an `admin-console:` comment
(checked by `admin_rbac.test.sql`), and are revoked from `public, anon`.

### Removed legacy functions
`serve_ads`, the 3-argument `record_ad_impression`/`record_ad_click` (client-supplied viewer ids), `record_ad_conversion`
(client-supplied values), **`admin_review_campaign`** (unaudited review), `ad_review_decide`, `ad_campaign_stats`,
`ad_account_stats`, `ad_campaign_timeseries`, `ad_campaign_spend_cents`, `estimate_ad_reach`, `private.ad_mark_for_review`,
`private.ad_content_after_write`. Existing owner-based ad accounts are moved into a business with the owner as first member.

## 2. Permission matrix

Business roles (enforced by `private.business_role_can` inside every RPC and by RLS for reads):

| Capability | owner | admin | advertiser | analyst | finance | not a member |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| See business, campaigns, ads, results, audiences, team | ✓ | ✓ | ✓ | ✓ | ✓ | – |
| Create/edit campaigns, ads, audiences; submit; pause/resume/end | ✓ | ✓ | ✓ | – | – | – |
| See balance, ledger, statements, invoices | ✓ | ✓ | – | – | ✓ | – |
| Billing details, account spend cap | ✓ | ✓ | – | – | ✓ | – |
| Invite / remove members, change roles | ✓ | ✓ (not owners) | – | – | – | – |
| Rename business | ✓ | ✓ | – | – | – | – |
| Grant / remove owner | ✓ | – | – | – | – | – |
| Leave the business | ✓ (not the last owner) | ✓ | ✓ | ✓ | ✓ | – |
| Add money | – (staff only, no payment provider) | – | – | – | – | – |
| Approve own ads, write ledger/counters/status directly | – | – | – | – | – | – |

Viewers (any signed-in being): get sponsored cards for themselves only, record their own impression/click, hide, ask why,
report. Anonymous callers: nothing (every ad RPC is revoked from `anon`).

Staff: see the table in §1. A suspended business is not served, cannot create campaigns, but its team still sees the
reason and its billing.

## 3. Settings (`app_settings`)
`features.ads` · `ads.frequency_cap_per_day` (3) · `ads.impression_min_gap_seconds` (30) · `ads.pacing_burst_pct` (10) ·
`ads.min_cpm_cents` (100) · `ads.min_cpc_cents` (5) · `ads.billing_threshold_cents` (500) ·
`limits.ad_impressions_per_hour` (120) · `limits.ad_clicks_per_hour` (20) · `limits.business_invites_per_day` (30).

## 4. Tests
- `npm run test:rls` runs `supabase/tests/business_ads.test.sql`: onboarding and team rules, the 5 × 7 role matrix,
  cross-business isolation (business, team, invitations, campaigns, ads, targeting, audiences, ledger, invoices, stats),
  bypass attempts (serve unapproved, zero balance, forge ledger / balance, direct status change, approve own ad, edit an
  approved ad without re-review, insert impressions, write stats/invoices, inflate impressions/clicks, self-click,
  click without impression), budgets (daily, lifetime, spend cap), pacing, frequency cap, rate limits, review/reject/
  re-review, pause, hide, report + take down, suspension, ledger chain and immutability, settlement, invoices, refunds,
  staff permissions, and **section 0: real concurrency** — 15 dblink sessions queue on the same account row (asserted via
  `pg_stat_activity`), then race: 5 parallel replays by one viewer count once, 10 viewers against a $2.00 balance get
  exactly 2 paid impressions, the ledger ends at 0. Section 0 uses committed fixtures (prefix `bac_`) and deletes them.
- `e2e/business-ads.spec.ts` (3 tests): the full lifecycle in a browser with three beings + staff (see the file header);
  the advertiser area at 390 px, light theme and the staff console views; 10 parallel impressions through PostgREST
  against a balance that covers 3.
- `e2e/ads-targeting.spec.ts` (6 tests, real defaults for `ads.min_audience` / `ads.min_viewer_age_hours`: viewers are
  back-dated, 40 SQL-made beings pad the audiences): six campaigns through the 5-step flow (lineage, community, hashtags,
  location, a saved audience, all combined) with the estimated reach equal to `private.ad_audience_size` and the
  below-minimum message; delivery only to matched established viewers (never other, opted-out, brand-new or team viewers;
  a followers-only hashtag never targets); pause/resume; Why/Hide/Report; CPM (bid/1000 per impression, clicks free) vs
  CPC (impressions free, one billable click per viewer/campaign/day) on the results page, ledger, balance and DB; zero
  balance and a spent daily budget stop delivery; every Business Manager button for owner, admin, advertiser, analyst
  and finance. Fixes it found: `20261201000200_ads_fixes.sql` (`ad_why` hashtag reason from public posts only).

## 5. Left out, and why
- **Card payments / top-ups**: no payment provider exists. The flow stops at the provider boundary with an honest
  "Card payments are not connected yet" dialog; money only enters through audited staff credit. No tax/VAT calculation
  and no PDF rendering (statements are printable HTML) — both need a provider/accountant decision.
- **Conversions / pixels**: the legacy conversion RPC trusted client-supplied values and was removed; no third-party
  pixels or external images are allowed. The `ad_conversions` table is kept (data preserved) but unused.
- **Other placements** (stories, profile, search): only the feed slot exists; delivery only picks ads with `format = 'feed'`.
- **Scheduled month-end invoicing**: there is no scheduler in this stack, so closed months are invoiced idempotently
  the next time anyone opens billing (or by `private.ad_issue_invoices` from a job later).
- **Email notifications**: advertisers are notified in-app (`notifications.type = 'business'`); no email provider.
- **Personal-data export**: viewer-side ad data (`ad_hidden`, `ad_reports` filed, own `ad_impressions`/`ad_clicks`)
  should be added to `export_my_data` by the Profile workstream (memberships and pending invitations are already there).
