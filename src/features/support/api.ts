"use client";
// Requester side of the support desk. Every call is a SECURITY DEFINER RPC that checks auth.uid();
// a being only ever reaches their own requests and never staff-only notes.
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import type { MyTicket, MyTicketDetail, MyTicketList, TicketCategory, TicketContext } from "./types";

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}

export const createTicket = (category: TicketCategory, subject: string, body: string, context: TicketContext) =>
  rpc<MyTicket>("support_create_ticket", { _category: category, _subject: subject, _body: body, _context: context });
export const myTickets = (filter: "all" | "active" | "done", cursor?: { before: string; before_id: string } | null, limit = 20) =>
  rpc<MyTicketList>("support_my_tickets", { _filter: filter, _business: null, _before: cursor?.before ?? null, _before_id: cursor?.before_id ?? null, _limit: limit });
export const getTicket = (id: string) => rpc<MyTicketDetail>("support_get_ticket", { _id: id });
export const replyTicket = (id: string, body: string) => rpc<{ ok: boolean; status: string }>("support_reply", { _id: id, _body: body });
export const closeTicket = (id: string) => rpc<{ ok: boolean }>("support_close_ticket", { _id: id });
export const reopenTicket = (id: string, body: string) => rpc<{ ok: boolean }>("support_reopen_ticket", { _id: id, _body: body });
export const rateTicket = (id: string, rating: number, comment: string | null) =>
  rpc<{ ok: boolean }>("support_rate_ticket", { _id: id, _rating: rating, _comment: comment });
