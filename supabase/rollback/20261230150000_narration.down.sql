-- Rollback of 20261230150000_narration.sql. Recordings of briefs and documents leave the table (their files stay in the
-- academy-audio bucket); recordings of lessons stay.
drop function if exists public.narration_claim(text, text, text, integer, uuid);
drop function if exists public.narration_finish(text, text, text, text, jsonb, numeric);
delete from public.app_settings where key in ('limits.narration_chars_per_day', 'limits.narrations_per_member_per_day');
delete from public.lesson_audio where audio_url is null or lesson_key !~ '^[a-z0-9]{2,12}$';
drop policy if exists lesson_audio_read on public.lesson_audio;
create policy lesson_audio_read on public.lesson_audio for select to anon, authenticated using (true);
grant select on public.lesson_audio to anon, authenticated;
drop index if exists public.lesson_audio_on_demand;
alter table public.lesson_audio drop column if exists status, drop column if exists chars, drop column if exists requested_by, drop column if exists on_demand, drop column if exists started_at;
alter table public.lesson_audio alter column audio_url set not null, alter column duration_s set not null;
alter table public.lesson_audio drop constraint if exists lesson_audio_lesson_key_check;
alter table public.lesson_audio add constraint lesson_audio_lesson_key_check check (lesson_key ~ '^[a-z0-9]{2,12}$');
