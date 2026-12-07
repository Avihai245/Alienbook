-- Karma shapes reach. An author's reputation (used by the For you ranking) now also reflects karma earned from
-- real beings over the last 180 days: little karma ranks a little lower (x0.8), steady karma ranks higher (up to
-- x1.2 before the 0..1 cap). Each giver counts for at most 20 points, Guide accounts don't count, so it rises only
-- by posting, replying and helping the community over time. Reputation is refreshed hourly.
alter table public.author_signals add column if not exists karma_points real not null default 0;
insert into public.app_settings(key, value) values ('ranking.karma_weight', '0.4'::jsonb), ('ranking.karma_half', '300'::jsonb)
on conflict (key) do nothing;

create or replace function private.compute_reputation(_uid uuid)
 returns real language plpgsql security definer set search_path to '' as $function$
declare p record; confirmed boolean; strikes_n integer; blocks_n integer; mutes_n integer; age_d double precision; rep double precision;
        k double precision; kw double precision := coalesce((select (value #>> '{}')::float8 from public.app_settings where key = 'ranking.karma_weight'), 0.4);
        kh double precision := coalesce((select (value #>> '{}')::float8 from public.app_settings where key = 'ranking.karma_half'), 300);
begin
  select id, created_at, followers_count, following_count, account_status, is_demo into p from public.profiles where id = _uid;
  if p.id is null then return null; end if;
  select u.email_confirmed_at is not null into confirmed from auth.users u where u.id = _uid;
  select count(*) into strikes_n from public.transmissions t
   where t.author_id = _uid and t.moderation_state = 'removed' and coalesce(t.moderation_scope, 'platform') = 'platform'
     and t.moderated_at > now() - interval '90 days';
  select count(*) into blocks_n from public.blocks b where b.blocked_id = _uid;
  select count(*) into mutes_n from public.mutes m where m.target_type = 'being' and m.target = _uid::text;
  select coalesce(sum(least(gp, 20)), 0) into k from (
    select e.giver_id, sum(e.base_points) gp from public.karma_events e join public.profiles g on g.id = e.giver_id
     where e.recipient_id = _uid and e.created_at > now() - interval '180 days' and not g.is_demo and g.account_status = 'active'
     group by e.giver_id) x;
  age_d := greatest(extract(epoch from (now() - p.created_at)) / 86400.0, 0);
  rep := (0.25 + 0.75 * age_d / (age_d + 14.0))
       * case when p.following_count > 100 then greatest(0.3, least(1.0, 2.0 * (p.followers_count + 10.0) / (p.following_count + 10.0))) else 1.0 end
       * case when coalesce(confirmed, false) or p.is_demo then 1.0 else 0.5 end
       * power(0.5, least(strikes_n, 6))
       / (1.0 + (blocks_n + mutes_n)::double precision / (p.followers_count + 20.0))
       * ((1.0 - kw / 2.0) + kw * k / (k + kh));
  if p.account_status not in ('active') and not (p.account_status = 'suspended') then rep := 0; end if;
  rep := least(greatest(rep, 0), 1);
  insert into public.author_signals as s (author_id, reputation, strikes, blocks_received, mutes_received, karma_points, computed_at)
  values (_uid, rep, strikes_n, blocks_n, mutes_n, k, now())
  on conflict (author_id) do update set reputation = excluded.reputation, strikes = excluded.strikes,
    blocks_received = excluded.blocks_received, mutes_received = excluded.mutes_received, karma_points = excluded.karma_points, computed_at = now();
  return rep;
end $function$;

select cron.unschedule(jobid) from cron.job where jobname = 'alienbook-reputation';
select cron.schedule('alienbook-reputation', '17 * * * *', 'select private.refresh_author_signals(5000)');
select private.refresh_author_signals(5000);
