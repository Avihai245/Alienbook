-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Business Manager / Ads (Phase 2, workstream "Business / Ads")
--
-- Extends the production ads tables (ad_accounts, ad_campaigns, ad_creatives, ad_targeting,
-- ad_impressions, ad_clicks) into a self-serve advertiser area. Nothing is dropped; existing
-- owner-based accounts are moved into a business with the owner as its first member.
--
--   business ─ members (owner/admin/advertiser/analyst/finance) ─ invitations
--      └─ ad account (1:1; prepaid balance, spend cap)
--            ├─ campaigns (objective, audience, budget, schedule) ─ ads (per-ad review)
--            ├─ ad_ledger (append-only, cents, running balance) ─ ad_invoices / ad_invoice_lines
--            └─ ad_daily_stats (rollup used by every report)
--
-- Security model
--   * Every write goes through a SECURITY DEFINER RPC that checks auth.uid() and the member's
--     role (private.business_require). Direct INSERT/UPDATE/DELETE on the ad tables is revoked.
--   * Reads are RLS-scoped to members (public.is_business_member) and, for money, to roles that
--     may see billing. Raw impression/click rows (which carry viewer ids) are no longer readable
--     by advertisers at all; they only see aggregates.
--   * Delivery, impressions and clicks are recorded for auth.uid() only. No client-supplied
--     viewer id, no anonymous traffic, team members are never served or billed.
--   * Money: integer cents in the ledger; delivery accrues in milli-cents (1/1000 cent, exact for
--     CPM) against the account row under a row lock, so concurrent serving cannot overspend.
--     There is no payment provider: the only way to fund an account is an audited staff credit.
-- ════════════════════════════════════════════════════════════════════════════════════════════════

-- ───────────────────────── settings ─────────────────────────
insert into public.app_settings (key, value, is_public, description) values
  ('ads.frequency_cap_per_day',        '3',   false, 'Sponsored: max impressions of one campaign per viewer per UTC day'),
  ('ads.impression_min_gap_seconds',   '30',  false, 'Sponsored: repeat impressions of one campaign by the same viewer inside this window are ignored'),
  ('ads.pacing_burst_pct',             '10',  false, 'Sponsored: share of the daily budget that may be spent ahead of the even pace'),
  ('ads.min_cpm_cents',                '100', true,  'Sponsored: lowest CPM bid (cents per 1,000 impressions)'),
  ('ads.min_cpc_cents',                '5',   true,  'Sponsored: lowest CPC bid (cents per click)'),
  ('ads.billing_threshold_cents',      '500', false, 'Sponsored: accrued delivery is posted to the ledger when it reaches this amount (and whenever billing is opened)'),
  ('limits.ad_impressions_per_hour',   '120', false, 'Sponsored: impressions one viewer can generate per hour'),
  ('limits.ad_clicks_per_hour',        '20',  false, 'Sponsored: clicks one viewer can generate per hour'),
  ('limits.business_invites_per_day',  '30',  false, 'Business: invitations one member can send per day')
on conflict (key) do nothing;

-- ───────────────────────── businesses, members, invitations ─────────────────────────
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  legal_name text check (legal_name is null or char_length(legal_name) <= 120),
  billing_email text check (billing_email is null or char_length(billing_email) <= 200),
  billing_address text check (billing_address is null or char_length(billing_address) <= 500),
  country text check (country is null or char_length(country) <= 60),
  tax_id text check (tax_id is null or char_length(tax_id) <= 40),
  status text not null default 'active' check (status in ('active', 'suspended', 'closed')),
  status_reason text,
  is_test boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_businesses_created on public.businesses (created_at desc, id desc);
create index if not exists idx_businesses_name_trgm on public.businesses using gin (name extensions.gin_trgm_ops);
create index if not exists idx_businesses_created_by on public.businesses (created_by);

create table if not exists public.business_members (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'advertiser', 'analyst', 'finance')),
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index if not exists idx_business_members_user on public.business_members (user_id);
create index if not exists idx_business_members_added_by on public.business_members (added_by);

create table if not exists public.business_invitations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  invitee_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'advertiser', 'analyst', 'finance')),
  invited_by uuid references auth.users (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'revoked')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create unique index if not exists uq_business_invitations_pending on public.business_invitations (business_id, invitee_id) where status = 'pending';
create index if not exists idx_business_invitations_invitee on public.business_invitations (invitee_id, created_at desc) where status = 'pending';
create index if not exists idx_business_invitations_invited_by on public.business_invitations (invited_by, created_at desc);

-- ───────────────────────── existing ad tables: new columns ─────────────────────────
alter table public.ad_accounts
  add column if not exists business_id uuid references public.businesses (id) on delete restrict,
  add column if not exists spend_cap_cents bigint check (spend_cap_cents is null or spend_cap_cents between 100 and 100000000),
  add column if not exists unbilled_mc bigint not null default 0,
  add column if not exists spent_mc bigint not null default 0;
alter table public.ad_campaigns
  add column if not exists business_id uuid references public.businesses (id) on delete restrict,
  add column if not exists bid_cpc_cents bigint not null default 30,
  add column if not exists impressions bigint not null default 0,
  add column if not exists clicks bigint not null default 0,
  add column if not exists reach bigint not null default 0,
  add column if not exists spent_mc bigint not null default 0,
  add column if not exists unbilled_mc bigint not null default 0,
  add column if not exists spent_today_mc bigint not null default 0,
  add column if not exists spent_day date;
