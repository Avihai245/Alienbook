-- Rolls back 20261230220000_interests: For you, Who to follow and the data export return to what they were, and everything
-- learned or chosen is deleted. Deploy an app version without get_beams first.
create or replace function pg_temp.unedit(_fn regprocedure, _edits text[][]) returns void language plpgsql as $$
declare d text := pg_get_functiondef(_fn); i integer;
begin
  for i in 1 .. array_length(_edits, 1) loop
    if position(_edits[i][1] in d) = 0 then raise exception 'unedit %: expected text not found: %', _fn, _edits[i][1]; end if;
    d := replace(d, _edits[i][1], _edits[i][2]);
  end loop;
  execute d;
end $$;
select pg_temp.unedit('private.for_you(uuid, boolean, boolean)', array[
    [$b$'relationship', round(fin.rel_f::numeric, 3), 'interest', round(fin.fit::numeric, 3),$b$, $a$'relationship', round(fin.rel_f::numeric, 3),$a$],
    [$b$when fin.in_comm then 'community' when fin.unseen_fit then 'interest' else 'global' end$b$, $a$when fin.in_comm then 'community' else 'global' end$a$],
    [$b$when fin.promoted then 'new_voice' when fin.fit >= 0.15 then 'interest'$b$, $a$when fin.promoted then 'new_voice'$a$],
    [$b$order by sc.s0 desc, sc.ca desc)) - 1))
             * (case when sc.topic is null then 1 else t_floor + (1 - t_floor) * power(t_decay, (row_number() over (partition by sc.topic order by sc.s0 desc, sc.ca desc)) - 1) end) as sd,$b$, $a$order by sc.s0 desc, sc.ca desc)) - 1)) as sd,$a$],
    [$b$greatest(power(fat_f, f.fat), 0.1) * exp(int_w * least(f.fit, 0)) as fb_f$b$, $a$greatest(power(fat_f, f.fat), 0.1) as fb_f$a$],
    [$b$(case when f.same_lineage and not f.in_net then lin_boost else 1 end) * exp(int_w * greatest(f.fit, 0)) as rel_f$b$, $a$(case when f.same_lineage and not f.in_net then lin_boost else 1 end) as rel_f$a$],
    [$b$power(0.5, f.age_h / (half_life * (1 + case when f.unseen_fit then int_life * greatest(f.fit, 0) else 0 end))) as decay$b$, $a$power(0.5, f.age_h / half_life) as decay$a$],
    [$b$      left join private.post_interest(array(select (c3.row).id from c c3), vi.topics, vi.scores) pi on pi.id = (c.row).id
      left join unnest(vc.aff_authors, vc.aff_n)$b$, $a$      left join unnest(vc.aff_authors, vc.aff_n)$a$],
    [$b$           (vc.species is not null and sg.species = vc.species) as same_lineage,
           case when int_w > 0 then coalesce(pi.fit, 0) else 0 end as fit, case when int_w > 0 then pi.topic end as topic,
           ((c.row).id = any (vi.cand)) as unseen_fit,$b$, $a$           (vc.species is not null and sg.species = vc.species) as same_lineage,$a$],
    [$b$    union all
    -- interests: unseen posts about subjects the viewer likes, up to 120 days old
    (select t from public.transmissions t
      where int_w > 0 and t.id = any (vi.cand) and t.parent_id is null and t.deleted_at is null
        and (not _enforce or private.can_view_transmission(t.id, v))
        and not (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
    union all
    -- communities the viewer joined$b$, $a$    union all
    -- communities the viewer joined$a$],
    [$b$  cand public.transmissions[]; vi record;
  int_w float8 := (cfg ->> 'interest_weight')::float8; int_life float8 := (cfg ->> 'interest_stretch')::float8;
  t_decay float8 := (cfg ->> 'topic_decay')::float8; t_floor float8 := (cfg ->> 'topic_floor')::float8;
begin
  select * into vc from private.viewer_context(_viewer);
  select * into vi from private.viewer_interests(_viewer);$b$, $a$  cand public.transmissions[];
begin
  select * into vc from private.viewer_context(_viewer);$a$]]);
select pg_temp.unedit('public.suggest_beings(integer)', array[
    [$b$      left join public.author_signals sig on sig.author_id = p.id
      left join fans fa on fa.id = p.id$b$, $a$      left join public.author_signals sig on sig.author_id = p.id$a$],
    [$b$then 0.5 else 0 end + 1.5 * coalesce(fa.fit, 0) as sc$b$, $a$then 0.5 else 0 end as sc$a$],
    [$b$  select * into vi from private.viewer_interests(v);
  with fans as (
    select tt.author_id as id, avg(u.s) * least(count(distinct tt.transmission_id) / 3.0, 1) as fit
      from unnest(vi.topics, vi.scores) u(t, s) join private.transmission_topics tt on tt.topic = u.t
     where tt.created_at > now() - interval '60 days' and tt.author_id is not null group by 1
  ), cand as ($b$, $a$  with cand as ($a$],
    [$b$        vi record; fl uuid[] := '{}'; my_species$b$, $a$        fl uuid[] := '{}'; my_species$a$]]);
select pg_temp.unedit('public.export_my_data()', array[
    [$b$    'interests', jsonb_build_object(
      'learning_on', coalesce((select ip.enabled from private.interest_prefs ip where ip.user_id = v), true),
      'choices', (select jsonb_object_agg(ic.topic, ic.choice) from private.interest_choices ic where ic.user_id = v),
      'reading_by_day', (select jsonb_agg(jsonb_build_object('subject', s.topic, 'day', s.day, 'weight', s.weight) order by s.day, s.topic) from private.interest_signals s where s.user_id = v)),
    'membership_waitlist', $b$, $a$    'membership_waitlist', $a$]]);
drop trigger if exists transmissions_tag_ins on public.transmissions;
drop trigger if exists transmissions_tag_upd on public.transmissions;
drop function if exists public.get_beams(integer, integer, timestamptz), public.my_interests(), public.set_interests(jsonb), public.set_interest_learning(boolean),
  public.reset_interests(), public.record_interest(text, uuid[], text[]), private.viewer_interests(uuid), private.post_interest(uuid[], text[], double precision[]),
  private.interest_scores(uuid), private.transmissions_tag(), private.tag_transmission(public.transmissions), private.interests_of(text);
drop table if exists private.interest_signals, private.interest_choices, private.interest_prefs, private.transmission_topics, private.interest_topics;
delete from public.app_settings where key in ('ranking.interest_weight', 'ranking.interest_stretch', 'ranking.topic_decay', 'ranking.topic_floor');
delete from private.ranking_params where key in ('ranking.interest_weight', 'ranking.interest_stretch', 'ranking.topic_decay', 'ranking.topic_floor');
