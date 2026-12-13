import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getSupabaseAnonKey, getSupabaseUrl } from "./env";

/**
 * For Server Components, Server Actions and Route Handlers. Reads and
 * writes the session cookie for the current request. Server Components
 * can't set cookies - `middleware.ts` refreshes the session on every
 * request so a Server Component never needs to.
 */
export async function createClient() {
  // supabase-js reads Date.now() when it loads the session. With Cache
  // Components and Partial Prefetching, cookies() can resolve during a
  // runtime prerender (a prefetch), so that clock read ran inside the
  // prerender and logged "unstable value Date.now()" on session routes.
  // Waiting for the real request first keeps the session read out of
  // every prerender.
  await connection();
  const cookieStore = await cookies();

  return createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    auth: { flowType: "pkce" },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component, which can't set cookies - fine,
          // middleware.ts already refreshed the session for this request.
        }
      },
    },
  });
}
