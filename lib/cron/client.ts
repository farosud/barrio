// A service-role Supabase client for the scheduled-job routes only.
// Background jobs are the one place the service role is allowed (AGENTS.md):
// never use this in a route that serves a member's request.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function createCronClient(env: Partial<NodeJS.ProcessEnv> = process.env): SupabaseClient {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY for the scheduled jobs.");
  }
  return createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
}
