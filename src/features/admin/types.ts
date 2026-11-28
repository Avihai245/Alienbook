// Shapes returned by the admin_* RPCs (supabase/migrations/20261129000700_admin_console.sql).

export type StaffRole = "super_admin" | "admin" | "moderator" | "support" | "analyst";

export type AdminPermissions = {
  dashboard: boolean; users: boolean; emails: boolean; notes: boolean; content: boolean; reports: boolean; communities: boolean;
  moderate: boolean; suspend: boolean; ban: boolean; mark_test: boolean; set_rank: boolean; transfer_community: boolean;
  automation: boolean; settings: boolean; security_settings: boolean; audit: boolean; roles: boolean; delete_users: boolean;
};

export type AdminSession = {
  user_id: string; handle: string; roles: StaffRole[]; aal: "aal1" | "aal2";
  mfa_required: boolean; mfa_ok: boolean; permissions: AdminPermissions;
};

export type AccountStatus = "active" | "suspended" | "banned" | "deactivated";

export type MiniProfile = {
  id: string; handle: string; display_name: string; avatar_url: string | null; species: string | null; aura_color: string | null;
  is_demo: boolean; is_test: boolean; account_status: AccountStatus;
};

export type Series = { day: string; n: number | null }[];
export type Split = { real: number; test: number; demo: number };

export type Dashboard = {
  range: { from: string; to: string; days: number; user_type: UserType; generated_at: string };
  totals: { real_users: number; demo_profiles: number; test_accounts: number; in_filter: number; suspended: number; banned: number; deactivated: number; staff: number };
  signups: { total: number; series: Series };
  activity: { tracking_started: string | null; tracked_for_type: boolean; active_in_range: number | null; dau_series: Series; wau: number | null; mau: number | null; mau_partial: boolean };
  content: { posts: Split; replies: Split; reactions: Split; follows: Split; series: ({ day: string } & Split)[] };
  engagement: { reactions: number; active_users: number | null; reactions_per_active_user: number | null };
  retention: { d1: { cohort: number; retained: number }; d7: { cohort: number; retained: number } };
  reports: { open: number; reviewing: number; p1: number; p2: number; p3: number; created_in_range: number; resolved_in_range: number; appeals_open: number };
  client_events: { tracking_started: string | null; errors: number; web_vitals: number; realtime: number; upload_failed: number };
  errors: { name: string; count: number; users: number; last_seen: string; paths: string[] | null }[];
  vitals: { name: string; p75: number; n: number }[];
};
export type UserType = "all" | "real" | "demo" | "test";

export type UserFilter = "all" | "real" | "demo" | "test" | "staff" | "suspended" | "banned" | "deactivated";
export type UserRow = MiniProfile & {
  is_protected: boolean; is_admin_legacy: boolean; suspended_until: string | null; created_at: string | null; last_active_at: string | null;
  posts_count: number; followers_count: number; following_count: number; roles: StaffRole[]; open_reports: number;
};
export type UserList = { items: UserRow[]; counts: Record<UserFilter, number>; next: { before: string; before_id: string } | null };

export type ModerationAction = {
  id: string; action: string; reason: string | null; target_type: string; target_id: string; report_id: string | null;
  metadata: Record<string, unknown>; created_at: string; actor: MiniProfile | null;
};
export type Note = { id: string; body: string; created_at: string; author: MiniProfile | null };

export type UserDetail = {
  profile: {
    id: string; handle: string; display_name: string; bio: string | null; species: string | null; aura_color: string | null;
    avatar_url: string | null; banner_url: string | null; location: string | null; links: { label: string; url: string }[]; profile_link: string | null;
    frequency: string | null; mission: string | null; created_at: string | null; is_demo: boolean; is_test: boolean; is_admin_legacy: boolean;
    is_protected: boolean; account_status: AccountStatus; effective_status: AccountStatus; suspended_until: string | null; status_reason: string | null;
    rank: number | null; dimension_tier: number | null; onboarding_complete: boolean | null; last_active_at: string | null; handle_changed_at: string | null;
    followers_count: number; following_count: number; posts_count: number;
  };
  auth: { last_sign_in_at: string | null; created_at: string; email_confirmed: boolean; banned_until: string | null; mfa_factors: number } | null;
  roles: StaffRole[];
  counts: { posts: number; replies: number; moderated: number; reactions_given: number; reports_filed: number; reports_against: number; activity_days: number; communities_owned: number };
  last_activity_day: string | null;
  reports_against: { id: string; reason: string; status: string; priority: number; target_type: string; target_id: string; created_at: string; resolution: string | null; reporter: MiniProfile | null }[];
  reports_filed: { id: string; reason: string; status: string; target_type: string; target_id: string; created_at: string; resolution: string | null }[];
  moderation: ModerationAction[];
  appeals: { id: string; target_type: string; target_id: string; status: string; message: string; created_at: string; decided_at: string | null; decision_note: string | null }[];
  notes: Note[];
};

