-- Guests count as views too (one per visitor per post per day), so view counts reflect everyone who saw a post.
-- The visitor key is a random id kept in the guest's browser; it identifies nobody.
alter table public.post_views add column if not exists visitor_key uuid;
create index if not exists post_views_visitor_day on public.post_views (transmission_id, visitor_key, created_at) where visitor_key is not null;

create or replace function public.record_guest_views(_ids uuid[], _visitor uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare tid uuid; today timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc'; n int;
begin
  if _visitor is null or (select auth.uid()) is not null then return; end if;
  select count(*) into n from public.post_views where visitor_key = _visitor and created_at >= today;
  if n >= 400 then return; end if;
  foreach tid in array (select coalesce(array_agg(distinct x), '{}') from unnest(_ids[1:50]) x) loop
    if private.can_view_transmission(tid, null) and not exists (
         select 1 from public.post_views v where v.transmission_id = tid and v.visitor_key = _visitor and v.created_at >= today) then
      insert into public.post_views (transmission_id, visitor_key) values (tid, _visitor);
    end if;
  end loop;
end $$;
revoke all on function public.record_guest_views(uuid[], uuid) from public;
grant execute on function public.record_guest_views(uuid[], uuid) to anon;
