import type { AccountStatus, MiniProfile, StaffRole } from "../types";
import type { TicketCategory, TicketContext, TicketStatus } from "@/features/support/types";

export type StaffTicket = {
  id: string; number: number; category: TicketCategory; subject: string; status: TicketStatus; context: TicketContext; business_id: string | null;
  created_at: string; updated_at: string; last_message_at: string; last_staff_reply_at: string | null; resolved_at: string | null;
  closed_at: string | null; closed_by: "requester" | "staff" | null; satisfaction: number | null; satisfaction_comment: string | null;
  rated_at: string | null; reopen_until: string | null;
  priority: 1 | 2 | 3 | 4; requester: MiniProfile | null; assignee: MiniProfile | null; first_response_at: string | null;
  waiting_since: string | null; reopened_count: number; overdue: boolean;
};
export type StaffTicketRow = StaffTicket & { preview: { from: "requester" | "staff"; text: string } | null };
export type QueueCounts = { active: number; open: number; pending: number; unassigned: number; mine: number; overdue: number };
export type StaffTicketList = { items: StaffTicketRow[]; counts: QueueCounts; target_hours: number; next: { offset: number } | null };

export type StaffMessage = {
  id: string; kind: "message" | "note" | "event"; internal: boolean; author_role: "requester" | "staff" | "system"; body: string | null;
  meta: { event?: "status" | "assigned" | "priority" | "category" | "rated" | "rating_cleared"; from?: string | number | null; to?: string | number | null; by?: string; auto?: boolean; rating?: number; previous?: number | null };
  created_at: string; author: MiniProfile | null;
};

/** What an agent may know about the requester without a further audited step. No email, no sign-in data. */
export type RequesterCard = MiniProfile & {
  suspended_until: string | null; created_at: string | null; posts_count: number; followers_count: number; following_count: number;
  email_confirmed: boolean | null; staff_roles: StaffRole[]; tickets_total: number; tickets_active: number; reports_filed: number; open_reports_against: number;
};

export type Related = {
  transmission?: { id: string; exists: boolean; moderation_state?: string; deleted?: boolean; author?: MiniProfile | null; created_at?: string };
  report?: { id: string; exists: boolean; reason?: string; status?: string; target_type?: string; created_at?: string };
  campaign?: { id: string; exists: boolean; name?: string; status?: string };
  business?: { id: string; name?: string };
  page?: string;
};
export type StaffTicketDetail = {
  ticket: StaffTicket; messages: StaffMessage[]; requester: RequesterCard | null; related: Related;
  other_tickets: { id: string; number: number; subject: string; status: TicketStatus; category: TicketCategory; created_at: string }[];
  reopen_days: number;
};
export type SupportAgent = MiniProfile & { roles: StaffRole[]; account_status: AccountStatus };
export type Macro = { id: string; title: string; body: string; category: TicketCategory | null; updated_at: string; updated_by: string | null };

/** JSON returned by admin_support_stats(_days). Aggregates only — no personal data. */
export type SupportStats = {
  generated_at: string; window_days: number; first_response_target_hours: number;
  open: number; pending: number; unassigned: number; overdue: number; oldest_waiting_since: string | null;
  backlog_by_category: Partial<Record<TicketCategory, number>>; backlog_by_priority: Partial<Record<"1" | "2" | "3" | "4", number>>;
  created_in_window: number; awaiting_first_response: number; resolved_in_window: number;
  first_response: { n: number; median_minutes: number | null; p90_minutes: number | null; within_target: number };
  resolution: { n: number; median_hours: number | null; p90_hours: number | null };
  satisfaction: { n: number; average: number | null; distribution: Record<"1" | "2" | "3" | "4" | "5", number> };
};
