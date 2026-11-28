import "server-only";
import { anonServerClient } from "@/lib/supabase/server";
import type { Post, ProfileView } from "@/lib/types";

/** Public data only: the anon client sees exactly what a signed-out visitor may see. */
export async function publicThread(id: string): Promise<Post | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const sb = anonServerClient(); if (!sb) return null;
  const { data } = await sb.rpc("get_thread", { _id: id });
  return (data as { post: Post | null } | null)?.post ?? null;
}
export async function publicProfile(handle: string): Promise<ProfileView | null> {
  if (!/^[A-Za-z0-9_]{1,30}$/.test(handle)) return null;
  const sb = anonServerClient(); if (!sb) return null;
  const { data } = await sb.rpc("get_profile", { _handle: handle });
  return (data as ProfileView | null) ?? null;
}
export function excerpt(s: string, n = 160) { const t = s.replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; }
