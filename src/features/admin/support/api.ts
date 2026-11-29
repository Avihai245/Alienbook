"use client";
// Support desk data access. Every call is an admin_support_* SECURITY DEFINER RPC that checks the
// caller's staff role and MFA in the database; nothing here is an authorization control.
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import type { AdminError } from "../api";
import type { TicketCategory, TicketStatus } from "@/features/support/types";
import type { Macro, StaffTicket, StaffTicketDetail, StaffTicketList, SupportAgent, SupportStats } from "./types";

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

export type QueueFilter = { status: string; category: string; assignee: string; priority: string; q: string; overdue: boolean };
export const listTickets = (f: QueueFilter, offset = 0) =>
  rpc<StaffTicketList>("admin_support_list", {
    _status: f.status, _category: f.category || null, _assignee: f.assignee || null, _priority: f.priority ? Number(f.priority) : null,
    _q: f.q || null, _overdue: f.overdue, _offset: offset, _limit: 30,
  });
export const getStaffTicket = (id: string) => rpc<StaffTicketDetail>("admin_support_get", { _id: id });
export const listAgents = () => rpc<SupportAgent[]>("admin_support_staff");
export const assignTicket = (id: string, assignee: string | null) => rpc<{ ok: boolean; changed: boolean }>("admin_support_assign", { _id: id, _assignee: assignee });
export const replyAsStaff = (id: string, body: string, status: "pending" | "open" | "resolved") =>
  rpc<{ ok: boolean; status: TicketStatus }>("admin_support_reply", { _id: id, _body: body, _status: status });
export const addInternalNote = (id: string, body: string) => rpc<{ ok: boolean }>("admin_support_note", { _id: id, _body: body });
export const updateTicket = (id: string, change: { status?: TicketStatus; priority?: number; category?: TicketCategory }) =>
  rpc<{ ok: boolean; changed: boolean; ticket?: StaffTicket }>("admin_support_update", { _id: id, _status: change.status ?? null, _priority: change.priority ?? null, _category: change.category ?? null });
export const supportStats = (days = 30) => rpc<SupportStats>("admin_support_stats", { _days: days });
export const listMacros = () => rpc<Macro[]>("admin_support_macros");
export const saveMacro = (id: string | null, title: string, body: string, category: TicketCategory | null) =>
  rpc<{ ok: boolean; id: string }>("admin_support_save_macro", { _id: id, _title: title, _body: body, _category: category });
export const deleteMacro = (id: string) => rpc<{ ok: boolean }>("admin_support_delete_macro", { _id: id });
