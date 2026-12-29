-- Rollback of 20261224160000_security_sweep.sql. Reopens the holes that migration closed: use only if it broke something.
-- Deploy the previous versions of brief-writer, cosmos-ingest and wire first, or their cron calls will be refused.
-- Not restored on purpose: write privileges that had no policy behind them (they never allowed anything), and
-- features.bootstrap_art, which was a one-time switch.

do $$ declare j record; begin
  for j in select jobid, command from cron.job where command ~ 'private\.cron_headers' loop
    perform cron.alter_job(j.jobid, command := replace(j.command, ' || private.cron_headers()', ''));
  end loop;
end $$;
drop function if exists private.cron_headers();
drop function if exists public.check_cron_secret(text);
delete from vault.secrets where name = 'cron_secret';

drop trigger if exists transmissions_own_media on public.transmissions;
drop trigger if exists profiles_own_media on public.profiles;
drop trigger if exists avatars_own_media on public.avatars;
drop function if exists private.own_media_guard();

drop policy if exists "post-media owner insert" on storage.objects;
create policy "post-media owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "profile-images owner insert" on storage.objects;
create policy "profile-images owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'profile-images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "profile-images owner update" on storage.objects;
create policy "profile-images owner update" on storage.objects for update to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "chat-media: member write" on storage.objects;
create policy "chat-media: member write" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-media' and (storage.foldername(name))[2] = (select auth.uid())::text
              and public.is_conversation_member(((storage.foldername(name))[1])::uuid, (select auth.uid())));
drop function if exists private.can_upload(text, text);

alter table public.poll_votes drop constraint if exists poll_votes_option_of_poll_fkey;
alter table public.poll_options drop constraint if exists poll_options_id_poll_key;
drop policy if exists "poll_votes: vote on visible open polls" on public.poll_votes;
create policy "poll_votes: vote on visible open polls" on public.poll_votes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.polls p join public.poll_options o on o.poll_id = p.id
     where p.id = o.poll_id and o.id = poll_votes.option_id
       and (p.closes_at is null or p.closes_at > now())
       and private.can_view_transmission(p.transmission_id, (select auth.uid()))));

grant insert, delete on public.profiles to authenticated;
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert with check ((select auth.uid()) = id);
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated;
alter default privileges for role postgres in schema public grant usage, update on sequences to anon;

