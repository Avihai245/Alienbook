export type TicketCategory = "account" | "safety" | "content" | "billing_ads" | "bug" | "other";
export type TicketStatus = "open" | "pending" | "resolved" | "closed";
export type TicketContext = { business_id?: string; campaign_id?: string; transmission_id?: string; report_id?: string; page?: string };

/** A support request as its requester sees it (no staff-only fields — the database never returns them here). */
export type MyTicket = {
  id: string; number: number; category: TicketCategory; subject: string; status: TicketStatus; context: TicketContext;
  business_id: string | null; created_at: string; updated_at: string; last_message_at: string; last_staff_reply_at: string | null;
  resolved_at: string | null; closed_at: string | null; closed_by: "requester" | "staff" | null;
  satisfaction: number | null; satisfaction_comment: string | null; rated_at: string | null; reopen_until: string | null;
  answered: boolean; unread: boolean;
};
export type MyTicketRow = MyTicket & { preview: { from: "support" | "you"; text: string } | null };
export type MyTicketList = { items: MyTicketRow[]; next: { before: string; before_id: string } | null };

export type MyMessage = {
  id: string; kind: "message" | "event"; body: string | null; created_at: string; from: "support" | "system" | "you";
  meta: { event?: string; from?: string; to?: string; by?: "requester" | "support" };
};
export type MyTicketDetail = { ticket: MyTicket; messages: MyMessage[]; can: { reply: boolean; close: boolean; reopen: boolean; rate: boolean } };
