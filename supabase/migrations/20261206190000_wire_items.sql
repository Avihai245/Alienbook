-- The Wire: headlines (title + link + source only) from public news feeds about disclosure, space and frontier
-- science. Written only by the `wire` Edge Function (service role); readable by everyone.
create table if not exists public.wire_items (
  id uuid primary key default gen_random_uuid(),
  url text not null unique check (url ~ '^https://' and char_length(url) <= 1000),
  title text not null check (char_length(title) between 5 and 300),
  source text not null check (char_length(source) <= 80),
  topic text not null check (topic in ('disclosure','space','frontier')),
  published_at timestamptz not null,
  fetched_at timestamptz not null default now()
);
create index if not exists wire_items_published on public.wire_items (published_at desc);
alter table public.wire_items enable row level security;
drop policy if exists wire_items_read on public.wire_items;
create policy wire_items_read on public.wire_items for select to anon, authenticated using (true);
revoke insert, update, delete on public.wire_items from anon, authenticated;
