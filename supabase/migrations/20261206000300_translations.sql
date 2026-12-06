-- Post translation ("Translate" under a transmission, like X): the translate Edge Function checks visibility with
-- the reader's own token (RLS), translates with OpenAI and caches the result here, one row per post and language.
-- Only the Edge Function (service_role) reads or writes the cache. Kill switch features.translate (public, off
-- until OPENAI_API_KEY is set); per-being daily cap via bump_ai_usage('translate', limits.translations_per_day).
-- An edited post keeps no stale translation: the cache key includes a hash of the text.
-- Rollback: supabase/rollback/20261206000300_translations.down.sql
create table if not exists public.transmission_translations (
  transmission_id uuid not null references public.transmissions (id) on delete cascade,
  lang text not null check (lang ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  source_hash text not null check (char_length(source_hash) = 64),
  text text not null check (char_length(text) <= 8000),
  created_at timestamptz not null default now(),
  primary key (transmission_id, lang, source_hash)
);
alter table public.transmission_translations enable row level security;
revoke all on public.transmission_translations from public, anon, authenticated;

insert into public.app_settings (key, value, is_public, description) values
  ('features.translate', 'false'::jsonb, true, 'Translate transmissions (needs the OPENAI_API_KEY secret on the translate function)'),
  ('limits.translations_per_day', '200'::jsonb, true, 'Translations a being can request per day')
on conflict (key) do nothing;
