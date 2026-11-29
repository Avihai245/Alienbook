create type public.app_role as enum ('admin', 'moderator', 'user');
create type public.frequency_tag_type as enum ('StarMessage', 'Mission', 'Activation', 'EarthReport', 'CosmicArt');
create type public.mission_type as enum ('daily', 'weekly', 'event');
create type public.notification_type as enum ('reaction', 'comment', 'mission_complete', 'rank_up', 'new_follower', 'event_drop');
create type public.reaction_type as enum ('resonate', 'activate', 'transmit', 'codex', 'dissonance');
create type public.shop_category_type as enum ('accessory', 'frame', 'badge', 'effect', 'bundle');
create type public.species_type as enum ('pleiadian', 'arcturian', 'sirian', 'lyran', 'andromedan', 'reptilian', 'orion', 'mantis', 'human');
create table public.ad_accounts (id uuid default gen_random_uuid() not null, owner_id uuid not null, name text default 'My ad account'::text not null, currency text default 'usd'::text not null, balance_cents bigint default 0 not null, created_at timestamp with time zone default now() not null);
create table public.ad_campaigns (id uuid default gen_random_uuid() not null, account_id uuid not null, owner_id uuid not null, name text not null, objective text default 'awareness'::text not null, status text default 'draft'::text not null, daily_budget_cents bigint default 0 not null, lifetime_budget_cents bigint default 0 not null, bid_cpm_cents bigint default 500 not null, start_date timestamp with time zone, end_date timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.ad_clicks (id uuid default gen_random_uuid() not null, campaign_id uuid not null, creative_id uuid, viewer_id text not null, user_id uuid, created_at timestamp with time zone default now() not null);
create table public.ad_conversions (id uuid default gen_random_uuid() not null, campaign_id uuid not null, creative_id uuid, viewer_id text not null, user_id uuid, value_cents bigint default 0 not null, created_at timestamp with time zone default now() not null);
create table public.ad_creatives (id uuid default gen_random_uuid() not null, campaign_id uuid not null, owner_id uuid not null, format text default 'feed'::text not null, headline text, body text, media_url text, cta_label text, destination_url text, in_app_target text, created_at timestamp with time zone default now() not null);
create table public.ad_impressions (id uuid default gen_random_uuid() not null, campaign_id uuid not null, creative_id uuid, viewer_id text not null, user_id uuid, day date default CURRENT_DATE not null, created_at timestamp with time zone default now() not null);
create table public.ad_reviews (campaign_id uuid not null, decision text default 'pending'::text not null, reason text, reviewer_id uuid, reviewed_at timestamp with time zone, created_at timestamp with time zone default now() not null);
create table public.ad_targeting (campaign_id uuid not null, owner_id uuid not null, species text[] default '{}'::text[] not null, communities uuid[] default '{}'::uuid[] not null, interests text[] default '{}'::text[] not null, hashtags text[] default '{}'::text[] not null, locations text[] default '{}'::text[] not null, languages text[] default '{}'::text[] not null);
create table public.ai_usage (user_id uuid not null, day date default ((now() AT TIME ZONE 'utc'::text))::date not null, kind text not null, count integer default 0 not null);
create table public.announcements (id uuid default gen_random_uuid() not null, title text not null, body text, is_active boolean default true not null, created_at timestamp with time zone default now() not null, created_by uuid);
create table public.avatars (id uuid default gen_random_uuid() not null, user_id uuid not null, species text, aura_color text, layers jsonb default '{}'::jsonb, accessories text[] default '{}'::text[], aura_card_url text, generated_at timestamp with time zone default now());
create table public.award_gifts (id uuid default gen_random_uuid() not null, transmission_id uuid not null, giver_id uuid not null, award_id text not null, created_at timestamp with time zone default now() not null);
create table public.award_types (id text not null, name text not null, icon text not null, cost integer default 100 not null, accent text default '#d3f82b'::text not null);
create table public.badges (id uuid default gen_random_uuid() not null, slug text not null, name text not null, description text, icon_url text, created_at timestamp with time zone default now());
create table public.blocks (blocker_id uuid not null, blocked_id uuid not null, created_at timestamp with time zone default now() not null);
create table public.channel_members (channel_id uuid not null, user_id uuid not null, created_at timestamp with time zone default now() not null);
create table public.channels (id uuid default gen_random_uuid() not null, title text not null, holder_handle text, species text, tag text, tag_color text, teaser text, price integer default 0 not null, image_url text, for_humans boolean default false not null, created_by uuid, created_at timestamp with time zone default now() not null);
create table public.communities (id uuid default gen_random_uuid() not null, slug text not null, name text not null, description text, topic text, visibility text default 'public'::text not null, cover_url text, avatar_url text, accent text, owner_id uuid not null, created_at timestamp with time zone default now() not null);
create table public.community_flair (id uuid default gen_random_uuid() not null, community_id uuid not null, label text not null, color text default '#d3f82b'::text not null, created_at timestamp with time zone default now() not null);
create table public.community_members (community_id uuid not null, user_id uuid not null, role text default 'member'::text not null, created_at timestamp with time zone default now() not null);
create table public.community_rules (id uuid default gen_random_uuid() not null, community_id uuid not null, "position" integer default 0 not null, title text not null, body text, created_at timestamp with time zone default now() not null);
create table public.conversation_members (conversation_id uuid not null, user_id uuid not null, role text default 'member'::text not null, encrypted_key text, last_read_at timestamp with time zone default now() not null, joined_at timestamp with time zone default now() not null);
create table public.conversations (id uuid default gen_random_uuid() not null, type text default 'dm'::text not null, title text, created_by uuid not null, created_at timestamp with time zone default now() not null, last_message_at timestamp with time zone default now() not null);
create table public.custom_feed_communities (feed_id uuid not null, community_id uuid not null);
create table public.custom_feeds (id uuid default gen_random_uuid() not null, owner_id uuid not null, name text not null, description text, created_at timestamp with time zone default now() not null);
create table public.follows (follower_id uuid not null, following_id uuid not null, created_at timestamp with time zone default now());
create table public.game_scores (id uuid default gen_random_uuid() not null, game text not null, user_id uuid not null, score integer not null, created_at timestamp with time zone default now() not null);
create table public.list_members (list_id uuid not null, member_id uuid not null, created_at timestamp with time zone default now() not null);
create table public.lists (id uuid default gen_random_uuid() not null, owner_id uuid not null, name text not null, description text, is_private boolean default false not null, created_at timestamp with time zone default now() not null);
create table public.message_reactions (id uuid default gen_random_uuid() not null, message_id uuid not null, conversation_id uuid not null, user_id uuid not null, emoji text not null, created_at timestamp with time zone default now() not null);
create table public.messages (id uuid default gen_random_uuid() not null, conversation_id uuid not null, sender_id uuid not null, ciphertext text, nonce text, media_path text, media_nonce text, media_type text, created_at timestamp with time zone default now() not null);
create table public.missions (id uuid default gen_random_uuid() not null, title text not null, description text, type mission_type not null, requirement_type text not null, requirement_value integer default 1 not null, reward_starseeds integer default 0, reward_item_id uuid, expires_at timestamp with time zone, is_active boolean default true, created_at timestamp with time zone default now());
create table public.mutes (muter_id uuid not null, target_type text not null, target text not null, created_at timestamp with time zone default now() not null);
create table public.neural_credentials (id uuid default gen_random_uuid() not null, user_id uuid not null, device_key text not null, email text not null, label text, created_at timestamp with time zone default now() not null);
create table public.notifications (id uuid default gen_random_uuid() not null, user_id uuid not null, type text not null, payload jsonb default '{}'::jsonb, read boolean default false, created_at timestamp with time zone default now());
create table public.onboarding_sessions (id uuid default gen_random_uuid() not null, answers jsonb default '{}'::jsonb, species species_type, aura_color text, completed boolean default false, created_at timestamp with time zone default now(), expires_at timestamp with time zone default (now() + '24:00:00'::interval));
create table public.oracle_messages (id uuid default gen_random_uuid() not null, user_id uuid not null, role text not null, content text not null, created_at timestamp with time zone default now() not null);
create table public.poll_options (id uuid default gen_random_uuid() not null, poll_id uuid not null, "position" integer default 0 not null, label text not null);
create table public.poll_votes (poll_id uuid not null, option_id uuid not null, user_id uuid not null, created_at timestamp with time zone default now() not null);
create table public.polls (id uuid default gen_random_uuid() not null, transmission_id uuid not null, closes_at timestamp with time zone, created_at timestamp with time zone default now() not null);
create table public.post_events (id uuid default gen_random_uuid() not null, transmission_id uuid not null, type text not null, viewer_id text not null, created_at timestamp with time zone default now() not null);
create table public.post_views (id uuid default gen_random_uuid() not null, transmission_id uuid not null, viewer_id uuid, created_at timestamp with time zone default now() not null);
create table public.privacy_settings (user_id uuid not null, protected_account boolean default false not null, who_can_reply text default 'everyone'::text not null, who_can_mention text default 'everyone'::text not null, who_can_tag text default 'everyone'::text not null, who_can_dm text default 'everyone'::text not null, find_by_email boolean default true not null, find_by_handle boolean default true not null, show_in_search boolean default true not null, show_in_suggestions boolean default true not null, hide_sensitive boolean default true not null, muted_words text[] default '{}'::text[] not null, personalized_ads boolean default true not null, activity_tracking boolean default true not null, default_post_audience text default 'everyone'::text not null, updated_at timestamp with time zone default now() not null);
create table public.profiles (id uuid not null, handle text not null, display_name text not null, species species_type, aura_color text default '#20F6D3'::text, dimension_tier integer default 3, rank integer default 0, starseeds_balance integer default 50, starseeds_lifetime integer default 50, onboarding_complete boolean default false, invite_code text, referred_by uuid, bio text, created_at timestamp with time zone default now(), frequency text, mission text, profile_link text, is_admin boolean default false not null, is_demo boolean default false not null);
create table public.purchases (id uuid default gen_random_uuid() not null, user_id uuid not null, item_id uuid not null, paid_starseeds integer default 0, paid_usd_cents integer default 0, stripe_payment_id text, created_at timestamp with time zone default now());
create table public.reactions (id uuid default gen_random_uuid() not null, user_id uuid not null, transmission_id uuid not null, type reaction_type not null, created_at timestamp with time zone default now());
create table public.reports (id uuid default gen_random_uuid() not null, reporter_id uuid not null, target_type text not null, target_id text not null, reason text not null, details text, status text default 'open'::text not null, created_at timestamp with time zone default now() not null);
create table public.shop_items (id uuid default gen_random_uuid() not null, name text not null, description text, category shop_category_type not null, price_starseeds integer default 0, price_usd_cents integer default 0, asset_url text, is_limited boolean default false, available_until timestamp with time zone, is_active boolean default true, created_at timestamp with time zone default now());
create table public.space_items (id text not null, name text not null, category text not null, rarity text default 'common'::text not null, credit_price integer default 0 not null, emoji text, description text, config jsonb default '{}'::jsonb not null, is_active boolean default true not null, sort integer default 0 not null, created_at timestamp with time zone default now() not null);
create table public.transmissions (id uuid default gen_random_uuid() not null, author_id uuid not null, content text not null, media_urls text[] default '{}'::text[], frequency_tag frequency_tag_type default 'StarMessage'::frequency_tag_type not null, parent_id uuid, resonate_count integer default 0, activate_count integer default 0, transmit_count integer default 0, codex_count integer default 0, is_burst boolean default false, expires_at timestamp with time zone, created_at timestamp with time zone default now(), visibility text default 'public'::text not null, dissonance_count integer default 0 not null, community_id uuid, flair_id uuid, post_type text default 'text'::text not null, link_url text, pinned boolean default false not null);
create table public.user_badges (user_id uuid not null, badge_id uuid not null, earned_at timestamp with time zone default now());
create table public.user_blocks (user_id uuid not null, target_id uuid not null, kind text default 'mute'::text not null, created_at timestamp with time zone default now() not null);
create table public.user_inventory (user_id uuid not null, item_id text not null, acquired_at timestamp with time zone default now() not null);
create table public.user_keys (user_id uuid not null, public_key text not null, created_at timestamp with time zone default now() not null);
create table public.user_missions (id uuid default gen_random_uuid() not null, user_id uuid not null, mission_id uuid not null, progress integer default 0, completed boolean default false, claimed boolean default false, completed_at timestamp with time zone);
create table public.user_roles (id uuid default gen_random_uuid() not null, user_id uuid not null, role app_role not null);
create table public.user_space (user_id uuid not null, world text default 'nebula_drift'::text not null, layout jsonb default '[]'::jsonb not null, updated_at timestamp with time zone default now() not null);
create table public.votes (transmission_id uuid not null, user_id uuid not null, value smallint not null, created_at timestamp with time zone default now() not null);
alter table ad_accounts add constraint ad_accounts_owner_id_key UNIQUE (owner_id);
alter table ad_accounts add constraint ad_accounts_pkey PRIMARY KEY (id);
alter table ad_campaigns add constraint ad_campaigns_pkey PRIMARY KEY (id);
alter table ad_campaigns add constraint ad_campaigns_objective_check CHECK ((objective = ANY (ARRAY['awareness'::text, 'traffic'::text, 'engagement'::text, 'conversions'::text, 'followers'::text])));
alter table ad_campaigns add constraint ad_campaigns_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'pending'::text, 'active'::text, 'paused'::text, 'ended'::text, 'rejected'::text])));
alter table ad_clicks add constraint ad_clicks_pkey PRIMARY KEY (id);
alter table ad_conversions add constraint ad_conversions_pkey PRIMARY KEY (id);
alter table ad_creatives add constraint ad_creatives_format_check CHECK ((format = ANY (ARRAY['feed'::text, 'sidebar'::text, 'trending'::text, 'who_to_follow'::text])));
alter table ad_creatives add constraint ad_creatives_pkey PRIMARY KEY (id);
alter table ad_impressions add constraint ad_impressions_pkey PRIMARY KEY (id);
alter table ad_impressions add constraint ad_impressions_campaign_id_viewer_id_day_key UNIQUE (campaign_id, viewer_id, day);
alter table ad_reviews add constraint ad_reviews_pkey PRIMARY KEY (campaign_id);
alter table ad_reviews add constraint ad_reviews_decision_check CHECK ((decision = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));
alter table ad_targeting add constraint ad_targeting_pkey PRIMARY KEY (campaign_id);
alter table ai_usage add constraint ai_usage_pkey PRIMARY KEY (user_id, day, kind);
alter table announcements add constraint announcements_pkey PRIMARY KEY (id);
alter table avatars add constraint avatars_pkey PRIMARY KEY (id);
alter table award_gifts add constraint award_gifts_pkey PRIMARY KEY (id);
alter table award_types add constraint award_types_pkey PRIMARY KEY (id);
alter table badges add constraint badges_pkey PRIMARY KEY (id);
alter table badges add constraint badges_slug_key UNIQUE (slug);
alter table blocks add constraint blocks_pkey PRIMARY KEY (blocker_id, blocked_id);
alter table channel_members add constraint channel_members_pkey PRIMARY KEY (channel_id, user_id);
alter table channels add constraint channels_pkey PRIMARY KEY (id);
alter table communities add constraint communities_slug_key UNIQUE (slug);
alter table communities add constraint communities_pkey PRIMARY KEY (id);
alter table communities add constraint communities_visibility_check CHECK ((visibility = ANY (ARRAY['public'::text, 'restricted'::text, 'private'::text])));
alter table community_flair add constraint community_flair_pkey PRIMARY KEY (id);
alter table community_members add constraint community_members_role_check CHECK ((role = ANY (ARRAY['member'::text, 'mod'::text, 'owner'::text])));
alter table community_members add constraint community_members_pkey PRIMARY KEY (community_id, user_id);
alter table community_rules add constraint community_rules_pkey PRIMARY KEY (id);
alter table conversation_members add constraint conversation_members_pkey PRIMARY KEY (conversation_id, user_id);
alter table conversations add constraint conversations_pkey PRIMARY KEY (id);
alter table conversations add constraint conversations_type_check CHECK ((type = ANY (ARRAY['dm'::text, 'group'::text])));
alter table custom_feed_communities add constraint custom_feed_communities_pkey PRIMARY KEY (feed_id, community_id);
alter table custom_feeds add constraint custom_feeds_pkey PRIMARY KEY (id);
alter table follows add constraint follows_pkey PRIMARY KEY (follower_id, following_id);
alter table follows add constraint follows_check CHECK ((follower_id <> following_id));
alter table game_scores add constraint game_scores_pkey PRIMARY KEY (id);
alter table game_scores add constraint game_scores_score_check CHECK ((score >= 0));
alter table game_scores add constraint game_scores_game_check CHECK ((game = ANY (ARRAY['snake'::text, 'n2048'::text, 'blocks'::text, 'runner'::text, 'flappy'::text, 'match3'::text, 'meteor'::text, 'memory'::text, 'stacker'::text, 'reaction'::text])));
alter table list_members add constraint list_members_pkey PRIMARY KEY (list_id, member_id);
alter table lists add constraint lists_pkey PRIMARY KEY (id);
alter table message_reactions add constraint message_reactions_pkey PRIMARY KEY (id);
alter table message_reactions add constraint message_reactions_message_id_user_id_emoji_key UNIQUE (message_id, user_id, emoji);
alter table messages add constraint messages_pkey PRIMARY KEY (id);
alter table missions add constraint missions_pkey PRIMARY KEY (id);
alter table mutes add constraint mutes_pkey PRIMARY KEY (muter_id, target_type, target);
alter table mutes add constraint mutes_target_type_check CHECK ((target_type = ANY (ARRAY['being'::text, 'keyword'::text])));
alter table neural_credentials add constraint neural_credentials_pkey PRIMARY KEY (id);
alter table neural_credentials add constraint neural_credentials_device_key_key UNIQUE (device_key);
alter table notifications add constraint notifications_pkey PRIMARY KEY (id);
alter table onboarding_sessions add constraint onboarding_sessions_pkey PRIMARY KEY (id);
alter table oracle_messages add constraint oracle_messages_pkey PRIMARY KEY (id);
alter table oracle_messages add constraint oracle_messages_role_check CHECK ((role = ANY (ARRAY['user'::text, 'oracle'::text])));
alter table poll_options add constraint poll_options_pkey PRIMARY KEY (id);
alter table poll_votes add constraint poll_votes_pkey PRIMARY KEY (poll_id, user_id);
alter table polls add constraint polls_transmission_id_key UNIQUE (transmission_id);
alter table polls add constraint polls_pkey PRIMARY KEY (id);
alter table post_events add constraint post_events_type_check CHECK ((type = ANY (ARRAY['impression'::text, 'open'::text, 'click'::text])));
alter table post_events add constraint post_events_pkey PRIMARY KEY (id);
alter table post_views add constraint post_views_pkey PRIMARY KEY (id);
alter table privacy_settings add constraint privacy_settings_pkey PRIMARY KEY (user_id);
alter table profiles add constraint profiles_rank_check CHECK (((rank >= 0) AND (rank <= 6)));
alter table profiles add constraint profiles_dimension_tier_check CHECK ((dimension_tier = ANY (ARRAY[3, 5, 7, 12])));
alter table profiles add constraint profiles_pkey PRIMARY KEY (id);
alter table profiles add constraint profiles_handle_key UNIQUE (handle);
alter table profiles add constraint profiles_invite_code_key UNIQUE (invite_code);
alter table purchases add constraint purchases_pkey PRIMARY KEY (id);
alter table reactions add constraint reactions_pkey PRIMARY KEY (id);
alter table reactions add constraint reactions_user_id_transmission_id_type_key UNIQUE (user_id, transmission_id, type);
alter table reports add constraint reports_pkey PRIMARY KEY (id);
alter table reports add constraint reports_target_type_check CHECK ((target_type = ANY (ARRAY['transmission'::text, 'profile'::text, 'channel'::text, 'comment'::text])));
alter table reports add constraint reports_status_check CHECK ((status = ANY (ARRAY['open'::text, 'reviewing'::text, 'resolved'::text, 'dismissed'::text])));
alter table shop_items add constraint shop_items_pkey PRIMARY KEY (id);
alter table space_items add constraint space_items_rarity_check CHECK ((rarity = ANY (ARRAY['common'::text, 'rare'::text, 'epic'::text, 'legendary'::text, 'mythic'::text])));
alter table space_items add constraint space_items_pkey PRIMARY KEY (id);
alter table space_items add constraint space_items_credit_price_check CHECK ((credit_price >= 0));
alter table space_items add constraint space_items_category_check CHECK ((category = ANY (ARRAY['Ships'::text, 'Mechs'::text, 'Furniture'::text, 'Backdrops'::text, 'FX'::text, 'Frames'::text])));
alter table transmissions add constraint transmissions_pkey PRIMARY KEY (id);
alter table transmissions add constraint transmissions_visibility_check CHECK ((visibility = ANY (ARRAY['public'::text, 'followers'::text, 'channel'::text])));
alter table transmissions add constraint transmissions_content_check CHECK ((char_length(content) <= 2200));
alter table user_badges add constraint user_badges_pkey PRIMARY KEY (user_id, badge_id);
alter table user_blocks add constraint user_blocks_pkey PRIMARY KEY (user_id, target_id);
alter table user_blocks add constraint user_blocks_kind_check CHECK ((kind = ANY (ARRAY['mute'::text, 'block'::text])));
alter table user_inventory add constraint user_inventory_pkey PRIMARY KEY (user_id, item_id);
alter table user_keys add constraint user_keys_pkey PRIMARY KEY (user_id);
alter table user_missions add constraint user_missions_user_id_mission_id_key UNIQUE (user_id, mission_id);
alter table user_missions add constraint user_missions_pkey PRIMARY KEY (id);
alter table user_roles add constraint user_roles_user_id_role_key UNIQUE (user_id, role);
alter table user_roles add constraint user_roles_pkey PRIMARY KEY (id);
alter table user_space add constraint user_space_pkey PRIMARY KEY (user_id);
alter table votes add constraint votes_pkey PRIMARY KEY (transmission_id, user_id);
alter table votes add constraint votes_value_check CHECK ((value = ANY (ARRAY['-1'::integer, 1])));
alter table ad_accounts add constraint ad_accounts_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table ad_campaigns add constraint ad_campaigns_account_id_fkey FOREIGN KEY (account_id) REFERENCES ad_accounts(id) ON DELETE CASCADE;
alter table ad_campaigns add constraint ad_campaigns_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table ad_clicks add constraint ad_clicks_creative_id_fkey FOREIGN KEY (creative_id) REFERENCES ad_creatives(id) ON DELETE SET NULL;
alter table ad_clicks add constraint ad_clicks_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES ad_campaigns(id) ON DELETE CASCADE;
alter table ad_clicks add constraint ad_clicks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table ad_conversions add constraint ad_conversions_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES ad_campaigns(id) ON DELETE CASCADE;
alter table ad_conversions add constraint ad_conversions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table ad_conversions add constraint ad_conversions_creative_id_fkey FOREIGN KEY (creative_id) REFERENCES ad_creatives(id) ON DELETE SET NULL;
alter table ad_creatives add constraint ad_creatives_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES ad_campaigns(id) ON DELETE CASCADE;
alter table ad_creatives add constraint ad_creatives_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table ad_impressions add constraint ad_impressions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table ad_impressions add constraint ad_impressions_creative_id_fkey FOREIGN KEY (creative_id) REFERENCES ad_creatives(id) ON DELETE SET NULL;
alter table ad_impressions add constraint ad_impressions_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES ad_campaigns(id) ON DELETE CASCADE;
alter table ad_reviews add constraint ad_reviews_reviewer_id_fkey FOREIGN KEY (reviewer_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table ad_reviews add constraint ad_reviews_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES ad_campaigns(id) ON DELETE CASCADE;
alter table ad_targeting add constraint ad_targeting_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES ad_campaigns(id) ON DELETE CASCADE;
alter table ad_targeting add constraint ad_targeting_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table ai_usage add constraint ai_usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table announcements add constraint announcements_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table avatars add constraint avatars_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table award_gifts add constraint award_gifts_transmission_id_fkey FOREIGN KEY (transmission_id) REFERENCES transmissions(id) ON DELETE CASCADE;
alter table award_gifts add constraint award_gifts_award_id_fkey FOREIGN KEY (award_id) REFERENCES award_types(id);
alter table award_gifts add constraint award_gifts_giver_id_fkey FOREIGN KEY (giver_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table blocks add constraint blocks_blocked_id_fkey FOREIGN KEY (blocked_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table blocks add constraint blocks_blocker_id_fkey FOREIGN KEY (blocker_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table channel_members add constraint channel_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table channel_members add constraint channel_members_channel_id_fkey FOREIGN KEY (channel_id) REFERENCES channels(id) ON DELETE CASCADE;
alter table channels add constraint channels_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table communities add constraint communities_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table community_flair add constraint community_flair_community_id_fkey FOREIGN KEY (community_id) REFERENCES communities(id) ON DELETE CASCADE;
alter table community_members add constraint community_members_community_id_fkey FOREIGN KEY (community_id) REFERENCES communities(id) ON DELETE CASCADE;
alter table community_members add constraint community_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table community_rules add constraint community_rules_community_id_fkey FOREIGN KEY (community_id) REFERENCES communities(id) ON DELETE CASCADE;
alter table conversation_members add constraint conversation_members_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;
alter table conversation_members add constraint conversation_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table conversations add constraint conversations_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE CASCADE;
alter table custom_feed_communities add constraint custom_feed_communities_feed_id_fkey FOREIGN KEY (feed_id) REFERENCES custom_feeds(id) ON DELETE CASCADE;
alter table custom_feed_communities add constraint custom_feed_communities_community_id_fkey FOREIGN KEY (community_id) REFERENCES communities(id) ON DELETE CASCADE;
alter table custom_feeds add constraint custom_feeds_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table follows add constraint follows_follower_id_fkey FOREIGN KEY (follower_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table follows add constraint follows_following_id_fkey FOREIGN KEY (following_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table game_scores add constraint game_scores_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table list_members add constraint list_members_list_id_fkey FOREIGN KEY (list_id) REFERENCES lists(id) ON DELETE CASCADE;
alter table list_members add constraint list_members_member_id_fkey FOREIGN KEY (member_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table lists add constraint lists_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table message_reactions add constraint message_reactions_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;
alter table message_reactions add constraint message_reactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table message_reactions add constraint message_reactions_message_id_fkey FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE;
alter table messages add constraint messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table messages add constraint messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;
alter table mutes add constraint mutes_muter_id_fkey FOREIGN KEY (muter_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table neural_credentials add constraint neural_credentials_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table notifications add constraint notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table oracle_messages add constraint oracle_messages_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table poll_options add constraint poll_options_poll_id_fkey FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE CASCADE;
alter table poll_votes add constraint poll_votes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table poll_votes add constraint poll_votes_poll_id_fkey FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE CASCADE;
alter table poll_votes add constraint poll_votes_option_id_fkey FOREIGN KEY (option_id) REFERENCES poll_options(id) ON DELETE CASCADE;
alter table polls add constraint polls_transmission_id_fkey FOREIGN KEY (transmission_id) REFERENCES transmissions(id) ON DELETE CASCADE;
alter table post_events add constraint post_events_transmission_id_fkey FOREIGN KEY (transmission_id) REFERENCES transmissions(id) ON DELETE CASCADE;
alter table post_views add constraint post_views_transmission_id_fkey FOREIGN KEY (transmission_id) REFERENCES transmissions(id) ON DELETE CASCADE;
alter table post_views add constraint post_views_viewer_id_fkey FOREIGN KEY (viewer_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table privacy_settings add constraint privacy_settings_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table profiles add constraint profiles_referred_by_fkey FOREIGN KEY (referred_by) REFERENCES profiles(id);
alter table purchases add constraint purchases_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table purchases add constraint purchases_item_id_fkey FOREIGN KEY (item_id) REFERENCES shop_items(id);
alter table reactions add constraint reactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table reactions add constraint reactions_transmission_id_fkey FOREIGN KEY (transmission_id) REFERENCES transmissions(id) ON DELETE CASCADE;
alter table reports add constraint reports_reporter_id_fkey FOREIGN KEY (reporter_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table transmissions add constraint transmissions_community_fk FOREIGN KEY (community_id) REFERENCES communities(id) ON DELETE SET NULL;
alter table transmissions add constraint transmissions_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES transmissions(id);
alter table transmissions add constraint transmissions_flair_fk FOREIGN KEY (flair_id) REFERENCES community_flair(id) ON DELETE SET NULL;
alter table transmissions add constraint transmissions_author_id_fkey FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table user_badges add constraint user_badges_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table user_badges add constraint user_badges_badge_id_fkey FOREIGN KEY (badge_id) REFERENCES badges(id) ON DELETE CASCADE;
alter table user_blocks add constraint user_blocks_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table user_blocks add constraint user_blocks_target_id_fkey FOREIGN KEY (target_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table user_inventory add constraint user_inventory_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table user_inventory add constraint user_inventory_item_id_fkey FOREIGN KEY (item_id) REFERENCES space_items(id) ON DELETE CASCADE;
alter table user_keys add constraint user_keys_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table user_missions add constraint user_missions_mission_id_fkey FOREIGN KEY (mission_id) REFERENCES missions(id) ON DELETE CASCADE;
alter table user_missions add constraint user_missions_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table user_roles add constraint user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table user_space add constraint user_space_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table votes add constraint votes_transmission_id_fkey FOREIGN KEY (transmission_id) REFERENCES transmissions(id) ON DELETE CASCADE;
alter table votes add constraint votes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX ad_campaigns_owner_idx ON public.ad_campaigns USING btree (owner_id);
CREATE INDEX ad_campaigns_status_idx ON public.ad_campaigns USING btree (status);
CREATE INDEX ad_clicks_campaign_idx ON public.ad_clicks USING btree (campaign_id);
CREATE INDEX ad_conversions_campaign_idx ON public.ad_conversions USING btree (campaign_id);
CREATE INDEX ad_creatives_campaign_idx ON public.ad_creatives USING btree (campaign_id);
CREATE INDEX ad_impressions_campaign_idx ON public.ad_impressions USING btree (campaign_id);
CREATE INDEX award_gifts_transmission_idx ON public.award_gifts USING btree (transmission_id);
CREATE INDEX community_members_user_idx ON public.community_members USING btree (user_id);
CREATE INDEX idx_ad_campaigns_account_id ON public.ad_campaigns USING btree (account_id);
CREATE INDEX idx_ad_clicks_creative_id ON public.ad_clicks USING btree (creative_id);
CREATE INDEX idx_ad_clicks_user_id ON public.ad_clicks USING btree (user_id);
CREATE INDEX idx_ad_conversions_creative_id ON public.ad_conversions USING btree (creative_id);
CREATE INDEX idx_ad_conversions_user_id ON public.ad_conversions USING btree (user_id);
CREATE INDEX idx_ad_creatives_owner_id ON public.ad_creatives USING btree (owner_id);
CREATE INDEX idx_ad_impressions_creative_id ON public.ad_impressions USING btree (creative_id);
CREATE INDEX idx_ad_impressions_user_id ON public.ad_impressions USING btree (user_id);
CREATE INDEX idx_ad_reviews_reviewer_id ON public.ad_reviews USING btree (reviewer_id);
CREATE INDEX idx_ad_targeting_owner_id ON public.ad_targeting USING btree (owner_id);
CREATE INDEX idx_announcements_created_by ON public.announcements USING btree (created_by);
CREATE INDEX idx_avatars_user_id ON public.avatars USING btree (user_id);
CREATE INDEX idx_award_gifts_award_id ON public.award_gifts USING btree (award_id);
CREATE INDEX idx_award_gifts_giver_id ON public.award_gifts USING btree (giver_id);
CREATE INDEX idx_blocks_blocked_id ON public.blocks USING btree (blocked_id);
CREATE INDEX idx_channel_members_user_id ON public.channel_members USING btree (user_id);
CREATE INDEX idx_channels_created_by ON public.channels USING btree (created_by);
CREATE INDEX idx_communities_owner_id ON public.communities USING btree (owner_id);
CREATE INDEX idx_community_flair_community_id ON public.community_flair USING btree (community_id);
CREATE INDEX idx_community_rules_community_id ON public.community_rules USING btree (community_id);
CREATE INDEX idx_conversations_created_by ON public.conversations USING btree (created_by);
CREATE INDEX idx_custom_feed_communities_community_id ON public.custom_feed_communities USING btree (community_id);
CREATE INDEX idx_custom_feeds_owner_id ON public.custom_feeds USING btree (owner_id);
CREATE INDEX idx_follows_following_id ON public.follows USING btree (following_id);
CREATE INDEX idx_game_scores_game ON public.game_scores USING btree (game, score DESC);
CREATE INDEX idx_game_scores_user ON public.game_scores USING btree (user_id);
CREATE INDEX idx_list_members_member_id ON public.list_members USING btree (member_id);
CREATE INDEX idx_lists_owner_id ON public.lists USING btree (owner_id);
CREATE INDEX idx_members_user ON public.conversation_members USING btree (user_id);
CREATE INDEX idx_message_reactions_user_id ON public.message_reactions USING btree (user_id);
CREATE INDEX idx_messages_conversation ON public.messages USING btree (conversation_id, created_at);
CREATE INDEX idx_messages_sender_id ON public.messages USING btree (sender_id);
CREATE INDEX idx_notifications_user ON public.notifications USING btree (user_id, read, created_at DESC);
CREATE INDEX idx_poll_options_poll_id ON public.poll_options USING btree (poll_id);
CREATE INDEX idx_poll_votes_option_id ON public.poll_votes USING btree (option_id);
CREATE INDEX idx_poll_votes_user_id ON public.poll_votes USING btree (user_id);
CREATE INDEX idx_profiles_referred_by ON public.profiles USING btree (referred_by);
CREATE INDEX idx_purchases_item_id ON public.purchases USING btree (item_id);
CREATE INDEX idx_purchases_user_id ON public.purchases USING btree (user_id);
CREATE INDEX idx_reactions_conversation ON public.message_reactions USING btree (conversation_id);
CREATE INDEX idx_reactions_message ON public.message_reactions USING btree (message_id);
CREATE INDEX idx_reactions_transmission_id ON public.reactions USING btree (transmission_id);
CREATE INDEX idx_reports_reporter_id ON public.reports USING btree (reporter_id);
CREATE INDEX idx_transmissions_author ON public.transmissions USING btree (author_id);
CREATE INDEX idx_transmissions_community_id ON public.transmissions USING btree (community_id);
CREATE INDEX idx_transmissions_created ON public.transmissions USING btree (created_at DESC);
CREATE INDEX idx_transmissions_flair_id ON public.transmissions USING btree (flair_id);
CREATE INDEX idx_transmissions_parent_id ON public.transmissions USING btree (parent_id);
CREATE INDEX idx_user_badges_badge_id ON public.user_badges USING btree (badge_id);
CREATE INDEX idx_user_blocks_target_id ON public.user_blocks USING btree (target_id);
CREATE INDEX idx_user_inventory_item_id ON public.user_inventory USING btree (item_id);
CREATE INDEX idx_user_missions_mission_id ON public.user_missions USING btree (mission_id);
CREATE INDEX idx_votes_user_id ON public.votes USING btree (user_id);
CREATE INDEX messages_conversation_created_idx ON public.messages USING btree (conversation_id, created_at DESC);
CREATE INDEX neural_credentials_user_idx ON public.neural_credentials USING btree (user_id);
CREATE INDEX oracle_messages_user_created_idx ON public.oracle_messages USING btree (user_id, created_at);
CREATE INDEX post_events_transmission_idx ON public.post_events USING btree (transmission_id);
CREATE INDEX post_views_tid_idx ON public.post_views USING btree (transmission_id);
CREATE INDEX post_views_viewer_idx ON public.post_views USING btree (viewer_id);
CREATE INDEX user_inventory_user_idx ON public.user_inventory USING btree (user_id);
CREATE INDEX votes_transmission_idx ON public.votes USING btree (transmission_id);
CREATE OR REPLACE FUNCTION public.ad_account_stats(_owner uuid)
 RETURNS TABLE(impressions bigint, reach bigint, clicks bigint, conversions bigint, spend_cents bigint, active_campaigns bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if _owner <> auth.uid() and not public.is_admin(auth.uid()) then
    raise exception 'not authorized';
  end if;

  return query
  with owned as (
    select id, bid_cpm_cents, status from public.ad_campaigns where owner_id = _owner
  )
  select
    (select count(*) from public.ad_impressions i join owned o on o.id = i.campaign_id),
    (select count(distinct i.viewer_id) from public.ad_impressions i join owned o on o.id = i.campaign_id),
    (select count(*) from public.ad_clicks k join owned o on o.id = k.campaign_id),
    (select count(*) from public.ad_conversions v join owned o on o.id = v.campaign_id),
    coalesce((
      select round(sum(
        (select count(*) from public.ad_impressions i where i.campaign_id = o.id)::numeric
        * o.bid_cpm_cents / 1000.0))
      from owned o), 0)::bigint,
    (select count(*) from owned where status = 'active');
end;
$function$
;
CREATE OR REPLACE FUNCTION public.ad_campaign_spend_cents(_campaign uuid)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(
    round(
      (select count(*) from public.ad_impressions i where i.campaign_id = _campaign)::numeric
      * (select bid_cpm_cents from public.ad_campaigns c where c.id = _campaign)::numeric
      / 1000.0
    ), 0)::bigint;
$function$
;
CREATE OR REPLACE FUNCTION public.ad_campaign_stats(_campaign uuid)
 RETURNS TABLE(impressions bigint, reach bigint, clicks bigint, conversions bigint, spend_cents bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (
    select 1 from public.ad_campaigns c
    where c.id = _campaign
      and (c.owner_id = auth.uid() or public.is_admin(auth.uid()))
  ) then
    raise exception 'not authorized';
  end if;

  return query
  select
    (select count(*) from public.ad_impressions i where i.campaign_id = _campaign),
    (select count(distinct i.viewer_id) from public.ad_impressions i where i.campaign_id = _campaign),
    (select count(*) from public.ad_clicks k where k.campaign_id = _campaign),
    (select count(*) from public.ad_conversions v where v.campaign_id = _campaign),
    public.ad_campaign_spend_cents(_campaign);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.ad_campaign_timeseries(_campaign uuid, _days integer DEFAULT 14)
 RETURNS TABLE(day date, impressions bigint, clicks bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (
    select 1 from public.ad_campaigns c
    where c.id = _campaign
      and (c.owner_id = auth.uid() or public.is_admin(auth.uid()))
  ) then
    raise exception 'not authorized';
  end if;

  return query
  with days as (
    select generate_series(
      (current_date - (greatest(_days, 1) - 1)),
      current_date,
      interval '1 day'
    )::date as day
  )
  select d.day,
    (select count(*) from public.ad_impressions i
       where i.campaign_id = _campaign and i.created_at::date = d.day),
    (select count(*) from public.ad_clicks k
       where k.campaign_id = _campaign and k.created_at::date = d.day)
  from days d
  order by d.day;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.admin_review_campaign(_campaign uuid, _decision text, _reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'not authorized';
  end if;
  if _decision not in ('approved','rejected') then
    raise exception 'invalid decision';
  end if;

  insert into public.ad_reviews(campaign_id, decision, reason, reviewer_id, reviewed_at)
  values (_campaign, _decision, _reason, auth.uid(), now())
  on conflict (campaign_id) do update
    set decision = excluded.decision,
        reason = excluded.reason,
        reviewer_id = excluded.reviewer_id,
        reviewed_at = excluded.reviewed_at;

  update public.ad_campaigns
    set status = case when _decision = 'approved' then 'active' else 'rejected' end,
        updated_at = now()
    where id = _campaign;
end;
$function$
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
CREATE OR REPLACE FUNCTION public.cosmic_community_standing(_uid uuid)
 RETURNS TABLE(community_id uuid, slug text, name text, accent text, standing integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    c.id,
    c.slug,
    c.name,
    c.accent,
    coalesce(round(sum(s.pts)), 0)::int as standing
  from public.karma_scored s
  join public.communities c on c.id = s.community_id
  where s.recipient_id = _uid
    and s.community_id is not null
  group by c.id, c.slug, c.name, c.accent
  having coalesce(round(sum(s.pts)), 0) > 0
  order by standing desc;
$function$
;
CREATE OR REPLACE FUNCTION public.cosmic_karma(_uid uuid)
 RETURNS TABLE(post_karma integer, comment_karma integer, helpfulness integer, curator integer, resonators integer, total integer, contributors integer, weekly integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with facets as (
    select
      coalesce(round(sum(pts) filter (where facet = 'post')), 0)::int         as post_karma,
      coalesce(round(sum(pts) filter (where facet = 'comment')), 0)::int      as comment_karma,
      coalesce(round(sum(pts) filter (where facet = 'helpfulness')), 0)::int  as helpfulness,
      coalesce(round(sum(pts) filter (where facet = 'curator')), 0)::int      as curator,
      coalesce(round(sum(pts) filter (where facet = 'resonators')), 0)::int   as resonators,
      count(distinct giver_id)::int                                           as contributors
    from public.karma_scored
    where recipient_id = _uid
  ),
  wk as (
    -- karma earned from acts within the last 7 days (rising signal)
    select coalesce(round(sum(
             base_points * power(0.5, extract(epoch from (now() - created_at)) / (86400 * 120))
           )), 0)::int as weekly
      from public.karma_events
     where recipient_id = _uid
       and created_at > now() - interval '7 days'
  )
  select
    f.post_karma,
    f.comment_karma,
    f.helpfulness,
    f.curator,
    f.resonators,
    (f.post_karma + f.comment_karma + f.helpfulness + f.curator + f.resonators)::int as total,
    f.contributors,
    w.weekly
  from facets f cross join wk w;
$function$
;
CREATE OR REPLACE FUNCTION public.cosmic_karma_breakdown(_uid uuid)
 RETURNS TABLE(facet text, label text, points integer, contributors integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    s.facet,
    case s.facet
      when 'post'        then 'Post resonance'
      when 'comment'     then 'Comment resonance'
      when 'helpfulness' then 'Helpfulness (replies you sparked)'
      when 'curator'     then 'Curator (great shares)'
      when 'resonators'  then 'Resonators (followers)'
      else s.facet
    end as label,
    coalesce(round(sum(s.pts)), 0)::int as points,
    count(distinct s.giver_id)::int     as contributors
  from public.karma_scored s
  where s.recipient_id = _uid
  group by s.facet
  order by points desc;
$function$
;
CREATE OR REPLACE FUNCTION public.cosmic_karma_leaderboard(_limit integer DEFAULT 50, _community uuid DEFAULT NULL::uuid)
 RETURNS TABLE(user_id uuid, handle text, display_name text, species text, aura_color text, total integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    p.id,
    p.handle,
    p.display_name,
    p.species,
    p.aura_color,
    coalesce(round(sum(s.pts)), 0)::int as total
  from public.karma_scored s
  join public.profiles p on p.id = s.recipient_id
  where (_community is null or s.community_id = _community)
  group by p.id, p.handle, p.display_name, p.species, p.aura_color
  having coalesce(round(sum(s.pts)), 0) > 0
  order by total desc
  limit greatest(1, least(_limit, 200));
$function$
;
CREATE OR REPLACE FUNCTION public.cosmic_karma_rising(_limit integer DEFAULT 50)
 RETURNS TABLE(user_id uuid, handle text, display_name text, species text, aura_color text, gained integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    p.id,
    p.handle,
    p.display_name,
    p.species,
    p.aura_color,
    coalesce(round(sum(
      e.base_points * power(0.5, extract(epoch from (now() - e.created_at)) / (86400 * 120))
    )), 0)::int as gained
  from public.karma_events e
  join public.profiles p on p.id = e.recipient_id
  where e.created_at > now() - interval '7 days'
  group by p.id, p.handle, p.display_name, p.species, p.aura_color
  having coalesce(round(sum(
      e.base_points * power(0.5, extract(epoch from (now() - e.created_at)) / (86400 * 120))
    )), 0) > 0
  order by gained desc
  limit greatest(1, least(_limit, 200));
$function$
;
CREATE OR REPLACE FUNCTION public.estimate_ad_reach(_species text[] DEFAULT '{}'::text[], _communities uuid[] DEFAULT '{}'::uuid[])
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select count(distinct p.id)::bigint
  from public.profiles p
  where (
    coalesce(array_length(_species, 1), 0) = 0
    or p.species::text = any(_species)
  )
  and (
    coalesce(array_length(_communities, 1), 0) = 0
    or exists (
      select 1 from public.community_members m
      where m.user_id = p.id and m.community_id = any(_communities)
    )
  );
$function$
;
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  base_handle text;
  final_handle text;
BEGIN
  base_handle := COALESCE(
    NULLIF(new.raw_user_meta_data->>'handle', ''),
    split_part(new.email, '@', 1)
  );
  -- ensure uniqueness on profiles.handle
  final_handle := base_handle;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE handle = final_handle) THEN
    final_handle := base_handle || '_' || left(new.id::text, 6);
  END IF;

  INSERT INTO public.profiles (id, handle, display_name, onboarding_complete)
  VALUES (
    new.id,
    final_handle,
    COALESCE(NULLIF(new.raw_user_meta_data->>'display_name', ''), base_handle),
    false
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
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
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.profiles
    where id = _uid and is_admin = true
  );
$function$
;
CREATE OR REPLACE FUNCTION public.is_community_mod(_community uuid, _uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.community_members
    where community_id = _community and user_id = _uid and role in ('owner','mod')
  ) or exists (
    select 1 from public.communities
    where id = _community and owner_id = _uid
  );
$function$
;
CREATE OR REPLACE FUNCTION public.is_conversation_creator(_conversation_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.conversations
    where id = _conversation_id and created_by = _user_id
  );
$function$
;
CREATE OR REPLACE FUNCTION public.is_conversation_member(_conversation_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = _conversation_id and user_id = _user_id
  );
$function$
;
CREATE OR REPLACE FUNCTION public.is_conversation_member(c_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members
    WHERE conversation_id = c_id AND user_id = auth.uid()
  );
$function$
;
CREATE OR REPLACE FUNCTION public.post_view_count(_tid uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select count(*)::int from public.post_views where transmission_id = _tid;
$function$
;
CREATE OR REPLACE FUNCTION public.purchase_space_item(p_item_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid     uuid := auth.uid();
  v_price   integer;
  v_active  boolean;
  v_balance integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  select credit_price, is_active into v_price, v_active
  from public.space_items where id = p_item_id;

  if v_price is null then
    return jsonb_build_object('ok', false, 'error', 'item_not_found');
  end if;
  if not v_active then
    return jsonb_build_object('ok', false, 'error', 'item_inactive');
  end if;

  if exists (select 1 from public.user_inventory where user_id = v_uid and item_id = p_item_id) then
    return jsonb_build_object('ok', true, 'already_owned', true);
  end if;

  -- Atomic: only deduct if the being can actually afford it.
  update public.profiles
     set starseeds_balance = starseeds_balance - v_price
   where id = v_uid and starseeds_balance >= v_price
  returning starseeds_balance into v_balance;

  if v_balance is null then
    return jsonb_build_object('ok', false, 'error', 'insufficient_credits');
  end if;

  insert into public.user_inventory(user_id, item_id)
  values (v_uid, p_item_id)
  on conflict do nothing;

  return jsonb_build_object('ok', true, 'balance', v_balance);
end;
$function$
;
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
$function$
;
CREATE OR REPLACE FUNCTION public.record_ad_click(_campaign uuid, _creative uuid, _viewer text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  insert into public.ad_clicks(campaign_id, creative_id, viewer_id, user_id)
  values (_campaign, _creative, _viewer, auth.uid());
$function$
;
CREATE OR REPLACE FUNCTION public.record_ad_conversion(_campaign uuid, _creative uuid, _viewer text, _value_cents bigint DEFAULT 0)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  insert into public.ad_conversions(campaign_id, creative_id, viewer_id, user_id, value_cents)
  values (_campaign, _creative, _viewer, auth.uid(), coalesce(_value_cents, 0));
$function$
;
CREATE OR REPLACE FUNCTION public.record_ad_impression(_campaign uuid, _creative uuid, _viewer text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  _inserted int;
  _budget bigint;
begin
  insert into public.ad_impressions(campaign_id, creative_id, viewer_id, user_id)
  values (_campaign, _creative, _viewer, auth.uid())
  on conflict (campaign_id, viewer_id, day) do nothing;
  get diagnostics _inserted = row_count;

  if _inserted > 0 then
    select lifetime_budget_cents into _budget from public.ad_campaigns where id = _campaign;
    if _budget is not null and _budget > 0
       and public.ad_campaign_spend_cents(_campaign) >= _budget then
      update public.ad_campaigns
        set status = 'ended', updated_at = now()
        where id = _campaign and status = 'active';
    end if;
  end if;

  return _inserted > 0;
end;
$function$
;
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
$function$
;
CREATE OR REPLACE FUNCTION public.serve_ads(_viewer_species text DEFAULT NULL::text, _format text DEFAULT 'feed'::text, _limit integer DEFAULT 3)
 RETURNS TABLE(campaign_id uuid, creative_id uuid, objective text, format text, headline text, body text, media_url text, cta_label text, destination_url text, in_app_target text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select c.id, cr.id, c.objective, cr.format, cr.headline, cr.body,
         cr.media_url, cr.cta_label, cr.destination_url, cr.in_app_target
  from public.ad_campaigns c
  join public.ad_creatives cr on cr.campaign_id = c.id and cr.format = _format
  left join public.ad_targeting t on t.campaign_id = c.id
  where c.status = 'active'
    and (c.start_date is null or c.start_date <= now())
    and (c.end_date is null or c.end_date >= now())
    and (
      c.lifetime_budget_cents = 0
      or public.ad_campaign_spend_cents(c.id) < c.lifetime_budget_cents
    )
    and (
      t.species is null
      or coalesce(array_length(t.species, 1), 0) = 0
      or (_viewer_species is not null and _viewer_species = any(t.species))
    )
  order by c.bid_cpm_cents desc, random()
  limit greatest(_limit, 0);
$function$
;
CREATE OR REPLACE FUNCTION public.sync_reaction_counts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  t_id uuid;
  r_type text;
  delta int;
BEGIN
  IF TG_OP = 'INSERT' THEN
    t_id := NEW.transmission_id; r_type := NEW.type::text; delta := 1;
  ELSE
    t_id := OLD.transmission_id; r_type := OLD.type::text; delta := -1;
  END IF;

  UPDATE public.transmissions SET
    resonate_count   = GREATEST(0, resonate_count   + CASE WHEN r_type = 'resonate'   THEN delta ELSE 0 END),
    activate_count   = GREATEST(0, activate_count   + CASE WHEN r_type = 'activate'   THEN delta ELSE 0 END),
    transmit_count   = GREATEST(0, transmit_count   + CASE WHEN r_type = 'transmit'   THEN delta ELSE 0 END),
    codex_count      = GREATEST(0, codex_count      + CASE WHEN r_type = 'codex'      THEN delta ELSE 0 END),
    dissonance_count = GREATEST(0, dissonance_count + CASE WHEN r_type = 'dissonance' THEN delta ELSE 0 END)
  WHERE id = t_id;

  RETURN COALESCE(NEW, OLD);
END;
$function$
;
CREATE OR REPLACE FUNCTION public.transmission_score(_tid uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(sum(value), 0)::int from public.votes where transmission_id = _tid;
$function$
;
CREATE OR REPLACE FUNCTION public.user_karma(_uid uuid)
 RETURNS TABLE(post_karma integer, comment_karma integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    coalesce(sum(v.value) filter (where t.parent_id is null), 0)::int as post_karma,
    coalesce(sum(v.value) filter (where t.parent_id is not null), 0)::int as comment_karma
  from public.transmissions t
  left join public.votes v on v.transmission_id = t.id
  where t.author_id = _uid;
$function$
;
create view public.karma_events with (security_invoker=on) as  SELECT t.author_id AS recipient_id,
    v.user_id AS giver_id,
    'post'::text AS facet,
    t.community_id,
    (3)::numeric AS base_points,
    v.created_at
   FROM (votes v
     JOIN transmissions t ON ((t.id = v.transmission_id)))
  WHERE ((v.value = 1) AND (t.parent_id IS NULL) AND (v.user_id <> t.author_id))
UNION ALL
 SELECT t.author_id AS recipient_id,
    v.user_id AS giver_id,
    'comment'::text AS facet,
    t.community_id,
    (2)::numeric AS base_points,
    v.created_at
   FROM (votes v
     JOIN transmissions t ON ((t.id = v.transmission_id)))
  WHERE ((v.value = 1) AND (t.parent_id IS NOT NULL) AND (v.user_id <> t.author_id))
UNION ALL
 SELECT p.author_id AS recipient_id,
    c.author_id AS giver_id,
    'helpfulness'::text AS facet,
    p.community_id,
    (3)::numeric AS base_points,
    c.created_at
   FROM (transmissions c
     JOIN transmissions p ON ((p.id = c.parent_id)))
  WHERE (c.author_id <> p.author_id)
UNION ALL
 SELECT t.author_id AS recipient_id,
    v.user_id AS giver_id,
    'curator'::text AS facet,
    t.community_id,
    (2)::numeric AS base_points,
    v.created_at
   FROM (votes v
     JOIN transmissions t ON ((t.id = v.transmission_id)))
  WHERE ((v.value = 1) AND (t.parent_id IS NULL) AND (v.user_id <> t.author_id) AND ((COALESCE(t.link_url, ''::text) <> ''::text) OR ((t.media_urls IS NOT NULL) AND (array_length(t.media_urls, 1) > 0))))
UNION ALL
 SELECT f.following_id AS recipient_id,
    f.follower_id AS giver_id,
    'resonators'::text AS facet,
    NULL::uuid AS community_id,
    (5)::numeric AS base_points,
    f.created_at
   FROM follows f
  WHERE (f.follower_id <> f.following_id);
create view public.karma_scored with (security_invoker=on) as  WITH decayed AS (
         SELECT karma_events.recipient_id,
            karma_events.giver_id,
            karma_events.facet,
            karma_events.community_id,
            (karma_events.base_points * power(0.5, (EXTRACT(epoch FROM (now() - karma_events.created_at)) / ((86400 * 120))::numeric))) AS pts,
            karma_events.created_at
           FROM karma_events
        ), capped AS (
         SELECT decayed.recipient_id,
            decayed.facet,
            decayed.giver_id,
            decayed.community_id,
            LEAST(sum(decayed.pts), (10)::numeric) AS pts,
            max(decayed.created_at) AS last_at
           FROM decayed
          GROUP BY decayed.recipient_id, decayed.facet, decayed.giver_id, decayed.community_id
        )
 SELECT recipient_id,
    facet,
    giver_id,
    community_id,
    pts,
    last_at
   FROM capped;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
CREATE TRIGGER on_reaction_change AFTER INSERT OR DELETE ON public.reactions FOR EACH ROW EXECUTE FUNCTION sync_reaction_counts();
alter table public.ad_accounts enable row level security;
alter table public.ad_campaigns enable row level security;
alter table public.ad_clicks enable row level security;
alter table public.ad_conversions enable row level security;
alter table public.ad_creatives enable row level security;
alter table public.ad_impressions enable row level security;
alter table public.ad_reviews enable row level security;
alter table public.ad_targeting enable row level security;
alter table public.ai_usage enable row level security;
alter table public.announcements enable row level security;
alter table public.avatars enable row level security;
alter table public.award_gifts enable row level security;
alter table public.award_types enable row level security;
alter table public.badges enable row level security;
alter table public.blocks enable row level security;
alter table public.channel_members enable row level security;
alter table public.channels enable row level security;
alter table public.communities enable row level security;
alter table public.community_flair enable row level security;
alter table public.community_members enable row level security;
alter table public.community_rules enable row level security;
alter table public.conversation_members enable row level security;
alter table public.conversations enable row level security;
alter table public.custom_feed_communities enable row level security;
alter table public.custom_feeds enable row level security;
alter table public.follows enable row level security;
alter table public.game_scores enable row level security;
alter table public.list_members enable row level security;
alter table public.lists enable row level security;
alter table public.message_reactions enable row level security;
alter table public.messages enable row level security;
alter table public.missions enable row level security;
alter table public.mutes enable row level security;
alter table public.neural_credentials enable row level security;
alter table public.notifications enable row level security;
alter table public.onboarding_sessions enable row level security;
alter table public.oracle_messages enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
alter table public.polls enable row level security;
alter table public.post_events enable row level security;
alter table public.post_views enable row level security;
alter table public.privacy_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.purchases enable row level security;
alter table public.reactions enable row level security;
alter table public.reports enable row level security;
alter table public.shop_items enable row level security;
alter table public.space_items enable row level security;
alter table public.transmissions enable row level security;
alter table public.user_badges enable row level security;
alter table public.user_blocks enable row level security;
alter table public.user_inventory enable row level security;
alter table public.user_keys enable row level security;
alter table public.user_missions enable row level security;
alter table public.user_roles enable row level security;
alter table public.user_space enable row level security;
alter table public.votes enable row level security;
create policy "Owners create own ad account" on public.ad_accounts as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners read own ad account" on public.ad_accounts as PERMISSIVE for SELECT to authenticated using (((( SELECT auth.uid() AS uid) = owner_id) OR is_admin(( SELECT auth.uid() AS uid))));
create policy "Owners update own ad account" on public.ad_accounts as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id)) with check ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners delete campaigns" on public.ad_campaigns as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners and admins read campaigns" on public.ad_campaigns as PERMISSIVE for SELECT to authenticated using (((( SELECT auth.uid() AS uid) = owner_id) OR is_admin(( SELECT auth.uid() AS uid))));
create policy "Owners create campaigns" on public.ad_campaigns as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners and admins update campaigns" on public.ad_campaigns as PERMISSIVE for UPDATE to authenticated using (((( SELECT auth.uid() AS uid) = owner_id) OR is_admin(( SELECT auth.uid() AS uid)))) with check (((( SELECT auth.uid() AS uid) = owner_id) OR is_admin(( SELECT auth.uid() AS uid))));
create policy "Owners and admins read clicks" on public.ad_clicks as PERMISSIVE for SELECT to authenticated using ((is_admin(( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM ad_campaigns c
  WHERE ((c.id = ad_clicks.campaign_id) AND (c.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "Owners and admins read conversions" on public.ad_conversions as PERMISSIVE for SELECT to authenticated using ((is_admin(( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM ad_campaigns c
  WHERE ((c.id = ad_conversions.campaign_id) AND (c.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "Owners update creatives" on public.ad_creatives as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id)) with check ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners delete creatives" on public.ad_creatives as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners write creatives" on public.ad_creatives as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners and admins read creatives" on public.ad_creatives as PERMISSIVE for SELECT to authenticated using (((( SELECT auth.uid() AS uid) = owner_id) OR is_admin(( SELECT auth.uid() AS uid))));
create policy "Owners and admins read impressions" on public.ad_impressions as PERMISSIVE for SELECT to authenticated using ((is_admin(( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM ad_campaigns c
  WHERE ((c.id = ad_impressions.campaign_id) AND (c.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "Admins update reviews" on public.ad_reviews as PERMISSIVE for UPDATE to authenticated using (is_admin(( SELECT auth.uid() AS uid))) with check (is_admin(( SELECT auth.uid() AS uid)));
create policy "Owners create own review row" on public.ad_reviews as PERMISSIVE for INSERT to authenticated with check ((EXISTS ( SELECT 1
   FROM ad_campaigns c
  WHERE ((c.id = ad_reviews.campaign_id) AND (c.owner_id = ( SELECT auth.uid() AS uid))))));
create policy "Owners and admins read reviews" on public.ad_reviews as PERMISSIVE for SELECT to authenticated using ((is_admin(( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM ad_campaigns c
  WHERE ((c.id = ad_reviews.campaign_id) AND (c.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "Owners update targeting" on public.ad_targeting as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id)) with check ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners delete targeting" on public.ad_targeting as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners write targeting" on public.ad_targeting as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners and admins read targeting" on public.ad_targeting as PERMISSIVE for SELECT to authenticated using (((( SELECT auth.uid() AS uid) = owner_id) OR is_admin(( SELECT auth.uid() AS uid))));
create policy "Announcements readable by all" on public.announcements as PERMISSIVE for SELECT to public using (true);
create policy "Admins manage announcements" on public.announcements as PERMISSIVE for ALL to authenticated using (is_admin(( SELECT auth.uid() AS uid))) with check (is_admin(( SELECT auth.uid() AS uid)));
create policy avatars_all on public.avatars as PERMISSIVE for ALL to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy avatars_select on public.avatars as PERMISSIVE for SELECT to public using (true);
create policy "Award gifts readable by all" on public.award_gifts as PERMISSIVE for SELECT to public using (true);
create policy "Users give awards" on public.award_gifts as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = giver_id));
create policy "Award catalog readable by all" on public.award_types as PERMISSIVE for SELECT to public using (true);
create policy badges_select on public.badges as PERMISSIVE for SELECT to public using (true);
create policy "Beings manage own blocks" on public.blocks as PERMISSIVE for ALL to authenticated using ((( SELECT auth.uid() AS uid) = blocker_id)) with check ((( SELECT auth.uid() AS uid) = blocker_id));
create policy "Members leave channels" on public.channel_members as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Members read own memberships" on public.channel_members as PERMISSIVE for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Members join channels" on public.channel_members as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users delete own channels" on public.channels as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = created_by));
create policy "Channels readable by all" on public.channels as PERMISSIVE for SELECT to public using (true);
create policy "Users create own channels" on public.channels as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = created_by));
create policy "Users manage own channels" on public.channels as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = created_by)) with check ((( SELECT auth.uid() AS uid) = created_by));
create policy "Owners manage communities" on public.communities as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id)) with check ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Communities readable by all" on public.communities as PERMISSIVE for SELECT to public using (true);
create policy "Owners delete communities" on public.communities as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Users create own communities" on public.communities as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Flair readable by all" on public.community_flair as PERMISSIVE for SELECT to public using (true);
create policy "Mods manage flair" on public.community_flair as PERMISSIVE for ALL to authenticated using (is_community_mod(community_id, ( SELECT auth.uid() AS uid))) with check (is_community_mod(community_id, ( SELECT auth.uid() AS uid)));
create policy "Members leave communities" on public.community_members as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Memberships readable by all" on public.community_members as PERMISSIVE for SELECT to public using (true);
create policy "Members join communities" on public.community_members as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Mods manage members" on public.community_members as PERMISSIVE for UPDATE to authenticated using (is_community_mod(community_id, ( SELECT auth.uid() AS uid))) with check (is_community_mod(community_id, ( SELECT auth.uid() AS uid)));
create policy "Mods manage rules" on public.community_rules as PERMISSIVE for ALL to authenticated using (is_community_mod(community_id, ( SELECT auth.uid() AS uid))) with check (is_community_mod(community_id, ( SELECT auth.uid() AS uid)));
create policy "Rules readable by all" on public.community_rules as PERMISSIVE for SELECT to public using (true);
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
create policy "Beings manage own feed items" on public.custom_feed_communities as PERMISSIVE for ALL to authenticated using ((EXISTS ( SELECT 1
   FROM custom_feeds f
  WHERE ((f.id = custom_feed_communities.feed_id) AND (f.owner_id = ( SELECT auth.uid() AS uid)))))) with check ((EXISTS ( SELECT 1
   FROM custom_feeds f
  WHERE ((f.id = custom_feed_communities.feed_id) AND (f.owner_id = ( SELECT auth.uid() AS uid))))));
create policy "Beings manage own feeds" on public.custom_feeds as PERMISSIVE for ALL to authenticated using ((( SELECT auth.uid() AS uid) = owner_id)) with check ((( SELECT auth.uid() AS uid) = owner_id));
create policy insert_follows on public.follows as PERMISSIVE for INSERT to public with check ((( SELECT auth.uid() AS uid) = follower_id));
create policy follows_select on public.follows as PERMISSIVE for SELECT to public using (true);
create policy follows_all on public.follows as PERMISSIVE for ALL to public using ((( SELECT auth.uid() AS uid) = follower_id));
create policy "game_scores: self insert" on public.game_scores as PERMISSIVE for INSERT to authenticated with check ((user_id = ( SELECT auth.uid() AS uid)));
create policy "game_scores: public read" on public.game_scores as PERMISSIVE for SELECT to public using (true);
create policy "List members visible with list" on public.list_members as PERMISSIVE for SELECT to public using ((EXISTS ( SELECT 1
   FROM lists l
  WHERE ((l.id = list_members.list_id) AND ((l.is_private = false) OR (l.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "Owners manage list members" on public.list_members as PERMISSIVE for ALL to authenticated using ((EXISTS ( SELECT 1
   FROM lists l
  WHERE ((l.id = list_members.list_id) AND (l.owner_id = ( SELECT auth.uid() AS uid)))))) with check ((EXISTS ( SELECT 1
   FROM lists l
  WHERE ((l.id = list_members.list_id) AND (l.owner_id = ( SELECT auth.uid() AS uid))))));
create policy "Lists visibility" on public.lists as PERMISSIVE for SELECT to public using (((is_private = false) OR (( SELECT auth.uid() AS uid) = owner_id)));
create policy "Beings manage own lists" on public.lists as PERMISSIVE for ALL to authenticated using ((( SELECT auth.uid() AS uid) = owner_id)) with check ((( SELECT auth.uid() AS uid) = owner_id));
create policy "reactions: self delete" on public.message_reactions as PERMISSIVE for DELETE to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "reactions: member insert" on public.message_reactions as PERMISSIVE for INSERT to authenticated with check (((user_id = ( SELECT auth.uid() AS uid)) AND is_conversation_member(conversation_id, ( SELECT auth.uid() AS uid))));
create policy "reactions: member read" on public.message_reactions as PERMISSIVE for SELECT to authenticated using (is_conversation_member(conversation_id, ( SELECT auth.uid() AS uid)));
create policy "messages: member insert" on public.messages as PERMISSIVE for INSERT to authenticated with check (((sender_id = ( SELECT auth.uid() AS uid)) AND is_conversation_member(conversation_id, ( SELECT auth.uid() AS uid))));
create policy "messages: member read" on public.messages as PERMISSIVE for SELECT to authenticated using (is_conversation_member(conversation_id, ( SELECT auth.uid() AS uid)));
create policy messages_select on public.messages as PERMISSIVE for SELECT to authenticated using (is_conversation_member(conversation_id));
create policy messages_insert on public.messages as PERMISSIVE for INSERT to authenticated with check (((( SELECT auth.uid() AS uid) = sender_id) AND is_conversation_member(conversation_id)));
create policy missions_select on public.missions as PERMISSIVE for SELECT to public using (true);
create policy "Beings manage own mutes" on public.mutes as PERMISSIVE for ALL to authenticated using ((( SELECT auth.uid() AS uid) = muter_id)) with check ((( SELECT auth.uid() AS uid) = muter_id));
create policy "Own neural credentials" on public.neural_credentials as PERMISSIVE for ALL to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy notifications_update on public.notifications as PERMISSIVE for UPDATE to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy "notifications: attributable insert" on public.notifications as PERMISSIVE for INSERT to authenticated with check (((( SELECT auth.uid() AS uid) IS NOT NULL) AND (COALESCE((payload ->> 'handle'::text), ''::text) = COALESCE(( SELECT profiles.handle
   FROM profiles
  WHERE (profiles.id = ( SELECT auth.uid() AS uid))), ''::text))));
create policy notifications_select on public.notifications as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy "chat-media: member write" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'chat-media'::text) AND ((storage.foldername(name))[2] = (( SELECT auth.uid() AS uid))::text) AND is_conversation_member(((storage.foldername(name))[1])::uuid, ( SELECT auth.uid() AS uid))));
create policy "profile-images owner update" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = 'profile-images'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "profile-images owner delete" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'profile-images'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "profile-images public read" on storage.objects as PERMISSIVE for SELECT to public using ((bucket_id = 'profile-images'::text));
create policy "profile-images owner insert" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'profile-images'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "chat-media: member read" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'chat-media'::text) AND is_conversation_member(((storage.foldername(name))[1])::uuid, ( SELECT auth.uid() AS uid))));
create policy "oracle_messages: owner delete" on public.oracle_messages as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "oracle_messages: owner insert" on public.oracle_messages as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "oracle_messages: owner read" on public.oracle_messages as PERMISSIVE for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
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
create policy "Authors read own post events" on public.post_events as PERMISSIVE for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM transmissions t
  WHERE ((t.id = post_events.transmission_id) AND (t.author_id = ( SELECT auth.uid() AS uid))))));
create policy "post_views: author read" on public.post_views as PERMISSIVE for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM transmissions t
  WHERE ((t.id = post_views.transmission_id) AND (t.author_id = ( SELECT auth.uid() AS uid))))));
create policy "Beings manage own privacy" on public.privacy_settings as PERMISSIVE for ALL to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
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
create policy reports_insert on public.reports as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = reporter_id));
create policy reports_select_own on public.reports as PERMISSIVE for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = reporter_id));
create policy shop_items_select on public.shop_items as PERMISSIVE for SELECT to public using (true);
create policy "space_items public read" on public.space_items as PERMISSIVE for SELECT to public using (true);
create policy transmissions_select on public.transmissions as PERMISSIVE for SELECT to public using (true);
create policy transmissions_delete on public.transmissions as PERMISSIVE for DELETE to public using ((( SELECT auth.uid() AS uid) = author_id));
create policy transmissions_insert on public.transmissions as PERMISSIVE for INSERT to public with check ((( SELECT auth.uid() AS uid) = author_id));
create policy "Mods moderate community posts" on public.transmissions as PERMISSIVE for UPDATE to authenticated using (((community_id IS NOT NULL) AND is_community_mod(community_id, ( SELECT auth.uid() AS uid)))) with check (((community_id IS NOT NULL) AND is_community_mod(community_id, ( SELECT auth.uid() AS uid))));
create policy "Mods delete community posts" on public.transmissions as PERMISSIVE for DELETE to authenticated using (((community_id IS NOT NULL) AND is_community_mod(community_id, ( SELECT auth.uid() AS uid))));
create policy update_transmissions on public.transmissions as PERMISSIVE for UPDATE to public using ((( SELECT auth.uid() AS uid) = author_id));
create policy user_badges_insert on public.user_badges as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy user_badges_select on public.user_badges as PERMISSIVE for SELECT to public using (true);
create policy user_blocks_all on public.user_blocks as PERMISSIVE for ALL to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "inventory owner read" on public.user_inventory as PERMISSIVE for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "user_keys: public read" on public.user_keys as PERMISSIVE for SELECT to public using (true);
create policy "user_keys: owner update" on public.user_keys as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "user_keys: owner upsert" on public.user_keys as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy user_keys_select on public.user_keys as PERMISSIVE for SELECT to authenticated using (true);
create policy user_keys_update on public.user_keys as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy user_missions_all on public.user_missions as PERMISSIVE for ALL to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy user_missions_select on public.user_missions as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can read their own roles" on public.user_roles as PERMISSIVE for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "space public read" on public.user_space as PERMISSIVE for SELECT to public using (true);
create policy "space owner insert" on public.user_space as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "space owner update" on public.user_space as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users change own votes" on public.votes as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Votes readable by all" on public.votes as PERMISSIVE for SELECT to public using (true);
create policy "Users clear own votes" on public.votes as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users cast own votes" on public.votes as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
insert into storage.buckets(id,name,public) values ('chat-media','chat-media',false) on conflict do nothing;
insert into storage.buckets(id,name,public) values ('profile-images','profile-images',true) on conflict do nothing;
alter publication supabase_realtime add table public.conversation_members;
alter publication supabase_realtime add table public.conversations;
alter publication supabase_realtime add table public.follows;
alter publication supabase_realtime add table public.message_reactions;
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.notifications;
alter publication supabase_realtime add table public.reactions;
alter publication supabase_realtime add table public.transmissions;
