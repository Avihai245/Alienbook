"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env, assertEnv } from "@/lib/env";
import { gatedFetch } from "@/lib/setup-gate";

let browserClient: SupabaseClient | null = null;

/** The single browser Supabase client. Sessions live in localStorage (PKCE flow). */
export function supabase(): SupabaseClient {
  if (browserClient) return browserClient;
  assertEnv();
  browserClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce", storageKey: "alienbook-auth" },
    global: { fetch: gatedFetch },
    realtime: { params: { eventsPerSecond: 5 } },
  });
  return browserClient;
}
