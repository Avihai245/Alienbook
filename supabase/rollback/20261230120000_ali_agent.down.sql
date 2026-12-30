-- Undoes 20261230120000_ali_agent.sql. Drops public.memberships: export it first if anyone has already paid.
select cron.unschedule('alienbook-ali-mentions') where exists (select 1 from cron.job where jobname = 'alienbook-ali-mentions');
drop trigger if exists transmissions_zz_ali_mention on public.transmissions;
drop function if exists private.ali_mention_queue();
drop function if exists public.ali_claim_mentions(integer), public.ali_answer_mention(uuid, text), public.ali_spend(uuid, text), public.ali_refund(uuid, text), public.ali_quota();
drop function if exists private.ali_wake(), private.ali_take(uuid, text), private.ali_quota_of(uuid), private.ali_limit(uuid, text), private.ali_kind(text), private.member_tier(uuid);
drop table if exists private.ali_mentions;
delete from auth.users where id = 'a11a11a1-1a11-4a11-8a11-a11a11a11a11';
create or replace function private.oracle_messages_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then new.role := 'user'; new.created_at := now(); end if;
  return new;
end $$;
alter table public.oracle_messages drop constraint if exists oracle_messages_extras_size;
alter table public.oracle_messages drop column if exists extras;
drop table if exists public.memberships;
delete from public.app_settings where key like 'limits.ali\_per\_day\_%' or key like 'limits.ali\_images\_per\_day%' or key = 'features.ali_mentions';
update public.app_settings set value = '50' where key = 'limits.ali_per_day';
