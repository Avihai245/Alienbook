-- Briefs: Alienbook's own write-ups, so every story, record and lesson can be read inside Alienbook.
-- A row starts 'pending' with a title and context; the brief-writer Edge Function (service role) researches and
-- writes it in original words, with the source kept as a citation. Everyone can read finished briefs.
create table if not exists public.briefs (
  ref text primary key check (ref ~ '^(wire|archive|timeline|lesson):[A-Za-z0-9_.:-]{1,90}$'),
  kind text not null check (kind in ('wire', 'archive', 'timeline', 'lesson')),
  title text not null check (char_length(title) between 3 and 300),
  context text check (char_length(context) <= 4000),
  source_name text check (char_length(source_name) <= 120),
  source_url text check (source_url is null or (source_url ~ '^https://' and char_length(source_url) <= 1000)),
  position int,
  status text not null default 'pending' check (status in ('pending', 'working', 'done', 'failed')),
  attempts int not null default 0,
  summary text check (char_length(summary) <= 600),
  body text check (char_length(body) <= 12000),
  key_points jsonb,
  question text check (char_length(question) <= 300),
  sources jsonb,
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists briefs_pending on public.briefs (created_at) where status in ('pending', 'working');
create index if not exists briefs_kind on public.briefs (kind, position);
alter table public.briefs enable row level security;
drop policy if exists briefs_read on public.briefs;
create policy briefs_read on public.briefs for select to anon, authenticated using (status = 'done');
revoke insert, update, delete on public.briefs from anon, authenticated;

-- Every new Wire headline queues its brief; a removed headline takes its brief with it.
create or replace function private.wire_brief_queue() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.briefs (ref, kind, title, context, source_name, source_url)
    values ('wire:' || new.id, 'wire', new.title, 'Topic: ' || new.topic || '. Published ' || to_char(new.published_at, 'YYYY-MM-DD') || '.', new.source, new.url)
    on conflict (ref) do nothing;
    return new;
  end if;
  delete from public.briefs where ref = 'wire:' || old.id;
  return old;
end $$;
drop trigger if exists wire_brief_queue on public.wire_items;
create trigger wire_brief_queue after insert or delete on public.wire_items for each row execute function private.wire_brief_queue();

insert into public.briefs (ref, kind, title, context, source_name, source_url)
select 'wire:' || w.id, 'wire', w.title, 'Topic: ' || w.topic || '. Published ' || to_char(w.published_at, 'YYYY-MM-DD') || '.', w.source, w.url
from public.wire_items w on conflict (ref) do nothing;

-- Working rows older than 10 minutes go back to the queue (a run that died).
create or replace function private.brief_requeue() returns void language sql security definer set search_path = public as $$
  update public.briefs set status = 'pending' where status = 'working' and updated_at < now() - interval '10 minutes' and attempts < 4;
  update public.briefs set status = 'failed' where status in ('pending', 'working') and attempts >= 4;
$$;

select cron.unschedule(jobid) from cron.job where jobname = 'alienbook-brief-writer';
select cron.schedule('alienbook-brief-writer', '*/2 * * * *', $$
  select private.brief_requeue();
  select net.http_post(url := 'https://ubkpgylpykejjeserkev.supabase.co/functions/v1/brief-writer', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 150000)
  where exists (select 1 from public.briefs where status = 'pending');
$$);

-- The writer claims a few pending rows at a time (service role only).
create or replace function public.claim_briefs(_n int) returns setof public.briefs language sql security definer set search_path = public as $$
  update public.briefs b set status = 'working', attempts = attempts + 1, updated_at = now()
  where b.ref in (select ref from public.briefs where status = 'pending' order by (kind <> 'wire') desc, created_at limit greatest(1, least(_n, 8)) for update skip locked)
  returning b.*;
$$;
revoke all on function public.claim_briefs(int) from public, anon, authenticated;
grant execute on function public.claim_briefs(int) to service_role;
