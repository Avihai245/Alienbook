-- Synthetic scale data for load tests. NEVER run against production.
-- Usage: psql -v users=100000 -v posts_per_user=10 -v follows_per_user=25 -v reactions=2000000 -f seed_scale.sql
\if :{?users} \else \set users 100000 \endif
\if :{?posts_per_user} \else \set posts_per_user 10 \endif
\if :{?follows_per_user} \else \set follows_per_user 25 \endif
\if :{?reactions} \else \set reactions 2000000 \endif
do $$ begin if current_database() <> 'postgres' or exists (select 1 from pg_settings where name = 'cluster_name' and setting ilike '%ubkpgylpykejjeserkev%') then raise exception 'refusing'; end if; end $$;
\timing on
set session_replication_role = replica;   -- bulk load without per-row triggers; counters recomputed below
create table if not exists public.perf_users (n int primary key, id uuid not null);
insert into public.perf_users (n, id) select g, gen_random_uuid() from generate_series(1, :users) g on conflict do nothing;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', 'perf' || u.n || '@perf.invalid', '', now(), '{"provider":"email"}', '{}', now() - (random() * interval '120 days'), now()
  from public.perf_users u on conflict do nothing;
insert into public.profiles (id, handle, display_name, species, onboarding_complete, is_test, created_at)
select u.id, 'perf_' || u.n, 'Perf Being ' || u.n, (array['pleiadian','arcturian','sirian','lyran','andromedan','reptilian','orion','mantis','human'])[1 + (u.n % 9)]::species_type, true, true, now() - (random() * interval '120 days')
  from public.perf_users u on conflict do nothing;
-- posts: power-law-ish activity (10% of users write most posts)
insert into public.transmissions (author_id, content, frequency_tag, created_at, inserted_at, root_author_id, visibility)
select u.id, 'Perf transmission ' || g || ' from ' || u.n || case when g % 7 = 0 then ' #frequency' || (g % 50) else '' end,
       (array['StarMessage','Mission','Activation','EarthReport','CosmicArt'])[1 + (g % 5)]::frequency_tag_type,
       now() - (random() * interval '60 days'), now(), u.id, case when g % 10 = 0 then 'followers' else 'public' end
  from public.perf_users u, generate_series(1, :posts_per_user) g
 where u.n % 10 = 0 or g <= 2;
-- replies to random recent posts
insert into public.transmissions (author_id, content, parent_id, root_id, root_author_id, visibility, created_at, inserted_at)
select pu.id, 'Perf reply', t.id, t.id, t.author_id, t.visibility, t.created_at + interval '1 hour', now()
  from (select id, author_id, visibility, created_at from public.transmissions where parent_id is null order by random() limit (:users * 3)) t
  join public.perf_users pu on pu.n = 1 + floor(random() * :users)::int;
-- follows
insert into public.follows (follower_id, following_id, created_at, inserted_at)
select a.id, b.id, now() - random() * interval '90 days', now()
  from public.perf_users a, generate_series(1, :follows_per_user) g
  join lateral (select id from public.perf_users where n = 1 + ((a.n * 7919 + g * 104729) % :users)) b on true
 where a.id <> b.id on conflict do nothing;
-- reactions
insert into public.reactions (user_id, transmission_id, type, created_at)
select pu.id, t.id, (array['resonate','resonate','resonate','transmit','codex','activate'])[1 + floor(random() * 6)::int]::reaction_type, now() - random() * interval '30 days'
  from (select id from public.transmissions where parent_id is null order by random() limit (:reactions / 4)) t
  cross join lateral (select id from public.perf_users where n = 1 + floor(random() * :users)::int limit 1) pu
  cross join generate_series(1, 4) g
on conflict do nothing;
set session_replication_role = origin;
-- recompute counters set-wise
update public.transmissions t set reply_count = c.n from (select parent_id, count(*)::int n from public.transmissions where parent_id is not null group by 1) c where c.parent_id = t.id;
update public.transmissions t set resonate_count = coalesce(c.r,0), transmit_count = coalesce(c.tr,0), codex_count = coalesce(c.cx,0), activate_count = coalesce(c.ac,0)
  from (select transmission_id, count(*) filter (where type='resonate') r, count(*) filter (where type='transmit') tr, count(*) filter (where type='codex') cx, count(*) filter (where type='activate') ac
          from public.reactions group by 1) c where c.transmission_id = t.id and t.author_id in (select id from public.perf_users);
update public.profiles p set followers_count = c.n from (select following_id, count(*)::int n from public.follows group by 1) c where c.following_id = p.id and p.is_test;
update public.profiles p set following_count = c.n from (select follower_id, count(*)::int n from public.follows group by 1) c where c.follower_id = p.id and p.is_test;
update public.profiles p set posts_count = c.n from (select author_id, count(*)::int n from public.transmissions where parent_id is null group by 1) c where c.author_id = p.id and p.is_test;
analyze;
select (select count(*) from public.profiles) profiles, (select count(*) from public.transmissions) transmissions, (select count(*) from public.follows) follows, (select count(*) from public.reactions) reactions;