alter table public.ad_creatives
  add column if not exists business_id uuid references public.businesses (id) on delete restrict,
  add column if not exists review_status text not null default 'draft',
  add column if not exists rejection_reason text,
  add column if not exists reviewed_by uuid references auth.users (id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists submitted_at timestamptz,
  add column if not exists status text not null default 'active',
  add column if not exists updated_at timestamptz not null default now();
alter table public.ad_impressions add column if not exists cost_mc bigint not null default 0;
alter table public.ad_clicks
  add column if not exists billable boolean not null default true,
  add column if not exists invalid_reason text,
  add column if not exists cost_mc bigint not null default 0;

do $$ begin
  alter table public.ad_creatives add constraint ad_creatives_review_status_check check (review_status in ('draft', 'pending', 'approved', 'rejected'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.ad_creatives add constraint ad_creatives_status_check check (status in ('active', 'archived'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.ad_accounts add constraint ad_accounts_funds_check check (balance_cents >= 0 and unbilled_mc >= 0 and balance_cents * 1000 >= unbilled_mc);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.ad_campaigns add constraint ad_campaigns_counters_check check (spent_mc >= 0 and unbilled_mc >= 0 and impressions >= 0 and clicks >= 0);
exception when duplicate_object then null; end $$;

-- The people who created an account/campaign/ad may leave; the business keeps its history.
-- (Was ON DELETE CASCADE, which would have deleted a business's campaigns with the creator.)
alter table public.ad_accounts alter column owner_id drop not null;
alter table public.ad_campaigns alter column owner_id drop not null;
alter table public.ad_creatives alter column owner_id drop not null;
alter table public.ad_targeting alter column owner_id drop not null;
alter table public.ad_accounts drop constraint if exists ad_accounts_owner_id_fkey,
  add constraint ad_accounts_owner_id_fkey foreign key (owner_id) references auth.users (id) on delete set null;
alter table public.ad_campaigns drop constraint if exists ad_campaigns_owner_id_fkey,
  add constraint ad_campaigns_owner_id_fkey foreign key (owner_id) references auth.users (id) on delete set null;
alter table public.ad_creatives drop constraint if exists ad_creatives_owner_id_fkey,
  add constraint ad_creatives_owner_id_fkey foreign key (owner_id) references auth.users (id) on delete set null;
alter table public.ad_targeting drop constraint if exists ad_targeting_owner_id_fkey,
  add constraint ad_targeting_owner_id_fkey foreign key (owner_id) references auth.users (id) on delete set null;
-- One ad account per business (not per person): a being can belong to several businesses.
alter table public.ad_accounts drop constraint if exists ad_accounts_owner_id_key;
create index if not exists idx_ad_accounts_owner on public.ad_accounts (owner_id);
create unique index if not exists uq_ad_accounts_business on public.ad_accounts (business_id);
-- Campaign delivery history must outlive a deleted account row: accounts are never deleted with spend.
alter table public.ad_campaigns drop constraint if exists ad_campaigns_account_id_fkey,
  add constraint ad_campaigns_account_id_fkey foreign key (account_id) references public.ad_accounts (id) on delete restrict;
-- Frequency caps allow more than one impression per viewer and day.
alter table public.ad_impressions drop constraint if exists ad_impressions_campaign_id_viewer_id_day_key;

create index if not exists idx_ad_campaigns_business on public.ad_campaigns (business_id, created_at desc);
create index if not exists idx_ad_campaigns_serving on public.ad_campaigns (id) where status = 'active';
create index if not exists idx_ad_creatives_business on public.ad_creatives (business_id);
create index if not exists idx_ad_creatives_serving on public.ad_creatives (campaign_id) where review_status = 'approved' and status = 'active';
create index if not exists idx_ad_creatives_review on public.ad_creatives (submitted_at, id) where review_status = 'pending';
create index if not exists idx_ad_creatives_reviewed_by on public.ad_creatives (reviewed_by) where reviewed_by is not null;
create index if not exists idx_ad_impressions_viewer_campaign on public.ad_impressions (user_id, campaign_id, created_at desc);
create index if not exists idx_ad_impressions_viewer_time on public.ad_impressions (user_id, created_at desc);
create index if not exists idx_ad_clicks_viewer_campaign on public.ad_clicks (user_id, campaign_id, created_at desc);
create index if not exists idx_ad_clicks_viewer_time on public.ad_clicks (user_id, created_at desc);

-- ───────────────────────── migrate owner-based accounts into businesses ─────────────────────────
do $$
declare a record; b uuid;
begin
  for a in select acc.*, coalesce(p.is_test, false) as owner_test from public.ad_accounts acc left join public.profiles p on p.id = acc.owner_id where acc.business_id is null loop
    insert into public.businesses (name, created_by, created_at, is_test)
    values (case when char_length(btrim(a.name)) >= 2 then left(btrim(a.name), 80) else 'My business' end, a.owner_id, a.created_at, a.owner_test)
    returning id into b;
    if a.owner_id is not null then
      insert into public.business_members (business_id, user_id, role, added_by, created_at) values (b, a.owner_id, 'owner', a.owner_id, a.created_at);
    end if;
    update public.ad_accounts set business_id = b where id = a.id;
  end loop;
end $$;
update public.ad_campaigns c set business_id = a.business_id from public.ad_accounts a where a.id = c.account_id and c.business_id is null;
update public.ad_creatives cr set business_id = c.business_id from public.ad_campaigns c where c.id = cr.campaign_id and cr.business_id is null;
-- Review moves from the campaign (ad_reviews) to each ad. Campaign status keeps only the advertiser's intent.
update public.ad_creatives cr
   set review_status = rv.decision, rejection_reason = case when rv.decision = 'rejected' then rv.reason end,
       reviewed_by = rv.reviewer_id, reviewed_at = rv.reviewed_at, submitted_at = rv.created_at
  from public.ad_reviews rv
 where rv.campaign_id = cr.campaign_id and cr.review_status = 'draft' and rv.decision in ('pending', 'approved', 'rejected')
   and exists (select 1 from public.ad_campaigns c where c.id = cr.campaign_id and c.status <> 'draft');
update public.ad_campaigns set status = 'active' where status in ('pending', 'rejected');
-- Counters for campaigns that already delivered under the old model (CPM on every impression).
update public.ad_campaigns c
   set impressions = s.n, reach = s.r, clicks = (select count(*) from public.ad_clicks k where k.campaign_id = c.id)
  from (select campaign_id, count(*) n, count(distinct viewer_id) r from public.ad_impressions group by 1) s
 where s.campaign_id = c.id and c.impressions = 0;

-- ───────────────────────── new tables ─────────────────────────
create table if not exists public.ad_audiences (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  species text[] not null default '{}',
  communities uuid[] not null default '{}',
  hashtags text[] not null default '{}',
  locations text[] not null default '{}',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_ad_audiences_business on public.ad_audiences (business_id, name);
create index if not exists idx_ad_audiences_created_by on public.ad_audiences (created_by);

-- Append-only money ledger. amount_cents is signed: credits/refunds positive, charges negative.
create table if not exists public.ad_ledger (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id) on delete restrict,
  account_id uuid not null references public.ad_accounts (id) on delete restrict,
  kind text not null check (kind in ('credit', 'charge', 'refund', 'adjustment')),
  amount_cents bigint not null check (amount_cents <> 0),
  balance_after_cents bigint not null check (balance_after_cents >= 0),
  campaign_id uuid references public.ad_campaigns (id) on delete restrict,
  description text not null check (char_length(description) between 1 and 300),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((kind = 'charge' and amount_cents < 0 and campaign_id is not null) or (kind in ('credit', 'refund') and amount_cents > 0) or kind = 'adjustment')
);
create index if not exists idx_ad_ledger_business on public.ad_ledger (business_id, id desc);
create index if not exists idx_ad_ledger_account on public.ad_ledger (account_id, id desc);
create index if not exists idx_ad_ledger_campaign on public.ad_ledger (campaign_id) where campaign_id is not null;
create index if not exists idx_ad_ledger_created on public.ad_ledger (created_at);
create index if not exists idx_ad_ledger_created_by on public.ad_ledger (created_by) where created_by is not null;

create sequence if not exists public.ad_invoice_number_seq;
create table if not exists public.ad_invoices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  number text not null unique,
  period_start date not null,
  period_end date not null,
  currency text not null default 'usd',
  opening_balance_cents bigint not null,
  credits_cents bigint not null default 0,
  charges_cents bigint not null default 0,
  refunds_cents bigint not null default 0,
  adjustments_cents bigint not null default 0,
  closing_balance_cents bigint not null,
  bill_to jsonb not null default '{}',
  issued_at timestamptz not null default now(),
  unique (business_id, period_start)
);
create table if not exists public.ad_invoice_lines (
  id bigint generated always as identity primary key,
  invoice_id uuid not null references public.ad_invoices (id) on delete restrict,
  business_id uuid not null references public.businesses (id) on delete restrict,
  campaign_id uuid references public.ad_campaigns (id) on delete restrict,
  description text not null,
  impressions bigint not null default 0,
  clicks bigint not null default 0,
  amount_cents bigint not null
);
create index if not exists idx_ad_invoice_lines_invoice on public.ad_invoice_lines (invoice_id, id);
create index if not exists idx_ad_invoice_lines_business on public.ad_invoice_lines (business_id);
create index if not exists idx_ad_invoice_lines_campaign on public.ad_invoice_lines (campaign_id) where campaign_id is not null;

-- Daily rollup: the only source for charts, tables and reports (no raw scans).
create table if not exists public.ad_daily_stats (
  campaign_id uuid not null references public.ad_campaigns (id) on delete cascade,
  creative_id uuid not null references public.ad_creatives (id) on delete cascade,
  day date not null,
  business_id uuid not null references public.businesses (id) on delete restrict,
  impressions bigint not null default 0,
  reach bigint not null default 0,
  clicks bigint not null default 0,
  spend_mc bigint not null default 0,
  primary key (campaign_id, creative_id, day)
);
create index if not exists idx_ad_daily_stats_business_day on public.ad_daily_stats (business_id, day);
create index if not exists idx_ad_daily_stats_day on public.ad_daily_stats (day);
create index if not exists idx_ad_daily_stats_creative on public.ad_daily_stats (creative_id);

-- Viewer controls.
create table if not exists public.ad_hidden (
  user_id uuid not null references auth.users (id) on delete cascade,
  campaign_id uuid not null references public.ad_campaigns (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, campaign_id)
);
create index if not exists idx_ad_hidden_campaign on public.ad_hidden (campaign_id);
create table if not exists public.ad_reports (
  id uuid primary key default gen_random_uuid(),
  creative_id uuid not null references public.ad_creatives (id) on delete cascade,
  reporter_id uuid references auth.users (id) on delete set null,
  reason text not null check (reason in ('misleading', 'offensive', 'scam', 'adult', 'other')),
  details text check (details is null or char_length(details) <= 500),
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz not null default now()
);
create unique index if not exists uq_ad_reports_once on public.ad_reports (creative_id, reporter_id);
create index if not exists idx_ad_reports_open on public.ad_reports (created_at) where status = 'open';
create index if not exists idx_ad_reports_reporter on public.ad_reports (reporter_id, created_at desc);
create index if not exists idx_ad_reports_resolved_by on public.ad_reports (resolved_by) where resolved_by is not null;

-- ───────────────────────── immutability ─────────────────────────
-- The ledger and issued invoices can never be changed or deleted, by anyone, through any path.
create or replace function private.ad_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = '42501';
end $$;
drop trigger if exists ad_ledger_immutable on public.ad_ledger;
create trigger ad_ledger_immutable before update or delete on public.ad_ledger for each row execute function private.ad_immutable();
drop trigger if exists ad_ledger_no_truncate on public.ad_ledger;
create trigger ad_ledger_no_truncate before truncate on public.ad_ledger for each statement execute function private.ad_immutable();
drop trigger if exists ad_invoices_immutable on public.ad_invoices;
create trigger ad_invoices_immutable before update or delete on public.ad_invoices for each row execute function private.ad_immutable();
drop trigger if exists ad_invoice_lines_immutable on public.ad_invoice_lines;
create trigger ad_invoice_lines_immutable before update or delete on public.ad_invoice_lines for each row execute function private.ad_immutable();

-- Every ledger row must continue the chain: balance_after = previous balance_after + amount, and
-- match the account balance it is about to produce. Rows can only be written by private.ad_ledger_post.
create or replace function private.ad_ledger_before_insert() returns trigger
language plpgsql set search_path = '' as $$
declare prev bigint;
begin
  select l.balance_after_cents into prev from public.ad_ledger l where l.account_id = new.account_id order by l.id desc limit 1;
  if new.balance_after_cents is distinct from coalesce(prev, 0) + new.amount_cents then
    raise exception 'ledger chain broken for account %', new.account_id using errcode = '23514';
  end if;
  if not exists (select 1 from public.ad_accounts a where a.id = new.account_id and a.business_id = new.business_id) then
    raise exception 'ledger row does not belong to this business' using errcode = '23514';
  end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists ad_ledger_before_insert on public.ad_ledger;
create trigger ad_ledger_before_insert before insert on public.ad_ledger for each row execute function private.ad_ledger_before_insert();

-- Editing what an ad says or where it leads sends it back to review, whatever path made the change.
create or replace function private.ad_creatives_rereview() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.headline, new.body, new.media_url, new.cta_label, new.destination_url, new.in_app_target)
     is distinct from (old.headline, old.body, old.media_url, old.cta_label, old.destination_url, old.in_app_target) then
    if old.review_status in ('approved', 'pending', 'rejected') then
      new.review_status := 'pending'; new.submitted_at := now();
    end if;
    new.rejection_reason := null; new.reviewed_by := null; new.reviewed_at := null;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists ad_creatives_rereview on public.ad_creatives;
create trigger ad_creatives_rereview before update on public.ad_creatives for each row execute function private.ad_creatives_rereview();
-- Replaced by the trigger above and by the RPCs (they were owner-based and flipped the whole campaign).
drop trigger if exists ad_creatives_after_write on public.ad_creatives;
drop trigger if exists ad_targeting_after_write on public.ad_targeting;

-- ───────────────────────── permission helpers ─────────────────────────
-- Used by RLS here and by the Support workstream (advertiser tickets).
create or replace function public.is_business_member(_business uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null
     and exists (select 1 from public.business_members m where m.business_id = _business and m.user_id = (select auth.uid()));
$$;
revoke execute on function public.is_business_member(uuid) from public, anon;
grant execute on function public.is_business_member(uuid) to authenticated, service_role;

-- The permission matrix (single source of truth; documented in docs/04-business-ads.md):
--   capability      owner admin advertiser analyst finance
--   view              ✓     ✓       ✓         ✓       ✓     campaigns, ads, audiences, results
--   manage_ads        ✓     ✓       ✓         –       –     create/edit/pause campaigns, ads, audiences
--   billing_view      ✓     ✓       –         –       ✓     balance, ledger, invoices
--   billing_manage    ✓     ✓       –         –       ✓     billing details, spend cap
--   team              ✓     ✓       –         –       –     invite, change roles, remove (admins cannot touch owners)
--   business          ✓     ✓       –         –       –     rename
--   owner             ✓     –       –         –       –     grant/revoke owner, close the business
create or replace function private.business_role_can(_role text, _cap text) returns boolean
language sql immutable set search_path = '' as $$
  select case _cap
    when 'view' then _role in ('owner', 'admin', 'advertiser', 'analyst', 'finance')
    when 'manage_ads' then _role in ('owner', 'admin', 'advertiser')
    when 'billing_view' then _role in ('owner', 'admin', 'finance')
    when 'billing_manage' then _role in ('owner', 'admin', 'finance')
    when 'team' then _role in ('owner', 'admin')
    when 'business' then _role in ('owner', 'admin')
    when 'owner' then _role = 'owner'
    else false end;
$$;
create or replace function private.business_role(_business uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.business_members m where m.business_id = _business and m.user_id = (select auth.uid());
$$;
create or replace function private.business_can(_business uuid, _cap text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.business_role_can(private.business_role(_business), _cap), false);
$$;
revoke execute on function private.business_role(uuid), private.business_can(uuid, text) from public, anon;
grant execute on function private.business_role(uuid), private.business_can(uuid, text), private.business_role_can(text, text) to authenticated;

-- Gate for every advertiser RPC. Non-members get "not found" (no existence oracle). Writes need an
-- active caller and an active business.
create or replace function private.business_require(_business uuid, _cap text, _write boolean default true) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); r text; st text;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select m.role, b.status into r, st from public.business_members m join public.businesses b on b.id = m.business_id
   where m.business_id = _business and m.user_id = v;
  if r is null then raise exception 'business not found' using errcode = 'P0002'; end if;
  if not private.business_role_can(r, _cap) then
    raise exception 'permission denied: your role (%) cannot do this', r using errcode = '42501';
  end if;
  if _write then
    if not private.is_active_user(v) then raise exception 'permission denied: your account is restricted' using errcode = '42501'; end if;
    if st <> 'active' then raise exception 'permission denied: this business is %', st using errcode = '42501'; end if;
  end if;
  return r;
end $$;
revoke execute on function private.business_require(uuid, text, boolean) from public, anon, authenticated;

create or replace function private.business_caps(_role text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('manage_ads', private.business_role_can(_role, 'manage_ads'), 'billing_view', private.business_role_can(_role, 'billing_view'),
    'billing_manage', private.business_role_can(_role, 'billing_manage'), 'team', private.business_role_can(_role, 'team'),
    'business', private.business_role_can(_role, 'business'), 'owner', private.business_role_can(_role, 'owner'));
$$;

create or replace function private.ad_mini(_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'handle', p.handle, 'display_name', p.display_name, 'avatar_url', p.avatar_url,
                            'species', p.species, 'aura_color', p.aura_color, 'is_demo', p.is_demo)
    from public.profiles p where p.id = _id;
$$;
revoke execute on function private.ad_mini(uuid) from public, anon, authenticated;

-- ───────────────────────── RLS: read-only for members, writes only through RPCs ─────────────────────────
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.business_invitations enable row level security;
alter table public.ad_audiences enable row level security;
alter table public.ad_ledger enable row level security;
alter table public.ad_invoices enable row level security;
alter table public.ad_invoice_lines enable row level security;
alter table public.ad_daily_stats enable row level security;
alter table public.ad_hidden enable row level security;
alter table public.ad_reports enable row level security;

revoke all on public.businesses, public.business_members, public.business_invitations, public.ad_audiences, public.ad_ledger,
  public.ad_invoices, public.ad_invoice_lines, public.ad_daily_stats, public.ad_hidden, public.ad_reports from public, anon, authenticated;
revoke all on sequence public.ad_invoice_number_seq from public, anon, authenticated;
grant select on public.businesses, public.business_members, public.business_invitations, public.ad_audiences, public.ad_ledger,
  public.ad_invoices, public.ad_invoice_lines, public.ad_daily_stats to authenticated;
-- Legacy tables: no direct writes any more, no raw traffic rows, nothing for anon.
revoke all on public.ad_accounts, public.ad_campaigns, public.ad_creatives, public.ad_targeting, public.ad_impressions,
  public.ad_clicks, public.ad_conversions, public.ad_reviews from public, anon, authenticated;
grant select on public.ad_accounts, public.ad_campaigns, public.ad_creatives, public.ad_targeting to authenticated;

drop policy if exists "Owners create own ad account" on public.ad_accounts;
drop policy if exists "Owners read own ad account" on public.ad_accounts;
drop policy if exists "Owners update own ad account" on public.ad_accounts;
drop policy if exists "Owners delete campaigns" on public.ad_campaigns;
drop policy if exists "Owners and admins read campaigns" on public.ad_campaigns;
drop policy if exists "Owners and admins update campaigns" on public.ad_campaigns;
drop policy if exists "Owners create campaigns" on public.ad_campaigns;
drop policy if exists "Owners delete creatives" on public.ad_creatives;
drop policy if exists "Owners and admins read creatives" on public.ad_creatives;
drop policy if exists "Owners update creatives" on public.ad_creatives;
drop policy if exists "Owners write creatives" on public.ad_creatives;
drop policy if exists "Owners delete targeting" on public.ad_targeting;
drop policy if exists "Owners and admins read targeting" on public.ad_targeting;
drop policy if exists "Owners update targeting" on public.ad_targeting;
drop policy if exists "Owners write targeting" on public.ad_targeting;
drop policy if exists "Owners and admins read impressions" on public.ad_impressions;
drop policy if exists "Owners and admins read clicks" on public.ad_clicks;
drop policy if exists "Owners and admins read conversions" on public.ad_conversions;
drop policy if exists "Admins update reviews" on public.ad_reviews;
drop policy if exists "Owners and admins read reviews" on public.ad_reviews;

drop policy if exists "Members read their business" on public.businesses;
create policy "Members read their business" on public.businesses for select to authenticated using (public.is_business_member(id));
drop policy if exists "Members read the team" on public.business_members;
create policy "Members read the team" on public.business_members for select to authenticated using (public.is_business_member(business_id));
drop policy if exists "Invitee and team managers read invitations" on public.business_invitations;
create policy "Invitee and team managers read invitations" on public.business_invitations for select to authenticated
  using (invitee_id = (select auth.uid()) or private.business_can(business_id, 'team'));
drop policy if exists "Billing roles read the ad account" on public.ad_accounts;
create policy "Billing roles read the ad account" on public.ad_accounts for select to authenticated using (private.business_can(business_id, 'billing_view'));
drop policy if exists "Members read campaigns" on public.ad_campaigns;
create policy "Members read campaigns" on public.ad_campaigns for select to authenticated using (public.is_business_member(business_id));
drop policy if exists "Members read ads" on public.ad_creatives;
create policy "Members read ads" on public.ad_creatives for select to authenticated using (public.is_business_member(business_id));
drop policy if exists "Members read targeting" on public.ad_targeting;
create policy "Members read targeting" on public.ad_targeting for select to authenticated
  using (exists (select 1 from public.ad_campaigns c where c.id = ad_targeting.campaign_id and public.is_business_member(c.business_id)));
drop policy if exists "Members read audiences" on public.ad_audiences;
create policy "Members read audiences" on public.ad_audiences for select to authenticated using (public.is_business_member(business_id));
drop policy if exists "Members read results" on public.ad_daily_stats;
create policy "Members read results" on public.ad_daily_stats for select to authenticated using (public.is_business_member(business_id));
drop policy if exists "Billing roles read the ledger" on public.ad_ledger;
create policy "Billing roles read the ledger" on public.ad_ledger for select to authenticated using (private.business_can(business_id, 'billing_view'));
drop policy if exists "Billing roles read invoices" on public.ad_invoices;
create policy "Billing roles read invoices" on public.ad_invoices for select to authenticated using (private.business_can(business_id, 'billing_view'));
drop policy if exists "Billing roles read invoice lines" on public.ad_invoice_lines;
create policy "Billing roles read invoice lines" on public.ad_invoice_lines for select to authenticated using (private.business_can(business_id, 'billing_view'));
-- ad_hidden, ad_reports, ad_impressions, ad_clicks, ad_conversions, ad_reviews: RLS on, no policy → RPC only.

-- ───────────────────────── business RPCs ─────────────────────────
create or replace function private.business_clean(_v text, _max integer) returns text
language sql immutable set search_path = '' as $$
  select nullif(left(btrim(regexp_replace(coalesce(_v, ''), '[[:cntrl:]]+', ' ', 'g')), _max), '');
$$;

create or replace function public.business_create(_name text, _details jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); b uuid; nm text := private.business_clean(_name, 80); em text;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if not private.is_active_user(v) then raise exception 'permission denied: your account is restricted' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles p where p.id = v and p.is_demo) then raise exception 'permission denied' using errcode = '42501'; end if;
  if nm is null or char_length(nm) < 2 then raise exception 'business names are 2–80 characters' using errcode = '22023'; end if;
  if (select count(*) from public.businesses x where x.created_by = v) >= 5 then
    raise exception 'rate_limited: you can create up to 5 businesses' using errcode = 'PT429';
  end if;
  em := private.business_clean(_details ->> 'billing_email', 200);
  if em is not null and em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'enter a valid billing email' using errcode = '22023'; end if;
  insert into public.businesses (name, legal_name, billing_email, billing_address, country, tax_id, created_by, is_test)
  values (nm, private.business_clean(_details ->> 'legal_name', 120), em, left(nullif(btrim(coalesce(_details ->> 'billing_address', '')), ''), 500),
          private.business_clean(_details ->> 'country', 60), private.business_clean(_details ->> 'tax_id', 40), v,
          coalesce((select p.is_test from public.profiles p where p.id = v), false))
  returning id into b;
  insert into public.business_members (business_id, user_id, role, added_by) values (b, v, 'owner', v);
  insert into public.ad_accounts (owner_id, business_id, name, currency, balance_cents) values (v, b, nm, 'usd', 0);
  return jsonb_build_object('id', b);
end $$;

create or replace function public.business_update(_business uuid, _patch jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; nm text; em text;
begin
  r := private.business_require(_business, 'billing_manage');
  if _patch ? 'name' then
    if not private.business_role_can(r, 'business') then raise exception 'permission denied: your role (%) cannot rename the business', r using errcode = '42501'; end if;
    nm := private.business_clean(_patch ->> 'name', 80);
    if nm is null or char_length(nm) < 2 then raise exception 'business names are 2–80 characters' using errcode = '22023'; end if;
  end if;
  em := private.business_clean(_patch ->> 'billing_email', 200);
  if em is not null and em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'enter a valid billing email' using errcode = '22023'; end if;
  update public.businesses b set
    name = coalesce(nm, b.name),
    legal_name = case when _patch ? 'legal_name' then private.business_clean(_patch ->> 'legal_name', 120) else b.legal_name end,
    billing_email = case when _patch ? 'billing_email' then em else b.billing_email end,
    billing_address = case when _patch ? 'billing_address' then left(nullif(btrim(coalesce(_patch ->> 'billing_address', '')), ''), 500) else b.billing_address end,
    country = case when _patch ? 'country' then private.business_clean(_patch ->> 'country', 60) else b.country end,
    tax_id = case when _patch ? 'tax_id' then private.business_clean(_patch ->> 'tax_id', 40) else b.tax_id end,
    updated_at = now()
  where b.id = _business;
  if nm is not null then update public.ad_accounts set name = nm where business_id = _business; end if;
  return jsonb_build_object('ok', true);
end $$;

-- My businesses + invitations waiting for me.
create or replace function public.my_businesses() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'businesses', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'status', b.status, 'role', m.role,
                      'created_at', b.created_at) order by b.created_at)
                    from public.business_members m join public.businesses b on b.id = m.business_id
                   where m.user_id = (select auth.uid()) and b.status <> 'closed'), '[]'::jsonb),
    'invitations', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'business', jsonb_build_object('id', b.id, 'name', b.name), 'role', i.role,
                      'invited_by', private.ad_mini(i.invited_by), 'created_at', i.created_at) order by i.created_at desc)
                    from public.business_invitations i join public.businesses b on b.id = i.business_id
                   where i.invitee_id = (select auth.uid()) and i.status = 'pending' and b.status = 'active'), '[]'::jsonb),
    'ads_live', private.setting_bool('features.ads', false));
