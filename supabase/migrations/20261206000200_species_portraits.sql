-- Species portraits: a being uploads a photo of themselves and the species-portrait Edge Function turns it into a
-- portrait of their lineage (OpenAI GPT Image, key held only in the function's secrets).
-- * The original photo is never stored: the function streams it to the model and keeps only the result.
-- * Jobs are claimed and finished only by the Edge Function (service_role); beings read their own jobs.
-- * Daily cap per being (limits.portraits_per_day, default 3) and a kill switch (features.portraits, default off
--   until the OPENAI_API_KEY secret is set).
-- Rollback: supabase/rollback/20261206000200_species_portraits.down.sql

create table if not exists public.portrait_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  species text not null check (species ~ '^[a-z_]{2,32}$'),
  status text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  image_url text check (image_url is null or image_url ~ '^https://'),
  error text check (error is null or length(error) <= 200),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists idx_portrait_jobs_user_created on public.portrait_jobs (user_id, created_at desc);
alter table public.portrait_jobs enable row level security;
revoke all on public.portrait_jobs from public, anon, authenticated;
grant select on public.portrait_jobs to authenticated;
drop policy if exists portrait_jobs_own_read on public.portrait_jobs;
create policy portrait_jobs_own_read on public.portrait_jobs for select to authenticated using (user_id = (select auth.uid()));

insert into public.app_settings (key, value, is_public, description) values
  ('features.portraits', 'false'::jsonb, true, 'Photo → species portrait (needs the OPENAI_API_KEY secret on the species-portrait function)'),
  ('limits.portraits_per_day', '3'::jsonb, true, 'Species portraits a being can generate per 24 h')
on conflict (key) do nothing;

-- What the UI shows: enabled flag, today's use and the cap.
create or replace function public.portrait_quota() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'enabled', private.setting_bool('features.portraits', false),
    'limit', private.setting_int('limits.portraits_per_day', 3),
    'used', (select count(*) from public.portrait_jobs j
              where j.user_id = (select auth.uid()) and j.status <> 'failed' and j.created_at > now() - interval '24 hours'));
$$;
revoke all on function public.portrait_quota() from public, anon;
grant execute on function public.portrait_quota() to authenticated;

-- Called by the Edge Function with the caller's verified user id. Serialised per being so parallel requests
-- cannot exceed the cap.
create or replace function public.portrait_claim(_uid uuid, _species text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare n bigint; jid uuid;
begin
  if not private.setting_bool('features.portraits', false) then raise exception 'portraits_disabled' using errcode = 'PT503'; end if;
  if not private.is_active_user(_uid) then raise exception 'account_inactive' using errcode = '42501'; end if;
  if _species is null or _species <> all (enum_range(null::public.species_type)::text[]) then
    raise exception 'invalid species' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('portrait:' || _uid::text, 0));
  select count(*) into n from public.portrait_jobs
   where user_id = _uid and status <> 'failed' and created_at > now() - interval '24 hours';
  perform private.rate_limit('portraits', n, private.setting_int('limits.portraits_per_day', 3));
  insert into public.portrait_jobs (user_id, species) values (_uid, _species) returning id into jid;
  return jid;
end $$;

create or replace function public.portrait_finish(_id uuid, _url text, _error text) returns void
language sql security definer set search_path = '' as $$
  update public.portrait_jobs
     set status = case when _url is not null then 'done' else 'failed' end,
         image_url = _url, error = left(_error, 200), finished_at = now()
   where id = _id and status = 'pending';
$$;
revoke all on function public.portrait_claim(uuid, text) from public, anon, authenticated;
revoke all on function public.portrait_finish(uuid, text, text) from public, anon, authenticated;
grant execute on function public.portrait_claim(uuid, text) to service_role;
grant execute on function public.portrait_finish(uuid, text, text) to service_role;
