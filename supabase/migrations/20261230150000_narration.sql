-- Studio recordings for every text, not only Academy lessons. public.lesson_audio (empty in production until now) also
-- holds recordings of briefs ("wire:<id>", "timeline:<id>", ...) and documents ("reading:<id>").
-- Staff record lessons and documents from the admin console. A brief is recorded the first time a member presses Listen,
-- once for everyone, inside a daily budget: the voice service charges by the character.
-- Rollback: supabase/rollback/20261230150000_narration.down.sql

alter table public.lesson_audio drop constraint if exists lesson_audio_lesson_key_check;
alter table public.lesson_audio add constraint lesson_audio_lesson_key_check check (lesson_key ~ '^[a-z0-9][a-zA-Z0-9:._-]{1,199}$');
-- A row exists while its first recording is being made; it has no sound yet.
alter table public.lesson_audio alter column audio_url drop not null, alter column duration_s drop not null;
alter table public.lesson_audio
  add column if not exists status text not null default 'ready' check (status in ('making', 'ready', 'failed')),
  add column if not exists chars integer not null default 0 check (chars >= 0),
  add column if not exists requested_by uuid references public.profiles(id) on delete set null,
  add column if not exists on_demand boolean not null default false,
  add column if not exists started_at timestamptz not null default now();
create index if not exists lesson_audio_on_demand on public.lesson_audio (started_at) where on_demand;

-- Everyone reads finished recordings. Who asked for one stays private, so the grant is by column.
drop policy if exists lesson_audio_read on public.lesson_audio;
create policy lesson_audio_read on public.lesson_audio for select to anon, authenticated using (audio_url is not null);
revoke select on public.lesson_audio from anon, authenticated;
grant select (lesson_key, text_hash, audio_url, para_starts, duration_s) on public.lesson_audio to anon, authenticated;

insert into public.app_settings (key, value, is_public, description) values
  ('limits.narration_chars_per_day', '25000', false, 'Characters a day the site may record in the studio voice when members press Listen (about 10 articles). 0 turns new recordings off'),
  ('limits.narrations_per_member_per_day', '4', false, 'New studio recordings one member can start per day')
on conflict (key) do nothing;

-- Decides, one caller at a time, whether this text should be recorded now. _uid is null for staff, who have no budget.
-- make: record it · ready: nothing to do · making: someone else is recording it · limit: today's budget is used up
-- wait: the voice service failed a moment ago
create or replace function public.narration_claim(_key text, _hash text, _voice text, _chars integer, _uid uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare r public.lesson_audio; day timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
begin
  if _uid is not null and not private.is_active_user(_uid) then return 'limit'; end if;
  perform pg_advisory_xact_lock(hashtext('narration_claim'));
  select * into r from public.lesson_audio where lesson_key = _key;
  if r.audio_url is not null and r.text_hash = _hash and (_uid is not null or r.voice_id = _voice) then return 'ready'; end if;
  if r.status = 'making' and r.started_at > now() - interval '5 minutes' then return 'making'; end if;
  if _uid is not null then
    if r.status = 'failed' and r.started_at > now() - interval '10 minutes' then return 'wait'; end if;
    if (select coalesce(sum(a.chars), 0) from public.lesson_audio a where a.on_demand and a.started_at >= day) + _chars > private.setting_int('limits.narration_chars_per_day', 25000)
      or (select count(*) from public.lesson_audio a where a.on_demand and a.requested_by = _uid and a.started_at >= day) >= private.setting_int('limits.narrations_per_member_per_day', 4)
    then return 'limit'; end if;
  end if;
  -- An older recording stays playable for its older text until the new one replaces it.
  insert into public.lesson_audio as a (lesson_key, text_hash, voice_id, status, chars, requested_by, on_demand, started_at)
  values (_key, _hash, _voice, 'making', _chars, _uid, _uid is not null, now())
  on conflict (lesson_key) do update set status = 'making', chars = excluded.chars, requested_by = excluded.requested_by, on_demand = excluded.on_demand, started_at = now();
  return 'make';
end $$;

-- _audio null: it failed and cost nothing.
create or replace function public.narration_finish(_key text, _hash text, _voice text, _audio text default null, _starts jsonb default '[]', _duration numeric default null) returns void
language sql security definer set search_path = '' as $$
  update public.lesson_audio set
    status = case when _audio is null then 'failed' else 'ready' end,
    chars = case when _audio is null then 0 else chars end,
    text_hash = case when _audio is null then text_hash else _hash end,
    voice_id = case when _audio is null then voice_id else _voice end,
    para_starts = case when _audio is null then para_starts else _starts end,
    duration_s = case when _audio is null then duration_s else _duration end,
    audio_url = coalesce(_audio, audio_url),
    created_at = case when _audio is null then created_at else now() end
  where lesson_key = _key;
$$;
revoke all on function public.narration_claim(text, text, text, integer, uuid), public.narration_finish(text, text, text, text, jsonb, numeric) from public, anon, authenticated;
grant execute on function public.narration_claim(text, text, text, integer, uuid), public.narration_finish(text, text, text, text, jsonb, numeric) to service_role;
