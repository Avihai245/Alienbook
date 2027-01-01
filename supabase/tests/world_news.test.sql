-- The world sections: a story is taken once, each new section takes six a day, and every subject has its page and room.
begin;
create temp table t_results (name text, ok boolean);
delete from public.wire_items; delete from private.wire_seen;
insert into public.wire_items (url, title, source, topic, published_at)
select 'https://example.org/b' || n, t, 'x', 'business', now() from unnest(array['Bakery opens second kitchen','Railway hires hundred drivers','Harbour reopens after repair','Textile mill switches power','Bicycle makers merge quietly',
  'Paper costs climb again','Glass furnace runs cooler','Farmers form buying group']) with ordinality x(t, n);
insert into t_results select 'a new section takes at most six stories a day', (select count(*) = 6 from public.wire_items where topic = 'business');
insert into public.wire_items (url, title, source, topic, published_at)
select 'https://example.org/s' || n, t, 'x', 'space', now() from unnest(array['Comet brightens overnight','Saturn moon hides water','Rover climbs crater','Pulsar slows down','Telescope mirror arrives','Aurora reaches Spain','Meteor lands safely','Galaxy pair collides']) with ordinality x(t, n);
insert into t_results select 'the other sections are not capped', (select count(*) = 8 from public.wire_items where topic = 'space');
insert into public.wire_items (url, title, source, topic, published_at) values
  ('https://example.org/a1', 'Researchers release open model that translates whale songs', 'x', 'ai', now()),
  ('https://example.org/a2', 'Open model translates whale songs, researchers say', 'y', 'ai', now());
insert into t_results select 'the same story from a second outlet is not written twice', (select count(*) = 1 from public.wire_items where topic = 'ai');
delete from public.wire_items where url = 'https://example.org/a1';
insert into public.wire_items (url, title, source, topic, published_at) values ('https://example.org/a1', 'Researchers release open model that translates whale songs', 'x', 'ai', now());
insert into t_results select 'a story dropped as off-topic does not come back', not exists (select 1 from public.wire_items where topic = 'ai');
do $$ begin
  begin insert into public.wire_items (url, title, source, topic, published_at) values ('https://example.org/z', 'Some gossip story', 'x', 'gossip', now());
    insert into t_results values ('an unknown section is refused', false);
  exception when check_violation then insert into t_results values ('an unknown section is refused', true); end;
end $$;
insert into t_results select 'every section has its page',
  (select array_agg(private.page_of_story('wire', t) order by n) = array['aliennews','alienspace','alienresearch','alientech','alientech','alienbusiness','alienbusiness','aliendaily']
     from unnest(array['disclosure','space','frontier','tech','ai','business','crypto','life']) with ordinality x(t, n));
insert into t_results select 'members can neither read what was taken nor run the gate',
  not has_table_privilege('authenticated', 'private.wire_seen', 'select') and not has_function_privilege('authenticated', 'private.wire_gate()', 'execute');
insert into t_results select 'the official pages say who runs them', (select bool_and(bio like '%By the Alienbook Team.') from private.official_pages);
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where ok is not true)) from t_results;
do $$ begin if exists (select 1 from t_results where ok is not true) then raise exception 'world news tests failed'; end if; end $$;
rollback;