$$;

create or replace function public.business_team(_business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r text;
begin
  r := private.business_require(_business, 'view', false);
  return jsonb_build_object(
    'members', (select coalesce(jsonb_agg(jsonb_build_object('user', private.ad_mini(m.user_id), 'role', m.role, 'created_at', m.created_at)
                         order by array_position(array['owner','admin','advertiser','analyst','finance'], m.role), m.created_at), '[]'::jsonb)
                  from public.business_members m where m.business_id = _business),
    'invitations', case when private.business_role_can(r, 'team') then
                  (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'user', private.ad_mini(i.invitee_id), 'role', i.role,
                           'invited_by', private.ad_mini(i.invited_by), 'created_at', i.created_at) order by i.created_at desc), '[]'::jsonb)
                     from public.business_invitations i where i.business_id = _business and i.status = 'pending')
                else '[]'::jsonb end);
end $$;

-- Who may hand out which role: owners any role; admins everything except owner.
create or replace function private.business_can_grant(_actor_role text, _role text) returns boolean
language sql immutable set search_path = '' as $$
  select _role in ('owner', 'admin', 'advertiser', 'analyst', 'finance')
     and (_actor_role = 'owner' or (_actor_role = 'admin' and _role <> 'owner'));
$$;

create or replace function public.business_invite(_business uuid, _handle text, _role text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); r text; t record; inv uuid; bn text;
begin
  r := private.business_require(_business, 'team');
  if not private.business_can_grant(r, _role) then raise exception 'permission denied: you cannot grant the % role', coalesce(_role, '?') using errcode = '42501'; end if;
  perform private.rate_limit('invitations',
    (select count(*) from public.business_invitations i where i.invited_by = v and i.created_at > now() - interval '1 day'),
    private.setting_int('limits.business_invites_per_day', 30));
  select p.id, p.is_demo, p.account_status into t from public.profiles p where lower(p.handle) = lower(btrim(ltrim(coalesce(_handle, ''), '@')));
  -- One answer for "no such being", demo beings and beings who blocked the inviter: no lookup oracle.
  if t.id is null or t.is_demo or t.account_status <> 'active' or private.is_blocked_pair(v, t.id) then
    raise exception 'no being with that handle can be invited' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.business_members m where m.business_id = _business and m.user_id = t.id) then
    raise exception 'that being is already on the team' using errcode = '23505';
  end if;
  if (select count(*) from public.business_members m where m.business_id = _business)
     + (select count(*) from public.business_invitations i where i.business_id = _business and i.status = 'pending') >= 50 then
    raise exception 'a business can have up to 50 members' using errcode = '22023';
  end if;
  insert into public.business_invitations (business_id, invitee_id, role, invited_by) values (_business, t.id, _role, v)
  on conflict (business_id, invitee_id) where status = 'pending' do update set role = excluded.role, invited_by = excluded.invited_by, created_at = now()
  returning id into inv;
  select b.name into bn from public.businesses b where b.id = _business;
  perform private.notify(t.id, v, 'business', 'business', _business,
    jsonb_build_object('event', 'invitation', 'business_id', _business, 'invitation_id', inv, 'role', _role,
                       'href', '/business',
                       'text', format('You were invited to join %s on Alienbook Business as %s.', bn, _role)), 'business-invite:' || inv::text);
  return jsonb_build_object('id', inv);
end $$;

create or replace function public.business_invitation_respond(_invitation uuid, _accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); i public.business_invitations;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select * into i from public.business_invitations x where x.id = _invitation and x.invitee_id = v and x.status = 'pending' for update;
  if i.id is null then raise exception 'invitation not found' using errcode = 'P0002'; end if;
  if coalesce(_accept, false) then
    if not private.is_active_user(v) then raise exception 'permission denied: your account is restricted' using errcode = '42501'; end if;
    if not exists (select 1 from public.businesses b where b.id = i.business_id and b.status = 'active') then
      raise exception 'this business is not active' using errcode = '42501';
    end if;
    insert into public.business_members (business_id, user_id, role, added_by) values (i.business_id, v, i.role, i.invited_by)
    on conflict (business_id, user_id) do nothing;
  end if;
  update public.business_invitations set status = case when coalesce(_accept, false) then 'accepted' else 'declined' end, responded_at = now() where id = i.id;
  return jsonb_build_object('ok', true, 'business_id', i.business_id, 'accepted', coalesce(_accept, false));
end $$;

create or replace function public.business_invitation_revoke(_invitation uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.business_invitations;
begin
  select * into i from public.business_invitations x where x.id = _invitation and x.status = 'pending';
  if i.id is null or not public.is_business_member(i.business_id) then raise exception 'invitation not found' using errcode = 'P0002'; end if;
  perform private.business_require(i.business_id, 'team');
  update public.business_invitations set status = 'revoked', responded_at = now() where id = i.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.business_member_set_role(_business uuid, _user uuid, _role text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; cur text;
begin
  r := private.business_require(_business, 'team');
  perform 1 from public.businesses b where b.id = _business for update;          -- serialise role changes per business
  select m.role into cur from public.business_members m where m.business_id = _business and m.user_id = _user;
  if cur is null then raise exception 'member not found' using errcode = 'P0002'; end if;
  if not private.business_can_grant(r, _role) or (cur = 'owner' and r <> 'owner') then
    raise exception 'permission denied: your role (%) cannot make this change', r using errcode = '42501';
  end if;
  if cur = 'owner' and _role <> 'owner'
     and (select count(*) from public.business_members m where m.business_id = _business and m.role = 'owner') <= 1 then
    raise exception 'a business needs at least one owner' using errcode = '22023';
  end if;
  update public.business_members set role = _role where business_id = _business and user_id = _user;
  return jsonb_build_object('ok', true, 'role', _role);
end $$;

-- Remove a member, or leave (_user = yourself; any role may leave).
create or replace function public.business_member_remove(_business uuid, _user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); r text; cur text;
begin
  r := private.business_require(_business, 'view', false);
  perform 1 from public.businesses b where b.id = _business for update;
  select m.role into cur from public.business_members m where m.business_id = _business and m.user_id = _user;
  if cur is null then raise exception 'member not found' using errcode = 'P0002'; end if;
  if _user <> v then
    perform private.business_require(_business, 'team');
    if cur = 'owner' and r <> 'owner' then raise exception 'permission denied: only an owner can remove an owner' using errcode = '42501'; end if;
  end if;
  if cur = 'owner' and (select count(*) from public.business_members m where m.business_id = _business and m.role = 'owner') <= 1 then
    raise exception 'a business needs at least one owner — make someone else an owner first' using errcode = '22023';
  end if;
  delete from public.business_members where business_id = _business and user_id = _user;
  return jsonb_build_object('ok', true);
end $$;

-- ───────────────────────── money primitives ─────────────────────────
-- Cost of one event in milli-cents. Awareness (and legacy objectives) bill per impression (CPM),
-- traffic bills per click (CPC). 1 impression at a CPM of N cents = N milli-cents, exactly.
create or replace function private.ad_event_cost_mc(_objective text, _bid_cpm bigint, _bid_cpc bigint, _event text) returns bigint
language sql immutable set search_path = '' as $$
  select case when _objective = 'traffic' then case when _event = 'click' then _bid_cpc * 1000 else 0 end
              else case when _event = 'impression' then _bid_cpm else 0 end end;
$$;
-- The smallest billable step of a campaign (used for "can it still afford to be shown?").
create or replace function private.ad_unit_cost_mc(_objective text, _bid_cpm bigint, _bid_cpc bigint) returns bigint
language sql immutable set search_path = '' as $$
  select case when _objective = 'traffic' then _bid_cpc * 1000 else _bid_cpm end;
$$;

-- Even pacing: by any moment of the UTC day a campaign may have spent at most the share of its
-- daily budget that matches the share of the day (or of what is left of the day when it started
-- today) that has passed, plus a small burst allowance.
create or replace function private.ad_pacing_allowance_mc(_daily_cents bigint, _at timestamptz, _start timestamptz, _burst_pct integer) returns bigint
language plpgsql stable set search_path = '' as $$
declare d0 timestamptz := date_trunc('day', _at at time zone 'utc') at time zone 'utc'; w0 timestamptz; frac numeric;
begin
  w0 := least(greatest(d0, coalesce(_start, d0)), _at);
  frac := extract(epoch from (_at - w0)) / greatest(extract(epoch from (d0 + interval '1 day' - w0)), 1);
  return floor(_daily_cents * 1000 * least(1.0, frac + greatest(coalesce(_burst_pct, 0), 0) / 100.0));
end $$;

-- All money conditions for spending _cost more on this campaign right now.
create or replace function private.ad_budget_ok(c public.ad_campaigns, a public.ad_accounts, _cost bigint, _burst_pct integer) returns boolean
language sql stable set search_path = '' as $$
  select a.balance_cents * 1000 - a.unbilled_mc >= _cost
     and (a.spend_cap_cents is null or a.spent_mc + _cost <= a.spend_cap_cents * 1000)
     and (c.lifetime_budget_cents = 0 or c.spent_mc + _cost <= c.lifetime_budget_cents * 1000)
     and (c.daily_budget_cents = 0 or
          (case when c.spent_day = (now() at time zone 'utc')::date then c.spent_today_mc else 0 end) + _cost
            <= least(c.daily_budget_cents * 1000, greatest(private.ad_pacing_allowance_mc(c.daily_budget_cents, now(), c.start_date, _burst_pct), _cost)));
$$;

-- The only writer of the ledger. Locks the account, keeps balance and ledger in step.
create or replace function private.ad_ledger_post(_account uuid, _kind text, _amount bigint, _campaign uuid, _description text, _actor uuid, _settled_mc bigint default 0)
returns bigint language plpgsql security definer set search_path = '' as $$
declare a public.ad_accounts; bal bigint;
begin
  select * into a from public.ad_accounts where id = _account for update;
  if a.id is null then raise exception 'ad account not found' using errcode = 'P0002'; end if;
  bal := a.balance_cents + _amount;
  if bal < 0 or bal * 1000 < a.unbilled_mc - _settled_mc then
    raise exception 'insufficient balance: this would take the account below what it has already spent' using errcode = '23514';
  end if;
  insert into public.ad_ledger (business_id, account_id, kind, amount_cents, balance_after_cents, campaign_id, description, created_by)
  values (a.business_id, a.id, _kind, _amount, bal, _campaign, left(_description, 300), _actor);
  update public.ad_accounts set balance_cents = bal, unbilled_mc = unbilled_mc - _settled_mc where id = a.id;
  return bal;
end $$;

-- Post accrued delivery (whole cents) to the ledger, one charge row per campaign. Lock order: account, then campaigns.
create or replace function private.ad_settle(_account uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare c record; cents bigint; total bigint := 0;
begin
  perform 1 from public.ad_accounts where id = _account for update;
  for c in select id, name, unbilled_mc from public.ad_campaigns where account_id = _account and unbilled_mc >= 1000 order by id for update loop
    cents := c.unbilled_mc / 1000;
    perform private.ad_ledger_post(_account, 'charge', -cents, c.id, 'Ad delivery · ' || c.name, null, cents * 1000);
    update public.ad_campaigns set unbilled_mc = unbilled_mc - cents * 1000 where id = c.id;
    total := total + cents;
  end loop;
  return total;
end $$;

-- Charge one event. Returns the cost in milli-cents, or NULL when the campaign may not spend it.
-- Row locks (account → campaign) make the check-and-spend atomic: parallel serving cannot overspend.
create or replace function private.ad_charge(_campaign uuid, _event text, _reach integer default 0) returns bigint
language plpgsql security definer set search_path = '' as $$
declare a public.ad_accounts; c public.ad_campaigns; acc uuid; cost bigint; today date := (now() at time zone 'utc')::date;
begin
  select account_id into acc from public.ad_campaigns where id = _campaign;
  select * into a from public.ad_accounts where id = acc for update;
  select * into c from public.ad_campaigns where id = _campaign for update;
  if c.id is null or a.id is null or c.status <> 'active' then return null; end if;
  if (c.start_date is not null and c.start_date > now()) or (c.end_date is not null and c.end_date <= now()) then return null; end if;
  cost := private.ad_event_cost_mc(c.objective, c.bid_cpm_cents, c.bid_cpc_cents, _event);
  if cost > 0 and not private.ad_budget_ok(c, a, cost, private.setting_int('ads.pacing_burst_pct', 10)) then return null; end if;
  update public.ad_campaigns set
    impressions = impressions + (_event = 'impression')::int, clicks = clicks + (_event = 'click')::int, reach = reach + coalesce(_reach, 0),
    spent_mc = spent_mc + cost, unbilled_mc = unbilled_mc + cost,
    spent_today_mc = (case when spent_day = today then spent_today_mc else 0 end) + cost, spent_day = today
  where id = c.id;
  if cost > 0 then
    update public.ad_accounts set unbilled_mc = unbilled_mc + cost, spent_mc = spent_mc + cost where id = a.id;
    if a.unbilled_mc + cost >= private.setting_int('ads.billing_threshold_cents', 500)::bigint * 1000 then
      perform private.ad_settle(a.id);
    end if;
  end if;
  return cost;
end $$;
revoke execute on function private.ad_ledger_post(uuid, text, bigint, uuid, text, uuid, bigint), private.ad_settle(uuid), private.ad_charge(uuid, text, integer) from public, anon, authenticated;

-- ───────────────────────── targeting ─────────────────────────
-- Normalises a targeting object: unknown keys are dropped, values validated. Empty arrays mean "everyone".
create or replace function private.ad_targeting_clean(_t jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare sp text[]; co uuid[]; ha text[]; lo text[];
begin
  select coalesce(array_agg(distinct x), '{}') into sp from jsonb_array_elements_text(case when jsonb_typeof(_t -> 'species') = 'array' then _t -> 'species' else '[]' end) x;
  if exists (select 1 from unnest(sp) s where s <> all (enum_range(null::public.species_type)::text[])) then
    raise exception 'unknown lineage in the audience' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct x::uuid), '{}') into co from jsonb_array_elements_text(case when jsonb_typeof(_t -> 'communities') = 'array' then _t -> 'communities' else '[]' end) x;
  if (select count(*) from public.communities c where c.id = any (co) and c.status = 'active' and c.visibility <> 'private') <> cardinality(co) then
    raise exception 'only active public communities can be targeted' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct lower(ltrim(btrim(x), '#'))), '{}') into ha from jsonb_array_elements_text(case when jsonb_typeof(_t -> 'hashtags') = 'array' then _t -> 'hashtags' else '[]' end) x;
  if exists (select 1 from unnest(ha) h where h !~ '^[a-z0-9_]{1,50}$') then raise exception 'hashtags use letters, numbers and _' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct lower(btrim(x))), '{}') into lo from jsonb_array_elements_text(case when jsonb_typeof(_t -> 'locations') = 'array' then _t -> 'locations' else '[]' end) x;
  if exists (select 1 from unnest(lo) l where char_length(l) not between 2 and 60 or l ~ '[%_\\[:cntrl:]]') then
    raise exception 'locations are 2–60 characters of plain text' using errcode = '22023';
  end if;
  if cardinality(sp) > 9 or cardinality(co) > 10 or cardinality(ha) > 10 or cardinality(lo) > 5 then
    raise exception 'too many targeting options' using errcode = '22023';
  end if;
  return jsonb_build_object('species', to_jsonb(sp), 'communities', to_jsonb(co), 'hashtags', to_jsonb(ha), 'locations', to_jsonb(lo));
