-- Reproduce production's non-default grants
revoke update on public.profiles from authenticated;
grant update (profile_link, mission, handle, species, aura_color, onboarding_complete, dimension_tier, frequency, display_name, bio) on public.profiles to authenticated;
revoke execute on function public.admin_review_campaign(uuid,text,text) from public, anon;
revoke execute on function public.bump_ai_usage(text,integer) from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.sync_reaction_counts() from public, anon, authenticated;
revoke execute on function public.purchase_space_item(text) from public, anon;
revoke execute on function public.is_conversation_member(uuid) from public, anon;
