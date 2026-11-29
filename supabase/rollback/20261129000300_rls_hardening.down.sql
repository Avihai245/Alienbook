-- EMERGENCY ROLLBACK of 20261129000300_rls_hardening (restores the pre-release policies, grants and functions
-- captured from production on 2026-11-28). WARNING: this re-opens the vulnerabilities the migration fixed
-- (followers-only posts readable by anyone, counter forgery, community role escalation …). Use only together
-- with a frontend rollback, and re-apply the forward migration as soon as possible.
begin;
-- drop every policy on the affected tables, then recreate the originals
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='transmissions' loop execute format('drop policy %I on public.transmissions', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='reactions' loop execute format('drop policy %I on public.reactions', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='follows' loop execute format('drop policy %I on public.follows', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='notifications' loop execute format('drop policy %I on public.notifications', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='community_members' loop execute format('drop policy %I on public.community_members', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='user_badges' loop execute format('drop policy %I on public.user_badges', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='purchases' loop execute format('drop policy %I on public.purchases', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='award_gifts' loop execute format('drop policy %I on public.award_gifts', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='channel_members' loop execute format('drop policy %I on public.channel_members', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='user_missions' loop execute format('drop policy %I on public.user_missions', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='poll_votes' loop execute format('drop policy %I on public.poll_votes', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='polls' loop execute format('drop policy %I on public.polls', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='poll_options' loop execute format('drop policy %I on public.poll_options', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='conversation_members' loop execute format('drop policy %I on public.conversation_members', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='conversations' loop execute format('drop policy %I on public.conversations', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='messages' loop execute format('drop policy %I on public.messages', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='profiles' loop execute format('drop policy %I on public.profiles', p.policyname); end loop; end $$;
do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='public' and tablename='user_keys' loop execute format('drop policy %I on public.user_keys', p.policyname); end loop; end $$;
create policy "Award gifts readable by all" on public.award_gifts as PERMISSIVE for SELECT to public using (true);
create policy "Users give awards" on public.award_gifts as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = giver_id));
create policy "Members leave channels" on public.channel_members as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Members read own memberships" on public.channel_members as PERMISSIVE for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Members join channels" on public.channel_members as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Members leave communities" on public.community_members as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Memberships readable by all" on public.community_members as PERMISSIVE for SELECT to public using (true);
create policy "Members join communities" on public.community_members as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Mods manage members" on public.community_members as PERMISSIVE for UPDATE to authenticated using (is_community_mod(community_id, ( SELECT auth.uid() AS uid))) with check (is_community_mod(community_id, ( SELECT auth.uid() AS uid)));
create policy "conversation_members: creator insert" on public.conversation_members as PERMISSIVE for INSERT to authenticated with check ((EXISTS ( SELECT 1
   FROM conversations c
  WHERE ((c.id = conversation_members.conversation_id) AND (c.created_by = ( SELECT auth.uid() AS uid))))));
create policy "members: self or creator delete" on public.conversation_members as PERMISSIVE for DELETE to authenticated using (((user_id = ( SELECT auth.uid() AS uid)) OR is_conversation_creator(conversation_id, ( SELECT auth.uid() AS uid))));
create policy "members: self update" on public.conversation_members as PERMISSIVE for UPDATE to authenticated using ((user_id = ( SELECT auth.uid() AS uid))) with check ((user_id = ( SELECT auth.uid() AS uid)));
create policy "members: member read" on public.conversation_members as PERMISSIVE for SELECT to authenticated using (((user_id = ( SELECT auth.uid() AS uid)) OR is_conversation_member(conversation_id, ( SELECT auth.uid() AS uid))));
create policy conversation_members_select on public.conversation_members as PERMISSIVE for SELECT to authenticated using (is_conversation_member(conversation_id));
create policy conversation_members_update on public.conversation_members as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy conversations_select on public.conversations as PERMISSIVE for SELECT to authenticated using (is_conversation_member(id));
create policy "conversations: member update" on public.conversations as PERMISSIVE for UPDATE to authenticated using (is_conversation_member(id, ( SELECT auth.uid() AS uid))) with check (is_conversation_member(id, ( SELECT auth.uid() AS uid)));
create policy "conversations: creator insert" on public.conversations as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = created_by));
create policy "conversations: member read" on public.conversations as PERMISSIVE for SELECT to authenticated using (is_conversation_member(id, ( SELECT auth.uid() AS uid)));
create policy conversations_update on public.conversations as PERMISSIVE for UPDATE to authenticated using (is_conversation_member(id));
create policy "conversations: creator read" on public.conversations as PERMISSIVE for SELECT to authenticated using ((created_by = ( SELECT auth.uid() AS uid)));
create policy insert_follows on public.follows as PERMISSIVE for INSERT to public with check ((( SELECT auth.uid() AS uid) = follower_id));
create policy follows_select on public.follows as PERMISSIVE for SELECT to public using (true);
create policy follows_all on public.follows as PERMISSIVE for ALL to public using ((( SELECT auth.uid() AS uid) = follower_id));
create policy "messages: member insert" on public.messages as PERMISSIVE for INSERT to authenticated with check (((sender_id = ( SELECT auth.uid() AS uid)) AND is_conversation_member(conversation_id, ( SELECT auth.uid() AS uid))));
create policy "messages: member read" on public.messages as PERMISSIVE for SELECT to authenticated using (is_conversation_member(conversation_id, ( SELECT auth.uid() AS uid)));
create policy messages_select on public.messages as PERMISSIVE for SELECT to authenticated using (is_conversation_member(conversation_id));
create policy messages_insert on public.messages as PERMISSIVE for INSERT to authenticated with check (((( SELECT auth.uid() AS uid) = sender_id) AND is_conversation_member(conversation_id)));
create policy notifications_update on public.notifications as PERMISSIVE for UPDATE to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy "notifications: attributable insert" on public.notifications as PERMISSIVE for INSERT to authenticated with check (((( SELECT auth.uid() AS uid) IS NOT NULL) AND (COALESCE((payload ->> 'handle'::text), ''::text) = COALESCE(( SELECT profiles.handle
   FROM profiles
  WHERE (profiles.id = ( SELECT auth.uid() AS uid))), ''::text))));
create policy notifications_select on public.notifications as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Authors create options" on public.poll_options as PERMISSIVE for INSERT to authenticated with check ((EXISTS ( SELECT 1
   FROM (polls p
     JOIN transmissions t ON ((t.id = p.transmission_id)))
  WHERE ((p.id = poll_options.poll_id) AND (t.author_id = ( SELECT auth.uid() AS uid))))));
create policy "Options readable by all" on public.poll_options as PERMISSIVE for SELECT to public using (true);
create policy "Users clear poll votes" on public.poll_votes as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users cast poll votes" on public.poll_votes as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Poll votes readable by all" on public.poll_votes as PERMISSIVE for SELECT to public using (true);
create policy "Authors create polls" on public.polls as PERMISSIVE for INSERT to authenticated with check ((EXISTS ( SELECT 1
   FROM transmissions t
  WHERE ((t.id = polls.transmission_id) AND (t.author_id = ( SELECT auth.uid() AS uid))))));
create policy "Polls readable by all" on public.polls as PERMISSIVE for SELECT to public using (true);
create policy profiles_update on public.profiles as PERMISSIVE for UPDATE to public using ((( SELECT auth.uid() AS uid) = id));
create policy profiles_insert on public.profiles as PERMISSIVE for INSERT to public with check ((( SELECT auth.uid() AS uid) = id));
create policy "Profiles are viewable by everyone" on public.profiles as PERMISSIVE for SELECT to public using (true);
create policy "Users can update own profile" on public.profiles as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = id)) with check ((( SELECT auth.uid() AS uid) = id));
create policy purchases_insert on public.purchases as PERMISSIVE for INSERT to public with check ((( SELECT auth.uid() AS uid) = user_id));
create policy purchases_select on public.purchases as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy reactions_all on public.reactions as PERMISSIVE for ALL to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy insert_reactions on public.reactions as PERMISSIVE for INSERT to public with check ((( SELECT auth.uid() AS uid) = user_id));
create policy delete_reactions on public.reactions as PERMISSIVE for DELETE to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy reactions_select on public.reactions as PERMISSIVE for SELECT to public using (true);
create policy transmissions_select on public.transmissions as PERMISSIVE for SELECT to public using (true);
create policy transmissions_delete on public.transmissions as PERMISSIVE for DELETE to public using ((( SELECT auth.uid() AS uid) = author_id));
create policy transmissions_insert on public.transmissions as PERMISSIVE for INSERT to public with check ((( SELECT auth.uid() AS uid) = author_id));
create policy "Mods moderate community posts" on public.transmissions as PERMISSIVE for UPDATE to authenticated using (((community_id IS NOT NULL) AND is_community_mod(community_id, ( SELECT auth.uid() AS uid)))) with check (((community_id IS NOT NULL) AND is_community_mod(community_id, ( SELECT auth.uid() AS uid))));
create policy "Mods delete community posts" on public.transmissions as PERMISSIVE for DELETE to authenticated using (((community_id IS NOT NULL) AND is_community_mod(community_id, ( SELECT auth.uid() AS uid))));
create policy update_transmissions on public.transmissions as PERMISSIVE for UPDATE to public using ((( SELECT auth.uid() AS uid) = author_id));
create policy user_badges_insert on public.user_badges as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy user_badges_select on public.user_badges as PERMISSIVE for SELECT to public using (true);
create policy "user_keys: public read" on public.user_keys as PERMISSIVE for SELECT to public using (true);
create policy "user_keys: owner update" on public.user_keys as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "user_keys: owner upsert" on public.user_keys as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy user_keys_select on public.user_keys as PERMISSIVE for SELECT to authenticated using (true);
create policy user_keys_update on public.user_keys as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy user_missions_all on public.user_missions as PERMISSIVE for ALL to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy user_missions_select on public.user_missions as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = user_id));
grant select, insert, update, delete, truncate, references, trigger on all tables in schema public to anon, authenticated;
revoke update on public.profiles from authenticated;
grant update (profile_link, mission, handle, species, aura_color, onboarding_complete, dimension_tier, frequency, display_name, bio) on public.profiles to authenticated;
CREATE OR REPLACE FUNCTION public.is_admin(_uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.profiles
    where id = _uid and is_admin = true
  );
$function$;
CREATE OR REPLACE FUNCTION public.rank_feed(_viewer uuid DEFAULT NULL::uuid, _limit integer DEFAULT 60, _sort text DEFAULT 'foryou'::text)
 RETURNS TABLE(transmission_id uuid, score numeric, reason text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with base as (
    select
      t.id,
      t.author_id,
      t.community_id,
      t.created_at,
      coalesce(t.resonate_count, 0)   as resonate,
      coalesce(t.activate_count, 0)   as activate,
      coalesce(t.transmit_count, 0)   as transmit,
      coalesce(t.dissonance_count, 0) as dissonance,
      greatest(extract(epoch from (now() - t.created_at)) / 3600.0, 0) as age_h
    from public.transmissions t
    where t.parent_id is null
      and coalesce(t.visibility, 'public') = 'public'
  ),
  reply_counts as (
    select parent_id, count(*)::numeric as replies
      from public.transmissions
     where parent_id is not null
     group by parent_id
  ),
  -- REAL author karma (sum of decayed, diversity-capped contributions).
  author_karma as (
    select recipient_id, sum(pts) as k
      from public.karma_scored
     group by recipient_id
  ),
  viewer_follows as (
    select following_id
      from public.follows
     where _viewer is not null and follower_id = _viewer
  ),
  viewer_comm as (
    select community_id
      from public.community_members
     where _viewer is not null and user_id = _viewer
  ),
  scored as (
    select
      b.id,
      b.author_id,
      b.age_h,
      -- engagement velocity with 18h half-life time-decay
      ( (b.resonate + b.activate * 1.5 + b.transmit * 2.0 + coalesce(rc.replies, 0) * 1.5 - b.dissonance)
        * power(0.5, b.age_h / 18.0) ) as engagement,
      -- honest, log-damped karma boost (earned, never purchasable)
      ln(1 + greatest(coalesce(ak.k, 0), 0)) * 2.0 as karma_boost,
      -- freshness so brand-new quality can surface even with no engagement yet
      power(0.5, b.age_h / 12.0) * 5.0 as freshness,
      (b.author_id in (select following_id from viewer_follows)) as followed,
      (b.community_id is not null and b.community_id in (select community_id from viewer_comm)) as in_comm
    from base b
    left join reply_counts rc on rc.parent_id = b.id
    left join author_karma ak on ak.recipient_id = b.author_id
  ),
  final as (
    select
      s.id,
      s.author_id,
      s.followed,
      s.in_comm,
      s.karma_boost,
      s.engagement,
      s.age_h,
      case _sort
        when 'new'    then 1000000 - s.age_h
        when 'rising' then s.engagement / power(greatest(s.age_h, 0.5), 1.2)
        when 'hot'    then s.engagement + s.karma_boost
        else -- 'foryou'
          s.engagement + s.karma_boost + s.freshness
            + case when s.followed then 8.0 else 0.0 end
            + case when s.in_comm  then 5.0 else 0.0 end
      end as raw_score
    from scored s
  ),
  ranked as (
    select f.*,
           row_number() over (partition by f.author_id order by f.raw_score desc) as author_rank
      from final f
  )
  select
    r.id as transmission_id,
    -- diversity: each additional post from the same author is progressively
    -- de-ranked so no single voice dominates and new beings surface.
    (r.raw_score - (r.author_rank - 1) * 3.0)::numeric as score,
    case
      when r.followed              then 'Because you follow this being'
      when r.in_comm               then 'Rising in a community you joined'
      when r.karma_boost > 4.0     then 'High Cosmic Karma — earned reach'
      when r.engagement > 0        then 'Resonating right now'
      else                              'Fresh transmission'
    end as reason
  from ranked r
  order by score desc
  limit greatest(1, least(_limit, 200));
$function$;
CREATE OR REPLACE FUNCTION public.record_post_view(_tid uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c integer;
begin
  if _tid is null then return 0; end if;
  insert into public.post_views(transmission_id, viewer_id) values (_tid, auth.uid());
  select count(*) into c from public.post_views where transmission_id = _tid;
  return c;
end;
$function$;
drop trigger if exists conversation_members_before_insert on public.conversation_members;
commit;
