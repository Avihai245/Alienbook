"use client";
// Admin console data access. Every call goes to a SECURITY DEFINER admin_* RPC that checks the
// caller's staff role (and MFA) in the database; nothing here is an authorization control.
import { supabase } from "@/lib/supabase/client";
import { toAppError, type AppError } from "@/lib/errors";
import type {
  AdminSession, AppealList, AuditList, AutomationHealth, CommunityDetail, CommunityList, ContentAction, ContentDetail, ContentFilter,
  ContentList, Dashboard, DemoProfile, Note, ReportDetail, ReportList, Resolution, Setting, StaffRole, UserDetail, UserFilter, UserList, UserType,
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

// ── dashboard ────────────────────────────────────────────────────────
export const adminDashboard = (from: string, to: string, userType: UserType) =>
  rpc<Dashboard>("admin_dashboard", { _from: from, _to: to, _user_type: userType });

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