end $$;
revoke execute on function private.ad_targeting_clean(jsonb) from public, anon, authenticated;

create or replace function private.jsonb_text_array(_j jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(x), '{}') from jsonb_array_elements_text(coalesce(_j, '[]'::jsonb)) x;
$$;

-- Real count of beings an audience can reach (never demo profiles, never the advertiser's own team).
create or replace function public.ad_estimate_reach(_business uuid, _targeting jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t jsonb; sp text[]; co uuid[]; ha text[]; lo text[]; n bigint; total bigint;
begin
  perform private.business_require(_business, 'view', false);
  t := private.ad_targeting_clean(coalesce(_targeting, '{}'::jsonb));
  sp := private.jsonb_text_array(t -> 'species'); co := private.jsonb_text_array(t -> 'communities')::uuid[];
  ha := private.jsonb_text_array(t -> 'hashtags'); lo := private.jsonb_text_array(t -> 'locations');
  select count(*) filter (where (cardinality(sp) = 0 or p.species::text = any (sp))
           and (cardinality(co) = 0 or exists (select 1 from public.community_members m where m.user_id = p.id and m.community_id = any (co)))
           and (cardinality(ha) = 0 or exists (select 1 from public.transmissions x join public.transmission_hashtags h on h.transmission_id = x.id
                                               where x.author_id = p.id and x.created_at > now() - interval '90 days' and h.tag = any (ha)))
           and (cardinality(lo) = 0 or exists (select 1 from unnest(lo) l where strpos(lower(coalesce(p.location, '')), l) > 0))),
         count(*)
    into n, total
    from public.profiles p
   where not p.is_demo and p.account_status = 'active'
     and not exists (select 1 from public.business_members bm where bm.business_id = _business and bm.user_id = p.id);
  return jsonb_build_object('reach', n, 'total', total);
end $$;

-- ───────────────────────── campaigns, ads, audiences (advertiser writes) ─────────────────────────
create or replace function public.ad_campaign_save(_business uuid, _campaign uuid, _data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); c public.ad_campaigns; nm text; obj text; daily bigint; life bigint; bid bigint;
        s timestamptz; e timestamptz; t jsonb; acc uuid; cid uuid; lo bigint; hi bigint;
begin
  perform private.business_require(_business, 'manage_ads');
  if _campaign is not null then
    select * into c from public.ad_campaigns x where x.id = _campaign and x.business_id = _business for update;
    if c.id is null then raise exception 'campaign not found' using errcode = 'P0002'; end if;
    if c.status = 'ended' then raise exception 'ended campaigns cannot be edited' using errcode = '22023'; end if;
  end if;
  nm := private.business_clean(_data ->> 'name', 80);
  if nm is null then raise exception 'give the campaign a name (1–80 characters)' using errcode = '22023'; end if;
  obj := coalesce(_data ->> 'objective', c.objective, 'awareness');
  if obj not in ('awareness', 'traffic') and obj is distinct from c.objective then
    raise exception 'choose an objective: awareness or traffic' using errcode = '22023';
  end if;
  if c.id is not null and c.impressions > 0 and obj <> c.objective then
    raise exception 'the objective cannot change after delivery started' using errcode = '22023';
  end if;
  daily := (_data ->> 'daily_budget_cents')::bigint;
  life := coalesce((_data ->> 'lifetime_budget_cents')::bigint, 0);
  bid := (_data ->> 'bid_cents')::bigint;
  if daily is null or daily not between 100 and 10000000 then raise exception 'the daily budget must be between $1 and $100,000' using errcode = '22023'; end if;
  if life <> 0 and (life < daily or life > 100000000) then raise exception 'the total budget must be at least the daily budget' using errcode = '22023'; end if;
  if obj = 'traffic' then lo := private.setting_int('ads.min_cpc_cents', 5); hi := 10000;
  else lo := private.setting_int('ads.min_cpm_cents', 100); hi := 100000; end if;
  if bid is null or bid not between lo and hi then
    raise exception 'the bid must be between $% and $%', to_char(lo / 100.0, 'FM999990.00'), to_char(hi / 100.0, 'FM999990.00') using errcode = '22023';
  end if;
  if obj = 'traffic' and bid > daily then raise exception 'the bid cannot be higher than the daily budget' using errcode = '22023'; end if;
  s := coalesce((_data ->> 'start_date')::timestamptz, c.start_date, now());
  e := (_data ->> 'end_date')::timestamptz;
  if e is not null and (e <= s or e <= now()) then raise exception 'the end date must be in the future and after the start date' using errcode = '22023'; end if;
  t := private.ad_targeting_clean(coalesce(_data -> 'targeting', '{}'::jsonb));

  if c.id is null then
    select a.id into acc from public.ad_accounts a where a.business_id = _business;
    if acc is null then raise exception 'this business has no ad account' using errcode = 'P0002'; end if;
    if (select count(*) from public.ad_campaigns x where x.business_id = _business and x.status <> 'ended') >= 200 then
      raise exception 'a business can have up to 200 open campaigns' using errcode = '22023';
    end if;
    insert into public.ad_campaigns (account_id, business_id, owner_id, name, objective, status, daily_budget_cents, lifetime_budget_cents,
                                     bid_cpm_cents, bid_cpc_cents, start_date, end_date)
    values (acc, _business, v, nm, obj, 'draft', daily, life, case when obj = 'traffic' then 500 else bid end,
            case when obj = 'traffic' then bid else 30 end, s, e)
    returning id into cid;
  else
    cid := c.id;
    update public.ad_campaigns set name = nm, objective = obj, daily_budget_cents = daily, lifetime_budget_cents = life,
      bid_cpm_cents = case when obj = 'traffic' then bid_cpm_cents else bid end,
      bid_cpc_cents = case when obj = 'traffic' then bid else bid_cpc_cents end,
      start_date = s, end_date = e, updated_at = now()
    where id = cid;
  end if;
  insert into public.ad_targeting (campaign_id, owner_id, species, communities, hashtags, locations)
  values (cid, v, private.jsonb_text_array(t -> 'species'), private.jsonb_text_array(t -> 'communities')::uuid[],
          private.jsonb_text_array(t -> 'hashtags'), private.jsonb_text_array(t -> 'locations'))
  on conflict (campaign_id) do update set species = excluded.species, communities = excluded.communities,
    hashtags = excluded.hashtags, locations = excluded.locations, interests = '{}', languages = '{}';
  return jsonb_build_object('id', cid);
end $$;

create or replace function public.ad_save(_campaign uuid, _ad uuid, _data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); c public.ad_campaigns; old public.ad_creatives; h text; b text; cta text; url text; media text;
        dest text; target text; aid uuid; st text;
begin
  select * into c from public.ad_campaigns x where x.id = _campaign;
  if c.id is null or not public.is_business_member(c.business_id) then raise exception 'campaign not found' using errcode = 'P0002'; end if;
  perform private.business_require(c.business_id, 'manage_ads');
  if c.status = 'ended' then raise exception 'ended campaigns cannot be edited' using errcode = '22023'; end if;
  if _ad is not null then
    select * into old from public.ad_creatives x where x.id = _ad and x.campaign_id = c.id and x.status = 'active' for update;
    if old.id is null then raise exception 'ad not found' using errcode = 'P0002'; end if;
  end if;
  h := private.business_clean(_data ->> 'headline', 200);
  b := nullif(btrim(coalesce(_data ->> 'body', '')), '');
  cta := coalesce(private.business_clean(_data ->> 'cta_label', 40), 'Learn more');
  url := btrim(coalesce(_data ->> 'url', ''));
  media := nullif(btrim(coalesce(_data ->> 'media_url', '')), '');
  if h is null or char_length(h) > 60 then raise exception 'headlines are 1–60 characters' using errcode = '22023'; end if;
  if char_length(coalesce(b, '')) > 240 then raise exception 'ad text is limited to 240 characters' using errcode = '22001'; end if;
  if cta not in ('Learn more', 'Shop now', 'Sign up', 'Visit', 'Follow', 'See more', 'Join') then raise exception 'choose one of the offered button labels' using errcode = '22023'; end if;
  if url like '/%' then
    if url !~ '^/[A-Za-z0-9/_@.-]{0,199}$' or url like '//%' then raise exception 'in-app links are Alienbook paths such as /profile/handle' using errcode = '22023'; end if;
    target := url;
  else
    if char_length(url) > 2000 or url !~ '^https://[^\s<>"'']{3,}$' then raise exception 'the link must be a full https:// address or an Alienbook path' using errcode = '22023'; end if;
    dest := url;
  end if;
  -- Images are served from our own storage only (no third-party pixels): a file the caller uploaded, or the one already on the ad.
  if media is not null and media is distinct from old.media_url and not private.own_post_media(media) then
    raise exception 'upload the ad image here — external image addresses are not accepted' using errcode = '22023';
  end if;
  if media is not null and media ~* '\.(mp4|webm|mov)$' then raise exception 'ads use images' using errcode = '22023'; end if;
  st := case when c.status = 'draft' then 'draft' else 'pending' end;
  if old.id is null then
    if (select count(*) from public.ad_creatives x where x.campaign_id = c.id and x.status = 'active') >= 6 then
      raise exception 'a campaign can have up to 6 ads' using errcode = '22023';
    end if;
    insert into public.ad_creatives (campaign_id, business_id, owner_id, format, headline, body, media_url, cta_label, destination_url, in_app_target,
                                     review_status, submitted_at)
    values (c.id, c.business_id, v, 'feed', h, b, media, cta, dest, target, st, case when st = 'pending' then now() end)
    returning id into aid;
  else
    aid := old.id;
    update public.ad_creatives set headline = h, body = b, media_url = media, cta_label = cta, destination_url = dest, in_app_target = target,
      review_status = case when review_status = 'draft' then st else review_status end,
      submitted_at = case when review_status = 'draft' and st = 'pending' then now() else submitted_at end
    where id = aid;                                -- private.ad_creatives_rereview() sends changed approved/rejected ads back to review
  end if;
  return (select jsonb_build_object('id', x.id, 'review_status', x.review_status) from public.ad_creatives x where x.id = aid);
end $$;

create or replace function public.ad_archive(_ad uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cr public.ad_creatives;
begin
  select * into cr from public.ad_creatives x where x.id = _ad;
  if cr.id is null or not public.is_business_member(cr.business_id) then raise exception 'ad not found' using errcode = 'P0002'; end if;
  perform private.business_require(cr.business_id, 'manage_ads');
  if exists (select 1 from public.ad_daily_stats d where d.creative_id = cr.id) then
    update public.ad_creatives set status = 'archived' where id = cr.id;       -- keeps its results
  else
    delete from public.ad_creatives where id = cr.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Publish: every draft ad goes to review and the campaign is switched on. Delivery starts once an
-- ad is approved, the schedule has started and the account has funds.
create or replace function public.ad_submit_for_review(_campaign uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.ad_campaigns; n integer;
begin
  select * into c from public.ad_campaigns x where x.id = _campaign for update;
  if c.id is null or not public.is_business_member(c.business_id) then raise exception 'campaign not found' using errcode = 'P0002'; end if;
  perform private.business_require(c.business_id, 'manage_ads');
  if c.status = 'ended' then raise exception 'this campaign has ended' using errcode = '22023'; end if;
  if not exists (select 1 from public.ad_creatives cr where cr.campaign_id = c.id and cr.status = 'active') then
    raise exception 'add an ad before submitting' using errcode = '22023';
  end if;
  update public.ad_creatives set review_status = 'pending', submitted_at = now()
   where campaign_id = c.id and status = 'active' and review_status = 'draft';
  get diagnostics n = row_count;
  if c.status = 'draft' then update public.ad_campaigns set status = 'active', updated_at = now() where id = c.id; end if;
  return jsonb_build_object('ok', true, 'status', case when c.status = 'draft' then 'active' else c.status end, 'submitted', n,
                            'serving', private.setting_bool('features.ads', false));
end $$;

create or replace function public.ad_set_paused(_campaign uuid, _paused boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.ad_campaigns; st text;
begin
  select * into c from public.ad_campaigns x where x.id = _campaign for update;
  if c.id is null or not public.is_business_member(c.business_id) then raise exception 'campaign not found' using errcode = 'P0002'; end if;
  perform private.business_require(c.business_id, 'manage_ads', not coalesce(_paused, false));   -- pausing is always allowed
  if coalesce(_paused, false) then
    if c.status <> 'active' then raise exception 'only campaigns that are switched on can be paused' using errcode = '22023'; end if;
    st := 'paused';
  else
    if c.status <> 'paused' then raise exception 'this campaign is not paused' using errcode = '22023'; end if;
    st := 'active';
  end if;
  update public.ad_campaigns set status = st, updated_at = now() where id = c.id;
  return jsonb_build_object('ok', true, 'status', st);
end $$;

-- Drafts that never delivered are deleted; anything with delivery is ended (kept for reports and billing).
create or replace function public.ad_campaign_delete(_campaign uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.ad_campaigns;
begin
  select * into c from public.ad_campaigns x where x.id = _campaign for update;
  if c.id is null or not public.is_business_member(c.business_id) then raise exception 'campaign not found' using errcode = 'P0002'; end if;
  perform private.business_require(c.business_id, 'manage_ads', false);
  if c.impressions = 0 and c.spent_mc = 0 and not exists (select 1 from public.ad_ledger l where l.campaign_id = c.id) then
    delete from public.ad_campaigns where id = c.id;
    return jsonb_build_object('ok', true, 'deleted', true);
  end if;
  update public.ad_campaigns set status = 'ended', updated_at = now() where id = c.id;
  return jsonb_build_object('ok', true, 'deleted', false, 'status', 'ended');
end $$;

create or replace function public.ad_audience_save(_business uuid, _audience uuid, _name text, _targeting jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); t jsonb; nm text := private.business_clean(_name, 60); aid uuid;
begin
  perform private.business_require(_business, 'manage_ads');
  if nm is null then raise exception 'give the audience a name (1–60 characters)' using errcode = '22023'; end if;
  t := private.ad_targeting_clean(coalesce(_targeting, '{}'::jsonb));
  if _audience is null then
    if (select count(*) from public.ad_audiences a where a.business_id = _business) >= 50 then
      raise exception 'a business can save up to 50 audiences' using errcode = '22023';
    end if;
    insert into public.ad_audiences (business_id, name, species, communities, hashtags, locations, created_by)
    values (_business, nm, private.jsonb_text_array(t -> 'species'), private.jsonb_text_array(t -> 'communities')::uuid[],
            private.jsonb_text_array(t -> 'hashtags'), private.jsonb_text_array(t -> 'locations'), v)
    returning id into aid;
  else
    update public.ad_audiences set name = nm, species = private.jsonb_text_array(t -> 'species'),
      communities = private.jsonb_text_array(t -> 'communities')::uuid[], hashtags = private.jsonb_text_array(t -> 'hashtags'),
      locations = private.jsonb_text_array(t -> 'locations'), updated_at = now()
    where id = _audience and business_id = _business returning id into aid;
    if aid is null then raise exception 'audience not found' using errcode = 'P0002'; end if;
  end if;
  return jsonb_build_object('id', aid);
end $$;

create or replace function public.ad_audience_delete(_audience uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  select business_id into b from public.ad_audiences where id = _audience;
  if b is null or not public.is_business_member(b) then raise exception 'audience not found' using errcode = 'P0002'; end if;
  perform private.business_require(b, 'manage_ads');
  delete from public.ad_audiences where id = _audience;
  return jsonb_build_object('ok', true);
end $$;

-- ───────────────────────── delivery ─────────────────────────
-- Eligible approved ads for one viewer, best first. One ad per campaign, one campaign per business.
--   eligibility: business active · campaign on and inside its schedule · an approved ad · funds, budget,
--                pacing and spend cap leave room for one more billable event · audience matches ·
--                viewer is not on the advertiser's team · viewer did not hide it · frequency cap not reached
--   order:       eCPM × quality.  CPM campaigns: bid × clamp(CTR / 0.5%, 0.5, 2).
--                CPC campaigns: bid × CTR × 1000.  CTR is smoothed: (clicks + 1) / (impressions + 200).
create or replace function private.ad_eligible(_viewer uuid, _limit integer, _exclude uuid[], _only_ad uuid)
returns table (ad_id uuid, campaign_id uuid, business_id uuid, score numeric)
language sql stable security definer set search_path = '' as $$
  with v as (
    select p.id, p.species::text as sp, lower(coalesce(p.location, '')) as loc
      from public.profiles p where p.id = _viewer and not p.is_demo and p.account_status = 'active'
  ), k as (
    select private.setting_int('ads.frequency_cap_per_day', 3) as cap, private.setting_int('ads.pacing_burst_pct', 10) as burst,
           date_trunc('day', now() at time zone 'utc') at time zone 'utc' as day_start
  ), cand as (
    select c.id, c.business_id,
           case when c.objective = 'traffic' then c.bid_cpc_cents * ((c.clicks + 1.0) / (c.impressions + 200.0)) * 1000
                else c.bid_cpm_cents * least(2.0, greatest(0.5, ((c.clicks + 1.0) / (c.impressions + 200.0)) / 0.005)) end as score
      from public.ad_campaigns c
      join public.ad_accounts a on a.id = c.account_id
      join public.businesses b on b.id = c.business_id and b.status = 'active'
      cross join v cross join k
      left join public.ad_targeting t on t.campaign_id = c.id
     where c.status = 'active'
       and (c.start_date is null or c.start_date <= now()) and (c.end_date is null or c.end_date > now())
       and (_exclude is null or c.id <> all (_exclude))
       and private.ad_budget_ok(c, a, private.ad_unit_cost_mc(c.objective, c.bid_cpm_cents, c.bid_cpc_cents), k.burst)
       and (t.campaign_id is null or (
             (cardinality(t.species) = 0 or v.sp = any (t.species))
         and (cardinality(t.communities) = 0 or exists (select 1 from public.community_members m where m.user_id = v.id and m.community_id = any (t.communities)))
         and (cardinality(t.hashtags) = 0 or exists (select 1 from public.transmissions x join public.transmission_hashtags h on h.transmission_id = x.id
                                                      where x.author_id = v.id and x.created_at > now() - interval '90 days' and h.tag = any (t.hashtags)))
         and (cardinality(t.locations) = 0 or exists (select 1 from unnest(t.locations) l where strpos(v.loc, l) > 0))))
       and not exists (select 1 from public.business_members m where m.business_id = c.business_id and m.user_id = v.id)
       and not exists (select 1 from public.ad_hidden h where h.user_id = v.id and h.campaign_id = c.id)
       and (select count(*) from public.ad_impressions i where i.user_id = v.id and i.campaign_id = c.id and i.created_at >= k.day_start) < k.cap
  ), picked as (
    select distinct on (cand.business_id) ad.id as ad_id, cand.id as campaign_id, cand.business_id, cand.score
      from cand
      join lateral (select cr.id from public.ad_creatives cr
                     where cr.campaign_id = cand.id and cr.review_status = 'approved' and cr.status = 'active' and cr.format = 'feed'
                       and (_only_ad is null or cr.id = _only_ad)
                     order by random() limit 1) ad on true
     order by cand.business_id, cand.score desc
  )
  select p.ad_id, p.campaign_id, p.business_id, p.score from picked p order by p.score desc, random()
   limit least(greatest(coalesce(_limit, 0), 0), 5);
$$;
revoke execute on function private.ad_eligible(uuid, integer, uuid[], uuid) from public, anon, authenticated;

-- Sponsored cards for the signed-in viewer. Never part of get_feed; FeedView places them between posts.
create or replace function public.get_feed_ads(_limit integer default 2, _exclude uuid[] default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if v is null or not private.setting_bool('features.ads', false) then return '[]'::jsonb; end if;
  if cardinality(coalesce(_exclude, '{}')) > 50 then _exclude := _exclude[1:50]; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('ad_id', cr.id, 'campaign_id', e.campaign_id, 'advertiser', b.name, 'headline', cr.headline, 'body', cr.body,
             'media_url', cr.media_url, 'cta_label', cr.cta_label, 'destination_url', cr.destination_url, 'in_app_target', cr.in_app_target)
             order by e.score desc)
      from private.ad_eligible(v, least(coalesce(_limit, 2), 3), _exclude, null) e
      join public.ad_creatives cr on cr.id = e.ad_id
      join public.businesses b on b.id = e.business_id), '[]'::jsonb);
end $$;

create or replace function private.ad_roll(_campaign uuid, _creative uuid, _business uuid, _impressions integer, _reach integer, _clicks integer, _spend_mc bigint) returns void
language sql security definer set search_path = '' as $$
  insert into public.ad_daily_stats as d (campaign_id, creative_id, day, business_id, impressions, reach, clicks, spend_mc)
  values (_campaign, _creative, (now() at time zone 'utc')::date, _business, _impressions, _reach, _clicks, _spend_mc)
  on conflict (campaign_id, creative_id, day) do update set impressions = d.impressions + excluded.impressions, reach = d.reach + excluded.reach,
    clicks = d.clicks + excluded.clicks, spend_mc = d.spend_mc + excluded.spend_mc;
$$;
revoke execute on function private.ad_roll(uuid, uuid, uuid, integer, integer, integer, bigint) from public, anon, authenticated;

-- An impression of an ad the caller was eligible to see. Viewer = auth.uid(), nothing else is accepted.
-- Returns false (and records nothing) when the ad is not eligible, the viewer is over a limit, or
-- the campaign cannot pay for it. This row is what billing uses.
create or replace function public.record_ad_impression(_ad uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); e record; cost bigint; seen_today boolean; seen_ever boolean;
        day_start timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if _ad is null or not private.setting_bool('features.ads', false) then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('ad-viewer:' || v::text, 0));     -- one event at a time per viewer
  if (select count(*) from public.ad_impressions i where i.user_id = v and i.created_at > now() - interval '1 hour')
     >= private.setting_int('limits.ad_impressions_per_hour', 120) then return false; end if;
  select * into e from private.ad_eligible(v, 1, null, _ad);
  if e.ad_id is null then return false; end if;
  if exists (select 1 from public.ad_impressions i where i.user_id = v and i.campaign_id = e.campaign_id
              and i.created_at > now() - make_interval(secs => private.setting_int('ads.impression_min_gap_seconds', 30))) then
    return false;                                                                    -- duplicate render / refresh
  end if;
  seen_ever := exists (select 1 from public.ad_impressions i where i.user_id = v and i.campaign_id = e.campaign_id);
  seen_today := seen_ever and exists (select 1 from public.ad_impressions i where i.user_id = v and i.campaign_id = e.campaign_id and i.created_at >= day_start);
  cost := private.ad_charge(e.campaign_id, 'impression', (not seen_ever)::int);
  if cost is null then return false; end if;
  insert into public.ad_impressions (campaign_id, creative_id, viewer_id, user_id, cost_mc) values (e.campaign_id, e.ad_id, v::text, v, cost);
  perform private.ad_roll(e.campaign_id, e.ad_id, e.business_id, 1, (not seen_today)::int, 0, cost);
  return true;
end $$;

-- A click by the signed-in viewer. Counted (and, for traffic campaigns, billed) once per viewer,
-- campaign and day, only after a recorded impression, never for the advertiser's own team.
create or replace function public.record_ad_click(_ad uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); r record; cost bigint;
        day_start timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if _ad is null or not private.setting_bool('features.ads', false) then return jsonb_build_object('ok', false); end if;
  select cr.id as ad_id, c.id as campaign_id, c.business_id into r
    from public.ad_creatives cr join public.ad_campaigns c on c.id = cr.campaign_id join public.businesses b on b.id = c.business_id
   where cr.id = _ad and cr.review_status = 'approved' and cr.status = 'active' and c.status = 'active' and b.status = 'active';
  if r.ad_id is null then return jsonb_build_object('ok', false); end if;
  if exists (select 1 from public.business_members m where m.business_id = r.business_id and m.user_id = v)
     or not exists (select 1 from public.profiles p where p.id = v and not p.is_demo and p.account_status = 'active') then
    return jsonb_build_object('ok', false);                                          -- self-clicks and automation never count
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ad-viewer:' || v::text, 0));
  if (select count(*) from public.ad_clicks k where k.user_id = v and k.created_at > now() - interval '1 hour')
     >= private.setting_int('limits.ad_clicks_per_hour', 20) then return jsonb_build_object('ok', false); end if;
  if not exists (select 1 from public.ad_impressions i where i.user_id = v and i.campaign_id = r.campaign_id and i.created_at > now() - interval '1 day') then
    return jsonb_build_object('ok', false);                                          -- a click needs an impression
  end if;
  if exists (select 1 from public.ad_clicks k where k.user_id = v and k.campaign_id = r.campaign_id and k.billable and k.created_at >= day_start) then
    insert into public.ad_clicks (campaign_id, creative_id, viewer_id, user_id, billable, invalid_reason) values (r.campaign_id, r.ad_id, v::text, v, false, 'duplicate');
    return jsonb_build_object('ok', true, 'counted', false);
  end if;
  cost := private.ad_charge(r.campaign_id, 'click', 0);
  if cost is null then
    insert into public.ad_clicks (campaign_id, creative_id, viewer_id, user_id, billable, invalid_reason) values (r.campaign_id, r.ad_id, v::text, v, false, 'budget');
    return jsonb_build_object('ok', true, 'counted', false);
  end if;
  insert into public.ad_clicks (campaign_id, creative_id, viewer_id, user_id, billable, cost_mc) values (r.campaign_id, r.ad_id, v::text, v, true, cost);
  perform private.ad_roll(r.campaign_id, r.ad_id, r.business_id, 0, 0, 1, cost);
  return jsonb_build_object('ok', true, 'counted', true);
end $$;

-- Viewer controls: hide, "why am I seeing this", report.
create or replace function public.ad_hide(_ad uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); c uuid;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select cr.campaign_id into c from public.ad_creatives cr where cr.id = _ad and cr.review_status = 'approved';
  if c is null then raise exception 'ad not found' using errcode = 'P0002'; end if;
  if (select count(*) from public.ad_hidden h where h.user_id = v) >= 2000 then return jsonb_build_object('ok', true); end if;
  insert into public.ad_hidden (user_id, campaign_id) values (v, c) on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ad_why(_ad uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); r record; p record; reasons text[] := '{}'; nm text;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select b.name as advertiser, c.id as campaign_id, t.species, t.communities, t.hashtags, t.locations into r
    from public.ad_creatives cr join public.ad_campaigns c on c.id = cr.campaign_id join public.businesses b on b.id = c.business_id
    left join public.ad_targeting t on t.campaign_id = c.id
   where cr.id = _ad and cr.review_status = 'approved';
  if r.campaign_id is null then raise exception 'ad not found' using errcode = 'P0002'; end if;
  select pr.species::text as sp, lower(coalesce(pr.location, '')) as loc into p from public.profiles pr where pr.id = v;
  -- Only reasons that are true for this viewer are shown; the rest of the audience definition stays private.
  if cardinality(coalesce(r.species, '{}')) > 0 and p.sp = any (r.species) then reasons := reasons || format('Your lineage is %s', initcap(p.sp)); end if;
  if cardinality(coalesce(r.communities, '{}')) > 0 then
    select c.name into nm from public.community_members m join public.communities c on c.id = m.community_id
     where m.user_id = v and m.community_id = any (r.communities) order by c.name limit 1;
    if nm is not null then reasons := reasons || format('You are a member of %s', nm); end if;
  end if;
  if cardinality(coalesce(r.hashtags, '{}')) > 0 then
    select h.tag into nm from public.transmissions x join public.transmission_hashtags h on h.transmission_id = x.id
     where x.author_id = v and x.created_at > now() - interval '90 days' and h.tag = any (r.hashtags) limit 1;
    if nm is not null then reasons := reasons || format('You recently posted with #%s', nm); end if;
  end if;
  if cardinality(coalesce(r.locations, '{}')) > 0 and exists (select 1 from unnest(r.locations) l where strpos(p.loc, l) > 0) then
    reasons := reasons || 'The location on your profile matches'::text;
  end if;
  if cardinality(reasons) = 0 then reasons := array['This advertiser is reaching beings across Alienbook']; end if;
  return jsonb_build_object('advertiser', r.advertiser, 'reasons', to_jsonb(reasons));
end $$;

create or replace function public.ad_report(_ad uuid, _reason text, _details text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); c uuid;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if not private.is_active_user(v) then raise exception 'permission denied: your account is restricted' using errcode = '42501'; end if;
  select cr.campaign_id into c from public.ad_creatives cr where cr.id = _ad and cr.review_status = 'approved';
  if c is null then raise exception 'ad not found' using errcode = 'P0002'; end if;
  if _reason is null or _reason not in ('misleading', 'offensive', 'scam', 'adult', 'other') then raise exception 'choose a reason' using errcode = '22023'; end if;
  perform private.rate_limit('reports',
    (select count(*) from public.ad_reports r where r.reporter_id = v and r.created_at > now() - interval '1 day'),
    private.setting_int('limits.reports_per_day', 30));
  insert into public.ad_reports (creative_id, reporter_id, reason, details) values (_ad, v, _reason, private.business_clean(_details, 500))
  on conflict (creative_id, reporter_id) do nothing;
  insert into public.ad_hidden (user_id, campaign_id) values (v, c) on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- ───────────────────────── advertiser reads ─────────────────────────
-- What a campaign is doing right now, in one word (explains "why is my ad not running").
create or replace function private.ad_delivery(c public.ad_campaigns, a public.ad_accounts, _business_status text, _approved bigint, _pending bigint, _rejected bigint) returns text
language sql stable set search_path = '' as $$
  select case
    when _business_status <> 'active' then 'business_' || _business_status
    when c.status in ('draft', 'paused', 'ended') then c.status
    when _approved = 0 and _pending > 0 then 'in_review'
    when _approved = 0 and _rejected > 0 then 'rejected'
    when _approved = 0 then 'no_ads'
    when c.end_date is not null and c.end_date <= now() then 'completed'
    when c.lifetime_budget_cents > 0 and c.spent_mc + u.cost > c.lifetime_budget_cents * 1000 then 'completed'
    when c.start_date is not null and c.start_date > now() then 'scheduled'
    when a.balance_cents * 1000 - a.unbilled_mc < u.cost then 'no_funds'
    when a.spend_cap_cents is not null and a.spent_mc + u.cost > a.spend_cap_cents * 1000 then 'spend_cap'
    when c.daily_budget_cents > 0 and (case when c.spent_day = (now() at time zone 'utc')::date then c.spent_today_mc else 0 end) + u.cost > c.daily_budget_cents * 1000 then 'daily_budget'
    when not private.setting_bool('features.ads', false) then 'not_serving'
    else 'delivering' end
  from (select private.ad_unit_cost_mc(c.objective, c.bid_cpm_cents, c.bid_cpc_cents) as cost) u;
$$;

create or replace function private.ad_campaign_json(c public.ad_campaigns, a public.ad_accounts, _business_status text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'objective', c.objective, 'status', c.status,
      'delivery', private.ad_delivery(c, a, _business_status, s.approved, s.pending, s.rejected),
      'daily_budget_cents', c.daily_budget_cents, 'lifetime_budget_cents', c.lifetime_budget_cents,
      'bid_cents', case when c.objective = 'traffic' then c.bid_cpc_cents else c.bid_cpm_cents end,
      'billing_event', case when c.objective = 'traffic' then 'click' else 'impression' end,
      'start_date', c.start_date, 'end_date', c.end_date, 'created_at', c.created_at, 'updated_at', c.updated_at,
      'impressions', c.impressions, 'reach', c.reach, 'clicks', c.clicks, 'spend_cents', round(c.spent_mc / 1000.0, 3),
      'spend_today_cents', round((case when c.spent_day = (now() at time zone 'utc')::date then c.spent_today_mc else 0 end) / 1000.0, 3),
      'ads', jsonb_build_object('total', s.total, 'approved', s.approved, 'pending', s.pending, 'rejected', s.rejected, 'draft', s.draft))
    from (select count(*) as total, count(*) filter (where cr.review_status = 'approved') as approved,
                 count(*) filter (where cr.review_status = 'pending') as pending, count(*) filter (where cr.review_status = 'rejected') as rejected,
                 count(*) filter (where cr.review_status = 'draft') as draft
            from public.ad_creatives cr where cr.campaign_id = c.id and cr.status = 'active') s;
$$;
revoke execute on function private.ad_campaign_json(public.ad_campaigns, public.ad_accounts, text) from public, anon, authenticated;

-- Shell context for /business/<id>: who am I here, what may I do, is anything blocking delivery.
create or replace function public.business_get(_business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r text; b public.businesses; a public.ad_accounts; bill boolean;
begin
  r := private.business_require(_business, 'view', false);
  select * into b from public.businesses where id = _business;
  select * into a from public.ad_accounts where business_id = _business;
  bill := private.business_role_can(r, 'billing_view');
  return jsonb_build_object(
    'business', jsonb_build_object('id', b.id, 'name', b.name, 'status', b.status, 'status_reason', b.status_reason, 'created_at', b.created_at)
      || case when bill then jsonb_build_object('legal_name', b.legal_name, 'billing_email', b.billing_email, 'billing_address', b.billing_address,
                                                'country', b.country, 'tax_id', b.tax_id) else '{}'::jsonb end,
    'role', r, 'caps', private.business_caps(r), 'ads_live', private.setting_bool('features.ads', false), 'currency', a.currency,
    'has_funds', a.balance_cents * 1000 - a.unbilled_mc > 0,
    'account', case when bill then jsonb_build_object('balance_cents', a.balance_cents, 'available_cents', round((a.balance_cents * 1000 - a.unbilled_mc) / 1000.0, 3),
                 'spend_cap_cents', a.spend_cap_cents, 'spent_cents', round(a.spent_mc / 1000.0, 3)) end,
    'counts', (select jsonb_build_object('campaigns', count(*), 'on', count(*) filter (where c.status = 'active'), 'paused', count(*) filter (where c.status = 'paused'),
                 'draft', count(*) filter (where c.status = 'draft')) from public.ad_campaigns c where c.business_id = _business),
    'ads', (select jsonb_build_object('pending', count(*) filter (where cr.review_status = 'pending'), 'rejected', count(*) filter (where cr.review_status = 'rejected'))
              from public.ad_creatives cr where cr.business_id = _business and cr.status = 'active'),
    'limits', jsonb_build_object('min_cpm_cents', private.setting_int('ads.min_cpm_cents', 100), 'min_cpc_cents', private.setting_int('ads.min_cpc_cents', 5),
                 'frequency_cap', private.setting_int('ads.frequency_cap_per_day', 3)));
end $$;

create or replace function public.business_campaigns(_business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.ad_accounts; st text;
begin
  perform private.business_require(_business, 'view', false);
  select * into a from public.ad_accounts where business_id = _business;
  select status into st from public.businesses where id = _business;
  return coalesce((select jsonb_agg(private.ad_campaign_json(c, a, st) order by c.created_at desc)
                     from public.ad_campaigns c where c.business_id = _business), '[]'::jsonb);
end $$;

create or replace function public.ad_campaign_get(_campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.ad_campaigns; a public.ad_accounts; st text; r text;
begin
  select * into c from public.ad_campaigns x where x.id = _campaign;
  if c.id is null or not public.is_business_member(c.business_id) then raise exception 'campaign not found' using errcode = 'P0002'; end if;
  r := private.business_require(c.business_id, 'view', false);
  select * into a from public.ad_accounts where id = c.account_id;
  select status into st from public.businesses where id = c.business_id;
  return jsonb_build_object(
    'business_id', c.business_id,
    'campaign', private.ad_campaign_json(c, a, st),
    'targeting', (select jsonb_build_object('species', t.species, 'hashtags', t.hashtags, 'locations', t.locations,
                    'communities', coalesce((select jsonb_agg(jsonb_build_object('id', co.id, 'name', co.name, 'slug', co.slug) order by co.name)
                                               from public.communities co where co.id = any (t.communities)), '[]'::jsonb))
                    from public.ad_targeting t where t.campaign_id = c.id),
    'ads', coalesce((select jsonb_agg(jsonb_build_object('id', cr.id, 'headline', cr.headline, 'body', cr.body, 'media_url', cr.media_url, 'cta_label', cr.cta_label,
                       'destination_url', cr.destination_url, 'in_app_target', cr.in_app_target, 'review_status', cr.review_status,
                       'rejection_reason', cr.rejection_reason, 'reviewed_at', cr.reviewed_at, 'submitted_at', cr.submitted_at, 'status', cr.status,
                       'created_at', cr.created_at, 'impressions', coalesce(d.impressions, 0), 'clicks', coalesce(d.clicks, 0),
                       'spend_cents', round(coalesce(d.spend_mc, 0) / 1000.0, 3)) order by (cr.status = 'active') desc, cr.created_at)
                 from public.ad_creatives cr
                 left join lateral (select sum(x.impressions) impressions, sum(x.clicks) clicks, sum(x.spend_mc) spend_mc
                                      from public.ad_daily_stats x where x.creative_id = cr.id) d on true
                where cr.campaign_id = c.id and (cr.status = 'active' or d.impressions > 0)), '[]'::jsonb));
end $$;

-- Results by day from the rollup (zero-filled), for the whole business or one campaign.
create or replace function public.business_insights(_business uuid, _campaign uuid default null, _days integer default 14) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare n integer := least(greatest(coalesce(_days, 14), 1), 90); today date := (now() at time zone 'utc')::date;
begin
  perform private.business_require(_business, 'view', false);
  if _campaign is not null and not exists (select 1 from public.ad_campaigns c where c.id = _campaign and c.business_id = _business) then
    raise exception 'campaign not found' using errcode = 'P0002';
  end if;
  return jsonb_build_object('days', n, 'series', (
    select jsonb_agg(jsonb_build_object('day', g.day::date, 'impressions', coalesce(s.impressions, 0), 'reach', coalesce(s.reach, 0),
             'clicks', coalesce(s.clicks, 0), 'spend_cents', round(coalesce(s.spend_mc, 0) / 1000.0, 3)) order by g.day)
      from generate_series(today - (n - 1), today, interval '1 day') g(day)
      left join (select d.day, sum(d.impressions) impressions, sum(d.reach) reach, sum(d.clicks) clicks, sum(d.spend_mc) spend_mc
                   from public.ad_daily_stats d
                  where d.business_id = _business and d.day >= today - (n - 1) and (_campaign is null or d.campaign_id = _campaign)
                  group by d.day) s on s.day = g.day::date));
end $$;

-- ───────────────────────── billing ─────────────────────────
-- Statement of one calendar month, computed from the ledger. Used for the open month and to issue invoices.
create or replace function private.ad_statement(_business uuid, _period date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with p as (select date_trunc('month', _period)::date as s, (date_trunc('month', _period) + interval '1 month')::date as e),
  rows as (select l.* from public.ad_ledger l, p where l.business_id = _business and l.created_at >= p.s::timestamp at time zone 'utc' and l.created_at < p.e::timestamp at time zone 'utc'),
  opening as (select coalesce((select l.balance_after_cents from public.ad_ledger l, p where l.business_id = _business
                                 and l.created_at < p.s::timestamp at time zone 'utc' order by l.id desc limit 1), 0) as cents),
  lines as (
    select c.id as campaign_id, 'Ad delivery · ' || c.name as description, -sum(r.amount_cents) as amount_cents, 0 as ord,
           coalesce((select sum(d.impressions) from public.ad_daily_stats d, p where d.campaign_id = c.id and d.day >= p.s and d.day < p.e), 0) as impressions,
           coalesce((select sum(d.clicks) from public.ad_daily_stats d, p where d.campaign_id = c.id and d.day >= p.s and d.day < p.e), 0) as clicks
      from rows r join public.ad_campaigns c on c.id = r.campaign_id where r.kind = 'charge' group by c.id, c.name
    union all
    select null, 'Refund · ' || r.description, -r.amount_cents, 1, 0, 0 from rows r where r.kind = 'refund'
  )
  select jsonb_build_object('period_start', p.s, 'period_end', (p.e - 1),
    'opening_balance_cents', (select cents from opening),
    'credits_cents', coalesce((select sum(amount_cents) from rows where kind = 'credit'), 0),
    'charges_cents', coalesce((select -sum(amount_cents) from rows where kind = 'charge'), 0),
    'refunds_cents', coalesce((select sum(amount_cents) from rows where kind = 'refund'), 0),
    'adjustments_cents', coalesce((select sum(amount_cents) from rows where kind = 'adjustment'), 0),
    'closing_balance_cents', (select cents from opening) + coalesce((select sum(amount_cents) from rows), 0),
    'entries', (select count(*) from rows),
    'lines', coalesce((select jsonb_agg(jsonb_build_object('campaign_id', l.campaign_id, 'description', l.description, 'impressions', l.impressions,
                         'clicks', l.clicks, 'amount_cents', l.amount_cents) order by l.ord, l.description) from lines l), '[]'::jsonb))
    from p;
$$;
revoke execute on function private.ad_statement(uuid, date) from public, anon, authenticated;

-- Issue a numbered invoice for every closed month with ledger activity that does not have one yet.
create or replace function private.ad_issue_invoices(_business uuid, _before date default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare lim date := date_trunc('month', coalesce(_before, (now() at time zone 'utc')::date))::date; m date; s jsonb; inv uuid; n integer := 0; b public.businesses;
begin
  select * into b from public.businesses where id = _business for update;          -- one issuer at a time
  for m in select distinct date_trunc('month', l.created_at at time zone 'utc')::date from public.ad_ledger l
            where l.business_id = _business and l.created_at < lim::timestamp at time zone 'utc'
              and not exists (select 1 from public.ad_invoices i where i.business_id = _business
                                and i.period_start = date_trunc('month', l.created_at at time zone 'utc')::date)
            order by 1 loop
    s := private.ad_statement(_business, m);
    insert into public.ad_invoices (business_id, number, period_start, period_end, opening_balance_cents, credits_cents, charges_cents,
                                    refunds_cents, adjustments_cents, closing_balance_cents, bill_to)
    values (_business, 'AB-' || to_char(m, 'YYYYMM') || '-' || lpad(nextval('public.ad_invoice_number_seq')::text, 6, '0'), m, (s ->> 'period_end')::date,
            (s ->> 'opening_balance_cents')::bigint, (s ->> 'credits_cents')::bigint, (s ->> 'charges_cents')::bigint, (s ->> 'refunds_cents')::bigint,
            (s ->> 'adjustments_cents')::bigint, (s ->> 'closing_balance_cents')::bigint,
            jsonb_strip_nulls(jsonb_build_object('name', b.name, 'legal_name', b.legal_name, 'billing_email', b.billing_email,
                                                 'billing_address', b.billing_address, 'country', b.country, 'tax_id', b.tax_id)))
    returning id into inv;
    insert into public.ad_invoice_lines (invoice_id, business_id, campaign_id, description, impressions, clicks, amount_cents)
    select inv, _business, (l ->> 'campaign_id')::uuid, l ->> 'description', (l ->> 'impressions')::bigint, (l ->> 'clicks')::bigint, (l ->> 'amount_cents')::bigint
      from jsonb_array_elements(s -> 'lines') l;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function private.ad_issue_invoices(uuid, date) from public, anon, authenticated;

-- Billing overview. Opening it posts accrued delivery to the ledger and issues invoices for closed months.
create or replace function public.business_billing(_business uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; a public.ad_accounts; today date := (now() at time zone 'utc')::date;
begin
  r := private.business_require(_business, 'billing_view', false);
  select * into a from public.ad_accounts where business_id = _business;
  perform private.ad_settle(a.id);
  perform private.ad_issue_invoices(_business);
  select * into a from public.ad_accounts where id = a.id;
  return jsonb_build_object('currency', a.currency, 'balance_cents', a.balance_cents, 'pending_cents', round(a.unbilled_mc / 1000.0, 3),
    'available_cents', round((a.balance_cents * 1000 - a.unbilled_mc) / 1000.0, 3), 'spend_cap_cents', a.spend_cap_cents,
    'spent_cents', round(a.spent_mc / 1000.0, 3),
    'month_spend_cents', round(coalesce((select sum(d.spend_mc) from public.ad_daily_stats d
                                           where d.business_id = _business and d.day >= date_trunc('month', today)::date), 0) / 1000.0, 3),
    'payment_provider_connected', false, 'can_manage', private.business_role_can(r, 'billing_manage'),
    'open_period', date_trunc('month', today)::date,
    'invoices', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'period_start', i.period_start, 'period_end', i.period_end,
                            'charges_cents', i.charges_cents, 'refunds_cents', i.refunds_cents, 'issued_at', i.issued_at) order by i.period_start desc)
                            from (select * from public.ad_invoices x where x.business_id = _business order by x.period_start desc limit 36) i), '[]'::jsonb));
end $$;

-- One statement: an issued invoice (frozen) or the open month (live, not numbered yet).
create or replace function public.business_invoice(_business uuid, _period date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i public.ad_invoices; m date := date_trunc('month', _period)::date; b public.businesses; s jsonb;
begin
  perform private.business_require(_business, 'billing_view', false);
  if _period is null then raise exception 'choose a month' using errcode = '22023'; end if;
  select * into i from public.ad_invoices x where x.business_id = _business and x.period_start = m;
  if i.id is not null then
    return jsonb_build_object('status', 'issued', 'number', i.number, 'issued_at', i.issued_at, 'currency', i.currency, 'period_start', i.period_start,
      'period_end', i.period_end, 'opening_balance_cents', i.opening_balance_cents, 'credits_cents', i.credits_cents, 'charges_cents', i.charges_cents,
      'refunds_cents', i.refunds_cents, 'adjustments_cents', i.adjustments_cents, 'closing_balance_cents', i.closing_balance_cents, 'bill_to', i.bill_to,
      'lines', coalesce((select jsonb_agg(jsonb_build_object('campaign_id', l.campaign_id, 'description', l.description, 'impressions', l.impressions,
                           'clicks', l.clicks, 'amount_cents', l.amount_cents) order by l.id) from public.ad_invoice_lines l where l.invoice_id = i.id), '[]'::jsonb));
  end if;
  if m <> date_trunc('month', (now() at time zone 'utc')::date)::date then raise exception 'no invoice for that month' using errcode = 'P0002'; end if;
  select * into b from public.businesses where id = _business;
  s := private.ad_statement(_business, m);
  return s || jsonb_build_object('status', 'open', 'number', null, 'issued_at', null, 'currency', 'usd',
    'bill_to', jsonb_strip_nulls(jsonb_build_object('name', b.name, 'legal_name', b.legal_name, 'billing_email', b.billing_email,
                                                    'billing_address', b.billing_address, 'country', b.country, 'tax_id', b.tax_id)));
end $$;

create or replace function public.business_set_spend_cap(_business uuid, _cents bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.business_require(_business, 'billing_manage');
  if _cents is not null and _cents not between 100 and 100000000 then raise exception 'the spend cap must be between $1 and $1,000,000' using errcode = '22023'; end if;
  update public.ad_accounts set spend_cap_cents = _cents where business_id = _business;
  return jsonb_build_object('ok', true, 'spend_cap_cents', _cents);
end $$;

-- ───────────────────────── staff console (own admin_* RPCs) ─────────────────────────
create or replace function private.ad_notify_team(_business uuid, _cap text, _text text, _payload jsonb, _dedupe text) returns void
language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  for m in select bm.user_id from public.business_members bm where bm.business_id = _business and private.business_role_can(bm.role, _cap) loop
    perform private.notify(m.user_id, null, 'business', 'business', _business,
      coalesce(_payload, '{}'::jsonb) || jsonb_build_object('business_id', _business, 'text', _text), _dedupe);
  end loop;
end $$;
revoke execute on function private.ad_notify_team(uuid, text, text, jsonb, text) from public, anon, authenticated;

create or replace function private.ad_business_admin_json(b public.businesses) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'name', b.name, 'status', b.status, 'status_reason', b.status_reason, 'is_test', b.is_test,
      'created_at', b.created_at, 'legal_name', b.legal_name, 'country', b.country,
      'owners', coalesce((select jsonb_agg(private.admin_profile_mini(m.user_id) order by m.created_at) from public.business_members m
                           where m.business_id = b.id and m.role = 'owner'), '[]'::jsonb),
      'members', (select count(*) from public.business_members m where m.business_id = b.id),
      'balance_cents', a.balance_cents, 'available_cents', round((a.balance_cents * 1000 - a.unbilled_mc) / 1000.0, 3),
      'spent_cents', round(a.spent_mc / 1000.0, 3), 'spend_cap_cents', a.spend_cap_cents,
      'campaigns', (select count(*) from public.ad_campaigns c where c.business_id = b.id),
      'campaigns_on', (select count(*) from public.ad_campaigns c where c.business_id = b.id and c.status = 'active'),
      'ads_pending', (select count(*) from public.ad_creatives cr where cr.business_id = b.id and cr.review_status = 'pending' and cr.status = 'active'))
    from (select 1) one left join public.ad_accounts a on a.business_id = b.id;
$$;
revoke execute on function private.ad_business_admin_json(public.businesses) from public, anon, authenticated;

create or replace function public.admin_ads_stats(_include_test boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone 'utc')::date; t boolean := coalesce(_include_test, false);
begin
  perform private.admin_require(array['super_admin', 'admin', 'analyst']);
  return jsonb_build_object(
    'spend_today_cents', (select coalesce(round(sum(d.spend_mc) / 1000.0), 0)::bigint from public.ad_daily_stats d join public.businesses b on b.id = d.business_id
                           where d.day = today and (t or not b.is_test)),
    'spend_7d_cents', (select coalesce(round(sum(d.spend_mc) / 1000.0), 0)::bigint from public.ad_daily_stats d join public.businesses b on b.id = d.business_id
                        where d.day > today - 7 and (t or not b.is_test)),
    'pending_review', (select count(*) from public.ad_creatives cr join public.ad_campaigns c on c.id = cr.campaign_id
                        where cr.review_status = 'pending' and cr.status = 'active' and c.status in ('active', 'paused')),
    'active_campaigns', (select count(*) from public.ad_campaigns c join public.businesses b on b.id = c.business_id
                          where c.status = 'active' and b.status = 'active' and (t or not b.is_test)
                            and exists (select 1 from public.ad_creatives cr where cr.campaign_id = c.id and cr.review_status = 'approved' and cr.status = 'active')),
    'active_businesses', (select count(*) from public.businesses b where b.status = 'active' and (t or not b.is_test)),
    'currency', 'usd', 'ads_live', private.setting_bool('features.ads', false));
end $$;
comment on function public.admin_ads_stats(boolean) is 'admin-console: ads headline numbers for the overview (super_admin, admin, analyst)';

create or replace function public.admin_ads_review_queue(_status text default 'pending', _limit integer default 30, _offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare st text; lim integer := least(greatest(coalesce(_limit, 30), 1), 100); off integer := greatest(coalesce(_offset, 0), 0);
begin
  perform private.admin_require(array['super_admin', 'admin', 'moderator']);
  st := coalesce(_status, 'pending');
  if st not in ('pending', 'approved', 'rejected') then raise exception 'unknown status' using errcode = '22023'; end if;
  return jsonb_build_object(
    'counts', (select jsonb_build_object('pending', count(*) filter (where cr.review_status = 'pending'), 'approved', count(*) filter (where cr.review_status = 'approved'),
                 'rejected', count(*) filter (where cr.review_status = 'rejected'))
                 from public.ad_creatives cr join public.ad_campaigns c on c.id = cr.campaign_id where cr.status = 'active' and c.status in ('active', 'paused')),
    'items', coalesce((select jsonb_agg(x.j order by x.ord) from (
        select row_number() over (order by case when st = 'pending' then cr.submitted_at end asc nulls last, cr.reviewed_at desc nulls last, cr.id) as ord,
               jsonb_build_object('id', cr.id, 'headline', cr.headline, 'body', cr.body, 'media_url', cr.media_url, 'cta_label', cr.cta_label,
                 'destination_url', cr.destination_url, 'in_app_target', cr.in_app_target, 'review_status', cr.review_status, 'rejection_reason', cr.rejection_reason,
                 'submitted_at', cr.submitted_at, 'reviewed_at', cr.reviewed_at, 'reviewer', private.admin_profile_mini(cr.reviewed_by),
                 'submitter', private.admin_profile_mini(cr.owner_id),
                 'business', jsonb_build_object('id', b.id, 'name', b.name, 'status', b.status, 'is_test', b.is_test),
                 'campaign', jsonb_build_object('id', c.id, 'name', c.name, 'objective', c.objective, 'status', c.status, 'daily_budget_cents', c.daily_budget_cents,
                    'start_date', c.start_date, 'end_date', c.end_date),
                 'targeting', (select jsonb_build_object('species', t.species, 'hashtags', t.hashtags, 'locations', t.locations,
                                  'communities', coalesce((select jsonb_agg(co.name order by co.name) from public.communities co where co.id = any (t.communities)), '[]'::jsonb))
                                 from public.ad_targeting t where t.campaign_id = c.id),
                 'open_reports', (select count(*) from public.ad_reports r where r.creative_id = cr.id and r.status = 'open')) as j
          from public.ad_creatives cr join public.ad_campaigns c on c.id = cr.campaign_id join public.businesses b on b.id = c.business_id
         where cr.review_status = st and cr.status = 'active' and c.status in ('active', 'paused')
         order by case when st = 'pending' then cr.submitted_at end asc nulls last, cr.reviewed_at desc nulls last, cr.id
         limit lim offset off) x), '[]'::jsonb));
end $$;
comment on function public.admin_ads_review_queue(text, integer, integer) is 'admin-console: ads waiting for review (super_admin, admin, moderator)';

-- Approve or reject one ad. Rejecting an approved ad takes it down. Audited; the advertiser's team is notified.
create or replace function public.admin_ads_review_decide(_ad uuid, _decision text, _reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid; cr public.ad_creatives; rs text; cn text;
begin
  v := private.admin_require(array['super_admin', 'admin', 'moderator']);
  if _decision is null or _decision not in ('approved', 'rejected') then raise exception 'decision must be approved or rejected' using errcode = '22023'; end if;
  rs := private.admin_reason(_reason, _decision = 'rejected');
  select * into cr from public.ad_creatives x where x.id = _ad for update;
  if cr.id is null then raise exception 'ad not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.business_members m where m.business_id = cr.business_id and m.user_id = v) then
    raise exception 'permission denied: you cannot review ads of a business you belong to' using errcode = '42501';
  end if;
  if not ((_decision = 'approved' and cr.review_status = 'pending') or (_decision = 'rejected' and cr.review_status in ('pending', 'approved'))) then
    raise exception 'this ad is % and cannot be %', cr.review_status, _decision using errcode = '22023';
  end if;
  update public.ad_creatives set review_status = _decision, rejection_reason = case when _decision = 'rejected' then rs end, reviewed_by = v, reviewed_at = now()
   where id = cr.id;
  select c.name into cn from public.ad_campaigns c where c.id = cr.campaign_id;
  perform private.admin_audit('ad_review_' || _decision, 'ad', cr.id::text,
    jsonb_build_object('reason', rs, 'business_id', cr.business_id, 'campaign_id', cr.campaign_id, 'previous', cr.review_status, 'headline', cr.headline));
  perform private.ad_notify_team(cr.business_id, 'manage_ads',
    case when _decision = 'approved' then format('Your ad “%s” in %s was approved.', cr.headline, cn)
         else format('Your ad “%s” in %s was not approved: %s', cr.headline, cn, rs) end,
    jsonb_build_object('event', 'ad_review', 'decision', _decision, 'ad_id', cr.id, 'campaign_id', cr.campaign_id,
                       'href', '/business/' || cr.business_id::text || '/campaigns/' || cr.campaign_id::text), 'ad-review:' || cr.id::text || ':' || _decision);
  return jsonb_build_object('ok', true, 'review_status', _decision);
end $$;
comment on function public.admin_ads_review_decide(uuid, text, text) is 'admin-console: approve or reject an ad, audited (super_admin, admin, moderator)';

create or replace function public.admin_ads_businesses(_q text default null, _status text default null, _include_test boolean default true, _limit integer default 30, _offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare q text; lim integer := least(greatest(coalesce(_limit, 30), 1), 100); off integer := greatest(coalesce(_offset, 0), 0);
begin
  perform private.admin_require(array['super_admin', 'admin', 'moderator', 'support', 'analyst']);
  q := nullif(btrim(coalesce(_q, '')), '');
  return jsonb_build_object(
    'total', (select count(*) from public.businesses b where (q is null or b.name ilike '%' || replace(replace(q, '%', '\%'), '_', '\_') || '%')
               and (_status is null or b.status = _status) and (coalesce(_include_test, true) or not b.is_test)),
    'items', coalesce((select jsonb_agg(private.ad_business_admin_json(b) order by b.created_at desc, b.id desc) from (
        select * from public.businesses b where (q is null or b.name ilike '%' || replace(replace(q, '%', '\%'), '_', '\_') || '%')
           and (_status is null or b.status = _status) and (coalesce(_include_test, true) or not b.is_test)
         order by b.created_at desc, b.id desc limit lim offset off) b), '[]'::jsonb));
end $$;
comment on function public.admin_ads_businesses(text, text, boolean, integer, integer) is 'admin-console: advertisers list (super_admin, admin, moderator, support, analyst)';

create or replace function public.admin_ads_business(_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b public.businesses; a public.ad_accounts; money boolean;
begin
  perform private.admin_require(array['super_admin', 'admin', 'moderator', 'support', 'analyst']);
  select * into b from public.businesses where id = _id;
  if b.id is null then raise exception 'business not found' using errcode = 'P0002'; end if;
  select * into a from public.ad_accounts where business_id = b.id;
  money := private.is_staff(array['super_admin', 'admin', 'analyst']);
  return jsonb_build_object(
    'business', private.ad_business_admin_json(b) || jsonb_build_object('billing_email', case when private.is_staff(array['super_admin', 'admin']) then b.billing_email end,
                   'billing_address', case when private.is_staff(array['super_admin', 'admin']) then b.billing_address end, 'tax_id', case when private.is_staff(array['super_admin', 'admin']) then b.tax_id end),
    'team', coalesce((select jsonb_agg(jsonb_build_object('user', private.admin_profile_mini(m.user_id), 'role', m.role, 'created_at', m.created_at) order by m.created_at)
                        from public.business_members m where m.business_id = b.id), '[]'::jsonb),
    'campaigns', coalesce((select jsonb_agg(private.ad_campaign_json(c, a, b.status) order by c.created_at desc)
                             from (select * from public.ad_campaigns x where x.business_id = b.id order by x.created_at desc limit 100) c), '[]'::jsonb),
    'ledger', case when money then coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'amount_cents', l.amount_cents, 'balance_after_cents', l.balance_after_cents,
                        'description', l.description, 'created_at', l.created_at, 'by', private.admin_profile_mini(l.created_by)) order by l.id desc)
                        from (select * from public.ad_ledger x where x.business_id = b.id order by x.id desc limit 50) l), '[]'::jsonb) end,
    'can', jsonb_build_object('credit', private.is_staff(array['super_admin', 'admin']), 'suspend', private.is_staff(array['super_admin', 'admin'])));
end $$;
comment on function public.admin_ads_business(uuid) is 'admin-console: advertiser detail (all staff roles; ledger only for super_admin, admin, analyst)';

create or replace function public.admin_ads_set_business_status(_id uuid, _status text, _reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid; b public.businesses; rs text;
begin
  v := private.admin_require(array['super_admin', 'admin']);
  if _status is null or _status not in ('active', 'suspended', 'closed') then raise exception 'unknown status' using errcode = '22023'; end if;
  rs := private.admin_reason(_reason, _status <> 'active');
  select * into b from public.businesses where id = _id for update;
  if b.id is null then raise exception 'business not found' using errcode = 'P0002'; end if;
  if b.status = _status then return jsonb_build_object('ok', true, 'changed', false); end if;
  if exists (select 1 from public.business_members m where m.business_id = b.id and m.user_id = v) then
    raise exception 'permission denied: you cannot change the status of a business you belong to' using errcode = '42501';
  end if;
  update public.businesses set status = _status, status_reason = case when _status = 'active' then null else rs end, updated_at = now() where id = b.id;
  perform private.admin_audit('business_' || _status, 'business', b.id::text, jsonb_build_object('reason', rs, 'previous', b.status, 'name', b.name));
  perform private.ad_notify_team(b.id, 'owner',
    case _status when 'active' then format('%s can advertise again.', b.name) when 'suspended' then format('%s was suspended from advertising: %s', b.name, rs)
                 else format('%s was closed: %s', b.name, rs) end,
    jsonb_build_object('event', 'business_status', 'status', _status, 'href', '/business/' || b.id::text), 'business-status:' || b.id::text || ':' || _status);
  return jsonb_build_object('ok', true, 'changed', true, 'status', _status);
end $$;
comment on function public.admin_ads_set_business_status(uuid, text, text) is 'admin-console: suspend, close or restore an advertiser, audited (super_admin, admin)';

create or replace function public.admin_ads_campaigns(_filter text default 'all', _limit integer default 50, _offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare f text; lim integer := least(greatest(coalesce(_limit, 50), 1), 100); off integer := greatest(coalesce(_offset, 0), 0);
begin
  perform private.admin_require(array['super_admin', 'admin', 'moderator', 'analyst']);
  f := coalesce(_filter, 'all');
  if f not in ('all', 'active', 'paused', 'draft', 'ended') then raise exception 'unknown filter' using errcode = '22023'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.ad_campaigns c where f = 'all' or c.status = f),
    'items', coalesce((select jsonb_agg(private.ad_campaign_json(c, a, b.status) || jsonb_build_object('business', jsonb_build_object('id', b.id, 'name', b.name, 'is_test', b.is_test))
                         order by c.created_at desc, c.id)
                         from (select * from public.ad_campaigns x where f = 'all' or x.status = f order by x.created_at desc, x.id limit lim offset off) c
                         join public.ad_accounts a on a.id = c.account_id join public.businesses b on b.id = c.business_id), '[]'::jsonb));
end $$;
comment on function public.admin_ads_campaigns(text, integer, integer) is 'admin-console: all campaigns with delivery state (super_admin, admin, moderator, analyst)';

-- Promotional credit, refund or correction. The only way money enters an account while no payment provider is connected.
create or replace function public.admin_ads_adjust_balance(_business uuid, _kind text, _amount_cents bigint, _reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid; a public.ad_accounts; rs text; bal bigint; bn text;
begin
  v := private.admin_require(array['super_admin', 'admin']);
  rs := private.admin_reason(_reason, true);
  if _kind is null or _kind not in ('credit', 'refund', 'adjustment') then raise exception 'kind must be credit, refund or adjustment' using errcode = '22023'; end if;
  if _amount_cents is null or _amount_cents = 0 or abs(_amount_cents) > 10000000 then raise exception 'the amount must be between $0.01 and $100,000' using errcode = '22023'; end if;
  if _kind in ('credit', 'refund') and _amount_cents < 0 then raise exception 'credits and refunds are positive; use an adjustment to take money back' using errcode = '22023'; end if;
  select * into a from public.ad_accounts where business_id = _business;
  if a.id is null then raise exception 'business not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.business_members m where m.business_id = _business and m.user_id = v) then
    raise exception 'permission denied: you cannot change the balance of a business you belong to' using errcode = '42501';
  end if;
  perform private.ad_settle(a.id);
  bal := private.ad_ledger_post(a.id, _kind, _amount_cents, null,
    case _kind when 'credit' then 'Promotional credit · ' when 'refund' then 'Refund · ' else 'Adjustment · ' end || rs, v);
  select name into bn from public.businesses where id = _business;
  perform private.admin_audit('ad_balance_' || _kind, 'business', _business::text,
    jsonb_build_object('amount_cents', _amount_cents, 'balance_after_cents', bal, 'reason', rs, 'name', bn));
  perform private.ad_notify_team(_business, 'billing_view',
    format('%s: %s of $%s (%s).', bn, initcap(_kind), to_char(abs(_amount_cents) / 100.0, 'FM999999990.00'), rs),
    jsonb_build_object('event', 'balance', 'kind', _kind, 'amount_cents', _amount_cents, 'href', '/business/' || _business::text || '/billing'), null);
  return jsonb_build_object('ok', true, 'balance_cents', bal);
end $$;
comment on function public.admin_ads_adjust_balance(uuid, text, bigint, text) is 'admin-console: grant credit, refund or adjust an ad balance, audited (super_admin, admin)';

create or replace function public.admin_ads_revenue(_from date default null, _to date default null, _include_test boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone 'utc')::date; t0 date; t1 date; t boolean := coalesce(_include_test, false);
begin
  perform private.admin_require(array['super_admin', 'admin', 'analyst']);
  t1 := least(coalesce(_to, today), today); t0 := greatest(coalesce(_from, t1 - 29), t1 - 365);
  if t0 > t1 then raise exception 'the range is empty' using errcode = '22023'; end if;
  return jsonb_build_object('from', t0, 'to', t1, 'currency', 'usd', 'payment_provider_connected', false,
    'series', (select jsonb_agg(jsonb_build_object('day', g.day::date, 'spend_cents', round(coalesce(s.spend_mc, 0) / 1000.0, 3),
                        'impressions', coalesce(s.impressions, 0), 'clicks', coalesce(s.clicks, 0)) order by g.day)
                 from generate_series(t0, t1, interval '1 day') g(day)
                 left join (select d.day, sum(d.spend_mc) spend_mc, sum(d.impressions) impressions, sum(d.clicks) clicks
                              from public.ad_daily_stats d join public.businesses b on b.id = d.business_id
                             where d.day between t0 and t1 and (t or not b.is_test) group by d.day) s on s.day = g.day::date),
    'by_business', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'is_test', x.is_test, 'status', x.status,
                        'spend_cents', round(x.spend_mc / 1000.0, 3), 'impressions', x.impressions, 'clicks', x.clicks) order by x.spend_mc desc, x.name)
                 from (select b.id, b.name, b.is_test, b.status, sum(d.spend_mc) spend_mc, sum(d.impressions) impressions, sum(d.clicks) clicks
                         from public.ad_daily_stats d join public.businesses b on b.id = d.business_id
                        where d.day between t0 and t1 and (t or not b.is_test) group by b.id order by sum(d.spend_mc) desc limit 25) x), '[]'::jsonb),
    'ledger', (select jsonb_build_object(
                  'credits_cents', coalesce(sum(l.amount_cents) filter (where l.kind = 'credit'), 0),
                  'charges_cents', coalesce(-sum(l.amount_cents) filter (where l.kind = 'charge'), 0),
                  'refunds_cents', coalesce(sum(l.amount_cents) filter (where l.kind = 'refund'), 0),
                  'adjustments_cents', coalesce(sum(l.amount_cents) filter (where l.kind = 'adjustment'), 0))
                 from public.ad_ledger l join public.businesses b on b.id = l.business_id
                where l.created_at >= t0::timestamp at time zone 'utc' and l.created_at < (t1 + 1)::timestamp at time zone 'utc' and (t or not b.is_test)),
    'refunds', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'business', jsonb_build_object('id', b.id, 'name', b.name), 'amount_cents', l.amount_cents,
                        'description', l.description, 'created_at', l.created_at) order by l.id desc)
                 from (select * from public.ad_ledger x where x.kind = 'refund' and x.created_at >= t0::timestamp at time zone 'utc'
                          and x.created_at < (t1 + 1)::timestamp at time zone 'utc' order by x.id desc limit 50) l
                 join public.businesses b on b.id = l.business_id where t or not b.is_test), '[]'::jsonb),
    'outstanding', (select jsonb_build_object('balance_cents', coalesce(sum(a.balance_cents), 0), 'unbilled_cents', coalesce(round(sum(a.unbilled_mc) / 1000.0, 3), 0),
                      'accounts_with_balance', count(*) filter (where a.balance_cents > 0))
                      from public.ad_accounts a join public.businesses b on b.id = a.business_id where t or not b.is_test));
