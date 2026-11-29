"use client";
// Admin console data access. Every call goes to a SECURITY DEFINER admin_* RPC that checks the
// caller's staff role (and MFA) in the database; nothing here is an authorization control.
import { supabase } from "@/lib/supabase/client";
import { toAppError, type AppError } from "@/lib/errors";
import type {
  AdminSession, AdsStats, AppealList, Attention, AuditExport, AuditList, AutomationHealth, CommunityDetail, CommunityList, ContentAction, ContentDetail, ContentFilter,
  ContentList, DemoProfile, Growth, GrowthUserType, Health, Lookup, Note, Overview, RankingHealth, RankingParam, RankingPreviewItem, ReportDetail, ReportList,
  Resolution, RestrictionKind, RestrictionList, Setting, StaffList, StaffRole, SupportStats, UserDetail, UserFilter, UserList,
} from "./types";

export type AdminError = AppError & { mfa?: boolean; denied?: boolean };

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) {
    const e = toAppError(error) as AdminError;
    const raw = error.message ?? "";
    if (/^mfa_required/.test(raw)) { e.mfa = true; e.message = "Verify your second factor to use staff tools."; }
    else if (error.code === "42501" && /permission denied/i.test(raw)) { e.denied = true; }
    throw e;
  }
  return data as T;
}

// ── session ──────────────────────────────────────────────────────────
export const adminSession = () => rpc<AdminSession>("admin_session");

/** Aggregates another workstream owns. `data` is null while the RPC is missing or not allowed for this role;
 * `deployed` is true when the database answered for an existing function (also a role refusal), so the
 * console can link to that workstream's pages even for roles that may not read its summary. */
export type Optional<T> = { data: T | null; deployed: boolean };
async function rpcOptional<T>(fn: string, args: Record<string, unknown> = {}): Promise<Optional<T>> {
  const { data, error } = await supabase().rpc(fn, args);
  if (!error) return { data: (data ?? null) as T | null, deployed: true };
  return { data: null, deployed: error.code === "42501" };     // refused by role/MFA: exists. Missing (PGRST202), network: no
}

// ── overview, growth, health ─────────────────────────────────────────
export const adminOverview = () => rpc<Overview>("admin_overview");
export const adminGrowth = (days: number, userType: GrowthUserType) => rpc<Growth>("admin_growth", { _days: days, _user_type: userType });
export const adminHealth = (days: number) => rpc<Health>("admin_health", { _days: days });
export const adminAttention = () => rpc<Attention>("admin_attention");
export const supportStats = () => rpcOptional<SupportStats>("admin_support_stats", { _days: 7 });
export const adsStats = () => rpcOptional<AdsStats>("admin_ads_stats");
export const adminLookup = (q: string) => rpc<Lookup>("admin_lookup", { _q: q });

// ── users ────────────────────────────────────────────────────────────
export const listUsers = (opts: { q?: string; filter?: UserFilter; byEmail?: boolean; before?: string; beforeId?: string; limit?: number }) =>
  rpc<UserList>("admin_list_users", {
    _q: opts.q || null, _filter: opts.filter ?? "all", _by_email: !!opts.byEmail,
    _before: opts.before ?? null, _before_id: opts.beforeId ?? null, _limit: opts.limit ?? 30,
  });
export const getUser = (id: string) => rpc<UserDetail>("admin_get_user", { _id: id });
export const revealEmail = (id: string) => rpc<{ email: string | null; email_confirmed_at: string | null }>("admin_reveal_email", { _id: id });
export const setAccountStatus = (id: string, status: "suspended" | "banned" | "active", days: number | null, reason: string | null) =>
  rpc<{ ok: boolean }>("admin_set_account_status", { _id: id, _status: status, _days: days, _reason: reason });
export const setTestAccount = (id: string, isTest: boolean) => rpc<{ ok: boolean }>("admin_set_test_account", { _id: id, _is_test: isTest });
export const updateProfile = (id: string, displayName: string | null, bio: string | null, reason: string) =>
  rpc<{ ok: boolean }>("admin_update_profile", { _id: id, _display_name: displayName, _bio: bio, _reason: reason });
export const setRank = (id: string, rank: number | null, tier: number | null) =>
  rpc<{ ok: boolean }>("admin_set_rank", { _id: id, _rank: rank, _dimension_tier: tier });
export const setRole = (id: string, role: StaffRole, grant: boolean) => rpc<{ roles: StaffRole[] }>("admin_set_role", { _id: id, _role: role, _grant: grant });
export const deleteUser = (id: string, confirmHandle: string) => rpc<{ deleted: boolean }>("admin_delete_user", { _id: id, _confirm_handle: confirmHandle });
export const addNote = (targetType: "profile" | "report" | "transmission" | "community" | "appeal", targetId: string, body: string) =>
  rpc<Note>("admin_add_note", { _target_type: targetType, _target_id: targetId, _body: body });

// ── content ──────────────────────────────────────────────────────────
export const listContent = (opts: { filter?: ContentFilter; q?: string; author?: string; from?: string | null; to?: string | null; before?: string; beforeId?: string; limit?: number }) =>
  rpc<ContentList>("admin_list_content", {
    _filter: opts.filter ?? "all", _q: opts.q || null, _author: opts.author || null, _from: opts.from ?? null, _to: opts.to ?? null,
    _before: opts.before ?? null, _before_id: opts.beforeId ?? null, _limit: opts.limit ?? 30,
  });
export const getContent = (id: string) => rpc<ContentDetail>("admin_get_content", { _id: id });
export const moderateContent = (id: string, action: ContentAction, reason: string | null, reportId?: string | null) =>
  rpc<{ ok: boolean; moderation_state: string; pinned: boolean }>("admin_moderate_content", { _id: id, _action: action, _reason: reason, _report_id: reportId ?? null });

