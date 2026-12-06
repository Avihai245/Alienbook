-- Publishes scheduled transmissions every minute. Separate from social_v3 so the schema works without pg_cron.
-- Rollback: select cron.unschedule('alienbook-publish-scheduled');
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'alienbook-publish-scheduled';
select cron.schedule('alienbook-publish-scheduled', '* * * * *', 'select private.publish_scheduled()');
