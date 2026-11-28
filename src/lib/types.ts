// Shapes returned by the database RPCs (see supabase/migrations/*_social_rpc_api.sql).

export type ReactionType = "resonate" | "activate" | "transmit" | "codex" | "dissonance";
export type ResonateVariant = "resonate" | "ignite" | "awe" | "laugh";
export type FrequencyTag = "StarMessage" | "Mission" | "Activation" | "EarthReport" | "CosmicArt";
export type Visibility = "public" | "followers" | "channel";

export type Profile = {
  id: string;
  handle: string;
  display_name: string;
  species: string | null;
  aura_color: string | null;
  dimension_tier: number | null;
  rank: number | null;
  bio: string | null;
  frequency: string | null;
  mission: string | null;
  profile_link: string | null;
  links: { label: string; url: string }[];
  avatar_url: string | null;
  banner_url: string | null;
  location: string | null;
  is_demo: boolean;
  is_protected: boolean;
  account_status: "active" | "suspended" | "banned" | "deactivated";
  followers_count: number;
  following_count: number;
  posts_count: number;
  created_at: string;
};

export type ProfileView = Profile & {
  viewer: {
    is_me: boolean;
    following: boolean;
    followed_by: boolean;
    requested: boolean;
    blocked: boolean;
    muted: boolean;
    can_view_posts: boolean;
  };
  pinned_id: string | null;
};

export type MyProfile = Profile & {
  onboarding_complete: boolean;
  starseeds_balance: number;
  starseeds_lifetime: number;
  invite_code: string | null;
  is_test: boolean;
  suspended_until: string | null;
  status_reason: string | null;
  handle_changed_at: string | null;
  roles: string[];
  privacy: PrivacySettings | null;
  notification_preferences: NotificationPreferences | null;
};

export type PrivacySettings = {
  protected_account: boolean;
  who_can_reply: string;
  who_can_mention: string;
  who_can_tag: string;
  who_can_dm: string;
  find_by_email: boolean;
  find_by_handle: boolean;
  show_in_search: boolean;
  show_in_suggestions: boolean;
  hide_sensitive: boolean;
  muted_words: string[];
  personalized_ads: boolean;
  activity_tracking: boolean;
  default_post_audience: string;
};

export type NotificationPreferences = {
  follows: boolean;
  reactions: boolean;
  replies: boolean;
  mentions: boolean;
  reposts: boolean;
  messages: boolean;
  communities: boolean;
};

export type PostCounts = {
  resonate: number;
  activate: number;
  transmit: number;
  codex: number;
  replies: number;
  views: number;
  dissonance: number | null;
};

export type Poll = {
  id: string;
  closes_at: string | null;
  closed: boolean;
  total: number;
  my_option: string | null;
  options: { id: string; label: string; votes: number }[];
};

export type Post = {
  id: string;
  author: Profile | null;
  author_id: string | null;
  content: string;
  media_urls: string[];
  frequency_tag: FrequencyTag;
  parent_id: string | null;
  root_id: string | null;
  visibility: Visibility;
  post_type: string;
  link_url: string | null;
  link_preview: { title: string | null; description: string | null; image_url: string | null; site_name: string | null } | null;
  is_burst: boolean;
  expires_at: string | null;
  pinned: boolean;
  created_at: string;
  edited_at: string | null;
  deleted: boolean;
  moderation_state: "visible" | "hidden" | "removed";
  counts: PostCounts;
  community: { id: string; slug: string; name: string; accent: string | null } | null;
  viewer: Partial<Record<ReactionType, string>>;
  poll: Poll | null;
  quote?: (Post & { unavailable?: undefined }) | { unavailable: true };
  // timeline extras
  sort_at?: string;
  reposted_by?: { handle: string; display_name: string } | null;
};

export type Page<T> = { items: T[]; next: Record<string, string | number> | null; private?: boolean };

export type Thread = { post: Post | null; ancestors: Post[]; replies: Post[]; next: Record<string, string> | null };

export type Notification = {
  id: string;
  type: string;
  read: boolean;
  created_at: string;
  entity_type: string | null;
  entity_id: string | null;
  payload: Record<string, unknown>;
  actor: Profile | null;
};

export type UnreadCounts = { notifications: number; messages: number; message_requests: number; follow_requests: number };

export type Conversation = {
  id: string;
  type: "dm" | "group";
  title: string | null;
  last_message_at: string;
  request_state: "accepted" | "pending" | "declined";
  last_read_at: string;
  unread: number;
  members: (Profile & { request_state: string; last_read_at: string })[];
};

export type Community = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  topic: string | null;
  visibility: "public" | "restricted" | "private";
  cover_url: string | null;
  avatar_url: string | null;
  accent: string | null;
  owner_id: string;
  member_count: number;
  status: string;
  created_at: string;
};

export type FeedKind =
  | "latest" | "following" | "best" | "foryou" | "hot" | "rising" | "top"
  | "tag" | "hashtag" | "media" | "community" | "bookmarks"
  | "profile_posts" | "profile_replies" | "profile_media" | "profile_likes";
