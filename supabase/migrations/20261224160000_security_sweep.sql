-- Security sweep, December 2026. Closes what the end-to-end review found (docs/03-security.md, findings 17-30).
--   1. poll votes: a vote must name an option of that same poll (one vote per being could be bypassed)
--   2. media: beings can only attach pictures and videos from their own Alienbook folder (no remote tracking pixels)
--   3. scheduled posts are published as their author, through the same rules as any other post
--   4. Cosmic Notes: rating never reveals a note on a post the rater cannot see; only established raters count
--   5. suspended accounts: no AI quota, no learning points, no uploads; daily upload cap
--   6. staff lookups answer only about the caller
--   7. scheduled Edge Functions: a secret kept in Vault, sent by cron and checked by the function
--   8. privileges: no write or maintenance rights without a policy that uses them, now and for future tables
-- Safe to run whether or not 20261223200000 … 20261224040000 are applied, and safe to run twice.
-- Rollback: supabase/rollback/20261224160000_security_sweep.down.sql

-- ── 1. poll votes ───────────────────────────────────────────────────────
delete from public.poll_votes v using public.poll_options o where o.id = v.option_id and o.poll_id <> v.poll_id;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'poll_options_id_poll_key') then
    alter table public.poll_options add constraint poll_options_id_poll_key unique (id, poll_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'poll_votes_option_of_poll_fkey') then
    alter table public.poll_votes add constraint poll_votes_option_of_poll_fkey
      foreign key (option_id, poll_id) references public.poll_options (id, poll_id) on delete cascade;
  end if;
end $$;
drop policy if exists "poll_votes: vote on visible open polls" on public.poll_votes;
create policy "poll_votes: vote on visible open polls" on public.poll_votes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.polls p join public.poll_options o on o.poll_id = p.id
     where p.id = poll_votes.poll_id and o.id = poll_votes.option_id
       and (p.closes_at is null or p.closes_at > now())
       and private.can_view_transmission(p.transmission_id, (select auth.uid()))));

-- ── 2. media from the being's own folder only ───────────────────────────
-- private.request_public_host() prefers this setting over the request's own headers. Read it from the pictures the
-- server itself stored for Guide profiles; a new or local database has none and keeps using the request host.
insert into public.app_settings (key, value, is_public, description)
select 'media.public_origin', to_jsonb(x.origin), false, 'The only origin beings may attach media from'
  from (select substring(avatar_url from '^https://[a-z0-9]{20}\.supabase\.co') as origin
          from public.profiles where is_demo and avatar_url ~ '^https://[a-z0-9]{20}\.supabase\.co/storage/v1/object/public/profile-images/'
         group by 1 order by count(*) desc limit 1) x
on conflict (key) do nothing;

