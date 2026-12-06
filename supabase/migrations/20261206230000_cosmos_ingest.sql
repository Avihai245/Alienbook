-- Cosmos ingest: remembers which public-domain NASA media items were already posted by Guide profiles.
-- Written only by the cosmos-ingest Edge Function (service role).
create table if not exists public.cosmos_ingested (
  source text not null check (source in ('nasa')),
  source_id text not null check (char_length(source_id) <= 200),
  transmission_id uuid references public.transmissions(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (source, source_id)
);
alter table public.cosmos_ingested enable row level security;
revoke all on public.cosmos_ingested from anon, authenticated;
create extension if not exists pg_net;
