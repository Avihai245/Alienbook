-- Removes the social RPC API. Tables (client_events) are kept.
begin;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('get_feed','get_thread','get_replies','get_profile','get_my_profile','get_follow_list','suggest_beings','search','get_trending',
              'toggle_reaction','get_reactors','delete_transmission','follow_user','unfollow_user','respond_follow_request','list_follow_requests','set_block','set_mute','list_my_safety',
              'report_content','submit_appeal','get_notifications','mark_notifications_read','get_unread_counts','start_conversation','respond_message_request','list_conversations',
              'mark_conversation_read','join_community','leave_community','community_manage','give_award','unlock_channel','my_missions','claim_mission','create_poll','vote_poll',
              'touch_activity','export_my_data','delete_my_account','log_client_event')
  loop execute 'drop function if exists ' || f.sig; end loop;
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'private' and p.proname in ('profile_json','pj','poll_json','post_json','hidden_for_viewer','rank_score','mission_progress')
  loop execute 'drop function if exists ' || f.sig; end loop;
end $$;
commit;
