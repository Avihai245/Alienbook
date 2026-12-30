"use client";
// Looking around before the profile is finished. Reading is open; anything that puts your name in front of other people
// waits until you have chosen one. This is guidance for the person, not a security boundary: the database keeps its own rules.
import { useSyncExternalStore } from "react";

const KEY = "ab_setup_later:";
export const setupLater = {
  chosen: (userId: string) => { try { return localStorage.getItem(KEY + userId) === "1"; } catch { return false; } },
  choose: (userId: string) => { try { localStorage.setItem(KEY + userId, "1"); return true; } catch { return false; } },
  clear: (userId: string) => { try { localStorage.removeItem(KEY + userId); } catch { /* private mode */ } },
};

/** Requests other people would see under your name. */
const NAMED_RPC = new Set(["create_transmission", "schedule_transmission", "create_poll", "vote_poll", "toggle_reaction", "follow_user", "start_conversation", "join_community", "create_gathering", "rsvp_gathering", "give_award", "add_cosmic_note", "dating_like"]);
const NAMED_TABLE = new Set(["transmissions", "communities", "messages", "reactions"]);
export function needsName(url: string, method = "GET"): boolean {
  if (method.toUpperCase() !== "POST") return false;
  const m = /\/rest\/v1\/(rpc\/)?([a-z_]+)(?:\?|$)/.exec(url);
  return !!m && (m[1] ? NAMED_RPC : NAMED_TABLE).has(m[2]);
}

let looking = false, asking = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
export const setupGate = {
  setLooking: (v: boolean) => { looking = v; if (!v) asking = false; tell(); },
  /** True when the person was asked for a name instead, so the caller should stop. */
  ask: () => { if (!looking) return false; asking = true; tell(); return true; },
  close: () => { asking = false; tell(); },
};
export const useSetupAsking = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => asking, () => false);

/** The browser client's fetch: one place that covers every screen. */
export const gatedFetch: typeof fetch = (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (needsName(url, init?.method) && setupGate.ask())
    return Promise.resolve(new Response(JSON.stringify({ code: "42501", message: "Choose your name first. It takes a few seconds." }), { status: 403, headers: { "Content-Type": "application/json" } }));
  return fetch(input, init);
};