end $$;
comment on function public.admin_ads_revenue(date, date, boolean) is 'admin-console: ad revenue by day and advertiser, balances, refunds (super_admin, admin, analyst)';

create or replace function public.admin_ads_reports(_status text default 'open', _limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.admin_require(array['super_admin', 'admin', 'moderator']);
  if coalesce(_status, 'open') not in ('open', 'dismissed', 'actioned') then raise exception 'unknown status' using errcode = '22023'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'details', r.details, 'status', r.status, 'created_at', r.created_at,
             'reporter', private.admin_profile_mini(r.reporter_id), 'resolution_note', r.resolution_note,
             'ad', jsonb_build_object('id', cr.id, 'headline', cr.headline, 'body', cr.body, 'media_url', cr.media_url, 'cta_label', cr.cta_label,
                     'destination_url', cr.destination_url, 'in_app_target', cr.in_app_target, 'review_status', cr.review_status),
             'business', jsonb_build_object('id', b.id, 'name', b.name)) order by r.created_at)
      from (select * from public.ad_reports x where x.status = coalesce(_status, 'open') order by x.created_at limit least(greatest(coalesce(_limit, 50), 1), 100)) r
      join public.ad_creatives cr on cr.id = r.creative_id join public.businesses b on b.id = cr.business_id), '[]'::jsonb);
