-- Wire articles are permanent. Until now the wire function pruned headlines after 21 days, and this trigger deleted
-- the brief with them, so finished articles (already in the sitemap) disappeared. Now a removed headline takes only an
-- unfinished brief with it (the off-topic check still removes its own), and old headlines are pruned only when they
-- never got an article.
create or replace function private.wire_brief_queue() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.briefs (ref, kind, title, context, source_name, source_url)
    values ('wire:' || new.id, 'wire', new.title, 'Topic: ' || new.topic || '. Published ' || to_char(new.published_at, 'YYYY-MM-DD') || '.', new.source, new.url)
    on conflict (ref) do nothing;
    return new;
  end if;
  delete from public.briefs where ref = 'wire:' || old.id and status <> 'done';
  return old;
end $$;

select cron.unschedule('alienbook-wire-prune') where exists (select 1 from cron.job where jobname = 'alienbook-wire-prune');
select cron.schedule('alienbook-wire-prune', '37 3 * * *', $$
  delete from public.wire_items w
   where w.published_at < now() - interval '21 days'
     and not exists (select 1 from public.briefs b where b.ref = 'wire:' || w.id and b.status = 'done');
$$);
