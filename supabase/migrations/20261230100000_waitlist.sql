-- Waitlist for the opening. Anyone can join with an email; nobody is let in automatically. Staff let people in when they
-- choose. While registration.waitlist_only is on, only an email that was let in can create an account, and the website
-- (src/middleware.ts) shows the waitlist to everyone who is not a member. The switch is installed OFF.
-- Rollback: supabase/rollback/20261230100000_waitlist.down.sql

insert into public.app_settings (key, value, is_public, description) values
  ('registration.waitlist_only', 'false', true, 'Lock the site: visitors see the waitlist, and only emails let in from it can create an account. Members are not affected')
on conflict (key) do nothing;

-- Everything lives in the private schema: no API role can read an email, only the functions below.
create table if not exists private.waitlist (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  email text not null unique check (email = lower(email) and char_length(email) between 6 and 254),
  token uuid not null unique default gen_random_uuid(),        -- opens the person's own status, kept in their browser
  code text not null unique,                                   -- their share link
  invited_by uuid references private.waitlist(id) on delete set null,
  friends integer not null default 0,                          -- friends who joined and count
  score bigint not null default 0,                             -- place in line: lower comes first
  source text check (char_length(source) <= 80),
  ip_hash text,
  created_at timestamptz not null default now(),
  approved_at timestamptz
);
create index if not exists waitlist_line on private.waitlist (score, seq) where approved_at is null;
create index if not exists waitlist_invited_by on private.waitlist (invited_by) where invited_by is not null;
alter table private.waitlist enable row level security;
revoke all on private.waitlist from public, anon, authenticated;

-- Join attempts per address in the last hour. The address is stored only as a salted hash.
create table if not exists private.waitlist_hits (ip_hash text not null, at timestamptz not null default now());
create index if not exists waitlist_hits_ip on private.waitlist_hits (ip_hash, at);
create index if not exists waitlist_hits_at on private.waitlist_hits (at);
alter table private.waitlist_hits enable row level security;
revoke all on private.waitlist_hits from public, anon, authenticated;
create table if not exists private.waitlist_salt (one boolean primary key default true check (one), salt text not null default gen_random_uuid()::text || gen_random_uuid()::text);
insert into private.waitlist_salt default values on conflict do nothing;
alter table private.waitlist_salt enable row level security;
revoke all on private.waitlist_salt from public, anon, authenticated;

create or replace function private.waitlist_ip() returns text
language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to((select salt from private.waitlist_salt) || coalesce(nullif(h ->> 'cf-connecting-ip', ''), nullif(btrim(split_part(h ->> 'x-forwarded-for', ',', 1)), ''), 'unknown'), 'utf8')), 'hex')
    from (select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb h) x;
$$;

create or replace function private.waitlist_json(w private.waitlist) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('approved', w.approved_at is not null, 'email', w.email, 'code', w.code, 'friends', w.friends,
    'place', case when w.approved_at is null then (select count(*) + 1 from private.waitlist o where o.approved_at is null and (o.score, o.seq) < (w.score, w.seq)) end);
$$;

-- ─────────────── visitors ───────────────
create or replace function public.waitlist_join(_email text, _ref text default null, _source text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  e text := lower(btrim(coalesce(_email, ''))); ip text := private.waitlist_ip(); w private.waitlist; r private.waitlist; c text; i integer;
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
begin
  if char_length(e) > 254 or e !~ '^[^\s@<>",;:()]+@[^\s@<>",;:()]+\.[^\s@<>",;:().]{2,}$' then
    raise exception 'Enter a valid email address.' using errcode = '22023';
  end if;
  delete from private.waitlist_hits where at < now() - interval '1 hour';
  perform private.rate_limit('sign-ups from this connection', (select count(*) from private.waitlist_hits where ip_hash = ip and at > now() - interval '1 hour'), 40);
  insert into private.waitlist_hits (ip_hash) values (ip);

  select * into r from private.waitlist where code = lower(nullif(btrim(coalesce(_ref, '')), ''));
  loop
    c := '';
    for i in 1 .. 8 loop c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1); end loop;
    exit when not exists (select 1 from private.waitlist where code = c);
  end loop;
  insert into private.waitlist (email, code, invited_by, source, ip_hash)
  values (e, c, r.id, nullif(left(btrim(coalesce(_source, '')), 80), ''), ip)
  on conflict (email) do nothing returning * into w;
  -- Someone else's email must not open their status, so a second try only says that it is on the list.
  if w.id is null then return jsonb_build_object('already', true); end if;
  update private.waitlist set score = w.seq where id = w.id returning * into w;

  -- A friend moves the person who shared the link up ten places. Sign-ups from their own connection do not count, and
  -- one connection counts at most three times for the same person.
  if r.id is not null and r.ip_hash is distinct from ip
     and (select count(*) from private.waitlist x where x.invited_by = r.id and x.ip_hash = ip) <= 3 then
    update private.waitlist set friends = friends + 1, score = score - 10 where id = r.id;
  end if;
  return private.waitlist_json(w) || jsonb_build_object('token', w.token);
end $$;

