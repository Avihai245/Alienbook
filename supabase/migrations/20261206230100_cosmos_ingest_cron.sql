-- Runs cosmos-ingest: every 5 minutes until 400 items are in, then once every 3 hours.
select cron.unschedule(jobid) from cron.job where jobname = 'alienbook-cosmos-ingest';
select cron.schedule('alienbook-cosmos-ingest', '*/5 * * * *', $$
  select net.http_post(url := 'https://ubkpgylpykejjeserkev.supabase.co/functions/v1/cosmos-ingest', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 120000)
  where (select count(*) from public.cosmos_ingested where transmission_id is not null) < 400
     or (extract(minute from now())::int < 5 and extract(hour from now())::int % 3 = 0)
$$);