// ── reports & appeals ────────────────────────────────────────────────
export const listReports = (opts: { status?: string; priority?: number | null; targetType?: string | null; assigned?: string | null; offset?: number; limit?: number }) =>
  rpc<ReportList>("admin_list_reports", {
    _status: opts.status ?? "active", _priority: opts.priority ?? null, _target_type: opts.targetType ?? null,
    _assigned: opts.assigned ?? null, _offset: opts.offset ?? 0, _limit: opts.limit ?? 30,
  });
export const getReport = (id: string) => rpc<ReportDetail>("admin_get_report", { _id: id });
export const assignReport = (id: string, assignee?: string | null) => rpc<{ ok: boolean }>("admin_assign_report", { _id: id, _assignee: assignee ?? null });
export const resolveReport = (id: string, resolution: Resolution, note: string | null, apply: boolean, days: number | null, allForTarget: boolean) =>
  rpc<{ ok: boolean; reports_closed: number }>("admin_resolve_report", { _id: id, _resolution: resolution, _note: note, _apply: apply, _days: days, _all_for_target: allForTarget });
export const dismissReport = (id: string, note: string | null, allForTarget: boolean) =>
  rpc<{ ok: boolean; reports_closed: number }>("admin_dismiss_report", { _id: id, _note: note, _all_for_target: allForTarget });
export const listAppeals = (status: string, offset = 0) => rpc<AppealList>("admin_list_appeals", { _status: status, _offset: offset, _limit: 30 });
export const decideAppeal = (id: string, decision: "upheld" | "overturned", note: string | null) =>
  rpc<{ ok: boolean }>("admin_decide_appeal", { _id: id, _decision: decision, _note: note });

// ── communities ──────────────────────────────────────────────────────
export const listCommunities = (q: string, status: string, offset = 0) =>
  rpc<CommunityList>("admin_list_communities", { _q: q || null, _status: status, _offset: offset, _limit: 30 });
export const getCommunity = (id: string) => rpc<CommunityDetail>("admin_get_community", { _id: id });
export const moderateCommunity = (id: string, action: "suspend" | "restore" | "archive", reason: string | null) =>
  rpc<{ ok: boolean; status: string }>("admin_moderate_community", { _id: id, _action: action, _reason: reason });
export const transferCommunity = (id: string, newOwner: string, reason: string) =>
  rpc<{ ok: boolean }>("admin_transfer_community", { _id: id, _new_owner: newOwner, _reason: reason });

// ── demo & automation ────────────────────────────────────────────────
export const listDemoProfiles = (q: string, offset = 0) =>
  rpc<{ items: DemoProfile[]; total: number; next: { offset: number } | null }>("admin_list_demo_profiles", { _q: q || null, _offset: offset, _limit: 100 });
export const automationHealth = (days = 30) => rpc<AutomationHealth>("admin_automation_health", { _days: days });

// ── settings & audit ─────────────────────────────────────────────────
export const listSettings = () => rpc<Setting[]>("admin_list_settings");
export const updateSetting = (key: string, value: unknown) => rpc<{ ok: boolean; changed: boolean }>("admin_update_setting", { _key: key, _value: value });
export const listAudit = (opts: { action?: string; actor?: string; targetType?: string; targetId?: string; from?: string | null; to?: string | null; beforeId?: number | null }) =>
  rpc<AuditList>("admin_list_audit", {
    _action: opts.action || null, _actor: opts.actor || null, _target_type: opts.targetType || null, _target_id: opts.targetId || null,
    _from: opts.from ?? null, _to: opts.to ?? null, _before_id: opts.beforeId ?? null, _limit: 50,
  });
export const exportAudit = (opts: { action?: string; actor?: string; targetId?: string; from?: string | null; to?: string | null }) =>
  rpc<AuditExport>("admin_export_audit", { _action: opts.action || null, _actor: opts.actor || null, _target_id: opts.targetId || null, _from: opts.from ?? null, _to: opts.to ?? null, _limit: 5000 });

// ── restrictions ─────────────────────────────────────────────────────
export const listRestrictions = (kind: RestrictionKind, id: string | null = null, offset = 0) =>
  rpc<RestrictionList>("admin_list_restrictions", { _kind: kind, _id: id, _offset: offset, _limit: 50 });
/** Reduced reach (ranking migration). multiplier null lifts the limit; days null = until lifted. */
export const setReachLimit = (id: string, multiplier: number | null, days: number | null, reason: string | null) =>
  rpc<{ ok: boolean; multiplier: number; expires_at?: string | null }>("admin_set_reach_limit", { _id: id, _multiplier: multiplier, _days: days, _reason: reason });

// ── staff ────────────────────────────────────────────────────────────
export const listStaff = () => rpc<StaffList>("admin_list_staff");
export const approveStaffFactors = (id: string) => rpc<{ ok: boolean; approved: number }>("admin_approve_staff_factors", { _id: id });

// ── exposure model (RPCs owned by the ranking migration) ─────────────
export const rankingConfig = () => rpc<RankingParam[]>("admin_ranking_config");
export const setRanking = (key: string, value: number | null) => rpc<{ ok: boolean; key: string; value: number }>("admin_set_ranking", { _key: key, _value: value });
export const rankingPreview = (handle: string, limit = 20) => rpc<RankingPreviewItem[]>("admin_ranking_preview", { _handle: handle, _kind: "best", _limit: limit });
export const rankingHealth = (days: number) => rpc<RankingHealth>("admin_ranking_health", { _days: days });
export const rankingRecompute = () => rpc<{ authors: number; ms: number }>("admin_ranking_recompute");
