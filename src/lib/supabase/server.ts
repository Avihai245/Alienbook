import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Anonymous server client for SSR of PUBLIC pages (metadata, sitemap, first paint).
 * It never carries a user session, so responses can be cached without leaking private data:
 * RLS returns exactly what a signed-out visitor may see.
 */
export function anonServerClient() {
  if (!env.supabaseUrl || !env.supabaseAnonKey) return null;
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, next: { revalidate: 60 } } as RequestInit) },
  });
}