create or replace function private.own_media(_url text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare uid text := (select auth.uid())::text; m text[]; expected text := private.request_public_host();
begin
  if uid is null or _url is null or char_length(_url) > 2048 then return false; end if;
  m := regexp_match(_url, '^(https?)://([A-Za-z0-9.-]+)(?::[0-9]+)?/storage/v1/object/public/(post-media|profile-images)/([0-9a-f-]{36})/([A-Za-z0-9._-]+)$');
  if m is null or m[4] <> uid then return false; end if;
  if expected is not null and lower(m[2]) <> expected then return false; end if;
  if m[1] = 'http' and lower(m[2]) not in ('127.0.0.1', 'localhost') then return false; end if;
  return exists (select 1 from storage.objects o where o.bucket_id = m[3] and o.name = m[4] || '/' || m[5]);
end $$;
revoke all on function private.own_media(text) from public, anon;
grant execute on function private.own_media(text) to authenticated;

-- Media already on the row (_kept) stays valid: editing the text of a post never breaks its pictures.
create or replace function private.require_own_media(_urls text[], _kept text[] default '{}') returns void
language plpgsql stable set search_path = '' as $$
begin
  if exists (select 1 from unnest(coalesce(_urls, '{}')) u
              where u is null or not (u = any(coalesce(_kept, '{}')) or private.own_media(u))) then
    raise exception 'media must be uploaded to Alienbook' using errcode = '22023';
  end if;
end $$;
revoke all on function private.require_own_media(text[], text[]) from public, anon;
grant execute on function private.require_own_media(text[], text[]) to authenticated;

-- Runs after the existing BEFORE triggers (names sort alphabetically). Server-side writers (Guides, studio) are trusted.
create or replace function private.own_media_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  if tg_table_name = 'transmissions' then
    if tg_op = 'INSERT' then perform private.require_own_media(new.media_urls);
    else perform private.require_own_media(new.media_urls, old.media_urls); end if;
  elsif tg_table_name = 'profiles' then
    if new.avatar_url is distinct from old.avatar_url and nullif(new.avatar_url, '') is not null then perform private.require_own_media(array[new.avatar_url]); end if;
    if new.banner_url is distinct from old.banner_url and nullif(new.banner_url, '') is not null then perform private.require_own_media(array[new.banner_url]); end if;
  elsif tg_table_name = 'avatars' then
    if new.aura_card_url is not null then
      if tg_op = 'INSERT' then perform private.require_own_media(array[new.aura_card_url]);
      else perform private.require_own_media(array[new.aura_card_url], array[old.aura_card_url]); end if;
    end if;
  end if;
  return new;
end $$;
revoke all on function private.own_media_guard() from public, anon, authenticated;
drop trigger if exists transmissions_own_media on public.transmissions;
create trigger transmissions_own_media before insert or update of media_urls on public.transmissions for each row execute function private.own_media_guard();
drop trigger if exists profiles_own_media on public.profiles;
create trigger profiles_own_media before update of avatar_url, banner_url on public.profiles for each row execute function private.own_media_guard();
drop trigger if exists avatars_own_media on public.avatars;
create trigger avatars_own_media before insert or update of aura_card_url on public.avatars for each row execute function private.own_media_guard();

create or replace function public.create_gathering(_title text, _description text, _starts_at timestamptz, _ends_at timestamptz,
  _mode text, _place text, _link_url text, _cover_url text, _species text, _capacity integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := auth.uid(); n bigint; gid uuid;
begin
  if v is null or not private.is_active_user(v) then raise exception 'sign in to host a gathering' using errcode = '42501'; end if;
  if _starts_at is null or _starts_at < now() - interval '5 minutes' or _starts_at > now() + interval '365 days' then
    raise exception 'choose a start time within the next year' using errcode = '22023'; end if;
  if _species is not null and _species <> all (enum_range(null::public.species_type)::text[]) then raise exception 'invalid lineage' using errcode = '22023'; end if;
  if _cover_url is not null then perform private.require_own_media(array[_cover_url]); end if;
  select count(*) into n from public.gatherings where host_id = v and created_at > now() - interval '24 hours';
  perform private.rate_limit('gatherings', n, 5);
  insert into public.gatherings (host_id, title, description, starts_at, ends_at, mode, place, link_url, cover_url, species, capacity)
  values (v, btrim(_title), nullif(btrim(coalesce(_description, '')), ''), _starts_at, _ends_at, coalesce(_mode, 'online'),
          nullif(btrim(coalesce(_place, '')), ''), nullif(btrim(coalesce(_link_url, '')), ''), _cover_url, _species, _capacity)
  returning id into gid;
  insert into public.gathering_rsvps (gathering_id, user_id, status) values (gid, v, 'going');
  return gid;
end $$;

-- A gathering of a suspended or deleted host is hidden from direct links too, as it already is from the lists.
create or replace function public.get_gathering(_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.gathering_json(g, (select auth.uid())) from public.gatherings g
   where g.id = _id and not private.is_blocked_pair((select auth.uid()), g.host_id)
     and (g.host_id = (select auth.uid()) or exists (select 1 from public.profiles p where p.id = g.host_id and p.account_status = 'active'));
$$;

-- ── 3. scheduled posts ──────────────────────────────────────────────────
create or replace function public.schedule_transmission(_content text, _media_urls text[], _media_alt text[], _frequency_tag text,
  _visibility text, _community_id uuid, _publish_at timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := auth.uid(); n bigint; sid uuid;
begin
  if v is null or not private.is_active_user(v) then raise exception 'sign in to schedule' using errcode = '42501'; end if;
  if _publish_at is null or _publish_at < now() + interval '1 minute' or _publish_at > now() + interval '180 days' then
    raise exception 'choose a time between a minute and 180 days from now' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(_content, ''))) = 0 and cardinality(coalesce(_media_urls, '{}')) = 0 then raise exception 'add text or media' using errcode = '22023'; end if;
  if char_length(coalesce(_content, '')) > private.setting_int('content.max_post_chars', 2200) then raise exception 'transmission is too long' using errcode = '22001'; end if;
  if cardinality(coalesce(_media_urls, '{}')) > 4 then raise exception 'at most 4 media items per transmission' using errcode = '22023'; end if;
  if _frequency_tag is not null and _frequency_tag <> all (enum_range(null::public.frequency_tag_type)::text[]) then raise exception 'invalid frequency' using errcode = '22023'; end if;
  if coalesce(_visibility, 'public') not in ('public', 'followers') then raise exception 'invalid audience' using errcode = '22023'; end if;
  if _community_id is not null and (private.is_community_banned(_community_id, v) or not private.is_community_member(_community_id, v)) then
    raise exception 'join the community to post in it' using errcode = '42501'; end if;
  perform private.require_own_media(_media_urls);
  perform pg_advisory_xact_lock(hashtextextended('schedule:' || v::text, 0));
  select count(*) into n from public.scheduled_transmissions where author_id = v and status = 'pending';
  perform private.rate_limit('scheduled transmissions', n, 50);
  insert into public.scheduled_transmissions (author_id, content, media_urls, media_alt, frequency_tag, visibility, community_id, publish_at)
  values (v, coalesce(_content, ''), coalesce(_media_urls, '{}'), coalesce(_media_alt, '{}'), coalesce(_frequency_tag, 'StarMessage'), coalesce(_visibility, 'public'), _community_id, _publish_at)
  returning id into sid;
  return sid;
end $$;

-- Runs as the database owner (pg_cron) and writes each post AS its author: row security, column privileges and the
-- posting triggers (length, rate limits, community bans, own media) apply exactly as they do in the app.
-- Not SECURITY DEFINER on purpose: Postgres refuses to change role inside a definer function.
create or replace function private.publish_scheduled() returns integer
language plpgsql set search_path = '' as $$
declare r public.scheduled_transmissions; sid uuid; tid uuid; done integer := 0;
begin
  for sid in select unnest(array(select id from public.scheduled_transmissions where status = 'pending' and publish_at <= now() order by publish_at limit 200)) loop
    select * into r from public.scheduled_transmissions where id = sid and status = 'pending' for update skip locked;
    continue when not found;
    begin
      tid := gen_random_uuid();
      perform set_config('request.jwt.claims', json_build_object('sub', r.author_id, 'role', 'authenticated', 'aal', 'aal1')::text, true);
      perform set_config('role', 'authenticated', true);
      insert into public.transmissions (id, author_id, content, media_urls, media_alt, frequency_tag, visibility, community_id, post_type)
      values (tid, r.author_id, r.content, r.media_urls, r.media_alt, coalesce(r.frequency_tag, 'StarMessage')::public.frequency_tag_type, r.visibility, r.community_id,
              case when cardinality(r.media_urls) = 0 then 'text' when exists (select 1 from unnest(r.media_urls) u where u ~* '\.(mp4|webm|mov)(\?|$)') then 'video' else 'image' end);
      perform set_config('role', 'none', true);
      perform set_config('request.jwt.claims', '', true);
      update public.scheduled_transmissions set status = 'published', transmission_id = tid where id = r.id;
      done := done + 1;
    exception when others then           -- the failed block's role and claims are rolled back with it
      update public.scheduled_transmissions set status = 'failed', error = left(sqlerrm, 200) where id = r.id;
    end;
  end loop;
  return done;
end $$;
revoke all on function private.publish_scheduled() from public, anon, authenticated;

-- ── 4. Cosmic Notes ─────────────────────────────────────────────────────
create or replace function private.cosmic_note_json(n public.cosmic_notes, _viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with s as (
    select count(*) filter (where r.helpful) as yes, count(*) filter (where not r.helpful) as no,
           count(distinct p.species) filter (where r.helpful) as lineages
      from public.cosmic_note_ratings r join public.profiles p on p.id = r.user_id
     where r.note_id = n.id and private.is_established_reporter(r.user_id))      -- fresh accounts can rate, but don't decide
  select jsonb_build_object('id', n.id, 'kind', n.kind, 'body', n.body, 'source_url', n.source_url, 'created_at', n.created_at,
    'helpful', s.yes, 'not_helpful', s.no, 'shown', s.yes >= 3 and s.yes >= 2 * s.no and s.lineages >= 2,
    'mine', n.author_id = _viewer, 'my_rating', (select r.helpful from public.cosmic_note_ratings r where r.note_id = n.id and r.user_id = _viewer))
  from s;
$$;
revoke all on function private.cosmic_note_json(public.cosmic_notes, uuid) from public, anon, authenticated;

create or replace function public.rate_cosmic_note(_note uuid, _helpful boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := auth.uid(); row public.cosmic_notes;
begin
  if v is null or not private.is_active_user(v) then raise exception 'sign in to rate' using errcode = '42501'; end if;
  select * into row from public.cosmic_notes where id = _note;
  if not found or not private.can_view_transmission(row.transmission_id, v) then raise exception 'note not found' using errcode = 'P0002'; end if;
  if row.author_id = v then raise exception 'you can''t rate your own note' using errcode = '22023'; end if;
  if _helpful is null then delete from public.cosmic_note_ratings where note_id = _note and user_id = v;
  else insert into public.cosmic_note_ratings (note_id, user_id, helpful) values (_note, v, _helpful)
       on conflict (note_id, user_id) do update set helpful = excluded.helpful, created_at = now();
  end if;
  return private.cosmic_note_json(row, v);
end $$;

-- ── 5. suspended accounts, quotas and uploads ───────────────────────────
create or replace function public.bump_ai_usage(_kind text, _daily_cap integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare _uid uuid := (select auth.uid()); _n int;
begin
  if _uid is null or _kind is null or _kind not in ('ali', 'translate', 'link_preview') or not private.is_active_user(_uid) then return false; end if;
  insert into public.ai_usage as a (user_id, kind, count) values (_uid, _kind, 1)
  on conflict (user_id, day, kind) do update set count = a.count + 1
  returning a.count into _n;
  return _n <= greatest(_daily_cap, 0);
end $$;

create or replace function public.record_learning(_ref text, _kind text, _score integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); pts int; today int; inserted boolean := false;
begin
  if uid is null then raise exception 'auth required' using errcode = '28000'; end if;
  if not private.is_active_user(uid) then raise exception 'account is not active' using errcode = '42501'; end if;
  if _kind is null or _kind not in ('read', 'quiz') then raise exception 'bad kind'; end if;
  if _ref is null or _ref !~ '^(wire|archive|timeline|lesson|atlas):[A-Za-z0-9_.:-]{1,120}$' then raise exception 'bad ref'; end if;
  if split_part(_ref, ':', 1) in ('wire', 'archive', 'timeline') and not exists (select 1 from public.briefs where ref = _ref and status = 'done') then
    raise exception 'unknown piece';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('learning:' || uid::text, 0));   -- parallel calls cannot pass the daily cap
  pts := case when _kind = 'read' then 1 else 2 * greatest(0, least(coalesce(_score, 0), 3)) end;
  select coalesce(sum(points), 0) into today from public.learning_events where user_id = uid and created_at >= date_trunc('day', now());
  pts := greatest(0, least(pts, 30 - today));
  insert into public.learning_events (user_id, ref, kind, points, score)
  values (uid, _ref, _kind, pts, case when _kind = 'quiz' then greatest(0, least(coalesce(_score, 0), 3)) end)
  on conflict do nothing returning true into inserted;
  return public.my_learning() || jsonb_build_object('awarded', case when inserted then pts else 0 end, 'new', coalesce(inserted, false));
end $$;

insert into public.app_settings (key, value, is_public, description)
values ('limits.uploads_per_day', '200', false, 'Files one being can upload to one folder in 24 hours')
on conflict (key) do nothing;

-- _prefix is the caller's own folder ("<uid>/", or "<conversation>/<uid>/" in chat). The range uses storage's
-- (bucket_id, name) index, so the check stays cheap as storage grows.
create or replace function private.can_upload(_bucket text, _prefix text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active_user((select auth.uid()))
     and (select count(*) from storage.objects o
           where o.bucket_id = _bucket and o.name collate "C" >= _prefix and o.name collate "C" < left(_prefix, -1) || '0'   -- '0' follows '/'
             and o.created_at > now() - interval '24 hours') < private.setting_int('limits.uploads_per_day', 200);
$$;
revoke all on function private.can_upload(text, text) from public, anon;
grant execute on function private.can_upload(text, text) to authenticated;

drop policy if exists "post-media owner insert" on storage.objects;
create policy "post-media owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select private.can_upload('post-media', (select auth.uid())::text || '/')));
drop policy if exists "profile-images owner insert" on storage.objects;
create policy "profile-images owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select private.can_upload('profile-images', (select auth.uid())::text || '/')));
drop policy if exists "profile-images owner update" on storage.objects;
create policy "profile-images owner update" on storage.objects for update to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_active_user((select auth.uid()))));
drop policy if exists "chat-media: member write" on storage.objects;
create policy "chat-media: member write" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-media' and (storage.foldername(name))[2] = (select auth.uid())::text
              and public.is_conversation_member(((storage.foldername(name))[1])::uuid, (select auth.uid()))
              and private.can_upload('chat-media', (storage.foldername(name))[1] || '/' || (select auth.uid())::text || '/'));

-- ── 6. staff lookups answer only about the caller ───────────────────────
-- Server-side callers (service_role, cron) carry no being's token and keep the full answer.
create or replace function public.has_role(_user_id uuid, _role public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select (_user_id = (select auth.uid()) or coalesce((select auth.role()), '') not in ('anon', 'authenticated'))
     and exists (select 1 from public.user_roles r where r.user_id = _user_id and r.role = _role);
$$;
create or replace function public.is_admin(_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (_uid = (select auth.uid()) or coalesce((select auth.role()), '') not in ('anon', 'authenticated'))
     and private.has_role(_uid, array['super_admin','admin'])
     and (_uid is distinct from (select auth.uid()) or private.mfa_ok());
$$;

-- ── 7. scheduled Edge Functions ─────────────────────────────────────────
-- The secret is generated here, lives only in Vault, and is never written to the repository or to a function's settings.
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret', 'Sent by pg_cron to Edge Functions that only the scheduler may call');
  end if;
end $$;
create or replace function private.cron_headers() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'));
$$;
revoke all on function private.cron_headers() from public, anon, authenticated;
create or replace function public.check_cron_secret(_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select extensions.digest(decrypted_secret, 'sha256') = extensions.digest(_secret, 'sha256')
                     from vault.decrypted_secrets where name = 'cron_secret'), false);
$$;
revoke all on function public.check_cron_secret(text) from public, anon, authenticated;
grant execute on function public.check_cron_secret(text) to service_role;

do $$ declare j record; begin
  for j in select jobid, command from cron.job
            where command ~ '/functions/v1/(brief-writer|cosmos-ingest|wire|kit-covers|bootstrap-art)''' and command !~ 'cron_headers' loop
    perform cron.alter_job(j.jobid, command := regexp_replace(j.command, '(headers\s*:=\s*''[^'']*''::jsonb)', '\1 || private.cron_headers()'));
  end loop;
end $$;
-- One-time art generator: off unless someone is running it.
update public.app_settings set value = 'false' where key = 'features.bootstrap_art' and value <> 'false';

-- ── 8. privileges ───────────────────────────────────────────────────────
-- Keep a write privilege only where a policy can use it. Column-level grants of tables beings edit are untouched.
do $$
declare t record; _cmd text; maint text := case when current_setting('server_version_num')::int >= 170000 then ', maintain' else '' end;
begin
  for t in select c.oid, c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm') and c.relowner = 'postgres'::regrole loop
    execute format('revoke insert, update, delete, truncate, references, trigger%s on public.%I from anon', maint, t.relname);
    execute format('revoke truncate, references, trigger%s on public.%I from authenticated', maint, t.relname);
    foreach _cmd in array array['INSERT', 'UPDATE', 'DELETE'] loop
      if has_table_privilege('authenticated', t.oid, _cmd)
         and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.relname and p.cmd in (_cmd, 'ALL') and p.roles && array['authenticated', 'public']::name[]) then
        execute format('revoke %s on public.%I from authenticated', _cmd, t.relname);
      end if;
    end loop;
  end loop;
end $$;
-- Profiles are created by the sign-up trigger and removed with the account, never by the browser.
revoke insert, delete on public.profiles from authenticated;
drop policy if exists profiles_insert on public.profiles;

-- Internal helpers: called by definer functions, triggers and cron only.
do $$ declare f text; begin
  foreach f in array array['private.credit_balance(uuid)', 'private.credit_karma_sweep()', 'private.brief_requeue()', 'private.wire_brief_queue()',
                           'private.credits_welcome()', 'private.gathering_json(public.gatherings,uuid)', 'private.link_topics(text)'] loop
    if to_regprocedure(f) is not null then execute format('revoke execute on function %s from public, anon, authenticated', to_regprocedure(f)); end if;
  end loop;
end $$;

-- New tables start read-only for the API roles (row security still decides what is read); writes need an explicit grant.
alter default privileges for role postgres in schema public revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;
do $$ begin
  if current_setting('server_version_num')::int >= 170000 then
    execute 'alter default privileges for role postgres in schema public revoke maintain on tables from anon, authenticated';
  end if;
end $$;
alter default privileges for role postgres in schema public revoke usage, update on sequences from anon;
