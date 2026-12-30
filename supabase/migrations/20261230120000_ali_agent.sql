-- Ali becomes an agent (search, web, pictures, voice, actions) with daily quotas by membership tier.
-- 1. memberships: who pays for which plan. Written only by the service role (the Stripe webhook); private.member_tier()
--    is the single rule for "is a subscriber now", shared by Ali's quotas and the Verified check.
-- 2. Quotas: a request is one message to Ali (typed, spoken, a picture, or an @ali mention). Free members get
--    limits.ali_per_day; each tier has its own key. A failed answer gives the request back.
-- 3. oracle_messages.extras: the cards, sources, pictures and suggested actions of an answer.
-- 4. @ali in a public post or reply: queued here, answered in the thread by Ali's own account.
-- Rollback: supabase/rollback/20261230120000_ali_agent.down.sql

-- 1. Memberships ────────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.memberships (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  tier text not null check (tier in ('plus', 'premium', 'authority')),
  status text not null check (char_length(status) between 1 and 40),   -- Stripe's own words
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.memberships enable row level security;
drop policy if exists memberships_own_read on public.memberships;
create policy memberships_own_read on public.memberships for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.memberships from anon, authenticated;
grant select on public.memberships to authenticated;

-- The tier someone is paying for right now, or null. Three days of grace, so a renewal that arrives late cuts nobody off.
create or replace function private.member_tier(_uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.tier from public.memberships m
   where m.user_id = _uid and m.status in ('active', 'trialing', 'past_due') and m.current_period_end > now() - interval '3 days';
$$;
revoke all on function private.member_tier(uuid) from public, anon, authenticated;

-- 2. Quotas ─────────────────────────────────────────────────────────────────────────────────────────────────────
insert into public.app_settings (key, value, is_public, description) values
  ('limits.ali_per_day', '2', true, 'Requests to Ali per day, free members'),
  ('limits.ali_per_day_plus', '25', true, 'Requests to Ali per day, Plus'),
  ('limits.ali_per_day_premium', '75', true, 'Requests to Ali per day, Premium'),
  ('limits.ali_per_day_authority', '200', true, 'Requests to Ali per day, Authority'),
  ('limits.ali_images_per_day', '1', true, 'Pictures made by Ali per day, free members'),
  ('limits.ali_images_per_day_plus', '3', true, 'Pictures made by Ali per day, Plus'),
  ('limits.ali_images_per_day_premium', '10', true, 'Pictures made by Ali per day, Premium'),
  ('limits.ali_images_per_day_authority', '25', true, 'Pictures made by Ali per day, Authority'),
  ('features.ali_mentions', 'true', true, 'Ali answers in public when someone writes @ali')
on conflict (key) do nothing;
-- The old value (50) was for a chat without tools. Free members now get 2 a day.
update public.app_settings set value = '2', is_public = true, description = 'Requests to Ali per day, free members' where key = 'limits.ali_per_day' and value #>> '{}' = '50';

-- _what: requests | images | voice (transcriptions and spoken answers; three per request)
create or replace function private.ali_limit(_uid uuid, _what text) returns integer
language sql stable security definer set search_path = '' as $$
  with t as (select coalesce(private.member_tier(_uid), case when private.has_role(_uid, array['super_admin', 'admin']) then 'authority' end) as tier)
  select case _what
    when 'images' then private.setting_int('limits.ali_images_per_day' || coalesce('_' || tier, ''), 1)
    when 'voice' then 3 * private.setting_int('limits.ali_per_day' || coalesce('_' || tier, ''), 2)
    else private.setting_int('limits.ali_per_day' || coalesce('_' || tier, ''), 2) end
  from t;
$$;
revoke all on function private.ali_limit(uuid, text) from public, anon, authenticated;

create or replace function private.ali_kind(_what text) returns text language sql immutable set search_path = '' as $$
  select case _what when 'requests' then 'ali' when 'images' then 'ali_image' when 'voice' then 'ali_voice' end;
$$;
revoke all on function private.ali_kind(text) from public, anon, authenticated;

create or replace function private.ali_quota_of(_uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tier', private.member_tier(_uid), 'limit', l.n, 'used', least(u.n, l.n), 'left', greatest(l.n - u.n, 0),
                            'resets_at', ((now() at time zone 'utc')::date + 1)::timestamp at time zone 'utc')
    from (select private.ali_limit(_uid, 'requests') n) l,
         (select coalesce((select count from public.ai_usage where user_id = _uid and kind = 'ali' and day = (now() at time zone 'utc')::date), 0) n) u;
$$;
revoke all on function private.ali_quota_of(uuid) from public, anon, authenticated;

create or replace function public.ali_quota() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) is not null then private.ali_quota_of((select auth.uid())) end;
$$;
revoke all on function public.ali_quota() from public, anon;
grant execute on function public.ali_quota() to authenticated;

-- Takes one unit when there is one left. The count never passes the limit, so parallel calls cannot either.
create or replace function private.ali_take(_uid uuid, _what text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare lim integer; n integer;
begin
  if _uid is null or private.ali_kind(_what) is null or not private.is_active_user(_uid) then return false; end if;
  lim := private.ali_limit(_uid, _what);
  if lim < 1 then return false; end if;
  insert into public.ai_usage as a (user_id, kind, count) values (_uid, private.ali_kind(_what), 1)
  on conflict (user_id, day, kind) do update set count = a.count + 1 where a.count < lim
  returning a.count into n;
  return n is not null;
end $$;
revoke all on function private.ali_take(uuid, text) from public, anon, authenticated;

-- Called by the Edge Function (service role) with the id of the member whose token it has just checked.
create or replace function public.ali_spend(_uid uuid, _what text default 'requests') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ok boolean := private.ali_take(_uid, _what);
begin
  return private.ali_quota_of(_uid) || jsonb_build_object('ok', ok);
end $$;
create or replace function public.ali_refund(_uid uuid, _what text default 'requests') returns void
language sql security definer set search_path = '' as $$
  update public.ai_usage set count = count - 1
   where user_id = _uid and kind = private.ali_kind(_what) and day = (now() at time zone 'utc')::date and count > 0;
$$;
revoke all on function public.ali_spend(uuid, text), public.ali_refund(uuid, text) from public, anon, authenticated;
grant execute on function public.ali_spend(uuid, text), public.ali_refund(uuid, text) to service_role;

-- 3. Rich answers ───────────────────────────────────────────────────────────────────────────────────────────────
alter table public.oracle_messages add column if not exists extras jsonb;
alter table public.oracle_messages drop constraint if exists oracle_messages_extras_size;
alter table public.oracle_messages add constraint oracle_messages_extras_size
  check (extras is null or (jsonb_typeof(extras) = 'object' and octet_length(extras::text) <= 40000));
-- Only the server writes cards and actions: a row written from a browser never carries them.
create or replace function private.oracle_messages_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then new.role := 'user'; new.created_at := now(); new.extras := null; end if;
  return new;
end $$;

-- 4. @ali in public ─────────────────────────────────────────────────────────────────────────────────────────────
-- Ali's own account. No password and no identity, so nobody can sign in to it. It is an automated account
-- (profiles.is_demo), which puts Alienbook's "automated account" mark beside its name everywhere.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', 'a11a11a1-1a11-4a11-8a11-a11a11a11a11', 'authenticated', 'authenticated', 'ali@agents.alienbook.invalid', '',
        now(), '{"provider":"email"}', '{"handle":"ali_agent","display_name":"Ali"}', now(), now())
on conflict (id) do nothing;
update public.profiles set handle = 'ali', display_name = 'Ali', is_demo = true, onboarding_complete = true, avatar_url = 'https://alienbook.io/icons/ali.png',
       bio = 'Alienbook''s AI assistant. Mention @ali in a post or a reply and I answer in the thread. I can be wrong, so check the sources.'
 where id = 'a11a11a1-1a11-4a11-8a11-a11a11a11a11';

create table if not exists private.ali_mentions (
  transmission_id uuid primary key references public.transmissions(id) on delete cascade,
  asker_id uuid not null references public.profiles(id) on delete cascade,
  root_id uuid not null,
  status text not null default 'pending' check (status in ('pending', 'working', 'done', 'limit', 'failed')),
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create index if not exists ali_mentions_open on private.ali_mentions (created_at) where status in ('pending', 'working');
create index if not exists ali_mentions_root on private.ali_mentions (root_id, created_at);
revoke all on private.ali_mentions from public, anon, authenticated;

create or replace function private.ali_wake() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(url := 'https://ubkpgylpykejjeserkev.supabase.co/functions/v1/ali', headers := '{"Content-Type":"application/json"}'::jsonb,
                        body := '{"mentions":true}'::jsonb, timeout_milliseconds := 60000);
end $$;
revoke all on function private.ali_wake() from public, anon, authenticated;

-- A new public post or reply that says @ali. Ali answers only where everyone can read, and only where the asker may
-- bring others in: with limited replies, only the person who started the thread can call Ali. Never blocks the post.
create or replace function private.ali_mention_queue() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ali constant uuid := 'a11a11a1-1a11-4a11-8a11-a11a11a11a11'; rid uuid := coalesce(new.root_id, new.id);
begin
  if new.author_id = ali or new.content !~* '@ali\M' or not private.setting_bool('features.ali_mentions', false) or not private.setting_bool('features.ali', false) then return null; end if;
  if not exists (select 1 from private.extract_mentions(new.content) h where h = 'ali') then return null; end if;
  if exists (select 1 from public.profiles p where p.id = new.author_id and p.is_demo) then return null; end if;
  if new.is_burst or not private.can_view_transmission(new.id, null) or not private.can_view_transmission(rid, null) then return null; end if;
  if private.is_blocked_pair(ali, new.root_author_id) then return null; end if;
  if new.author_id <> new.root_author_id and not private.reply_allowed(rid, ali) then return null; end if;
  if (select count(*) from private.ali_mentions m where m.root_id = rid and m.created_at > now() - interval '1 day') >= 20 then return null; end if;
  insert into private.ali_mentions (transmission_id, asker_id, root_id) values (new.id, new.author_id, rid) on conflict do nothing;
  perform private.ali_wake();
  return null;
exception when others then return null;
end $$;
revoke all on function private.ali_mention_queue() from public, anon, authenticated;
drop trigger if exists transmissions_zz_ali_mention on public.transmissions;
create trigger transmissions_zz_ali_mention after insert on public.transmissions
  for each row when (new.content ilike '%@ali%') execute function private.ali_mention_queue();

-- Hands out waiting mentions, one request of the asker's quota each, with the thread above them. Text only from posts
-- that everyone can read. Someone with no requests left gets a notice instead of a public answer.
create or replace function public.ali_claim_mentions(_n integer default 3) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m record; out jsonb := '[]'; above jsonb;
begin
  update private.ali_mentions set status = 'failed' where status = 'working' and attempts >= 3 and claimed_at < now() - interval '3 minutes';
  for m in select * from private.ali_mentions
            where status = 'pending' or (status = 'working' and attempts < 3 and claimed_at < now() - interval '3 minutes')
            order by created_at limit least(greatest(coalesce(_n, 3), 1), 5) for update skip locked loop
    if not private.can_view_transmission(m.transmission_id, null) then
      update private.ali_mentions set status = 'failed' where transmission_id = m.transmission_id; continue;
    end if;
    if m.attempts = 0 and not private.ali_take(m.asker_id, 'requests') then
      update private.ali_mentions set status = 'limit' where transmission_id = m.transmission_id;
      perform private.notify(m.asker_id, null, 'system', 'transmission', m.transmission_id,
        jsonb_build_object('event', 'ali_limit', 'text', 'Ali didn''t answer your mention: you have used today''s requests. You get new ones tomorrow, and members get more every day.', 'href', '/ali'), 'ali_limit:' || (now() at time zone 'utc')::date);
      continue;
    end if;
    update private.ali_mentions set status = 'working', attempts = attempts + 1, claimed_at = now() where transmission_id = m.transmission_id;
    with recursive up as (
      select t.id, t.parent_id, t.author_id, t.content, t.media_urls, 0 as lvl from public.transmissions t where t.id = m.transmission_id
      union all
      select t.id, t.parent_id, t.author_id, t.content, t.media_urls, up.lvl + 1 from public.transmissions t join up on t.id = up.parent_id where up.lvl < 6)
    select jsonb_agg(jsonb_build_object('handle', p.handle, 'text', left(up.content, 2200), 'media', to_jsonb(up.media_urls)) order by up.lvl desc) into above
      from up join public.profiles p on p.id = up.author_id where private.can_view_transmission(up.id, null);
    out := out || jsonb_build_object('id', m.transmission_id, 'asker_id', m.asker_id, 'thread', above);
  end loop;
  return out;
end $$;

-- Publishes Ali's answer under the mention, once. Without a text the request is given back.
create or replace function public.ali_answer_mention(_id uuid, _content text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m record; tid uuid;
begin
  select * into m from private.ali_mentions where transmission_id = _id for update;
  if not found or m.status <> 'working' then return null; end if;
  if nullif(btrim(coalesce(_content, '')), '') is null or not private.can_view_transmission(_id, null) then
    update private.ali_mentions set status = 'failed' where transmission_id = _id;
    perform public.ali_refund(m.asker_id, 'requests');
    return null;
  end if;
  insert into public.transmissions (author_id, parent_id, content, post_type, visibility, community_id)
  select 'a11a11a1-1a11-4a11-8a11-a11a11a11a11', t.id, left(btrim(_content), 2000), 'text', t.visibility, t.community_id from public.transmissions t where t.id = _id
  returning id into tid;
  update private.ali_mentions set status = 'done' where transmission_id = _id;
  return tid;
end $$;
revoke all on function public.ali_claim_mentions(integer), public.ali_answer_mention(uuid, text) from public, anon, authenticated;
grant execute on function public.ali_claim_mentions(integer), public.ali_answer_mention(uuid, text) to service_role;

-- Catches anything a lost call left behind; costs nothing when the queue is empty.
select cron.unschedule('alienbook-ali-mentions') where exists (select 1 from cron.job where jobname = 'alienbook-ali-mentions');
select cron.schedule('alienbook-ali-mentions', '*/5 * * * *', $$
  select private.ali_wake() where exists (select 1 from private.ali_mentions where status = 'pending' or (status = 'working' and claimed_at < now() - interval '3 minutes'));
$$);
