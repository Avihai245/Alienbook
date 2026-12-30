"use client";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}

export type Place = { approved: boolean; email: string; code: string; friends: number; place: number | null };
export const joinWaitlist = (email: string, ref: string, source: string) => rpc<{ already: true } | (Place & { token: string })>("waitlist_join", { _email: email, _ref: ref || null, _source: source || null });
export const waitlistStatus = (token: string) => rpc<Place | null>("waitlist_status", { _token: token });
export const leaveWaitlist = (token: string) => rpc<boolean>("waitlist_leave", { _token: token });

export type WaitFilter = "waiting" | "approved" | "joined";
export type WaitRow = { id: string; email: string; place: number | null; friends: number; source: string | null; created_at: string; approved_at: string | null; account: boolean };
export type WaitAdmin = { items: WaitRow[]; locked: boolean; counts: Record<WaitFilter | "total" | "today" | "by_friends", number>; sources: { source: string; n: number }[] };
export const PAGE = 50;
export const adminWaitlist = (q: string, filter: WaitFilter, offset = 0) => rpc<WaitAdmin>("admin_waitlist", { _q: q || null, _filter: filter, _offset: offset, _limit: PAGE });
export const letIn = (o: { ids?: string[]; next?: number }) => rpc<number>("admin_waitlist_set", { _ids: o.ids ?? null, _next: o.next ?? null, _approved: true });
export const putBack = (id: string) => rpc<number>("admin_waitlist_set", { _ids: [id], _next: null, _approved: false });
export const removeEntry = (id: string) => rpc<boolean>("admin_waitlist_remove", { _id: id });
export const exportWaitlist = () => rpc<Omit<WaitRow, "id" | "place" | "account">[]>("admin_waitlist_export");