CREATE OR REPLACE FUNCTION private.cosmic_note_json(n cosmic_notes, _viewer uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with s as (
    select count(*) filter (where r.helpful) as yes, count(*) filter (where not r.helpful) as no,
           count(distinct p.species) filter (where r.helpful) as lineages
      from public.cosmic_note_ratings r join public.profiles p on p.id = r.user_id where r.note_id = n.id)
  select jsonb_build_object('id', n.id, 'kind', n.kind, 'body', n.body, 'source_url', n.source_url, 'created_at', n.created_at,
    'helpful', s.yes, 'not_helpful', s.no, 'shown', s.yes >= 3 and s.yes >= 2 * s.no and s.lineages >= 2,
    'mine', n.author_id = _viewer, 'my_rating', (select r.helpful from public.cosmic_note_ratings r where r.note_id = n.id and r.user_id = _viewer))
  from s;
$function$
;
CREATE OR REPLACE FUNCTION private.publish_scheduled()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; tid uuid; done integer := 0;
begin
  for r in select * from public.scheduled_transmissions where status = 'pending' and publish_at <= now() order by publish_at limit 200 for update skip locked loop
    begin
      if not private.is_active_user(r.author_id) then raise exception 'account not active'; end if;
      if r.community_id is not null and not exists (select 1 from public.community_members m where m.community_id = r.community_id and m.user_id = r.author_id) then
        raise exception 'no longer a member of the community'; end if;
      insert into public.transmissions (author_id, content, media_urls, media_alt, frequency_tag, visibility, community_id, post_type)
      values (r.author_id, r.content, r.media_urls, r.media_alt, r.frequency_tag::public.frequency_tag_type, r.visibility, r.community_id,
              case when cardinality(r.media_urls) = 0 then 'text' when exists (select 1 from unnest(r.media_urls) u where u ~* '\.(mp4|webm|mov)(\?|$)') then 'video' else 'image' end)
      returning id into tid;
      update public.scheduled_transmissions set status = 'published', transmission_id = tid where id = r.id;
      done := done + 1;
    exception when others then
      update public.scheduled_transmissions set status = 'failed', error = left(sqlerrm, 200) where id = r.id;
    end;
  end loop;
  return done;
end $function$
;
CREATE OR REPLACE FUNCTION public.bump_ai_usage(_kind text, _daily_cap integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  _uid uuid := auth.uid();
  _n   int;
begin
  if _uid is null then
    return false;
  end if;
  insert into public.ai_usage (user_id, kind, count)
    values (_uid, _kind, 1)
  on conflict (user_id, day, kind)
    do update set count = ai_usage.count + 1
  returning ai_usage.count into _n;
  return _n <= greatest(_daily_cap, 0);
end $function$
;
CREATE OR REPLACE FUNCTION public.create_gathering(_title text, _description text, _starts_at timestamp with time zone, _ends_at timestamp with time zone, _mode text, _place text, _link_url text, _cover_url text, _species text, _capacity integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := auth.uid(); n bigint; gid uuid;
begin
  if v is null or not private.is_active_user(v) then raise exception 'sign in to host a gathering' using errcode = '42501'; end if;
  if _starts_at is null or _starts_at < now() - interval '5 minutes' or _starts_at > now() + interval '365 days' then
    raise exception 'choose a start time within the next year' using errcode = '22023'; end if;
  if _species is not null and _species <> all (enum_range(null::public.species_type)::text[]) then raise exception 'invalid lineage' using errcode = '22023'; end if;
  select count(*) into n from public.gatherings where host_id = v and created_at > now() - interval '24 hours';
  perform private.rate_limit('gatherings', n, 5);
  insert into public.gatherings (host_id, title, description, starts_at, ends_at, mode, place, link_url, cover_url, species, capacity)
  values (v, btrim(_title), nullif(btrim(coalesce(_description, '')), ''), _starts_at, _ends_at, coalesce(_mode, 'online'),
          nullif(btrim(coalesce(_place, '')), ''), nullif(btrim(coalesce(_link_url, '')), ''), _cover_url, _species, _capacity)
  returning id into gid;
  insert into public.gathering_rsvps (gathering_id, user_id, status) values (gid, v, 'going');
  return gid;
end $function$
;
CREATE OR REPLACE FUNCTION public.get_gathering(_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.gathering_json(g, (select auth.uid())) from public.gatherings g
   where g.id = _id and not private.is_blocked_pair((select auth.uid()), g.host_id);
$function$
;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  );
$function$
;
CREATE OR REPLACE FUNCTION public.is_admin(_uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.has_role(_uid, array['super_admin','admin'])
     and (_uid is distinct from (select auth.uid()) or private.mfa_ok());
$function$
;
CREATE OR REPLACE FUNCTION public.rate_cosmic_note(_note uuid, _helpful boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := auth.uid(); row public.cosmic_notes;
begin
  if v is null or not private.is_active_user(v) then raise exception 'sign in to rate' using errcode = '42501'; end if;
  select * into row from public.cosmic_notes where id = _note;
  if not found then raise exception 'note not found' using errcode = 'P0002'; end if;
  if row.author_id = v then raise exception 'you can''t rate your own note' using errcode = '22023'; end if;
  if _helpful is null then delete from public.cosmic_note_ratings where note_id = _note and user_id = v;
  else insert into public.cosmic_note_ratings (note_id, user_id, helpful) values (_note, v, _helpful)
       on conflict (note_id, user_id) do update set helpful = excluded.helpful, created_at = now();
  end if;
  return private.cosmic_note_json(row, v);
end $function$
;
CREATE OR REPLACE FUNCTION public.record_learning(_ref text, _kind text, _score integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := (select auth.uid()); pts int; today int; inserted boolean := false;
begin
  if uid is null then raise exception 'auth required' using errcode = '28000'; end if;
  if _kind not in ('read', 'quiz') then raise exception 'bad kind'; end if;
  if _ref !~ '^(wire|archive|timeline|lesson|atlas):[A-Za-z0-9_.:-]{1,120}$' then raise exception 'bad ref'; end if;
  if split_part(_ref, ':', 1) in ('wire', 'archive', 'timeline') and not exists (select 1 from public.briefs where ref = _ref and status = 'done') then
    raise exception 'unknown piece';
  end if;
  pts := case when _kind = 'read' then 1 else 2 * greatest(0, least(coalesce(_score, 0), 3)) end;
  select coalesce(sum(points), 0) into today from public.learning_events where user_id = uid and created_at >= date_trunc('day', now());
  pts := greatest(0, least(pts, 30 - today));
  insert into public.learning_events (user_id, ref, kind, points, score)
  values (uid, _ref, _kind, pts, case when _kind = 'quiz' then greatest(0, least(coalesce(_score, 0), 3)) end)
  on conflict do nothing returning true into inserted;
  return public.my_learning() || jsonb_build_object('awarded', case when inserted then pts else 0 end, 'new', coalesce(inserted, false));
end $function$
;
CREATE OR REPLACE FUNCTION public.schedule_transmission(_content text, _media_urls text[], _media_alt text[], _frequency_tag text, _visibility text, _community_id uuid, _publish_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := auth.uid(); n bigint; sid uuid;
begin
  if v is null or not private.is_active_user(v) then raise exception 'sign in to schedule' using errcode = '42501'; end if;
  if _publish_at is null or _publish_at < now() + interval '1 minute' or _publish_at > now() + interval '180 days' then
    raise exception 'choose a time between a minute and 180 days from now' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(_content, ''))) = 0 and cardinality(coalesce(_media_urls, '{}')) = 0 then raise exception 'add text or media' using errcode = '22023'; end if;
  if exists (select 1 from unnest(coalesce(_media_urls, '{}')) u where u !~ '^https://') then raise exception 'invalid media' using errcode = '22023'; end if;
  select count(*) into n from public.scheduled_transmissions where author_id = v and status = 'pending';
  perform private.rate_limit('scheduled transmissions', n, 50);
  insert into public.scheduled_transmissions (author_id, content, media_urls, media_alt, frequency_tag, visibility, community_id, publish_at)
  values (v, coalesce(_content, ''), coalesce(_media_urls, '{}'), coalesce(_media_alt, '{}'), _frequency_tag, coalesce(_visibility, 'public'), _community_id, _publish_at)
  returning id into sid;
  return sid;
end $function$
;

drop function if exists private.require_own_media(text[], text[]);
drop function if exists private.own_media(text);
delete from public.app_settings where key in ('limits.uploads_per_day', 'media.public_origin');