create or replace function public.waitlist_status(_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.waitlist_json(w) from private.waitlist w where w.token = _token;
$$;

create or replace function public.waitlist_leave(_token uuid) returns boolean
language sql security definer set search_path = '' as $$
  with gone as (delete from private.waitlist where token = _token returning 1) select exists (select 1 from gone);
$$;

-- ─────────────── staff ───────────────
create or replace function public.admin_waitlist(_q text default null, _filter text default 'waiting', _offset integer default 0, _limit integer default 50) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin']); q text := nullif(lower(btrim(coalesce(_q, ''))), ''); items jsonb;
begin
  if _filter not in ('waiting', 'approved', 'joined') then raise exception 'unknown filter' using errcode = '22023'; end if;
  if char_length(q) > 100 then raise exception 'search is limited to 100 characters' using errcode = '22001'; end if;
  if q is not null then perform private.admin_audit('waitlist_search', 'waitlist', null, jsonb_build_object('query', q)); end if;
  with line as (
    select w.*, case when w.approved_at is null then row_number() over (partition by w.approved_at is null order by w.score, w.seq) end as place,
           exists (select 1 from auth.users u where u.email = w.email) as account
      from private.waitlist w
  ), page as (
    select * from line l
     where (q is null or l.email like '%' || private.like_escape(q) || '%')
       and case _filter when 'waiting' then l.approved_at is null when 'approved' then l.approved_at is not null and not l.account else l.approved_at is not null and l.account end
     order by l.place nulls last, l.approved_at desc, l.seq
     limit least(greatest(coalesce(_limit, 50), 1), 200) offset greatest(coalesce(_offset, 0), 0)
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email, 'place', place, 'friends', friends, 'source', source,
           'created_at', created_at, 'approved_at', approved_at, 'account', account) order by place nulls last, approved_at desc, seq), '[]'::jsonb) into items from page;
  return jsonb_build_object('items', items, 'locked', private.setting_bool('registration.waitlist_only', false),
    'counts', (select jsonb_build_object('total', count(*), 'waiting', count(*) filter (where w.approved_at is null),
        'approved', count(*) filter (where w.approved_at is not null and u.id is null), 'joined', count(*) filter (where w.approved_at is not null and u.id is not null),
        'today', count(*) filter (where w.created_at > now() - interval '24 hours'), 'by_friends', count(*) filter (where w.invited_by is not null))
      from private.waitlist w left join auth.users u on u.email = w.email and not u.is_sso_user),
    'sources', coalesce((select jsonb_agg(s) from (select coalesce(source, 'direct') as source, count(*) as n from private.waitlist group by 1 order by 2 desc, 1 limit 8) s), '[]'::jsonb));
end $$;

-- Lets people in (or back to waiting): the named ones, or the next N in line.
create or replace function public.admin_waitlist_set(_ids uuid[] default null, _next integer default null, _approved boolean default true) returns integer
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin']); n integer;
begin
  if (_ids is null) = (_next is null) or (_next is not null and (_next < 1 or not _approved)) then raise exception 'choose people, or how many to let in' using errcode = '22023'; end if;
  if _ids is null then select array_agg(id) into _ids from (select id from private.waitlist where approved_at is null order by score, seq limit _next) x; end if;
  update private.waitlist set approved_at = case when _approved then now() end
   where id = any(coalesce(_ids, '{}')) and (approved_at is null) = _approved;
  get diagnostics n = row_count;
  perform private.admin_audit(case when _approved then 'waitlist_let_in' else 'waitlist_put_back' end, 'waitlist', null, jsonb_build_object('people', n, 'next', _next));
  return n;
end $$;

create or replace function public.admin_waitlist_remove(_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin']);
begin
  delete from private.waitlist where id = _id;
  if not found then return false; end if;
  perform private.admin_audit('waitlist_remove', 'waitlist', _id::text);
  return true;
end $$;

create or replace function public.admin_waitlist_export() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin']); out jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('email', email, 'friends', friends, 'source', source, 'created_at', created_at, 'approved_at', approved_at) order by approved_at nulls last, score, seq), '[]'::jsonb) into out from private.waitlist;
  perform private.admin_audit('waitlist_export', 'waitlist', null, jsonb_build_object('people', jsonb_array_length(out)));
  return out;
end $$;

-- ─────────────── the lock, enforced where accounts are created ───────────────
create or replace function private.registration_gate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data->>'provider', 'email') = 'admin' then return new; end if;
  if not private.setting_bool('registration.open', true) then
    raise exception 'Sign-ups are currently closed' using errcode = '42501';
  end if;
  if private.setting_bool('registration.waitlist_only', false)
     and not exists (select 1 from private.waitlist w where w.email = lower(new.email) and w.approved_at is not null) then
    raise exception 'This email has not been let in from the waitlist yet' using errcode = '42501';
  end if;
  return new;
end $$;

revoke execute on function private.waitlist_ip(), private.waitlist_json(private.waitlist), private.registration_gate() from public, anon, authenticated;
revoke execute on function public.waitlist_join(text, text, text), public.waitlist_status(uuid), public.waitlist_leave(uuid),
  public.admin_waitlist(text, text, integer, integer), public.admin_waitlist_set(uuid[], integer, boolean), public.admin_waitlist_remove(uuid), public.admin_waitlist_export() from public, anon, authenticated;
grant execute on function public.waitlist_join(text, text, text), public.waitlist_status(uuid), public.waitlist_leave(uuid) to anon, authenticated;
grant execute on function public.admin_waitlist(text, text, integer, integer), public.admin_waitlist_set(uuid[], integer, boolean), public.admin_waitlist_remove(uuid), public.admin_waitlist_export() to authenticated;
