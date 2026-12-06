"use client";
// Gatherings data access: every read and write is a SECURITY DEFINER RPC (get_gatherings, get_gathering,
// create_gathering, rsvp_gathering, cancel_gathering). The join link only comes back to the host and to beings
// who are going.
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";

export type Gathering = {
  id: string; title: string; description: string | null; starts_at: string; ends_at: string | null;
  mode: "online" | "in_person"; place: string | null; cover_url: string | null; species: string | null; capacity: number | null;
  cancelled: boolean; created_at: string; host: Profile; is_host: boolean; going: number; interested: number;
  my_status: "going" | "interested" | null; link_url: string | null; has_link: boolean; attendees: Profile[];
};

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}
export const getGatherings = (scope: "upcoming" | "mine" | "past" = "upcoming", limit = 30) => rpc<Gathering[]>("get_gatherings", { _scope: scope, _limit: limit });
export const getGathering = (id: string) => rpc<Gathering | null>("get_gathering", { _id: id });
export const rsvp = (id: string, status: "going" | "interested" | null) => rpc<Gathering>("rsvp_gathering", { _id: id, _status: status });
export const cancelGathering = (id: string) => rpc<void>("cancel_gathering", { _id: id });
export const createGathering = (g: { title: string; description: string; starts_at: string; ends_at: string | null; mode: string; place: string; link_url: string; species: string | null; capacity: number | null }) =>
  rpc<string>("create_gathering", { _title: g.title, _description: g.description, _starts_at: g.starts_at, _ends_at: g.ends_at, _mode: g.mode, _place: g.place, _link_url: g.link_url, _cover_url: null, _species: g.species, _capacity: g.capacity });

/** An .ics file so the gathering lands in any calendar app. */
export function icsFor(g: Gathering, url: string): string {
  const d = (s: string) => new Date(s).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/[\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  const end = g.ends_at ?? new Date(new Date(g.starts_at).getTime() + 3_600_000).toISOString();
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Alienbook//Gatherings//EN", "BEGIN:VEVENT", `UID:${g.id}@alienbook.io`, `DTSTAMP:${d(new Date().toISOString())}`,
    `DTSTART:${d(g.starts_at)}`, `DTEND:${d(end)}`, `SUMMARY:${esc(g.title)}`, `DESCRIPTION:${esc(`${g.description ?? ""}\n\n${url}`)}`,
    `LOCATION:${esc(g.mode === "online" ? (g.link_url ?? "Online") : (g.place ?? ""))}`, `URL:${url}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}

export const whenLabel = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