end $$;
comment on function public.admin_ads_reports(text, integer) is 'admin-console: ads reported by viewers (super_admin, admin, moderator)';

create or replace function public.admin_ads_report_resolve(_id uuid, _action text, _note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid; r public.ad_reports; nt text;
begin
  v := private.admin_require(array['super_admin', 'admin', 'moderator']);
  if _action is null or _action not in ('dismiss', 'reject_ad') then raise exception 'action must be dismiss or reject_ad' using errcode = '22023'; end if;
  nt := private.admin_reason(_note, _action = 'reject_ad');
  select * into r from public.ad_reports x where x.id = _id and x.status = 'open' for update;
  if r.id is null then raise exception 'report not found' using errcode = 'P0002'; end if;
  if _action = 'reject_ad' then
    if exists (select 1 from public.ad_creatives cr where cr.id = r.creative_id and cr.review_status in ('pending', 'approved')) then
      perform public.admin_ads_review_decide(r.creative_id, 'rejected', nt);
    end if;
    update public.ad_reports set status = 'actioned', resolved_by = v, resolved_at = now(), resolution_note = nt where creative_id = r.creative_id and status = 'open';
  else
    update public.ad_reports set status = 'dismissed', resolved_by = v, resolved_at = now(), resolution_note = nt where id = r.id;
  end if;
  perform private.admin_audit('ad_report_' || _action, 'ad', r.creative_id::text, jsonb_build_object('report_id', r.id, 'note', nt, 'reason', r.reason));
  return jsonb_build_object('ok', true);
end $$;
comment on function public.admin_ads_report_resolve(uuid, text, text) is 'admin-console: dismiss an ad report or take the ad down, audited (super_admin, admin, moderator)';

-- ───────────────────────── legacy functions ─────────────────────────
-- Replaced by the RPCs above. They trusted client-supplied viewer ids (anonymous impression/click
-- fraud), accepted client-supplied conversion values, scanned raw rows, or reviewed without audit.
drop function if exists public.serve_ads(text, text, integer);
drop function if exists public.record_ad_impression(uuid, uuid, text);
drop function if exists public.record_ad_click(uuid, uuid, text);
drop function if exists public.record_ad_conversion(uuid, uuid, text, bigint);
drop function if exists public.admin_review_campaign(uuid, text, text);
drop function if exists public.ad_review_decide(uuid, text, text);
drop function if exists public.ad_campaign_stats(uuid);
drop function if exists public.ad_account_stats(uuid);
drop function if exists public.ad_campaign_timeseries(uuid, integer);
drop function if exists public.ad_campaign_spend_cents(uuid);
drop function if exists public.estimate_ad_reach(text[], uuid[]);
drop function if exists private.ad_mark_for_review(uuid);
drop function if exists private.ad_content_after_write();

-- ───────────────────────── grants ─────────────────────────
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and (p.proname like 'business\_%' or p.proname like 'admin\_ads\_%'
                   or p.proname in ('my_businesses', 'ad_campaign_save', 'ad_save', 'ad_archive', 'ad_submit_for_review', 'ad_set_paused', 'ad_campaign_delete',
                                    'ad_audience_save', 'ad_audience_delete', 'ad_estimate_reach', 'ad_campaign_get', 'get_feed_ads', 'record_ad_impression',
                                    'record_ad_click', 'ad_hide', 'ad_why', 'ad_report')) loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;
end $$;
-- Trigger and internal helpers are not callable through the API.
revoke execute on function private.ad_immutable(), private.ad_ledger_before_insert(), private.ad_creatives_rereview(), private.business_caps(text),
  private.business_can_grant(text, text), private.business_clean(text, integer), private.jsonb_text_array(jsonb),
  private.ad_event_cost_mc(text, bigint, bigint, text), private.ad_unit_cost_mc(text, bigint, bigint),
  private.ad_pacing_allowance_mc(bigint, timestamptz, timestamptz, integer), private.ad_budget_ok(public.ad_campaigns, public.ad_accounts, bigint, integer),
  private.ad_delivery(public.ad_campaigns, public.ad_accounts, text, bigint, bigint, bigint) from public, anon;
-- The ledger never exposes which staff member posted an entry.
revoke select on public.ad_ledger from authenticated;
grant select (id, business_id, account_id, kind, amount_cents, balance_after_cents, campaign_id, description, created_at) on public.ad_ledger to authenticated;
