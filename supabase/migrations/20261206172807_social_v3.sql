-- Social v3: Gatherings (events), scheduled transmissions, Cosmic Notes (community context on posts).
-- All reads and writes go through SECURITY DEFINER RPCs that check auth.uid(); tables have RLS on and no direct
-- grants. Additive only. Rollback: supabase/rollback/20261206180000_social_v3.down.sql

-- ───────────────────────────── Gatherings ─────────────────────────────
create table if not exists public.gatherings (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 90),
  description text check (description is null or char_length(description) <= 2000),
  starts_at timestamptz not null,
  ends_at timestamptz,
  mode text not null default 'online' check (mode in ('online', 'in_person')),
  place text check (place is null or char_length(place) <= 140),
  link_url text check (link_url is null or link_url ~ '^https://'),
  cover_url text check (cover_url is null or cover_url ~ '^https://'),
  species text check (species is null or species ~ '^[a-z_]{2,32}$'),
  capacity integer check (capacity is null or capacity between 1 and 10000),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  check (ends_at is null or ends_at > starts_at)
);
create index if not exists idx_gatherings_upcoming on public.gatherings (starts_at) where cancelled_at is null;
create index if not exists idx_gatherings_host on public.gatherings (host_id, starts_at desc);
create table if not exists public.gathering_rsvps (
  gathering_id uuid not null references public.gatherings (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null check (status in ('going', 'interested')),
  created_at timestamptz not null default now(),
  primary key (gathering_id, user_id)
);
create index if not exists idx_gathering_rsvps_user on public.gathering_rsvps (user_id);
alter table public.gatherings enable row level security;
alter table public.gathering_rsvps enable row level security;
revoke all on public.gatherings, public.gathering_rsvps from public, anon, authenticated;

create or replace function private.gathering_json(g public.gatherings, _viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', g.id, 'title', g.title, 'description', g.description, 'starts_at', g.starts_at, 'ends_at', g.ends_at,
    'mode', g.mode, 'place', g.place, 'cover_url', g.cover_url, 'species', g.species, 'capacity', g.capacity,
    'cancelled', g.cancelled_at is not null, 'created_at', g.created_at,
    'host', private.pj(g.host_id), 'is_host', _viewer = g.host_id,
    'going', (select count(*) from public.gathering_rsvps r where r.gathering_id = g.id and r.status = 'going'),
    'interested', (select count(*) from public.gathering_rsvps r where r.gathering_id = g.id and r.status = 'interested'),
    'my_status', (select r.status from public.gathering_rsvps r where r.gathering_id = g.id and r.user_id = _viewer),
    -- The join link is shared only with the host and beings who are going.
    'link_url', case when _viewer = g.host_id or exists (select 1 from public.gathering_rsvps r where r.gathering_id = g.id and r.user_id = _viewer and r.status = 'going') then g.link_url end,
    'has_link', g.link_url is not null,
    'attendees', (select coalesce(jsonb_agg(private.pj(x.user_id)), '[]'::jsonb) from (
        select r.user_id from public.gathering_rsvps r where r.gathering_id = g.id and r.status = 'going' order by r.created_at limit 8) x)
  );
$$;

create or replace function public.get_gatherings(_scope text default 'upcoming', _limit integer default 30) returns jsonb
language sql stable security definer set search_path = '' as $$
  with v as (select (select auth.uid()) as uid),
  pick as (
    select g from public.gatherings g, v
     where not private.is_blocked_pair(v.uid, g.host_id)
       and exists (select 1 from public.profiles p where p.id = g.host_id and p.account_status = 'active')
       and case _scope
             when 'past' then g.starts_at < now() - interval '3 hours'
             when 'mine' then (g.host_id = v.uid or exists (select 1 from public.gathering_rsvps r where r.gathering_id = g.id and r.user_id = v.uid)) and g.starts_at > now() - interval '3 hours'
             else g.cancelled_at is null and coalesce(g.ends_at, g.starts_at + interval '2 hours') > now()
           end
     order by case when _scope = 'past' then -extract(epoch from g.starts_at) else extract(epoch from g.starts_at) end
     limit least(greatest(coalesce(_limit, 30), 1), 100))
  select coalesce(jsonb_agg(private.gathering_json(pick.g, v.uid) order by case when _scope = 'past' then -extract(epoch from (pick.g).starts_at) else extract(epoch from (pick.g).starts_at) end), '[]'::jsonb)
    from pick, v;
$$;

create or replace function public.get_gathering(_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.gathering_json(g, (select auth.uid())) from public.gatherings g
   where g.id = _id and not private.is_blocked_pair((select auth.uid()), g.host_id);
$$;

create or replace function public.create_gathering(_title text, _description text, _starts_at timestamptz, _ends_at timestamptz,
  _mode text, _place text, _link_url text, _cover_url text, _species text, _capacity integer) returns uuid
language plpgsql security definer set search_path = '' as $$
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
end $$;

create or replace function public.cancel_gathering(_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g record;
begin
  select * into g from public.gatherings where id = _id;
  if not found or g.host_id is distinct from auth.uid() then raise exception 'only the host can cancel' using errcode = '42501'; end if;
  update public.gatherings set cancelled_at = now() where id = _id and cancelled_at is null;
  perform private.notify(r.user_id, g.host_id, 'gathering', 'gathering', _id, jsonb_build_object('event', 'cancelled', 'title', g.title), 'gathering-cancel:' || _id)
     from public.gathering_rsvps r where r.gathering_id = _id;
end $$;

create or replace function public.rsvp_gathering(_id uuid, _status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := auth.uid(); g public.gatherings; going bigint;
begin
  if v is null or not private.is_active_user(v) then raise exception 'sign in to join' using errcode = '42501'; end if;
  select * into g from public.gatherings where id = _id for update;
  if not found or g.cancelled_at is not null then raise exception 'this gathering is not open' using errcode = 'P0002'; end if;
  if private.is_blocked_pair(v, g.host_id) then raise exception 'not available' using errcode = '42501'; end if;
  if _status is null then
    if v = g.host_id then raise exception 'hosts are always going' using errcode = '22023'; end if;
    delete from public.gathering_rsvps where gathering_id = _id and user_id = v;
  elsif _status in ('going', 'interested') then
    if _status = 'going' and g.capacity is not null then
      select count(*) into going from public.gathering_rsvps where gathering_id = _id and status = 'going' and user_id <> v;
      if going >= g.capacity then raise exception 'this gathering is full' using errcode = '22023'; end if;
    end if;
    insert into public.gathering_rsvps (gathering_id, user_id, status) values (_id, v, _status)
    on conflict (gathering_id, user_id) do update set status = excluded.status;
    if _status = 'going' then
      perform private.notify(g.host_id, v, 'gathering', 'gathering', _id, jsonb_build_object('event', 'going', 'title', g.title), 'gathering-going:' || _id || ':' || v);
    end if;
  else raise exception 'invalid status' using errcode = '22023';
  end if;
  return private.gathering_json(g, v);
end $$;

-- ───────────────────────── Scheduled transmissions ─────────────────────────
create table if not exists public.scheduled_transmissions (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  content text not null default '' check (char_length(content) <= 4000),
  media_urls text[] not null default '{}' check (cardinality(media_urls) <= 4),
  media_alt text[] not null default '{}',
  frequency_tag text,
  visibility text not null default 'public' check (visibility in ('public', 'followers')),
  community_id uuid references public.communities (id) on delete set null,
  publish_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'published', 'failed', 'cancelled')),
  transmission_id uuid references public.transmissions (id) on delete set null,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists idx_scheduled_due on public.scheduled_transmissions (publish_at) where status = 'pending';
create index if not exists idx_scheduled_author on public.scheduled_transmissions (author_id, publish_at);
alter table public.scheduled_transmissions enable row level security;
revoke all on public.scheduled_transmissions from public, anon, authenticated;
grant select on public.scheduled_transmissions to authenticated;
drop policy if exists scheduled_own_read on public.scheduled_transmissions;
create policy scheduled_own_read on public.scheduled_transmissions for select to authenticated using (author_id = (select auth.uid()));

create or replace function public.schedule_transmission(_content text, _media_urls text[], _media_alt text[], _frequency_tag text,
  _visibility text, _community_id uuid, _publish_at timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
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
end $$;

create or replace function public.cancel_scheduled_transmission(_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.scheduled_transmissions set status = 'cancelled' where id = _id and author_id = auth.uid() and status = 'pending';
$$;

-- Runs every minute (pg_cron). Publishes due rows as their author through the trusted writer path; the author must
-- still be active and still a member of the community, otherwise the row is marked failed with a reason.
create or replace function private.publish_scheduled() returns integer
language plpgsql security definer set search_path = '' as $$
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
end $$;

-- ───────────────────────────── Cosmic Notes ─────────────────────────────
-- Community context on a transmission ("lore", "evidence", "context"). A note is shown to everyone once at least
-- 3 beings rated it helpful, helpful ratings are at least twice the unhelpful ones, and the helpful raters come
-- from at least two different lineages — agreement across perspectives, not one tribe voting.
create table if not exists public.cosmic_notes (
  id uuid primary key default gen_random_uuid(),
  transmission_id uuid not null references public.transmissions (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'context' check (kind in ('context', 'lore', 'evidence')),
  body text not null check (char_length(btrim(body)) between 10 and 500),
  source_url text check (source_url is null or source_url ~ '^https://'),
  created_at timestamptz not null default now(),
  unique (transmission_id, author_id)
);
create table if not exists public.cosmic_note_ratings (
  note_id uuid not null references public.cosmic_notes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  helpful boolean not null,
  created_at timestamptz not null default now(),
  primary key (note_id, user_id)
);
alter table public.cosmic_notes enable row level security;
alter table public.cosmic_note_ratings enable row level security;
revoke all on public.cosmic_notes, public.cosmic_note_ratings from public, anon, authenticated;

create or replace function private.cosmic_note_json(n public.cosmic_notes, _viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with s as (
    select count(*) filter (where r.helpful) as yes, count(*) filter (where not r.helpful) as no,
           count(distinct p.species) filter (where r.helpful) as lineages
      from public.cosmic_note_ratings r join public.profiles p on p.id = r.user_id where r.note_id = n.id)
  select jsonb_build_object('id', n.id, 'kind', n.kind, 'body', n.body, 'source_url', n.source_url, 'created_at', n.created_at,
    'helpful', s.yes, 'not_helpful', s.no, 'shown', s.yes >= 3 and s.yes >= 2 * s.no and s.lineages >= 2,
    'mine', n.author_id = _viewer, 'my_rating', (select r.helpful from public.cosmic_note_ratings r where r.note_id = n.id and r.user_id = _viewer))
  from s;
$$;

create or replace function public.get_cosmic_notes(_transmission uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with v as (select (select auth.uid()) as uid)
  select coalesce(jsonb_agg(j order by (j->>'shown')::boolean desc, (j->>'helpful')::int desc), '[]'::jsonb) from (
    select private.cosmic_note_json(n, v.uid) j from public.cosmic_notes n, v
     where n.transmission_id = _transmission
       and exists (select 1 from public.transmissions t where t.id = _transmission and private.can_view_transmission(t.id, v.uid))
  ) x
  -- Signed-out viewers only see notes that are shown; signed-in beings also see notes that need ratings.
  where (select uid from v) is not null or (j->>'shown')::boolean;
$$;

create or replace function public.add_cosmic_note(_transmission uuid, _kind text, _body text, _source_url text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := auth.uid(); n bigint; row public.cosmic_notes;
begin
  if v is null or not private.is_active_user(v) then raise exception 'sign in to add context' using errcode = '42501'; end if;
  if not exists (select 1 from public.transmissions t where t.id = _transmission and t.deleted_at is null and private.can_view_transmission(t.id, v)) then
    raise exception 'transmission not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.transmissions t where t.id = _transmission and t.author_id = v) then raise exception 'add context to others'' transmissions' using errcode = '22023'; end if;
  select count(*) into n from public.cosmic_notes where author_id = v and created_at > now() - interval '24 hours';
  perform private.rate_limit('notes', n, 10);
  insert into public.cosmic_notes (transmission_id, author_id, kind, body, source_url)
  values (_transmission, v, coalesce(_kind, 'context'), btrim(_body), nullif(btrim(coalesce(_source_url, '')), ''))
  returning * into row;
  return private.cosmic_note_json(row, v);
end $$;

create or replace function public.rate_cosmic_note(_note uuid, _helpful boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
end $$;

-- ───────────────────────────── Grants ─────────────────────────────
revoke all on function public.get_gatherings(text, integer), public.get_gathering(uuid), public.get_cosmic_notes(uuid) from public;
grant execute on function public.get_gatherings(text, integer), public.get_gathering(uuid), public.get_cosmic_notes(uuid) to anon, authenticated;
revoke all on function public.create_gathering(text, text, timestamptz, timestamptz, text, text, text, text, text, integer), public.cancel_gathering(uuid),
  public.rsvp_gathering(uuid, text), public.schedule_transmission(text, text[], text[], text, text, uuid, timestamptz), public.cancel_scheduled_transmission(uuid),
  public.add_cosmic_note(uuid, text, text, text), public.rate_cosmic_note(uuid, boolean) from public, anon;
grant execute on function public.create_gathering(text, text, timestamptz, timestamptz, text, text, text, text, text, integer), public.cancel_gathering(uuid),
  public.rsvp_gathering(uuid, text), public.schedule_transmission(text, text[], text[], text, text, uuid, timestamptz), public.cancel_scheduled_transmission(uuid),
  public.add_cosmic_note(uuid, text, text, text), public.rate_cosmic_note(uuid, boolean) to authenticated;
revoke all on function private.publish_scheduled() from public, anon, authenticated;
