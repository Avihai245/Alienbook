-- Undoes 20261231200000_world_news.sql: the four sections and the two pages go, and the desk returns to nine posts a day.
-- The two communities stay if anyone but the owner joined or posted.
drop trigger if exists wire_items_gate on public.wire_items;
drop function if exists private.wire_gate(), private.same_event(text, text);
drop table if exists private.wire_seen;
update public.transmissions t set deleted_at = now() from private.official_pages o where t.author_id = o.id and o.handle in ('alienbusiness', 'aliendaily') and t.deleted_at is null;
delete from auth.users u using private.official_pages o where u.id = o.id and o.handle in ('alienbusiness', 'aliendaily');
delete from private.official_pages where handle in ('alienbusiness', 'aliendaily');
delete from public.wire_items where topic in ('ai', 'business', 'crypto', 'life');
alter table public.wire_items drop constraint if exists wire_items_topic_check;
alter table public.wire_items add constraint wire_items_topic_check check (topic in ('disclosure', 'space', 'frontier', 'tech'));
update public.communities c set status = 'archived' where c.slug in ('work-business', 'ai-technology') and c.member_count <= 1
   and not exists (select 1 from public.transmissions t where t.community_id = c.id and t.deleted_at is null);
create or replace function private.page_of_story(_kind text, _topic text) returns text
language sql immutable set search_path = '' as $$
  select case when _kind <> 'wire' then 'alienresearch' when _topic = 'space' then 'alienspace' when _topic = 'frontier' then 'alienresearch' when _topic = 'tech' then 'alientech' else 'aliennews' end
$$;
create or replace function private.guide_desk_post() returns uuid
language sql security definer set search_path = '' as $$
  select private.official_post((array['news', 'document', 'news', 'question', 'news', 'news', 'document', 'news', 'question'])
    [1 + (greatest(0, extract(hour from now() at time zone 'utc')::integer - 5) / 2) % 9])
$$;
do $$ begin
  if exists (select 1 from cron.job where jobname = 'alienbook-guide-desk') then
    perform cron.alter_job((select jobid from cron.job where jobname = 'alienbook-guide-desk'), schedule => '23 5-21/2 * * *');
  end if;
end $$;
