import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseAnonKey, getSupabaseUrl } from "./env";

/** For Client Components. Server Components and Server Actions use lib/supabase/server.ts instead. */
export function createClient() {
  return createBrowserClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    auth: { flowType: "pkce" },
  });
}
