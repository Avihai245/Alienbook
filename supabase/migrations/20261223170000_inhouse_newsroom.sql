-- The Wire reads as Alienbook's own newsroom: our headlines, worldwide sourcing, no agency press-release feed.

-- 1. Briefs remember whether their headline is ours (set by brief-writer); older Wire briefs get one in the background.
alter table public.briefs add column if not exists headline_ours boolean not null default false;

-- 2. brief-writer also runs while older Wire briefs still carry the source's headline.
select cron.unschedule(jobid) from cron.job where jobname = 'alienbook-brief-writer';
select cron.schedule('alienbook-brief-writer', '*/2 * * * *', $$
  select private.brief_requeue();
  select net.http_post(url := 'https://ubkpgylpykejjeserkev.supabase.co/functions/v1/brief-writer', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 150000)
  where exists (select 1 from public.briefs where status = 'pending')
     or exists (select 1 from public.briefs where kind = 'wire' and status = 'done' and not headline_ours);
$$);

-- 3. The NASA press-release feed is gone from the sources; its items leave the Wire (their briefs go with them).
delete from public.wire_items where source ilike 'NASA%';

-- 4. Image posts that only reposted NASA's library ("Credit: NASA") leave the feed. Soft delete: reversible.
update public.transmissions t set deleted_at = now()
  from public.cosmos_ingested c
 where c.transmission_id = t.id and t.deleted_at is null;