export type ContentFilter = "all" | "posts" | "replies" | "hidden" | "removed" | "moderated" | "reported" | "demo" | "real" | "test" | "deleted" | "pinned";
export type ModerationState = "visible" | "hidden" | "removed";
export type ContentItem = {
  id: string; author: MiniProfile | null; author_id: string | null; content: string; media_urls: string[]; link_url: string | null; post_type: string;
  parent_id: string | null; root_id: string | null; visibility: string; frequency_tag: string;
  community: { id: string; slug: string; name: string; status: string } | null;
  created_at: string | null; inserted_at: string; edited_at: string | null; edit_count: number; deleted_at: string | null;
  pinned: boolean; is_burst: boolean | null; expires_at: string | null;
  moderation_state: ModerationState; moderated_at: string | null; moderated_by: string | null; moderation_reason: string | null;
  counts: { resonate: number | null; activate: number | null; transmit: number | null; codex: number | null; replies: number; dissonance: number };
  open_reports: number;
};
export type ContentList = { items: ContentItem[]; next: { before: string; before_id: string } | null; author_missing?: boolean };
export type ContentDetail = {
  item: ContentItem;
  parent: { id: string; excerpt: string; author: MiniProfile | null; moderation_state: ModerationState; deleted: boolean } | null;
  revisions: { id: string; content: string; media_urls: string[]; created_at: string }[];
  moderation: ModerationAction[];
  reports: { id: string; reason: string; details: string | null; status: string; priority: number; created_at: string; resolution: string | null; reporter: MiniProfile | null }[];
  notes: Note[];
};
export type ContentAction = "hide" | "remove" | "restore" | "pin" | "unpin";

export type ReportTarget =
  | { kind: "transmission"; id: string; excerpt: string; media_count: number; author: MiniProfile | null; moderation_state: ModerationState; deleted: boolean; parent_id: string | null; root_id: string | null; community_id: string | null; created_at: string }
  | ({ kind: "profile" } & MiniProfile)
  | { kind: "community"; id: string; slug: string; name: string; status: string; visibility: string; owner: MiniProfile | null }
  | { kind: "message"; encrypted: true; sender: MiniProfile | null; created_at: string }
  | { kind: "channel"; id: string; title: string }
  | { kind: string; id: string; missing: true };

export type ReportStatus = "open" | "reviewing" | "resolved" | "dismissed";
export type Report = {
  id: string; reporter: MiniProfile | null; target_type: string; target_id: string; reason: string; details: string | null;
  status: ReportStatus; priority: number; created_at: string; assigned: MiniProfile | null; resolved_by: string | null; resolved_at: string | null;
  resolution: string | null; resolution_note: string | null; target: ReportTarget; target_active_reports: number; target_total_reports: number;
};
export type ReportCounts = { active: number; open: number; reviewing: number; resolved: number; dismissed: number; mine: number; by_type: Record<string, number>; appeals_open: number };
export type ReportList = { items: Report[]; counts: ReportCounts; next: { offset: number } | null };
export type ReportDetail = {
  report: Report;
  related: { id: string; reason: string; details: string | null; status: string; created_at: string; reporter: MiniProfile | null }[];
  moderation: ModerationAction[];
  notes: Note[];
};
export type Resolution = "no_action" | "content_removed" | "content_hidden" | "user_suspended" | "user_banned";

export type Appeal = {
  id: string; user: MiniProfile | null; target_type: string; target_id: string; message: string; status: "open" | "upheld" | "overturned";
  created_at: string; decided_at: string | null; decision_note: string | null; decided_by: string | null; target: ReportTarget;
  action: { action: string; reason: string | null; created_at: string; actor: string | null } | null;
};
export type AppealList = { items: Appeal[]; counts: { open: number; upheld: number; overturned: number }; next: { offset: number } | null };

export type CommunityRow = {
  id: string; slug: string; name: string; topic: string | null; description: string | null; visibility: string; status: "active" | "suspended" | "archived";
  member_count: number; members_actual: number; mods: number; posts: number; open_reports: number; content_reports: number;
  accent: string | null; avatar_url: string | null; created_at: string; owner: MiniProfile | null;
};
export type CommunityList = { items: CommunityRow[]; counts: { all: number; active: number; suspended: number; archived: number; reported: number }; next: { offset: number } | null };
export type CommunityDetail = {
  community: CommunityRow;
  moderators: (MiniProfile & { role: string; since: string })[];
  reports: Report[];
  moderation: ModerationAction[];
  notes: Note[];
};

export type DemoProfile = MiniProfile & {
  created_at: string | null; last_write: string | null; posts: number; replies: number; posts_7d: number; replies_7d: number;
  follows_given: number; follows_7d: number; followers_count: number;
};
export type AutomationRun = { started: string; ended: string; posts: number; replies: number; follows: number; rows: number };
export type AutomationDay = { day: string; posts: number; replies: number; follows: number; runs: number; status: "ran" | "continued" | "pending" | "missed" };
export type AutomationHealth = {
  window_days: number; since: string; generated_at: string; gap_hours: number;
  runs: AutomationRun[]; days: AutomationDay[]; totals: { demo_profiles: number; posts: number; replies: number; follows: number };
  last_run: AutomationRun | null; last_event_at: string | null; typical_start_utc: string | null; expected_next_estimate: string | null;
  missed_days: number; ran_days: number;
};

export type Setting = {
  key: string; value: unknown; type: "boolean" | "number" | "string" | "object" | "array"; is_public: boolean; description: string | null;
  updated_at: string; updated_by: string | null; editable: boolean;
};

export type AuditRow = {
  id: number; created_at: string; action: string; target_type: string | null; target_id: string | null; details: Record<string, unknown>;
  result: string; actor_roles: string[]; actor: (MiniProfile & { deleted?: undefined }) | { handle: string | null; deleted: true };
};
export type AuditList = { items: AuditRow[]; actions: string[]; next: { before_id: number } | null; actor_missing?: boolean };
