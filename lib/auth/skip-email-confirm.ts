import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Test-only sign-up without the email code, used only while
 * AUTH_SKIP_EMAIL_CONFIRM=1 and never in Vercel production (see
 * skip-email-confirm-flag.ts). This is the one member-facing path that uses
 * the service role key: it creates the auth user already confirmed through
 * the admin API. When the key isn't set, sign-up falls back to the normal
 * signUp() (the project autoconfirms new accounts) and the skip link relies
 * on the signed-in member marking their own row verified. The key is read from env on the server and never sent to
 * the browser. The Supabase project's auth settings are not changed.
 */

export type AdminAuthClient = Pick<SupabaseClient, "auth">;

export function createAuthAdminClient(env: Partial<NodeJS.ProcessEnv> = process.env): SupabaseClient {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY for the test-only sign-up skip.");
  }
  return createSupabaseClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Whether the service role key is available on this server. */
export function hasAuthAdminKey(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return Boolean(env.NEXT_PUBLIC_SUPABASE_URL) && Boolean(env.SUPABASE_SERVICE_ROLE_KEY);
}

export type CreateConfirmedUserResult = { ok: true; userId: string } | { ok: false; code: "email_in_use" | "invalid_email" | "signup_failed" };

/** Creates the auth user already confirmed, with the same metadata the normal signUp() sends. */
export async function createConfirmedUser(
  admin: AdminAuthClient,
  input: { email: string; password: string; metadata: Record<string, unknown> },
): Promise<CreateConfirmedUserResult> {
  const { data, error } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: input.metadata,
  });
  if (error || !data?.user) {
    const message = (error?.message ?? "").toLowerCase();
    const code = error?.code === "email_exists" || message.includes("already") ? "email_in_use" : message.includes("email") ? "invalid_email" : "signup_failed";
    return { ok: false, code };
  }
  return { ok: true, userId: data.user.id };
}

/**
 * For the skip link on /verify: confirms the auth email of an account that
 * signed up before the switch existed. Only ever called for the signed-in
 * user's own id.
 */
export async function confirmAuthEmail(admin: AdminAuthClient, userId: string): Promise<boolean> {
  const { error } = await admin.auth.admin.updateUserById(userId, { email_confirm: true });
  return !error;
}

/**
 * The skip link only works for the signed-in account that owns the email on
 * the code screen. Without this, anyone could type someone else's email on
 * /verify and confirm that account.
 */
export function sessionOwnsEmail(sessionEmail: string | null | undefined, requestedEmail: string): boolean {
  if (!sessionEmail) return false;
  const requested = requestedEmail.trim().toLowerCase();
  if (!requested) return true;
  return sessionEmail.trim().toLowerCase() === requested;
}
