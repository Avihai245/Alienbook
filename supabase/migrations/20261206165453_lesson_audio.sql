-- Studio narration for Academy lessons (ElevenLabs). The narrate Edge Function (admins only) renders a lesson once,
-- stores the MP3 in the public academy-audio bucket and records here where each paragraph starts, so the reader can
-- highlight and follow along. Everyone may read this table (lesson audio is public content); only service_role writes.
-- Re-rendering happens only when the lesson text changes (text_hash).
-- Rollback: supabase/rollback/20261206165453_lesson_audio.down.sql
create table if not exists public.lesson_audio (
  lesson_key text primary key check (lesson_key ~ '^[a-z0-9]{2,12}$'),
  text_hash text not null check (char_length(text_hash) = 64),
  audio_url text not null check (audio_url ~ '^https://'),
  para_starts jsonb not null default '[]'::jsonb check (jsonb_typeof(para_starts) = 'array'),
  duration_s numeric not null check (duration_s > 0),
  voice_id text not null,
  created_at timestamptz not null default now()
);
alter table public.lesson_audio enable row level security;
revoke all on public.lesson_audio from public, anon, authenticated;
grant select on public.lesson_audio to anon, authenticated;
drop policy if exists lesson_audio_read on public.lesson_audio;
create policy lesson_audio_read on public.lesson_audio for select to anon, authenticated using (true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('academy-audio', 'academy-audio', true, 20971520, array['audio/mpeg'])
on conflict (id) do nothing;

-- Ali (the assistant) daily cap per being; features.ali already exists.
insert into public.app_settings (key, value, is_public, description) values
  ('limits.ali_per_day', '50'::jsonb, true, 'Messages a being can send to Ali per day')
on conflict (key) do nothing;
